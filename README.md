# @ZenkuroAnime — ZENKURO Cutline v15 (Daily Auto-Upload Shorts & 16:9 Videos)

Channel-aware, rights-conscious, analytics-driven YouTube Shorts & 16:9 Video production pipeline built on Node.js 22, Google Gemini REST API, AniList/Jikan/Kitsu metadata discovery, FFmpeg, Headless Chrome, Python 3.11 (pinned `edge-tts` & `faster-whisper` with HuggingFace cache), YouTube Data API v3, and YouTube Analytics API v2.

## Strictly 3 Clean GitHub Actions Workflows
1. **Daily Shorts & Video Auto-Upload (`cutline-24x7-shorts.yml`)**: Single daily workflow with `video_format` toggle (`both_daily`, `short_9x16`, `video_16x9`) generating and auto-uploading passing 9:16 Shorts and 16:9 Videos to `@ZenkuroAnime` on the daily schedule (10:00 UTC / 10:00 UTC).
2. **Stage B Publish Held Artifact (`cutline-stage-b-publish.yml`)**: Manual-only (`workflow_dispatch`) fallback to publish either a held 9:16 Short or 16:9 Video artifact created with `publish_mode: artifact_only`.
3. **CI Verification (`cutline-ci.yml`)**: Zero-secret syntax checks, 18 `node --test` unit tests, `check-oauth`, and dual-format `--dry-run` verification on PRs and pushes.

## Key Features
1. **Fail-Closed Multi-Channel OAuth & Safe Diagnostics**: Only `@ZenkuroAnime` starts active. Secondary channels remain `active: false` until their own refresh token secret and `expectedChannelId` (`UC...`) are configured.
2. **Dual-Format Quality Critic & Clean Title/Hashtag Guard**: Enforces intact word-boundary titles/hashtags, 0–1.7s pattern-interrupt hooks, loudness `> -22 dB`, and custom QC prompt profiles synced from Cutline Studio.
3. **Real YouTube Analytics API v2 + 3-Store Decontaminated Learning**: Strictly separates Creator Editing Memory, Bot Performance Memory, and Competitor Research Memory.
4. **Canonical 12-Field Asset Rights Manifest (`assets/asset-manifest.json`) & Validated Creator Vault (`clips/`)**.

## Required GitHub Actions Secrets
Configure under **Settings → Secrets and variables → Actions**:
- `GEMINI_API_KEY` — Google Gemini REST API key
- `YT_CLIENT_ID` — Google OAuth Client ID
- `YT_CLIENT_SECRET` — Google OAuth Client Secret
- `YT_REFRESH_TOKEN` — OAuth Refresh Token for `@ZenkuroAnime` with scopes `youtube.upload`, `youtube.readonly`, and `yt-analytics.readonly`
- `PEXELS_API_KEY` *(optional — verified licensed vertical/landscape B-roll)*
- `YOUTUBE_API_KEY` *(optional — YouTube Data API v3 competitor research)*

## Local Verification Commands (Zero Production Secrets Required)
```bash
npm test              # Runs all 18 Cutline unit tests (node --test)
npm run check-oauth   # Safe credential & expectedChannelId diagnostic (never prints secrets)
npm run migrate-state # Backs up analytics/ and strips any bot IDs from director-dna.json
npm run dry-run       # Dual-format validation dry-run (zero external APIs, zero uploads)
```
