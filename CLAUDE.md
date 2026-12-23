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

## Extended Studio Stack & Colab GPU Worker

- **Google Colab GPU:** `colab/zenkuro_studio_gpu.ipynb` (T4/L4/A100) for heavy Manim, Librosa, Blender headless, and Agnes fight clip rendering.
- **Lemo Opuscar:** `lemomo-ai/lemo-opuscar` (99 code-driven film styles; reflow to `1080x1920 @ 30fps`).
- **Pixel FX:** `patch-gg/pixelfx` (244 MIT JS pixel-art VFX; always scale with nearest-neighbor).
- **Manim:** `studio/manim_power_scale.py` (`1080x1920 @ 30fps` vertical power-scaling explainers).
- **Librosa Beat Sync:** `studio/librosa_beat_sync.py` (kick-band `30-180 Hz` filter -> `Output/beats.json`).
- **Video ShotCraft:** `Vincentwei1021/video-shotcraft` (124 Remotion shot recipes; override to `1080x1920`).
- **React Three Rapier:** `studio/react_three_rapier_scene.tsx` (WASM 3D rigid-body physics debris/shatter).
- **Blender MCP:** `ahujasid/mcp-for-blender` (`studio/mcp.blender.example.json`); **mandatory** `127.0.0.1` localhost-only + `SAFE_MODE=true`. Prefer headless `studio/blender_scene_template.py` on Colab.
- **Agnes Video Generator:** `lcy362/agnes-video-generator` (`studio/agnes_fight_client.py`) for anime fight scenes (first+last frame mode). Always generate `3:4`/`16:9` and crop to `1080x1920` via FFmpeg to avoid the upstream 2.5-series `9:16` rotation defect.
- **YouTube Agent Skills:** All 11 skills from `Jakeschincariol/youtube-agent-skill` mapped in `.claude/skills/youtube-agent-skills/SKILL.md` and `bot/studio-integrations.mjs`.
