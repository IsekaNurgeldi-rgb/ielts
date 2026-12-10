# BANDROOM — rules for Claude

## Voice / Listening audio (mandatory)

- Any change to voice generation, Listening audio, `audio_pipeline/`, or the Listening player MUST follow `AUDIO_QUALITY_STANDARDS.md`.
- After such a change, run `python -m pytest audio_pipeline/tests -q`. It must pass.
- Never publish a recording whose `report.json` has `"pass": false`. Never publish without a human listening approval (`pipeline publish --approved-by`).
- Do not mass-regenerate recordings before the owner approves a test sample.
- Cloned voices: only with the voice owner's consent. Never commit or publicly publish references or clone outputs.
- Do not change `mama_f` voice settings unless the owner asks explicitly (enforced by a test).
- A voice change must be approved via `python -m audio_pipeline.voicecfg approve …`, and later builds are checked with `voicecfg compare`. Roll back with `voicecfg rollback`.
- Synthetic or cloned voices must be labelled as synthetic on the site.
