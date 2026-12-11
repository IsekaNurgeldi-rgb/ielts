"""IELTS Listening voice pipeline.

text prep -> script check -> generation -> per-chunk QC -> assembly -> mastering -> file QC -> listening -> publish

  python -m audio_pipeline.pipeline build SCRIPT.json --out DIR [--refs DIR] [--redo CHUNK_ID ...]
  python -m audio_pipeline.pipeline publish DIR --approved-by NAME --dest PATH

SCRIPT.json: {"title": str, "blocks": [{"speaker": voice_id, "text": str, "break": "sentence|paragraph|turn|section"}],
              "answers": [optional answer keys that must stay in the spoken text]}
Private voice references are looked up in --refs (never committed).
"""
from __future__ import annotations

import hashlib
import json
import re
import os
import shutil
import subprocess
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import soundfile as sf

from . import qc, textprep

ROOT = Path(__file__).parent
CFG = json.loads((ROOT / "config" / "voices.json").read_text())


class BudgetExceeded(RuntimeError):
    pass


@dataclass
class Chunk:
    id: str
    speaker: str
    text: str            # original wording (for checks against the script)
    spoken: str          # normalized text sent to TTS
    pause_after: str     # sentence | paragraph | turn | section | end
    prev_text: str = ""
    next_text: str = ""
    result: dict = field(default_factory=dict)


def make_chunks(script: dict) -> list[Chunk]:
    mx = CFG["chunking"]["max_chars"]
    chunks: list[Chunk] = []
    blocks = script["blocks"]
    for bi, b in enumerate(blocks):
        sents = textprep.sentences(textprep.strip_markup(b["text"]))
        groups, cur = [], []
        for s in sents:  # group whole sentences; never split inside a sentence
            if cur and len(" ".join(cur + [s])) > mx:
                groups.append(cur); cur = []
            cur.append(s)
        if cur:
            groups.append(cur)
        for gi, g in enumerate(groups):
            text = " ".join(g)
            last = gi == len(groups) - 1
            nxt_brk = b.get("break", "paragraph") if last else "sentence"
            if last and bi + 1 < len(blocks) and blocks[bi + 1]["speaker"] != b["speaker"]:
                nxt_brk = "turn_after_question" if text.rstrip().endswith("?") else "turn"
            if last and bi == len(blocks) - 1:
                nxt_brk = "end"
            if nxt_brk == "sentence" and text.rstrip().endswith(("?", "!")):
                nxt_brk = "question_or_exclamation"
            chunks.append(Chunk(f"b{bi:02d}c{gi}", b["speaker"], text, textprep.normalize(text), nxt_brk))
    for i, c in enumerate(chunks):
        c.prev_text = chunks[i - 1].spoken if i else ""
        c.next_text = chunks[i + 1].spoken if i + 1 < len(chunks) else ""
    return chunks


# ---------------------------------------------------------------- providers
class Chatterbox:
    def __init__(self):
        import torch
        from chatterbox.tts import ChatterboxTTS
        torch.set_num_threads(int(os.environ.get("TTS_THREADS", os.cpu_count() or 4)))
        self.torch, self.m = torch, ChatterboxTTS.from_pretrained(device="cpu")
        self.sr = self.m.sr
        self._conds = {}

    def __call__(self, chunk: Chunk, voice: dict, ref: str, seed: int) -> np.ndarray:
        p = voice["params"]
        key = (ref, p["exaggeration"])
        if key not in self._conds:  # voice conditioning computed once per reference, not per chunk
            self.m.prepare_conditionals(ref, exaggeration=p["exaggeration"])
            self._conds[key] = self.m.conds
        self.m.conds = self._conds[key]
        self.torch.manual_seed(seed)
        with self.torch.inference_mode():
            a = self.m.generate(chunk.spoken, exaggeration=p["exaggeration"],
                                cfg_weight=p["cfg_weight"], temperature=p.get("temperature", 0.8))
        return a.squeeze().cpu().numpy().astype("float32")


