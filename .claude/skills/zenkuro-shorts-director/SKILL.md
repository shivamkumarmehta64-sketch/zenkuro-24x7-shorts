---
name: "zenkuro-shorts-director"
description: >
  Automated Anime YouTube Shorts production skill for @ZenkuroAnime synthesizing
  reanimate spring physics, remotion-dev/skills deterministic timing, remotion-shorts-skill
  UI safe-zone & procedural SFX, and claude-shorts 5-dimension viral rubric.
---

# Zenkuro Shorts Director Skill (@ZenkuroAnime)

## 1. Channel Identity & 80/20 Franchise Allocation
- **Channel:** @ZenkuroAnime (Anime Lore & Hidden Details, Power Scaling Breakdowns, High-Contrast Edits & Shorts)
- **45% Core Anchor:** Black Clover (Asta, Yami Sukehiro, Mereoleona, Lucifero, Yuno, Julius Novachrono)
- **35% High-Velocity Pillars:** Jujutsu Kaisen (Toji, Mahoraga, Gojo), One Piece (Luffy, Whitebeard, Zoro), Bleach (Aizen Mindset)
- **20% Breakout Seasonal:** Solo Leveling, The Apothecary Diaries (Maomao), Demon Slayer, The Eminence in Shadow
- **Hard Block:** Never publish off-niche gaming clips or generic compilation spam.

## 2. Learned Claude Video Skill Rules
1. **Reanimate Motion Cadence (`bot/skills-engine.mjs`):**
   - Open at `0.0s–1.7s` with an `overshoot_punch` pattern interrupt (zero greetings, zero fade-ins).
   - Trigger a visual state reset (whip-pan snap, impact-frame flash, or scale punch-in 1.00 -> 1.13) every **2.2s–3.8s**.
2. **Remotion Deterministic Framing:**
   - Render strictly at `1080x1920 @ 30fps`. Emit `output/remotion-reanimate-spec.json` before FFmpeg synthesis.
3. **YouTube Shorts Safe-Zone & Procedural SFX:**
   - Keep kinetic captions inside `x: 72..930`, `y: 230..1460`, max 28 chars/line so text never collides with the right-side action rail or bottom title bar.
   - Layer procedural FFmpeg SFX (`hook_slam`, `whoosh_cut`, `sub_bass_drop`) on visual reset beats.
4. **Always-On Narration over Ducked Music:**
   - Voice chain: **Gemini TTS -> kokoro-onnx INT8** (zero Edge-TTS, zero PyTorch). If both fail, skip upload and alert Telegram.
5. **5-Dimension Viral Rubric & Clean Titles:**
   - Require composite score `>= 80` across Hook Tension, Narrative Arc, Visual Payoff, Loopability, and Debate/Share Trigger.
   - Front-loaded titles **<= 52 chars** with a single trailing `#Shorts` (zero inline hashtag spam).

## 3. Verification Commands
```bash
npm test
npm run channel:study -- --dry-run
npm run dry-run
```
