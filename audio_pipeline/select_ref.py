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
    best = None
    for s in range(0, len(db) - win, 25):
        w = db[s: s + win]
        voiced = w[w > speech - 25]
        if len(voiced) < 0.55 * win:
            continue
        lo = np.percentile(w, 10)
        score = (np.percentile(w, 90) - lo) - 0.8 * np.std(voiced) - 3 * (np.abs(x[s * f:(s + win) * f]).max() > 0.98)
        if best is None or score > best[0]:
            best = (score, s, lo, np.std(voiced))
    _, s, lo, sd = best
    # start/end on a quiet frame so no word is cut
    a, b = s, s + win
    while a > 0 and db[a] > lo + 6: a -= 1
    while b < len(db) - 1 and db[b] > lo + 6: b += 1
    seg = x[a * f: b * f]
    seg = seg / np.abs(seg).max() * 10 ** (-3 / 20)
    sf.write(out, seg, sr, subtype="PCM_16")
    report.update(window_s=[round(a * f / sr, 2), round(b * f / sr, 2)], window_snr_db=round(np.percentile(db[a:b], 90) - lo, 1),
                  window_level_std_db=round(float(sd), 1))
    import os; os.remove(tmp)
    print(json.dumps(report))
    return report


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--seconds", type=float, default=15.0); ap.add_argument("--sr", type=int, default=24000)
    a = ap.parse_args(); main(a.src, a.out, a.seconds, a.sr)