class ElevenLabs:
    """Documented REST endpoint POST /v1/text-to-speech/{voice_id}. Inactive without ELEVENLABS_API_KEY."""
    sr = 44100

    def __init__(self):
        if not os.environ.get("ELEVENLABS_API_KEY"):
            raise RuntimeError("ELEVENLABS_API_KEY is not set; ElevenLabs provider is unavailable")

    def __call__(self, chunk: Chunk, voice: dict, ref: str, seed: int) -> np.ndarray:
        import urllib.request
        p = CFG["providers"]["elevenlabs"]
        body = {"text": chunk.spoken, "model_id": p["model_id"], "voice_settings": voice["elevenlabs"], "seed": seed,
                "previous_text": chunk.prev_text, "next_text": chunk.next_text}
        req = urllib.request.Request(
            f"https://api.elevenlabs.io/v1/text-to-speech/{voice['elevenlabs_voice_id']}?output_format={p['output_format']}",
            data=json.dumps(body).encode(), headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"], "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=120) as r:
            return np.frombuffer(r.read(), "<i2").astype("float32") / 32768


# ---------------------------------------------------------------- checks
class Checker:
    def __init__(self):
        from faster_whisper import WhisperModel
        self.asr = WhisperModel("small.en", device="cpu", compute_type="int8")
        try:
            from resemblyzer import VoiceEncoder
            self.enc = VoiceEncoder("cpu", verbose=False)
        except Exception:
            self.enc = None
        self._ref = {}

    @staticmethod
    def to16k(x: np.ndarray, sr: int) -> np.ndarray:
        if sr == 16000:
            return x
        t = np.arange(0, len(x), sr / 16000)
        return np.interp(t, np.arange(len(x)), x).astype("float32")

    def transcribe(self, x: np.ndarray, sr: int) -> str:
        seg, _ = self.asr.transcribe(self.to16k(x, sr), language="en", beam_size=5, vad_filter=False)
        return " ".join(s.text for s in seg)

    def similarity(self, x: np.ndarray, sr: int, ref: str) -> float | None:
        if not self.enc:
            return None
        from resemblyzer import preprocess_wav
        if ref not in self._ref:
            r, rsr = sf.read(ref, dtype="float32")
            self._ref[ref] = self.enc.embed_utterance(preprocess_wav(self.to16k(r, rsr), 16000))
        e = self.enc.embed_utterance(preprocess_wav(self.to16k(x, sr), 16000))
        return float(np.dot(e, self._ref[ref]))


def trim(x: np.ndarray, sr: int, thr_db: float = -42, pad_ms: int = 45) -> np.ndarray:
    """Remove leading/trailing model silence (pauses are added by the assembler, not twice)."""
    f = int(sr * 0.01)
    env = np.array([np.sqrt(np.mean(x[i:i + f] ** 2) + 1e-12) for i in range(0, len(x), f)])
    db = 20 * np.log10(env / (env.max() + 1e-12))
    on = np.where(db > thr_db)[0]
    if not len(on):
        return x
    pad = int(sr * pad_ms / 1000)
    return x[max(0, on[0] * f - pad): min(len(x), (on[-1] + 1) * f + pad)]


