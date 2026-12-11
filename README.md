# @ZenkuroAnime — ZENKURO Cutline v14 (Production-Hardened Shorts Platform)

Channel-aware, rights-conscious, analytics-driven YouTube Shorts production pipeline built on Node.js 22, Google Gemini REST API, AniList metadata discovery, FFmpeg, Headless Chrome, Python 3.11 (pinned `edge-tts` & `faster-whisper`), YouTube Data API v3, and YouTube Analytics API v2.

## Schedule (Accurate 4×/Week Cadence)
- **Stage A (Preview Generation)**: Runs **4× per week** — **Monday, Wednesday, Friday, and Sunday at 10:00 UTC** (10:00 UTC). *(Not a 24×7 upload loop.)*
- **Stage B (Approved Publication)**: Runs **only on explicit manual human approval** via `Cutline v14 Stage B — Publish Approved Artifact`.

## Key Upgrades in Cutline v14
1. **Fail-Closed Multi-Channel OAuth & Safe Diagnostics**: Only `@ZenkuroAnime` starts active. Secondary channels (`@ZenkuroPhonkAMV`, `@ZenkuroLoreVault`) remain `active: false` until their own refresh token secret and `expectedChannelId` (`UC...`) are configured. Secondary-to-primary fallback to `YT_REFRESH_TOKEN` is permanently removed. Run `npm run check-oauth` to inspect missing credentials without printing any secret values.
2. **Real YouTube Analytics API v2 + 3-Store Decontaminated Learning**: Queries `views`, `engagedViews`, `likes`, `comments`, `estimatedMinutesWatched`, `averageViewDuration`, `averageViewPercentage`, and `subscribersGained` via `yt-analytics.readonly`. Strictly separates **Creator Editing Memory** (`analytics/creator-editing-memory.json`), **Bot Performance Memory** (`analytics/bot-performance-memory.json`), and **Competitor Research Memory** (`analytics/competitor-research-memory.json`). Includes `npm run migrate-state` to back up existing state and strip any misclassified bot video IDs out of `analytics/director-dna.json`.
3. **Canonical Asset Rights Manifest (`assets/asset-manifest.json`)**: Tracks all 12 required rights fields (`assetId`, `filename`, `originalUrl`, `sourceProvider`, `assetType`, `ownershipCategory`, `licenceName`, `licenceUrl`, `attributionRequired`, `attributionText`, `verificationDate`, `verificationStatus`), rejects AniList promotional artwork as licensed footage, validates audio licences, and preserves required attributions in generated YouTube descriptions. Technical quality is scored separately from legal rights verification.
4. **Validated Creator Clip Vault (`clips/`)**: Priority chain: (1) Creator-owned original clips (MP4/MOV/WebM validated via `ffprobe` for resolution, portrait crop safety & SHA-256 deduplication) → (2) Verified licensed video assets → (3) Multi-template original 1080×1920 30fps kinetic motion graphics locked to `ARTIFACT_READY` / `artifact_only`.
5. **10-State Two-Stage Human-Approved Publishing**: Uses explicit lifecycle states (`GENERATION_STARTED`, `RENDERED`, `QUALITY_BLOCKED`, `RIGHTS_BLOCKED`, `AUTH_BLOCKED`, `ARTIFACT_READY`, `AWAITING_APPROVAL`, `UPLOADED_UNLISTED`, `PUBLISHED`, `UPLOAD_FAILED`). Default mode is `artifact_only`, Gemini failure never falls back to public upload, mandatory daily caps cannot be bypassed with `FORCE_RUN`, and Stage B verifies post-upload status and exits non-zero on failure.
6. **3 Lean, SHA-Pinned GitHub Actions Workflows**: Keeps only the 3 essential workflows — **Stage A Preview** (`cutline-24x7-shorts.yml`), **Stage B Approved Publish** (`cutline-stage-b-publish.yml`), and **CI Verification** (`cutline-ci.yml`, path-filtered so analytics commits never spam extra runs). All actions are pinned to 40-char commit SHAs, Python packages are pinned, redundant diagnostics/OpenClaw files are removed, and `git pull --rebase` fails cleanly (no `|| true`).

## Required GitHub Actions Secrets
Configure under **Settings → Secrets and variables → Actions**:
- `GEMINI_API_KEY` — Google Gemini REST API key
- `YT_CLIENT_ID` — Google OAuth Client ID
- `YT_CLIENT_SECRET` — Google OAuth Client Secret
- `YT_REFRESH_TOKEN` — OAuth Refresh Token for `@ZenkuroAnime` with scopes:
  - `https://www.googleapis.com/auth/youtube.upload`
  - `https://www.googleapis.com/auth/youtube.readonly`
  - `https://www.googleapis.com/auth/yt-analytics.readonly`
- `YT_REFRESH_TOKEN_AMV` *(optional — only when activating `@ZenkuroPhonkAMV`)*
- `YT_REFRESH_TOKEN_LORE` *(optional — only when activating `@ZenkuroLoreVault`)*
- `PEXELS_API_KEY` *(optional — verified licensed vertical stock video fallback)*
- `YOUTUBE_API_KEY` *(optional — YouTube Data API v3 competitor research)*

## Local Verification Commands (Zero Production Secrets Required)
```bash
npm test              # Runs all 14 Cutline v14 unit tests (node --test)
npm run check-oauth   # Safe credential & expectedChannelId diagnostic (never prints secrets)
npm run migrate-state # Backs up analytics/ and strips any bot IDs from director-dna.json
npm run dry-run       # Stage A validation dry-run (zero external APIs, zero uploads)
```
