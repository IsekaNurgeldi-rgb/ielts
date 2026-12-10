"""Pick the cleanest window of a consented voice recording as the clone reference.

No denoise / EQ: only trim, mono, resample to the model rate and a gain change.
  python -m audio_pipeline.select_ref SOURCE OUT.wav [--seconds 15] [--sr 24000]
Prints a quality report of the source (noise floor, SNR, level stability, clipping).
"""
from __future__ import annotations

import json
import subprocess
import sys

import numpy as np
import soundfile as sf


def frames_db(x, sr, ms=20):
    f = int(sr * ms / 1000)
    n = len(x) // f
    e = np.sqrt((x[: n * f].reshape(n, f) ** 2).mean(1) + 1e-12)
    return 20 * np.log10(e), f


def main(src, out, seconds=15.0, sr=24000):
    tmp = out + ".tmp.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-ac", "1", "-ar", str(sr), "-c:a", "pcm_f32le", tmp], check=True)
    x, _ = sf.read(tmp, dtype="float32")
    db, f = frames_db(x, sr)
    floor, speech = np.percentile(db, 10), np.percentile(db, 90)
    report = {"duration_s": round(len(x) / sr, 1), "noise_floor_dbfs": round(floor, 1), "speech_level_dbfs": round(speech, 1),
              "snr_db": round(speech - floor, 1), "clipped_samples": int((np.abs(x) >= 0.999).sum())}
    win = int(seconds * 1000 / 20)
    # Pitch track once (20 ms hop) so the window can be checked for being representative:
    # a flat, untypical window makes the clone monotone (confirmed on the father's voice, 2026-12-11).
    import librosa
    y16 = librosa.resample(x, orig_sr=sr, target_sr=16000)
    f0, vf, _ = librosa.pyin(y16, fmin=60, fmax=400, sr=16000, frame_length=1024, hop_length=320)
    f0 = np.where(vf, f0, np.nan)[: len(db)]
    allf = f0[~np.isnan(f0)]
    med_all = np.median(allf)
    st_all = 12 * np.log2(allf / med_all)
    std_all = st_all[np.abs(st_all) < 9].std()
    report.update(f0_median_hz=round(float(med_all), 1), f0_std_st=round(float(std_all), 2))
    best = None
    for s in range(0, len(db) - win, 25):
        w = db[s: s + win]
        voiced = w[w > speech - 25]
        if len(voiced) < 0.55 * win:
            continue
        lo = np.percentile(w, 10)
        snr = np.percentile(w, 90) - lo
        if snr < 20:
            continue
        wf = f0[s: s + win]; wf = wf[~np.isnan(wf)]
        if len(wf) < 50:
            continue
        st = 12 * np.log2(wf / med_all); st = st[np.abs(st) < 9]
        med_dev = abs(12 * np.log2(np.median(wf) / med_all))     # semitones away from his usual pitch
        std_dev = abs(st.std() - std_all)                          # flatter or wilder than usual
        score = 0.3 * min(snr, 32) - 2.0 * med_dev - 2.0 * std_dev - 0.3 * np.std(voiced) \
            - 3 * (np.abs(x[s * f:(s + win) * f]).max() > 0.98)
        if best is None or score > best[0]:
            best = (score, s, lo, np.std(voiced))
    _, s, lo, sd = best
    # start/end on a quiet frame so no word is cut
    a, b = s, s + win
    lim = 50  # move edges at most 1 s to land on a quiet frame
    for _ in range(lim):
        if a <= 0 or db[a] <= lo + 6: break
        a -= 1
    for _ in range(lim):
        if b >= len(db) - 1 or db[b] <= lo + 6: break
        b += 1
    seg = x[a * f: b * f]
    seg = seg / np.abs(seg).max() * 10 ** (-3 / 20)
    sf.write(out, seg, sr, subtype="PCM_16")
    report.update(window_s=[round(a * f / sr, 2), round(b * f / sr, 2)], window_snr_db=round(np.percentile(db[a:b], 90) - lo, 1),
                  window_level_std_db=round(float(sd), 1))
    wf = f0[a:b]; wf = wf[~np.isnan(wf)]; st = 12 * np.log2(wf / med_all); st = st[np.abs(st) < 9]
    report.update(window_f0_median_hz=round(float(np.median(wf)), 1), window_f0_std_st=round(float(st.std()), 2))
    import os; os.remove(tmp)
    print(json.dumps(report))
    return report


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--seconds", type=float, default=15.0); ap.add_argument("--sr", type=int, default=24000)
    a = ap.parse_args(); main(a.src, a.out, a.seconds, a.sr)
