---
name: "lemo-opuscar"
description: >
  Code-driven film style library (lemomo-ai/lemo-opuscar) offering 99 film styles
  across 15 categories with zero video-model dependency. Adapted for @ZenkuroAnime
  1080x1920 @ 30fps vertical Shorts and lore breakdowns.
---

# Lemo Opuscar Skill (`lemomo-ai/lemo-opuscar`)

- **Upstream Repo:** https://github.com/lemomo-ai/lemo-opuscar
- **Catalog:** 99 film styles across 15 visual categories (77 2D, 4 2.5D, 17 3D) rendered entirely in code.
- **Custom Styles:** Keep channel-specific styles in `~/lemo-my-styles/<slug>/` so upstream updates never overwrite them.

## Install
```bash
# Claude Code plugin marketplace
claude plugin marketplace add lemomo-ai/lemo-opuscar
claude plugin install lemo-opuscar@lemolab

# Or standalone clone
git clone https://github.com/lemomo-ai/lemo-opuscar.git ~/lemo-opuscar
```

## Recommended ZenkuroAnime Format Mappings
| Short Format | Suggested Lemo Style Family | Adaptation Rule |
| --- | --- | --- |
| `ranking` | `dataviz` / ranked bar race | Reflow to `1080x1920`, safe zone `x: 72..930`, `y: 230..1460`. |
| `explainer_30s` | `visual-investigation` / `blueprint` | Hard cuts on `0.5s` / kick-band grid, white flashes, no slow dissolves. |
| `character_spotlight` | `dark-keynote` / `ink-wash` / `ukiyo-e` | High-contrast obsidian `#080A12` + crimson `#FF2D38` accents. |
| `what_if` | `halftone-dossier` / `woodcut` | Use comic panel framing inside safe zone with `0.0-1.7s` hook slam. |
| `mini_story` | `watercolor` / `shadow-puppetry` | Lock narration via Gemini TTS -> `kokoro-onnx` INT8 fallback. |

## Render Rules
- Upstream defaults often target `1920x1080`; override canvas to `1080x1920 @ 30fps` for Shorts.
- Keep kinetic captions max 28 chars/line inside the YouTube Shorts safe zone.
- Never copy third-party anime episodes or overlays; draw all scenes procedurally in code.
