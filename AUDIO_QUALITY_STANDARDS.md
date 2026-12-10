# BANDROOM — Audio Quality Standards (IELTS Listening)

These rules apply to every Listening recording and to any change in `audio_pipeline/`.
A recording that fails a **hard** check (H) is never published.

## 1. Pipeline (fixed order)

```
text prep → script check → generation → per-chunk QC → assembly → mastering → file QC → human listening → publish
```

The code is in `audio_pipeline/`. All settings are in `audio_pipeline/config/voices.json` (versioned by `config_version` and by each voice's `version`).

## 2. Delivered file

| Parameter | Requirement |
|---|---|
| Integrated loudness | −19 LUFS ± 2 LU (H) |
| True peak | ≤ −1.0 dBTP, measured on the **decoded delivery file** (H) |
| Loudness range | ≤ 11 LU (H) |
| Full-scale samples | 0 (H) |
| Channels | mono (H) |
| Silence | no gap > 2.5 s inside the recording (H) |
| Speech rate | 115–185 wpm including pauses (H) |
| Integrity | ffmpeg decodes without errors (H) |
| Archive | PCM WAV at the model's **native** rate (Chatterbox 24 kHz). Never upsample. |
| Delivery | one encode only: MP3 160 kbps from the archive WAV (160 kbps is the MPEG-2 maximum at 24 kHz). For a 44.1/48 kHz provider, use MP3 192 kbps or higher, or AAC. |

## 3. Speech

- Chunk-level ASR word error rate ≤ 8 % against the script (H). ASR can be wrong, so failures go to the person to review; never "fix" them with effects.
- Back-to-back repeated n-grams are not allowed (H).
- Numbers in the spoken text must appear in the recognition (H).
- Speaker similarity to the assigned voice reference must be ≥ 0.70 (resemblyzer) (H).
- The raw chunk speech rate must be 1.6–3.9 words/s. This catches truncated or runaway generations.

## 4. Generation rules

- Split text only at sentence boundaries. Group sentences into chunks of ≤ 230 characters so the prosody continues across a sentence.
- Use the same voice settings for every chunk of a speaker. Never shift pitch to fake a second speaker.
- Allow at most 3 attempts per chunk and a character budget per run (`budget`). If the budget is exceeded, stop and log.
- Do not add EQ, denoise, compression or time-stretch to hide bad generation. Mastering is two-pass `loudnorm` in linear (gain) mode only.
- Pauses depend on context (`pauses_ms`), using ranges, not one fixed value:

  | Context | Pause |
  |---|---|
  | Between sentences | 320–620 ms |
  | After ? or ! | 420–700 ms |
  | Between paragraphs | 700–1100 ms |
  | Between turns | 250–600 ms |

- Commas are left to the model. Each chunk's own leading and trailing silence is trimmed, so pauses are never doubled.
- Pauses are filled with −70 dBFS room tone, not digital zero. Chunk edges get an 8 ms sine fade. There is no crossfade over words.
- Do not add breath sound effects.

## 5. Text preparation (`textprep.py`)

The text-preparation step handles:
- money, times, dates, years, ordinals, decimals, percentages and thousands;
- phone numbers digit by digit, with "oh" for 0;
- postcodes;
- spelled words (R-E-E-D);
- acronyms spelled out, except word-acronyms (NASA);
- the titles Dr./Mr./St.

It strips SSML, markdown, [directions] and speaker labels.

`check_answers` must report that every answer key is still in the spoken text. Otherwise the build stops.

## 6. Voices

- A cloned real voice requires that person's explicit consent. Reference audio and clone outputs are private: never commit them and never publish them in public pages. References are passed with `--refs` / `BANDROOM_VOICE_REFS`.
- The reference is chosen by `select_ref.py`: the cleanest 15 s window, with no processing besides trim, resample and gain. If the source SNR is below 25 dB or the language does not match, report it and propose a licensed voice. Do not over-process.
- Do not swap a voice without the owner's (site owner's) approval.

## 7. Publish

`pipeline publish` refuses if `report.json` did not pass or if there is no `--approved-by` (a person listened). The old file is backed up first.

On the site, use versioned file names (`academic-01-2.v2.mp3`) so browsers cannot play a stale cached copy. The player is a plain `<audio>` with no `playbackRate` and no Web Audio filters.

## 8. Tests

```
python -m pytest audio_pipeline/tests -q
```

This must pass before any change to `audio_pipeline/` is merged.

`tests/regression_report.json` is the approved baseline build report.

## 9. Cloned family voices (added 2026-12-11)

- **Reference window.** `select_ref.py` must pick a window that is representative of the speaker, not just clean. The window's pitch median must stay within ~3 semitones of the speaker's whole recording, and its pitch movement must stay close to the whole recording's. A flat window makes the clone monotone. This was confirmed on the father's voice: the old window had 2.1 st pitch movement against 5.9 st overall, and a median of 115 Hz against ~90 Hz.
- **Model conditioning.** Chatterbox conditions on the first 6 s of the reference for prosody and the first 10 s for timbre. References are therefore ~10–12 s long.
- **Variants.** Variants start from the vendor defaults (exaggeration 0.5, cfg_weight 0.5, temperature 0.8) and change **one** parameter each. Never test a full grid.
- **Approval.**
  - A person approves with `voicecfg approve VARIANT --as VOICE --audio FILE --by NAME`.
  - Before the change, the config is saved to `config/history/`.
  - The baseline numbers are saved to `config/baselines/VOICE.json`.
  - The approved audio is kept privately.
- **Comparison.** Every later build of that voice is compared with `voicecfg compare`:
  - pitch median within ±2 st;
  - pitch movement within ±1.5 st;
  - speech rate within ±15 %;
  - speaker similarity to the approved take of at least 0.80.
- **Rollback:** `voicecfg rollback`.
- **Frozen settings.** `mama_f` settings are frozen, and a test enforces this.
- **What measurements can and cannot show.**
  - Pitch statistics, ASR and loudness are proxies. They are **not** proof of natural, human-sounding speech.
  - Naturalness is decided by the site owner and the voice owner after listening.
- **Labelling.** Public pages that play a cloned or synthetic voice must label it, for example: «Озвучка синтезирована (ИИ) на основе голоса, использованного с согласия владельца». Consent recordings stay private.
