"""Voice configuration lifecycle: approve a tested variant, compare new builds with the approved baseline, roll back.

  python -m audio_pipeline.voicecfg approve VARIANT --as VOICE --audio APPROVED.mp3 --by NAME [--refs DIR]
  python -m audio_pipeline.voicecfg compare FILE --voice VOICE [--refs DIR]
  python -m audio_pipeline.voicecfg rollback

Every change snapshots config/voices.json into config/history/ first.
Baseline numbers (not audio) live in config/baselines/VOICE.json; the approved audio itself stays private in --refs.
"""
from __future__ import annotations

import json
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).parent
CFG_P = ROOT / "config" / "voices.json"
HIST = ROOT / "config" / "history"
BASE = ROOT / "config" / "baselines"

# Allowed drift of a new build from the approved baseline (measurable proxies only).
TOL = {"f0_med_st": 2.0, "f0_std_st": 1.5, "wpm_rel": 0.15, "similarity_min": 0.80}


def snapshot() -> Path:
    HIST.mkdir(parents=True, exist_ok=True)
    dst = HIST / f"voices.{time.strftime('%Y%m%d-%H%M%S')}.{time.time_ns() % 10**9:09d}.json"
    shutil.copy2(CFG_P, dst)
    return dst


def _metrics(path: str, words: int | None = None) -> dict:
    from . import prosody, qc
    m = prosody.measure(path)
    m.update(qc.loudness(path))
    if words:
        m["wpm"] = round(words / m["dur_s"] * 60, 1)
    return m


def _embed(path: str):
    import numpy as np
    import soundfile as sf
    from resemblyzer import VoiceEncoder, preprocess_wav
    from .pipeline import Checker
    a, sr = sf.read(path, dtype="float32")
    a = a if a.ndim == 1 else a.mean(1)
    return VoiceEncoder("cpu", verbose=False).embed_utterance(preprocess_wav(Checker.to16k(a, sr), 16000))


def approve(variant: str, voice: str, audio: str, by: str, refs: str, words: int | None) -> int:
    cfg = json.loads(CFG_P.read_text())
    if variant not in cfg["voices"]:
        print("unknown variant", variant); return 1
    if voice == "mama_f" and variant != "mama_f":
        print("REFUSED: mama_f settings are frozen; change them only on an explicit request"); return 1
    snap = snapshot()
    v = dict(cfg["voices"][variant])
    prev = cfg["voices"].get(voice, {})
    v["version"] = int(prev.get("version", 0)) + 1
    v.update(approved_by=by, approved_at=time.strftime("%Y-%m-%d"), approved_from=variant, previous_snapshot=snap.name)
    cfg["voices"][voice] = v
    cfg["config_version"] = time.strftime("%Y-%m-%d.%H%M")
    CFG_P.write_text(json.dumps(cfg, indent=2, ensure_ascii=False))
    BASE.mkdir(parents=True, exist_ok=True)
    m = _metrics(audio, words)
    (BASE / f"{voice}.json").write_text(json.dumps({"voice": voice, "version": v["version"], "metrics": m, "tolerance": TOL}, indent=1))
    Path(refs).mkdir(parents=True, exist_ok=True)
    shutil.copy2(audio, Path(refs) / f"baseline_{voice}.mp3")  # private, never committed
    print(f"approved {variant} as {voice} v{v['version']} (snapshot {snap.name})")
    return 0


def compare(path: str, voice: str, refs: str, words: int | None) -> dict:
    import math
    import numpy as np
    b = json.loads((BASE / f"{voice}.json").read_text())
    bm, t = b["metrics"], b["tolerance"]
    m = _metrics(path, words)
    out = []
    d = abs(12 * math.log2(m["f0_med_hz"] / bm["f0_med_hz"]))
    out.append(("pitch median vs baseline (st)", d <= t["f0_med_st"], round(d, 2)))
    d = abs(m["f0_st_std"] - bm["f0_st_std"])
    out.append(("pitch movement vs baseline (st)", d <= t["f0_std_st"], round(d, 2)))
    if words and "wpm" in bm:
        r = abs(m["wpm"] / bm["wpm"] - 1)
        out.append(("speech rate vs baseline", r <= t["wpm_rel"], round(r, 3)))
    ref = Path(refs) / f"baseline_{voice}.mp3"
    if ref.exists():
        s = float(np.dot(_embed(path), _embed(str(ref))))
        out.append(("voice similarity to approved take", s >= t["similarity_min"], round(s, 3)))
    res = {"pass": all(o[1] for o in out), "checks": [{"check": a, "pass": bool(p), "value": v} for a, p, v in out]}
    return res


def rollback() -> int:
    snaps = sorted(HIST.glob("voices.*.json"))
    if not snaps:
        print("no snapshot to roll back to"); return 1
    target = snaps[-1]
    snapshot()  # keep the current state too, so a rollback is itself reversible
    shutil.copy2(target, CFG_P)
    print("restored", target.name)
    return 0


if __name__ == "__main__":
    import argparse
    import os
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest="cmd", required=True)
    a = sp.add_parser("approve"); a.add_argument("variant"); a.add_argument("--as", dest="voice", required=True)
    a.add_argument("--audio", required=True); a.add_argument("--by", required=True); a.add_argument("--words", type=int)
    c = sp.add_parser("compare"); c.add_argument("file"); c.add_argument("--voice", required=True); c.add_argument("--words", type=int)
    sp.add_parser("rollback")
    for p in (a, c):
        p.add_argument("--refs", default=os.environ.get("BANDROOM_VOICE_REFS", "private_refs"))
    x = ap.parse_args()
    if x.cmd == "approve":
        sys.exit(approve(x.variant, x.voice, x.audio, x.by, x.refs, x.words))
    if x.cmd == "compare":
        r = compare(x.file, x.voice, x.refs, x.words)
        for ch in r["checks"]:
            print("PASS" if ch["pass"] else "FAIL", ch["check"], ch["value"])
        sys.exit(0 if r["pass"] else 1)
    sys.exit(rollback())
