# Audio & SFX Library (`library/`)

Stores reusable original **music** (ACE-Step 1.5) and **SFX** (procedural FFmpeg/Python synthesis) assets.

## Reuse-First Policy

Before generating any new music track or SFX cue, `pipeline/library_manager.py` checks `library/manifest.json` by:

1. Exact `reuse_tag` match (when provided)
2. Normalized `kind` (`music` | `sfx`) + `prompt` similarity + compatible duration range

Every newly generated asset is appended to `library/manifest.json` with:

- `id`
- `kind` (`music` or `sfx`)
- `file` (relative to `library/`)
- `prompt`
- `seed`
- `model`
- `license`
- `duration_sec`
- `bpm` (for music)
- `reuse_tag`
- `sha256`
- `date` (ISO-8601 UTC)

Only assets with verified commercial-use licenses (`MIT`, `Apache-2.0`, `BSD-3-Clause`, `CC0-1.0`, or original procedural synthesis) are allowed in the manifest.
