---
name: "manim"
description: >
  3Blue1Brown-style programmatic explainer animations using Manim Community Edition
  for @ZenkuroAnime power-scaling graphs, lore timelines, and battle mechanics breakdowns.
---

# Manim Explainer Skill (`ManimCommunity/manim`)

- **Upstream:** https://github.com/ManimCommunity/manim
- **Starter Template:** `studio/manim_power_scale.py`

## Install (Local or Google Colab)
```bash
sudo apt-get install -y libcairo2-dev libpango1.0-dev ffmpeg
pip install manim
```

## Vertical 9:16 Shorts Render Command
```bash
manim -pqh studio/manim_power_scale.py PowerScaleScene \
  --resolution 1080,1920 --fps 30
```

## Design Rules for @ZenkuroAnime
- Set `config.frame_width = 9`, `config.frame_height = 16`, `config.pixel_width = 1080`, `config.pixel_height = 1920`, `config.frame_rate = 30`.
- Keep chart labels and titles inside safe zone (`y` between `230px` and `1460px`, avoiding right `150px` action rail).
- Sync `self.wait()` and transform beats to timestamps exported by `studio/librosa_beat_sync.py`.
- Palette: Obsidian background `#080A12`, Crimson highlight `#FF2D38`, Gold peak `#FFCC66`, Ink `#FFFFFF`.
