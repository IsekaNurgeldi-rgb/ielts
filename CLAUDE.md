# BANDROOM — rules for Claude

## Voice / Listening audio (mandatory)

- Any change to voice generation, Listening audio, `audio_pipeline/`, or the Listening player MUST follow `AUDIO_QUALITY_STANDARDS.md`.
- After such a change, run `python -m pytest audio_pipeline/tests -q`. It must pass.
- Never publish a recording whose `report.json` has `"pass": false`. Never publish without a human listening approval (`pipeline publish --approved-by`).
- Do not mass-regenerate recordings before the owner approves a test sample.
- Cloned voices: only with the voice owner's consent. Never commit or publicly publish references or clone outputs.
