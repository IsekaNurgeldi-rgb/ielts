"""Text preparation for TTS (IELTS Listening).

Turns a script line into text a TTS model reads correctly, without changing
meaning or answers. Every rule is deterministic and unit-tested.
"""
from __future__ import annotations

import re
from num2words import num2words

MONTHS = "January February March April May June July August September October November December".split()
_MONTH_RE = "|".join(MONTHS)
# Abbreviations read as whole words, never spelled out.
WORD_ABBR = {"NASA", "UNESCO", "NATO", "IELTS", "AIDS", "OPEC"}
TITLES = {"Dr.": "Doctor", "Mr.": "Mister", "Mrs.": "Missus", "Ms.": "Miz", "St.": "Street", "Prof.": "Professor"}
CURRENCY = {"£": ("pound", "pounds", "penny", "pence"), "$": ("dollar", "dollars", "cent", "cents"),
            "€": ("euro", "euros", "cent", "cents")}

# Only real speaker labels: single letters or role words. "Deadline: ..." stays text.
SPEAKER_RE = re.compile(r"^\s*(?:[A-Z]|Speaker \d|Tutor|Student|Man|Woman|Lecturer|Professor|Presenter|Narrator|"
                        r"Interviewer|Receptionist|Guide|Host|Announcer|Examiner)\s*:\s+")


def strip_markup(s: str) -> str:
    s = re.sub(r"<[^>]+>", " ", s)             # SSML / html tags like <break time="2s"/>
    s = re.sub(r"\[[^\]]*\]", " ", s)          # [stage directions]
    s = re.sub(r"[*_`#>]+", "", s)              # markdown
    s = SPEAKER_RE.sub("", s)                   # "A: ", "Tutor: "
    return re.sub(r"\s+", " ", s).strip()


def speaker_of(line: str) -> str | None:
    m = SPEAKER_RE.match(line)
    return m.group(0).split(":")[0].strip() if m else None


def _digits(d: str) -> str:
    words = ["oh" if c == "0" else num2words(int(c)) for c in d]
    return " ".join(words)


def _phone(m: re.Match) -> str:
    groups = re.split(r"[\s-]+", m.group(0).strip())
    return ", ".join(_digits(g) for g in groups)


def _money(m: re.Match) -> str:
    sym, whole, frac = m.group(1), m.group(2).replace(",", ""), m.group(3)
    one, many, sub1, subn = CURRENCY[sym]
    n = int(whole)
    out = f"{num2words(n)} {one if n == 1 else many}"
    if frac and int(frac):
        f = int(frac.ljust(2, "0"))
        out += f" {num2words(f)}" if sym == "£" else f" and {num2words(f)} {sub1 if f == 1 else subn}"
    return out


def _time(m: re.Match) -> str:
    h, mi, ap = int(m.group(1)), int(m.group(2)), (m.group(3) or "").lower().replace(".", "")
    hw = num2words(h)
    mw = "o'clock" if mi == 0 and not ap else ("" if mi == 0 else (f"oh {num2words(mi)}" if mi < 10 else num2words(mi)))
    s = f"{hw} {mw}".strip()
    return s + (" " + " ".join(ap.upper()) if ap else "")


def _date(m: re.Match) -> str:
    if m.group("d1"):
        return f"the {num2words(int(m.group('d1')), to='ordinal')} of {m.group('m1')}"
    return f"{m.group('m2')} the {num2words(int(m.group('d2')), to='ordinal')}"


def _year(n: int) -> str:
    if 2000 <= n <= 2009:
        return num2words(n)
    return num2words(n, to="year")


def _spell(m: re.Match) -> str:
    w = m.group(0)
    if w in WORD_ABBR:
        return w
    return " ".join(w)


