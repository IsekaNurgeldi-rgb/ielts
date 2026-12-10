"""Objective quality checks. A file that fails any hard check is never published.

Usage: python -m audio_pipeline.qc FILE [--text script.txt] [--json report.json]
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

CFG = json.loads((Path(__file__).parent / "config" / "voices.json").read_text())


def _ff(args: list[str]) -> str:
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args], capture_output=True, text=True).stderr


def probe(path: str) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels,bit_rate:format=duration,format_name",
                          "-of", "json", path], capture_output=True, text=True)
    if out.returncode:
        return {"error": out.stderr.strip()}
    j = json.loads(out.stdout)
    s = j["streams"][0]
    return {"codec": s["codec_name"], "sample_rate": int(s["sample_rate"]), "channels": s["channels"],
            "bit_rate": int(s.get("bit_rate") or 0), "duration": float(j["format"]["duration"]), "container": j["format"]["format_name"]}


def loudness(path: str) -> dict:
    o = _ff(["-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"])
    tail = o[o.rfind("Summary:"):]
    g = lambda pat: float(re.search(pat, tail).group(1))
    return {"integrated_lufs": g(r"I:\s+(-?[\d.]+) LUFS"), "lra": g(r"LRA:\s+([\d.]+) LU"), "true_peak_dbtp": g(r"Peak:\s+(-?[\d.]+) dBFS")}


def decode_errors(path: str) -> str:
    return subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "null", "-"], capture_output=True, text=True).stderr.strip()


def silences(path: str, min_s: float) -> list[tuple[float, float]]:
    o = _ff(["-i", path, "-af", f"silencedetect=noise=-50dB:d={min_s}", "-f", "null", "-"])
    st = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", o)]
    du = [float(x) for x in re.findall(r"silence_duration: ([\d.]+)", o)]
    return list(zip(st, du))


def clipped(path: str) -> int:
    a, _ = sf.read(path, dtype="float32")
    a = a if a.ndim == 1 else a.max(1)
    return int((np.abs(a) >= 0.999).sum())


def wer(ref: list[str], hyp: list[str]) -> tuple[float, list]:
    """Word error rate plus the edit list (missing / extra / substituted words)."""
    n, m = len(ref), len(hyp)
    d = np.zeros((n + 1, m + 1), int)
    d[:, 0] = range(n + 1)
    d[0, :] = range(m + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (ref[i - 1] != hyp[j - 1]))
    i, j, ops = n, m, []
    while i or j:
        if i and j and d[i, j] == d[i - 1, j - 1] + (ref[i - 1] != hyp[j - 1]):
            if ref[i - 1] != hyp[j - 1]:
                ops.append(("sub", ref[i - 1], hyp[j - 1]))
            i, j = i - 1, j - 1
        elif i and d[i, j] == d[i - 1, j] + 1:
            ops.append(("missing", ref[i - 1], None)); i -= 1
        else:
            ops.append(("extra", None, hyp[j - 1])); j -= 1
    return d[n, m] / max(1, n), ops[::-1]


def repeated_ngrams(hyp: list[str], n: int = 3) -> list[str]:
    """Back-to-back repeated n-grams in the recognition = likely duplicated words."""
    out = []
    for i in range(len(hyp) - 2 * n + 1):
        if hyp[i:i + n] == hyp[i + n:i + 2 * n]:
            out.append(" ".join(hyp[i:i + n]))
    return out


def file_checks(path: str, spoken_words: int | None = None, delivery: bool = False) -> dict:
    """Hard technical checks on one audio file. Returns {"pass": bool, "checks": [...]}."""
    q, m = CFG["qc"], CFG["master"]
    checks = []
    add = lambda name, ok, val, need: checks.append({"check": name, "pass": bool(ok), "value": val, "need": need})
    p = probe(path)
    add("format/integrity", "error" not in p and not decode_errors(path), p, "decodes without errors")
    if "error" in p:
        return {"pass": False, "checks": checks}
    add("mono", p["channels"] == 1, p["channels"], 1)
    if delivery:
        add("codec", p["codec"] in ("mp3", "aac"), p["codec"], "mp3/aac")
    L = loudness(path)
    add("integrated loudness", abs(L["integrated_lufs"] - m["integrated_lufs"]) <= m["tolerance_lu"], L["integrated_lufs"],
        f"{m['integrated_lufs']}±{m['tolerance_lu']} LUFS")
    add("true peak", L["true_peak_dbtp"] <= m["true_peak_limit_dbtp"], L["true_peak_dbtp"], f"<= {m['true_peak_limit_dbtp']} dBTP")
    add("loudness range", L["lra"] <= m["lra_max"], L["lra"], f"<= {m['lra_max']} LU")
    c = clipped(path)
    add("clipping", c <= q["max_clipped_samples"], c, "0 samples at full scale")
    sil = [s for s in silences(path, q["max_silence_s"]) if s[0] > 0.05]
    add("long silences", not sil, sil, f"no gap > {q['max_silence_s']} s")
    if spoken_words:
        wpm = spoken_words / p["duration"] * 60
        add("speech rate", q["wpm"][0] <= wpm <= q["wpm"][1], round(wpm, 1), f"{q['wpm']} wpm (incl. pauses)")
    return {"pass": all(c["pass"] for c in checks), "checks": checks, "probe": p, "loudness": L}


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("file")
    ap.add_argument("--words", type=int)
    ap.add_argument("--delivery", action="store_true")
    a = ap.parse_args()
    r = file_checks(a.file, a.words, a.delivery)
    for c in r["checks"]:
        print(("PASS" if c["pass"] else "FAIL"), c["check"], c["value"], "| need", c["need"])
    sys.exit(0 if r["pass"] else 1)
