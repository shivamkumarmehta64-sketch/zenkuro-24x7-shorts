---
name: ffmpeg
description: Render, probe, cut, concat, grade, normalize, and verify Zenkuro Shorts and motion overlays with FFmpeg.
---

# FFmpeg

Source: https://github.com/FFmpeg/FFmpeg

Use FFmpeg as the deterministic final encoder and QA tool.

Required checks:

- `ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,duration -of json <file>`
- Target Shorts: 1080x1920, 30fps.
- Maximum black duration: 0.5 seconds.
- Voiceover and valid audio stream required.
- Loudness and true peak must be measured before upload.
- Subtitles and overlays are applied after every visual transform.
- Pad cut boundaries and use 30ms audio fades at segment boundaries.

