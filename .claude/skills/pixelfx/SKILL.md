---
name: "pixelfx"
description: >
  MIT JavaScript pixel-art VFX library (patch-gg/pixelfx) with 244 procedural 2D
  and pixel animations (hit sparks, slashes, explosions, arcane auras). Node 18+ only,
  zero external image-gen API required.
---

# Pixel FX Skill (`patch-gg/pixelfx`)

- **Upstream Repo:** https://github.com/patch-gg/pixelfx (MIT, Node 18+, zero build step)
- **Catalog:** 244 procedural code-driven pixel art effects and sprite animations.

## Install
```bash
git clone https://github.com/patch-gg/pixelfx.git ~/pixelfx
# Verify tool works (Node 18+)
node ~/pixelfx/tools/render.mjs --help
```

## ZenkuroAnime Usage
- **Impact Frames & Hit Sparks:** Trigger `impacts/hit-spark` or slash arcs on Librosa kick-band beat frames.
- **Magic / Power-Up Overlays:** Recolor `arcane/*` effects to match franchise palettes (Crimson `#FF2D38` for Black Clover/JJK, Gold `#FFCC66` for awakening peaks).
- **Sharp Scaling:** Always upscale pixel overlays with nearest-neighbor (`imageSmoothingEnabled = false` in Canvas or `-sws_flags neighbor` in FFmpeg) so edges stay crisp on `1080x1920`.
- **Rights Safety:** 100% procedural code-drawn VFX — safe for monetized Shorts with zero copyrighted sprites.

## FFmpeg Overlay Example
```bash
ffmpeg -i base_1080x1920.mp4 -i hit_spark_sheet.gif \
  -filter_complex "[1:v]scale=540:-1:flags=neighbor[fx];[0:v][fx]overlay=(W-w)/2:(H-h)/2:enable='between(t,1.68,2.10)'" \
  -c:a copy out.mp4
```
