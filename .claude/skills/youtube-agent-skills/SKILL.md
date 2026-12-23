---
name: "youtube-agent-skills"
description: >
  All 11 YouTube channel operation skills from Jakeschincariol/youtube-agent-skill
  adapted for @ZenkuroAnime Shorts (hook formulas, title+thumbnail pairing lint,
  EDL editing, retention reading, Shorts cutting, SEO, virality, comments, audit).
---

# YouTube Agent Skills Pack (`Jakeschincariol/youtube-agent-skill`)

- **Upstream Repo:** https://github.com/Jakeschincariol/youtube-agent-skill (MIT, 11 skills, zero API key required)

## Install
```bash
git clone https://github.com/Jakeschincariol/youtube-agent-skill.git /tmp/yt-agent-skill
cp -r /tmp/yt-agent-skill/skills/yt-* .claude/skills/
# Or as Claude Code plugin:
# /plugin marketplace add Jakeschincariol/youtube-agent-skill
# /plugin install youtube-agent
```

## All 11 Skills Mapped to @ZenkuroAnime
| Slash Skill | Purpose | ZenkuroAnime Guardrail |
| --- | --- | --- |
| `/yt-script` | 5 scored hooks off 21 formulas + spoken script with retention beats | Enforce 0.0–1.7s cold open + seamless syntax loop (zero greetings). |
| `/yt-package` | Title & thumbnail linted as one pairing (truncation, overlap, vagueness) | Title **<= 52 chars**, single trailing `#Shorts`, no inline hashtag spam. |
| `/yt-edit` | Transcript -> Edit Decision List (dead air, filler, retakes) | Align cuts to `librosa_beat_sync.py` + word boundaries. |
| `/yt-comment` | Triage comments into 4 groups, draft voice replies, pick pin | Pin one high-friction debate question per Short. |
| `/yt-plan` | Weekly cadence plan (anchor + cheap + 3 Shorts) | Respect 45% Black Clover / 35% JJK-OP-Bleach / 20% breakout mix. |
| `/yt-viral` | Niche winners ranked by multiple over each channel's own median | Structural inspiration only — never copy footage or titles verbatim. |
| `/yt-retention` | Reads retention export: hook leak, cliffs, slide, exact fix | Store bot data strictly in `analytics/bot-performance-memory.json`. |
| `/yt-shorts` | Finds self-contained Shorts inside long videos + rewrites first line | Output `1080x1920 @ 30fps`, `16–22s` target window. |
| `/yt-seo` | Description, worthwhile tags, and 3 target search queries | Put discovery tags in description/tags array, never stuff the title. |
| `/yt-chapters` | Validated YouTube chapters from transcript | For optional `long_16x9` breakdowns (min 3 chapters, starts `00:00`). |
| `/yt-audit` | Full channel audit ending in **ONE** highest-leverage fix | Block off-niche gaming or generic anime compilation drift. |

## Voice Profile
Maintain channel tone in `~/.claude/youtube/voice.md`: sharp, analytical, dramatic shonen hype; short punchy clauses; zero clickbait greetings.
