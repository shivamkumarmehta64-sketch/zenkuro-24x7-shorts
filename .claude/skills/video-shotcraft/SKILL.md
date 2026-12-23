---
name: "video-shotcraft"
description: >
  Agency-level Remotion 2.5D motion graphics skill (Vincentwei1021/video-shotcraft)
  with 124 named shot recipe cards and ~150 motion previews for beat-synced Shorts
  and anime breakdown packaging.
---

# Video ShotCraft Skill (`Vincentwei1021/video-shotcraft`)

- **Upstream Repo:** https://github.com/Vincentwei1021/video-shotcraft (Apache-2.0)
- **Catalog:** 124 shot recipe cards / ~150 motion previews drawn strictly by code in Remotion (not a video diffusion model).

## Install
```bash
npx skills add Vincentwei1021/video-shotcraft
# Or clone directly
git clone https://github.com/Vincentwei1021/video-shotcraft.git ~/video-shotcraft
```

## Best Shot Recipes for @ZenkuroAnime
- `card-stack` — Power ranking reveal cards (#3 → #2 → #1)
- `deck-deal-flyin` — Rapid anime feat comparison cards
- `spotlight-sweep` — "Hidden detail you missed" zoom-in proof reveal
- `text-as-mask` — Opening `0.0-1.7s` hook title punch-through

## Important Guardrails
- Always read a shot's recipe card before composing (check required headline length and image framing).
- Override output composition to `1080x1920 @ 30fps` for YouTube Shorts (upstream default is `1920x1080`).
- Feed `Output/beats.json` from `studio/librosa_beat_sync.py` so every card snap aligns to the kick beat.
- Audio assets bundled upstream carry their own licenses — keep `@ZenkuroAnime` using licensed `music/` tracks with `.licence.json` files or procedural WAV SFX.
