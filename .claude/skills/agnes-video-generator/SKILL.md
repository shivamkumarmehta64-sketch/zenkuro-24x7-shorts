---
name: "agnes-video-generator"
description: >
  Free MIT open-source AI video generator (lcy362/agnes-video-generator) powered by
  agnes-video-2.5-flash for generating anime fight scene clips using first-and-last-frame
  interpolation, with zero subscription or local GPU required.
---

# Agnes Video Generator Skill (`lcy362/agnes-video-generator`)

- **Upstream Repo:** https://github.com/lcy362/agnes-video-generator (MIT; note: user may refer to this as "aegos" / "Agnes")
- **Helper Client:** `studio/agnes_fight_client.py`
- **Model:** `agnes-video-2.5-flash` (4–12s 720p clips; supports `t2v`, `i2v`, `ti2vid`, and **first-and-last-frame `keyframes`** interpolation)
- **Web Edition:** Hosted browser edition exists; self-hosted server listens on `http://127.0.0.1:8765` by default (`AGNES_API_KEY`).

## Install (Optional Local / Colab Service)
```bash
git clone https://github.com/lcy362/agnes-video-generator.git ~/agnes-video-generator
cd ~/agnes-video-generator && ./start.sh
# Or agent skill helper
git clone https://github.com/lcy362/agnes-video-generator-skills.git ~/agnes-video-generator-skills
```

## Critical Anime Fight Scene Workflow (First-and-Last-Frame Mode)
1. Generate or supply **two original/licensed keyframes**: `frame_start.png` (stance/wind-up) and `frame_end.png` (clash/impact follow-through).
2. Send a tight motion prompt describing camera whip-pan, speedlines, shockwave ring, and impact frame between them.
3. Chain 2–4 short clips (4–6s each) cut cleanly on kick beats from `Output/beats.json`, then finish with Pixel FX hit sparks and FFmpeg sound design.

## Known Upstream Bug Workaround (CRITICAL)
- `agnes-video-2.5-*` models have a **known 9:16 portrait rotation defect**.
- **Always generate at `3:4` or `16:9`**, then center-crop/scale to `1080x1920 @ 30fps` in FFmpeg:
  ```bash
  ffmpeg -i agnes_3x4.mp4 -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30" -c:v libx264 -pix_fmt yuv420p fight_9x16.mp4
  ```
- Busy free queues may return HTTP `503 video_queue_full` (nothing consumed); enable fast-retry/long-task mode rather than crashing the pipeline.
- Set `containsSyntheticMedia: true` on YouTube uploads using Agnes-generated clips.