def normalize(s: str) -> str:
    s = strip_markup(s)
    for k, v in TITLES.items():
        s = s.replace(k, v)
    # Spelled-out sequences written with hyphens: R-E-E-D -> R, E, E, D
    s = re.sub(r"\b(?:[A-Z]-){2,}[A-Z]\b", lambda m: ", ".join(m.group(0).split("-")), s)
    # Phone numbers: 0-prefixed digit groups (UK style), at least 7 digits total.
    s = re.sub(r"\b0\d{2,4}(?:[\s-]\d{3,4}){1,3}\b", _phone, s)
    s = re.sub(r"([£$€])(\d[\d,]*)(?:\.(\d{1,2}))?", _money, s)
    s = re.sub(r"\b(\d{1,2}):(\d{2})\s*(a\.?m\.?|p\.?m\.?)?", _time, s, flags=re.I)
    s = re.sub(rf"\b(?P<d1>\d{{1,2}})(?:st|nd|rd|th)?\s+(?P<m1>{_MONTH_RE})\b|\b(?P<m2>{_MONTH_RE})\s+(?P<d2>\d{{1,2}})(?:st|nd|rd|th)?\b", _date, s)
    s = re.sub(r"\b(1[5-9]\d\d|20\d\d)\b", lambda m: _year(int(m.group(0))), s)
    s = re.sub(r"\b(\d+)(st|nd|rd|th)\b", lambda m: num2words(int(m.group(1)), to="ordinal"), s)
    s = re.sub(r"\b(\d+)\.(\d+)\b", lambda m: f"{num2words(int(m.group(1)))} point {_digits(m.group(2)).replace('oh', 'zero')}", s)
    s = re.sub(r"\b(\d+)%", lambda m: f"{num2words(int(m.group(1)))} percent", s)
    s = re.sub(r"\b\d{1,3}(?:,\d{3})+\b", lambda m: num2words(int(m.group(0).replace(",", ""))), s)
    # Postcode-like tokens with digits+letters (e.g. CB2 1TN) are spelled out.
    s = re.sub(r"\b[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}\b", lambda m: " ".join(c if not c.isdigit() else num2words(int(c)) for c in m.group(0).replace(" ", "")), s)
    s = re.sub(r"\b\d+\b", lambda m: num2words(int(m.group(0))), s)
    s = re.sub(r"\b[A-Z]{2,5}\b", _spell, s)
    s = s.replace("&", " and ")
    return re.sub(r"\s+", " ", s).strip()


def sentences(text: str) -> list[str]:
    return [p for p in re.split(r"(?<=[.!?])\s+(?=[A-Z\"'])", text.strip()) if p]


def words(s: str) -> list[str]:
    return re.sub(r"[^a-z0-9' ]", " ", s.lower().replace("-", " ")).split()


def check_answers(transcript_lines: list[str], answers: list[str]) -> list[str]:
    """Answers that no longer occur in the normalized spoken text (must be empty)."""
    spoken = " " + " ".join(" ".join(words(normalize(l))) for l in transcript_lines) + " "
    raw = " " + " ".join(" ".join(words(strip_markup(l))) for l in transcript_lines) + " "
    missing = []
    for a in answers:
        aw = " " + " ".join(words(a)) + " "
        nw = " " + " ".join(words(normalize(a))) + " "
        letters = " " + " ".join(words(", ".join(a.upper()))) + " "  # spelled answers
        alts = []
        t = re.fullmatch(r"\s*(\d{1,2})\s*(a\.?m\.?|p\.?m\.?)\s*", a, re.I)
        if t:  # "7 pm" may be said as "seven in the evening" / "seven o'clock in the morning"
            n = num2words(int(t.group(1)))
            parts = ["morning"] if t.group(2).lower().startswith("a") else ["afternoon", "evening", "night"]
            alts = [f" {n} {mid}{p} " for p in parts for mid in ("in the ", "o'clock in the ", "at ")]
            alts += [f" at {n} ", f" until {n} ", f" by {n} "]  # "closes at five" (clock time from context)
        if aw not in raw and nw not in spoken and letters not in spoken and not any(x in spoken for x in alts):
            missing.append(a)
    return missing
