"""Measurable prosody proxies (NOT proof of naturalness): pitch movement, pause pattern, level.

  python -m audio_pipeline.prosody FILE [FILE ...]
f0_st_std   : pitch variation in semitones (low = monotone)
f0_range_st : 5..95 percentile pitch range in semitones
f0_med_hz   : median pitch (voice depth; should match the reference)
voiced_ratio: share of voiced frames
pause_cv    : variation of pause lengths (0 = mechanical, identical pauses)
"""
from __future__ import annotations

import json
import sys

import librosa
import numpy as np


def measure(path: str, sr: int = 16000) -> dict:
    y, _ = librosa.load(path, sr=sr, mono=True)
    f0, vf, _ = librosa.pyin(y, fmin=60, fmax=400, sr=sr, frame_length=1024, hop_length=160)
    f = f0[vf & ~np.isnan(f0)]
    st = 12 * np.log2(f / np.median(f))
    st = st[np.abs(st) < 9]  # drop pitch-tracker octave errors
    rms = librosa.feature.rms(y=y, frame_length=400, hop_length=160)[0]
    db = 20 * np.log10(rms + 1e-9)
    sil = db < np.percentile(db, 10) + 8
    runs, n = [], 0
    for s in sil:
        if s: n += 1
        elif n:
            if n >= 18: runs.append(n / 100)
            n = 0
    runs = np.array(runs)
    return {"file": path.split("/")[-1], "dur_s": round(len(y) / sr, 1), "f0_med_hz": round(float(np.median(f)), 1),
            "f0_st_std": round(float(st.std()), 2), "f0_range_st": round(float(np.percentile(st, 95) - np.percentile(st, 5)), 2),
            "voiced_ratio": round(float(vf.mean()), 2), "pauses": int(len(runs)),
            "pause_mean_s": round(float(runs.mean()), 2) if len(runs) else 0,
            "pause_cv": round(float(runs.std() / runs.mean()), 2) if len(runs) > 1 else 0}


if __name__ == "__main__":
    for p in sys.argv[1:]:
        print(json.dumps(measure(p)))