def fade(x: np.ndarray, sr: int, ms: int) -> np.ndarray:
    n = min(len(x) // 2, int(sr * ms / 1000))
    if n:
        w = np.sin(np.linspace(0, np.pi / 2, n)) ** 2
        x = x.copy(); x[:n] *= w; x[-n:] *= w[::-1]
    return x


def asr_words(s: str) -> list[str]:
    """Words for comparison: ASR writes "10" / "Alright"; the script says "ten" / "All right"."""
    s = re.sub(r"\balright\b", "all right", s, flags=re.I)
    s = re.sub(r"\bDr\b\.?", "Doctor", s)
    return textprep.words(textprep.normalize(s))


def chunk_score(text: str, hyp: str, x: np.ndarray, sr: int, sim: float | None) -> tuple[float, dict]:
    ref_w, hyp_w = asr_words(text), asr_words(hyp)
    w, ops = qc.wer(ref_w, hyp_w)
    nref_w = textprep.words(textprep.normalize(text))
    w2, ops2 = qc.wer(nref_w, hyp_w)
    if w2 < w:
        w, ops = w2, ops2
    dur = len(x) / sr
    wps = len(ref_w) / max(dur, 0.1)
    clip = int((np.abs(x) >= 0.999).sum())
    rep = qc.repeated_ngrams(hyp_w)
    info = {"wer": round(w, 3), "edits": ops[:8], "dur": round(dur, 2), "wpm_raw": round(wps * 60), "clipped": int(clip),
            "repeats": rep, "similarity": None if sim is None else round(sim, 3), "hyp": hyp.strip()}
    q = CFG["qc"]
    bad_rate = not (1.6 <= wps <= 3.9)  # truncation / runaway generation guard on the raw chunk
    ok = w <= q["max_wer"] and not clip and not rep and not bad_rate and (sim is None or sim >= q["min_speaker_similarity"])
    info["ok"] = bool(ok)
    return (0 if ok else 1.0) + 0.2 * bool(clip) + w + 0.5 * bad_rate + 0.3 * bool(rep) + (0 if sim is None else max(0, 0.8 - sim)), info


def rescore(text: str, info: dict) -> dict:
    """Re-apply the current check rules to a cached take (stored ASR text + measurements), no regeneration."""
    if "hyp" not in info:
        return info
    w, ops = qc.wer(asr_words(text), asr_words(info["hyp"]))
    q = CFG["qc"]
    wps = info["wpm_raw"] / 60
    sim = info.get("similarity")
    ok = (w <= q["max_wer"] and not info.get("clipped") and not info.get("repeats") and 1.6 <= wps <= 3.9
          and (sim is None or sim >= q["min_speaker_similarity"]))
    return {**info, "wer": round(w, 3), "edits": ops[:8], "ok": bool(ok)}


# ---------------------------------------------------------------- build
def log(out: Path, event: dict):
    event["t"] = time.strftime("%Y-%m-%dT%H:%M:%S")
    with open(out / "log.jsonl", "a") as f:
        f.write(json.dumps(event, ensure_ascii=False, default=lambda o: o.item() if hasattr(o, "item") else str(o)) + "\n")


_MODELS: dict = {}


def build(script_path: str, out: str, refs: str, redo: list[str]) -> int:
    out_p = Path(out); (out_p / "chunks").mkdir(parents=True, exist_ok=True)
    script = json.loads(Path(script_path).read_text())
    missing = textprep.check_answers([b["text"] for b in script["blocks"]], script.get("answers", []))
    if missing:
        log(out_p, {"stage": "script", "error": "answers not in spoken text", "missing": missing})
        print("SCRIPT CHECK FAILED, answers missing from spoken text:", missing); return 2
    chunks = make_chunks(script)
    if "chk" not in _MODELS:  # models load once per process, reused for every script
        _MODELS["chk"] = Checker()
    chk = _MODELS["chk"]

    def prov(*args):  # TTS model loads only if some chunk really needs generating (re-assembly needs none)
        if "prov" not in _MODELS:
            _MODELS["prov"] = {"chatterbox": Chatterbox, "elevenlabs": ElevenLabs}[CFG["provider"]]()
        return _MODELS["prov"](*args)
    budget, spent = CFG["budget"], 0
    rate = CFG["providers"][CFG["provider"]]["cost_per_char_usd"]
    sr = {"chatterbox": 24000, "elevenlabs": 44100}[CFG["provider"]]
    for c in chunks:
        voice = CFG["voices"][c.speaker]
        ref = str(Path(refs) / voice["reference"].removeprefix("PRIVATE:"))
        key = hashlib.sha1(json.dumps([c.spoken, voice, CFG["provider"]], sort_keys=True).encode()).hexdigest()[:10]
        wav = out_p / "chunks" / f"{c.id}_{key}.wav"
        meta = wav.with_suffix(".json")
        if wav.exists() and meta.exists() and c.id not in redo:
            c.result = rescore(c.text, json.loads(meta.read_text())); c.result["file"] = str(wav); continue
        best = None
        for seed in voice["seeds"][: budget["max_attempts_per_chunk"]]:
            spent += len(c.spoken)
            if spent > budget["max_api_chars_per_run"]:
                log(out_p, {"stage": "budget", "error": "char budget exceeded", "spent": spent})
                raise BudgetExceeded(f"budget {budget['max_api_chars_per_run']} chars exceeded")
            x = trim(prov(c, voice, ref, seed), sr)
            hyp = chk.transcribe(x, sr)
            sc, info = chunk_score(c.text, hyp, x, sr, chk.similarity(x, sr, ref))
            info.update(seed=seed, attempt=voice["seeds"].index(seed) + 1)
            log(out_p, {"stage": "chunk", "id": c.id, **{k: v for k, v in info.items() if k != "edits"}})
            if best is None or sc < best[0]:
                best = (sc, x, info)
            if info["ok"]:  # first take that passes every hard check is kept (saves ~2x time)
                break
        _, x, info = best
        sf.write(wav, x, sr, subtype="FLOAT")
        meta.write_text(json.dumps(info, ensure_ascii=False))
        c.result = {**info, "file": str(wav)}
    # assembly
    rng = np.random.default_rng(int(hashlib.sha1(script["title"].encode()).hexdigest(), 16) % 2**32)
    tone_amp = 10 ** (CFG["room_tone_dbfs"] / 20)
    def tone(n):  # low-level room tone instead of digital zero between phrases
        t = rng.standard_normal(n).astype("float32")
        t = np.convolve(t, np.ones(8) / 8, "same")
        return t / (np.std(t) + 1e-9) * tone_amp
    parts, timeline, pos = [], [], 0
    for c in chunks:
        x, _ = sf.read(c.result["file"], dtype="float32")
        x = fade(x, sr, CFG["edge_fade_ms"])
        x = x + tone(len(x))
        parts.append(x); timeline.append({"id": c.id, "speaker": c.speaker, "start": round(pos / sr, 2), "text": c.text}); pos += len(x)
        if c.pause_after != "end":
            lo, hi = CFG["pauses_ms"][c.pause_after]
            n = int(sr * rng.uniform(lo, hi) / 1000)
            parts.append(tone(n)); pos += n
    raw = out_p / "raw.wav"
    sf.write(raw, np.concatenate(parts), sr, subtype="FLOAT")
    # mastering: two-pass linear loudnorm (gain only when possible, true-peak safe)
    m = CFG["master"]
    ln = f"loudnorm=I={m['integrated_lufs']}:TP={m['true_peak_dbtp']}:LRA={m['lra_max']}"
    j = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(raw), "-af", ln + ":print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    st = json.loads(j[j.rfind("{"): j.rfind("}") + 1])
    ln2 = (f"{ln}:linear=true:measured_I={st['input_i']}:measured_TP={st['input_tp']}:measured_LRA={st['input_lra']}"
           f":measured_thresh={st['input_thresh']}:offset={st['target_offset']}")
    master = out_p / "master.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-af", ln2, "-ar", str(sr), "-c:a", "pcm_s16le", str(master)], check=True)
    deliv = out_p / "delivery.mp3"
    e = CFG["export"]["delivery"]
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(master), "-c:a", e["codec"], "-b:a", e["bitrate"], str(deliv)], check=True)
    # final QC on the actual delivery file
    nwords = sum(len(textprep.words(c.text)) for c in chunks)
    r_master = qc.file_checks(str(master), nwords)
    r_deliv = qc.file_checks(str(deliv), nwords, delivery=True)
    a, dsr = sf.read(deliv, dtype="float32")
    hyp = chk.transcribe(a, dsr)
    ref_words = textprep.words(" ".join(c.text for c in chunks))
    gw, gops = qc.wer(asr_words(" ".join(c.text for c in chunks)), asr_words(hyp))
    gw2, gops2 = qc.wer(textprep.words(" ".join(c.spoken for c in chunks)), textprep.words(hyp))
    if gw2 < gw: gw, gops = gw2, gops2
    nums = [w for c in chunks for w in textprep.words(c.spoken) if w in NUMBER_WORDS]
    hyp_n = textprep.words(textprep.normalize(hyp))
    num_ok = all(hyp_n.count(w) >= nums.count(w) for w in set(nums))
    chunk_bad = [c.id for c in chunks if not c.result.get("ok")]
    report = {"title": script["title"], "config_version": CFG["config_version"], "provider": CFG["provider"],
              "chunks": [{"id": c.id, "speaker": c.speaker, **{k: v for k, v in c.result.items() if k != "file"}} for c in chunks],
              "chunks_failed": chunk_bad, "global_wer": round(gw, 3), "global_edits": gops[:20], "numbers_ok": num_ok,
              "repeats": qc.repeated_ngrams(textprep.words(hyp)),
              "master": r_master, "delivery": r_deliv, "timeline": timeline}
    report["pass"] = bool(r_master["pass"] and r_deliv["pass"] and not chunk_bad and gw <= CFG["qc"]["max_wer"] and num_ok)
    (out_p / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
    log(out_p, {"stage": "final", "pass": report["pass"], "global_wer": report["global_wer"], "chunks_failed": chunk_bad})
    print(json.dumps({k: report[k] for k in ("pass", "global_wer", "chunks_failed", "numbers_ok")}))
    for c in r_deliv["checks"]:
        print(("PASS" if c["pass"] else "FAIL"), c["check"], c["value"])
    return 0 if report["pass"] else 1


NUMBER_WORDS = set("zero oh one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
                   "seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand".split())


def publish(out: str, approved_by: str, dest: str) -> int:
    """Copy the delivery file only if QC passed and a person approved it after listening. Old file is backed up."""
    out_p = Path(out)
    rep = json.loads((out_p / "report.json").read_text())
    if not rep["pass"]:
        print("REFUSED: QC report did not pass"); return 1
    if not approved_by:
        print("REFUSED: needs --approved-by after a listening check"); return 1
    d = Path(dest)
    if d.exists():
        bak = d.with_name(f"{d.stem}.bak-{time.strftime('%Y%m%d%H%M%S')}{d.suffix}")
        shutil.copy2(d, bak)
    shutil.copy2(out_p / "delivery.mp3", d)
    log(out_p, {"stage": "publish", "dest": dest, "approved_by": approved_by})
    print("published", dest); return 0


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build"); b.add_argument("script", nargs="+"); b.add_argument("--out", required=True,
        help="output dir; with several scripts, a parent dir (one subdir per script)")
    b.add_argument("--refs", default=os.environ.get("BANDROOM_VOICE_REFS", "private_refs")); b.add_argument("--redo", nargs="*", default=[])
    p = sub.add_parser("publish"); p.add_argument("out"); p.add_argument("--approved-by", default=""); p.add_argument("--dest", required=True)
    a = ap.parse_args()
    if a.cmd == "publish":
        sys.exit(publish(a.out, a.approved_by, a.dest))
    if len(a.script) == 1:
        sys.exit(build(a.script[0], a.out, a.refs, a.redo))
    rc = 0
    for sp in a.script:  # one process, one model load, many scripts; skips scripts already built
        o = Path(a.out) / Path(sp).stem
        if (o / "report.json").exists():
            continue
        try:  # shared queue: several workers can take the same list, each part is built once
            Path(str(o) + ".lock").mkdir(parents=True)
        except FileExistsError:
            continue
        r = build(sp, str(o), a.refs, a.redo)
        print(Path(sp).stem, "exit", r, flush=True)
        rc = rc or r
    sys.exit(rc)
