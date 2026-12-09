---
name: zenkuro-shorts-controller
description: Autonomous Gemini-powered OpenClaw controller that routes anime Shorts across the YouTube channel fleet, enforces 34-42w complete-sentence loop payoff, adds franchise/character SEO title tags, renders full-bleed 9:16 Peak OP Sakuga films, and auto-uploads.
metadata:
  openclaw:
    requires:
      bins: ["node", "ffmpeg", "ffprobe"]
      env: ["GEMINI_API_KEY", "YT_CLIENT_ID", "YT_CLIENT_SECRET", "YT_REFRESH_TOKEN"]
---

# Zenkuro Shorts Controller Skill (OpenClaw + Gemini)

Use this skill whenever the creator asks OpenClaw to plan, route, render, optimize retention/title SEO, or upload a YouTube Short across the managed channel fleet.

## Execution Commands
- **Run Autonomous Multi-Channel Cycle**: `node bot/generate-and-upload.mjs`
- **Run Targeted Anime Topic**: `TOPIC_OVERRIDE="Black Clover Asta Devil Union" node bot/generate-and-upload.mjs`
- **Inspect Autonomous Decisions Log**: `cat analytics/brain-decisions.json`
- **Inspect Upload & Audit History**: `cat analytics/uploads.json`

## Managed Channel Fleet Secrets
- **@ZenkuroAnime** (Zenkuro Main — Shonen & Peak OP) -> GitHub Secret `YT_REFRESH_TOKEN` | Cap: 2/day | Active: yes
- **@ZenkuroPhonkAMV** (Zenkuro AMV — Phonk & Sakuga Edits) -> GitHub Secret `YT_REFRESH_TOKEN_AMV` | Cap: 2/day | Active: yes
- **@ZenkuroLoreVault** (Zenkuro Lore — Deep Villain & Theory Breakdowns) -> GitHub Secret `YT_REFRESH_TOKEN_LORE` | Cap: 2/day | Active: no
