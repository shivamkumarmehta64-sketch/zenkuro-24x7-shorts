# Zenkuro Personal Video Editor Rules

## Workspace

- `Raw Footage/`: unverified source clips only.
- `References/`: style references and reference metadata. Never copy reference footage or overlays.
- `Output/`: storyboard, QA, and final render artifacts.

## Channel Identity

- Channel: `@ZenkuroAnime`
- Core output: anime lore, hidden details, power-scaling, peak-op edits, and Shorts.
- Franchise allocation: 45% Black Clover, 35% JJK/One Piece/Bleach, 20% seasonal breakout anime.
- Hard block: gaming, generic anime-girl compilations, and unrelated trending material.

## Storyboard-First Workflow

1. Study 3-5 winner references and 2-3 misses.
2. Extract structure only: hook, first motion, cut rhythm, reveal, SFX/music, title, loop bridge, and debate trigger.
3. Generate a scene plan before editing.
4. Use original or documented/licensed/generated source media.
5. Render, produce a QA report, and finish with 30% human review of music, graphics, and pacing.
6. Use HyperFrames for original HTML/CSS motion graphics, kinetic captions, and 1080x1920 overlays. Pin `hyperframes@0.10.40` in the CLI and keep the generated composition in `Output/hyperframes/`.
7. Use the project skills for transcription (`faster-whisper`), cutting (`video-use`, `herk-edit-kit`), motion (`hyperframes`), effects (`claude-video-effects`), sound (`earshot`), and final FFmpeg rendering.

## Render Contract

- Canvas: `1080x1920` at `30fps`.
- Target duration: 16-22 seconds for Shorts.
- Hook: 0.0-1.7 seconds.
- Visual reset: 2.2-3.8 seconds.
- Captions: safe-zone x `72..930`, y `230..1460`; maximum 28 characters per line.
- Voice: Gemini TTS first, kokoro-onnx INT8 fallback; never Edge-TTS.
- SFX: procedural `hook_slam`, `whoosh_cut`, and `sub_bass_drop` cues.
- If voice, rights, or quality gates fail, stop upload and emit a review artifact.

## Metadata

- Front-load the curiosity hook.
- Maximum 52 characters; include exactly one trailing `#Shorts`.
- Put discovery tags in the description/tags array instead of stuffing the title.

