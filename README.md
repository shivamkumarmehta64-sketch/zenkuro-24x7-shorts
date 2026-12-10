# @ZenkuroAnime — Cutline Channel-Safe Anime Shorts Bot (v13)

Automated YouTube Shorts rendering and publishing workflow built for channel longevity, security, and original creator value.

## Safety & Security Hardening (v13)
- **No Copyright Evasion**: Third-party clip scraping (`yt-dlp`), `IG_COOKIES_B64`, horizontal mirroring, speed manipulation, and watermark cropping have been completely removed.
- **Zero Unvetted Packages**: Uses the official Google Gemini REST API directly from Node 22. Unvetted packages (`openclaw`, `hermes-agent`) have been removed so your YouTube OAuth tokens are never exposed.
- **Sustainable Cadence + Hard Daily Cap**: Scheduled 4x/week (Mon, Wed, Fri, Sun) with a hard 24h cap enforced directly in code.
- **Safe Workflow Concurrency**: Uses a GitHub Actions `concurrency:` group and `git pull --rebase` before `git push`.
- **Clean Titles & Honest Audit Gate**: Word-boundary title truncation with a single `#Shorts` tag and an honest 0–100 quality/originality check.

## Required GitHub Actions Secrets
Add these under **Settings → Secrets and variables → Actions**:
- `GEMINI_API_KEY` — Google Gemini API key
- `YT_CLIENT_ID` — Google OAuth Client ID
- `YT_CLIENT_SECRET` — Google OAuth Client Secret
- `YT_REFRESH_TOKEN` — YouTube OAuth Refresh Token (include `youtube.upload` + `youtube.readonly` scopes for live analytics sync)
- `PEXELS_API_KEY` *(optional)* — Licensed vertical stock video fallback

## How to Make Your Channel Stand Out
1. Drop your own edited vertical clips into `clips/` — the bot prioritizes your original footage first.
2. Add licensed NCS / No Copyright Music MP3s into `music/` (credits map automatically via `music/credits.json`).
3. Customize settings in `bot/config.json` and director style preferences in `analytics/director-dna.json`.
