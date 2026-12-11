"""Unit + regression tests for the voice pipeline. Run:  python -m pytest audio_pipeline/tests -q"""
import json
import subprocess
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

from audio_pipeline import pipeline, qc, textprep

N = textprep.normalize


@pytest.mark.parametrize("src,want", [
    ("It costs £4.50 per hour.", "It costs four pounds fifty per hour."),
    ("It costs $12.", "It costs twelve dollars."),
    ("We open at 9:30 a.m.", "We open at nine thirty A M"),
    ("Arrive by 10:00.", "Arrive by ten o'clock."),
    ("The talk is on 12 May.", "The talk is on the twelfth of May."),
    ("Deadline: March 3rd.", "Deadline: March the third."),
    ("Built in 1998.", "Built in nineteen ninety-eight."),
    ("Rates rose 2.5%.", "Rates rose two point five%."),
    ("Call 01632 960 123 today.", "Call oh one six three two, nine six oh, one two three today."),
    ("Meet Dr. Hale at the BBC.", "Meet Doctor Hale at the B B C."),
    ("NASA funded it.", "NASA funded it."),
    ("It's spelt R-E-E-D.", "It's spelt R, E, E, D."),
    ("Room 14 on the 3rd floor.", "Room fourteen on the third floor."),
    ("Postcode CB2 1TN.", "Postcode C B two one T N."),
    ("About 12,500 visitors.", "About twelve thousand, five hundred visitors."),
])
def test_normalize(src, want):
    assert N(src) == want


def test_strip_markup_and_speakers():
    assert N('A: Hello <break time="2.0s" /> **there** [laughs]') == "Hello there"
    assert textprep.speaker_of("Tutor: Right.") == "Tutor"


def test_answers_survive_normalization():
    lines = ["B: It's Reed, R-E-E-D.", "A: The fee is £4.50 and we close at 9:30."]
    assert textprep.check_answers(lines, ["reed", "4.50", "9:30"]) == []
    assert textprep.check_answers(lines, ["northgate"]) == ["northgate"]


def test_chunks_never_split_sentences_and_mark_turns():
    script = {"title": "t", "blocks": [
        {"speaker": "george_m", "text": "A: Good morning. " + "This is a long sentence about the library. " * 8 + "Can I help?"},
        {"speaker": "mama_f", "text": "B: Yes, please."}]}
    ch = pipeline.make_chunks(script)
    assert all(len(c.text) <= pipeline.CFG["chunking"]["max_chars"] or "." not in c.text[:-1] for c in ch)
    assert all(c.text.rstrip()[-1] in ".?!" for c in ch)
    assert ch[-2].pause_after == "turn_after_question" and ch[-1].pause_after == "end"
    assert ch[1].prev_text == ch[0].spoken


def test_wer_edits():
    w, ops = qc.wer("the archives are here".split(), "the archive are are here".split())
    assert w == 0.5 and any("archives" in o for o in ops)
    assert qc.repeated_ngrams("go to the to the shop".split(), 2) == ["to the"]


def test_fade_and_trim_no_click():
    sr = 24000
    x = np.concatenate([np.zeros(sr), np.sin(np.arange(sr) * 0.1).astype("float32") * .5, np.zeros(sr)])
    t = pipeline.trim(x, sr)
    assert 0.9 * sr < len(t) < 1.2 * sr
    f = pipeline.fade(t, sr, 8)
    assert abs(f[0]) < 1e-3 and abs(f[-1]) < 1e-3


def _tone(path, db, sr=24000, sec=6):
    t = np.arange(sr * sec) / sr
    sig = (np.sin(2 * np.pi * 220 * t) * (0.6 + 0.4 * np.sin(2 * np.pi * 3 * t))).astype("float32")
    sf.write(path, sig * 10 ** (db / 20), sr)


def test_qc_rejects_quiet_and_clipped(tmp_path):
    p = tmp_path / "quiet.wav"; _tone(p, -30)
    r = qc.file_checks(str(p))
    assert not r["pass"] and not next(c for c in r["checks"] if c["check"] == "integrated loudness")["pass"]
    c = tmp_path / "clip.wav"
    sf.write(c, np.clip(np.sin(np.arange(48000) * .05) * 2, -1, 1).astype("float32"), 24000)
    assert not qc.file_checks(str(c))["pass"]


def test_qc_accepts_mastered(tmp_path):
    p = tmp_path / "a.wav"; _tone(p, -30)
    o = tmp_path / "b.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(p), "-af", "loudnorm=I=-19:TP=-1.5:LRA=11", "-ar", "24000", str(o)], check=True)
    r = qc.file_checks(str(o))
    assert r["pass"], r["checks"]


