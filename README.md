# @ZenkuroAnime — Anime Shorts Management AI (Single Public Workflow)

Channel-focused, 77% repeatable-format YouTube Shorts automation pipeline engineered to reach **Level 1 Monetization (500 subscribers + 3M Shorts views)** and scale to **10M Shorts views**.

## Strictly 1 Clean GitHub Actions Workflow
1. **Anime Shorts Management AI (`.github/workflows/anime-shorts-ai-manager.yml`)**: Replaces all 3 legacy workflows with a single daily workflow that generates, validates, backs up (`Videos-to-Backup` artifact with MP4, storyboard JSON, and Style Sheet JSON), and **uploads 1 PUBLIC 9:16 Cold-Aura Anime Short daily** to `@ZenkuroAnime` (10:00 UTC / 10:00 UTC).

## Key Capabilities
1. **77% Format Lock & Cold-Aura Bass-Drop Style**: Checks `clips/` first and falls back cleanly to your 1 locked procedural animation engine skinned with your active Style Sheet.
2. **Silent 0.0s First-Frame Visual Hook Gate & Story-Driven Length**: Opens immediately on Frame 0 with zero intro filler and uses story-driven duration (12s–45s) with zero artificial padding.
3. **1K View Wall Breakout Streak Multiplier (`analytics/streak-state.json`)**: Detects any recent Short breaking `>= 1,000 views` and automatically clones its winning format for the next 3–5 Shorts.
4. **Videos-to-Backup Archive**: Every run uploads `short-latest.mp4`, `storyboard.json`, `style-sheet.json`, and `review-report.json` into the `Videos-to-Backup` GitHub Actions artifact.

## Required GitHub Actions Secrets
Configure under **Settings → Secrets and variables → Actions**:
- `GEMINI_API_KEY` — Google Gemini REST API key
- `YT_CLIENT_ID` — Google OAuth Client ID
- `YT_CLIENT_SECRET` — Google OAuth Client Secret
- `YT_REFRESH_TOKEN` — OAuth Refresh Token for `@ZenkuroAnime` with scopes `youtube.upload`, `youtube.readonly`, and `yt-analytics.readonly`
- `PEXELS_API_KEY` *(optional — licensed vertical B-roll)*
- `YOUTUBE_API_KEY` *(optional — YouTube Data API v3 research)*

## Local Verification Commands (Zero Production Secrets Required)
```bash
npm test              # Runs automated bot unit tests (node --test)
npm run check-oauth   # Safe credential & expectedChannelId diagnostic
npm run dry-run       # Full validation dry-run (zero external APIs, zero uploads)
```