def test_publish_gate(tmp_path):
    (tmp_path / "report.json").write_text(json.dumps({"pass": False}))
    assert pipeline.publish(str(tmp_path), "me", str(tmp_path / "x.mp3")) == 1
    (tmp_path / "report.json").write_text(json.dumps({"pass": True}))
    assert pipeline.publish(str(tmp_path), "", str(tmp_path / "x.mp3")) == 1


def test_config_is_sane():
    c = pipeline.CFG
    m = c["master"]
    assert -21 <= m["integrated_lufs"] <= -17 and m["true_peak_limit_dbtp"] <= -1
    for v in c["voices"].values():
        p = v["params"]
        assert not (p["exaggeration"] >= 1 and p["cfg_weight"] >= 1), "never max everything"
        assert not v["reference"].startswith("/"), "private refs are resolved via --refs, not absolute paths"
    for lo, hi in (v for v in c["pauses_ms"].values() if isinstance(v, list)):
        assert lo < hi


REGRESSION = Path(__file__).parent / "regression_report.json"


@pytest.mark.skipif(not REGRESSION.exists(), reason="no approved regression report yet")
def test_regression_baseline():
    """The approved reference build must keep passing all hard checks."""
    r = json.loads(REGRESSION.read_text())
    assert r["pass"] and r["global_wer"] <= pipeline.CFG["qc"]["max_wer"]


# ---- father voice / lifecycle (2026-12-11)
MAMA_FROZEN = {"exaggeration": 0.35, "cfg_weight": 0.3, "temperature": 0.8}


def test_mama_settings_frozen():
    v = pipeline.CFG["voices"]["mama_f"]
    assert v["params"] == MAMA_FROZEN and v["reference"] == "PRIVATE:ref_mama_best.wav"


def test_father_variants_change_one_parameter_from_vendor_defaults():
    vendor = {"exaggeration": 0.5, "cfg_weight": 0.5, "temperature": 0.8}
    vs = pipeline.CFG["voices"]
    assert vs["papa_m_C"]["params"] == vendor
    for k in ("papa_m_A", "papa_m_B"):
        diff = [p for p in vendor if vs[k]["params"][p] != vendor[p]]
        assert len(diff) == 1, (k, diff)
    for k in ("papa_m_A", "papa_m_B", "papa_m_C"):
        assert "consent" in vs[k] and len(vs[k]["seeds"]) <= pipeline.CFG["budget"]["max_attempts_per_chunk"]


def test_rollback_and_approve_guard(tmp_path, monkeypatch):
    from audio_pipeline import voicecfg
    cfg = tmp_path / "voices.json"; cfg.write_text(json.dumps(pipeline.CFG))
    monkeypatch.setattr(voicecfg, "CFG_P", cfg); monkeypatch.setattr(voicecfg, "HIST", tmp_path / "h")
    assert voicecfg.approve("papa_m_C", "mama_f", "x", "me", str(tmp_path), None) == 1  # mama frozen
    assert voicecfg.rollback() == 1  # nothing to roll back to
    voicecfg.snapshot()
    cfg.write_text("{}")
    assert voicecfg.rollback() == 0 and json.loads(cfg.read_text())["voices"]


def test_prosody_detects_monotone(tmp_path):
    from audio_pipeline import prosody
    sr = 16000; t = np.arange(sr * 3) / sr
    flat = 0.3 * np.sin(2 * np.pi * 110 * t)
    f = 110 * 2 ** (4 * np.sin(2 * np.pi * 0.7 * t) / 12)
    moving = 0.3 * np.sin(2 * np.pi * np.cumsum(f) / sr)
    sf.write(tmp_path / "f.wav", flat, sr); sf.write(tmp_path / "m.wav", moving, sr)
    assert prosody.measure(str(tmp_path / "f.wav"))["f0_st_std"] < 0.5 < prosody.measure(str(tmp_path / "m.wav"))["f0_st_std"]


def test_time_answer_said_in_words():
    assert textprep.check_answers(["A: The desk is staffed until seven in the evening."], ["7 pm"]) == []
    assert textprep.check_answers(["A: The desk is staffed until eight in the evening."], ["7 pm"]) == ["7 pm"]


def test_asr_digits_and_alright_are_not_errors():
    info = {"hyp": "Let's make it 10 days, which gets us 2 weekends. Alright.", "wpm_raw": 160, "clipped": 0, "repeats": [], "similarity": 0.84}
    r = pipeline.rescore("Let's make it ten days, which gets us two weekends. All right.", info)
    assert r["wer"] == 0 and r["ok"]
    assert not pipeline.rescore("Let's make it ten days.", {**info, "hyp": "Let's make it 11 days."})["ok"]
