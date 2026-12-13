# @ZenkuroAnime — Unattended 30+ Day YouTube Shorts Automation (100% Free Stack)

Built to run unattended for 30+ days using strictly free tools, with zero manual approval bottlenecks, automatic failover, policy-safe monetization safeguards, and instant Telegram observability.

## Workflows
1. **`.github/workflows/anime-shorts-ai-manager.yml`**: Daily scheduled runner (10:00 UTC / 10:00 UTC) with concurrency lock, `PAUSED` kill switch, Stage A generation + auto quality gate + FFmpeg verification, Stage B auto-publish (with automatic `bench/manifest.json` fallback), and independent Instagram Reels & Pinterest Video Pin stub jobs.
2. **`.github/workflows/daily-health-check.yml`**: Daily 06:00 UTC keep-alive & health check verifying Google OAuth token refresh, YouTube quota (< 3 uploads/day), last upload freshness (< 36h), re-enabling any `disabled_inactivity` workflow via GitHub API, detecting rejected/removed videos, and sending a one-line Telegram status (or urgent alert).
3. **`.github/workflows/weekly-analytics.yml`**: Weekly Sunday 07:00 UTC analytics optimizer updating `analytics/director-dna.json` with a strict diversity cap (`maxFormatWeight: 0.35`, `minFormatWeight: 0.08`) so the channel never collapses into one repeated template.

## Required GitHub Secrets & Repository Variables
Configure under **Settings → Secrets and variables → Actions**:

### Required Secrets
| Secret | Purpose |
| --- | --- |
| `YT_CLIENT_ID` | Google OAuth Client ID (YouTube Data API v3) |
| `YT_CLIENT_SECRET` | Google OAuth Client Secret |
| `YT_REFRESH_TOKEN` | Long-lived OAuth refresh token for `@ZenkuroAnime` (Production OAuth app — not Testing mode!) |
| `GEMINI_API_KEY` | Google AI Studio free-tier API key (runtime model discovery: Flash → Flash-Lite → Gemma) |
| `TELEGRAM_TOKEN` | Telegram BotFather token for daily status & urgent failure alerts |
| `TELEGRAM_CHAT_ID` | Your Telegram chat/user ID |

### Optional Free-Tier Fallback & Platform Stub Secrets
| Secret | Purpose |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Workers AI free tier (Llama text fallback + FLUX.1 schnell original art) |
| `CLOUDFLARE_API_TOKEN` | Cloudflare Workers AI API token |
| `HF_TOKEN` | Hugging Face free Inference API token (secondary image fallback) |
| `REPO_ADMIN_TOKEN` | Optional PAT with `actions:write` + `variables:write` so the circuit breaker can set `PAUSED=true` automatically |
| `IG_USER_ID`, `IG_ACCESS_TOKEN`, `IG_APP_ID`, `IG_APP_SECRET` | Later stub: Instagram Reels Graph API + 30-day token refresh |
| `PINTEREST_ACCESS_TOKEN`, `PINTEREST_BOARD_ID` | Later stub: Pinterest API v5 video pins |

### Repository Variables (`Settings → Variables → Actions`)
| Variable | Default | Purpose |
| --- | --- | --- |
| `PAUSED` | `false` | Instant kill switch. Automatically set to `true` by the circuit breaker after 3 consecutive failures or any YouTube video rejection/removal. |

## Local Verification Commands (Zero Production Secrets Required)
```bash
npm test                                   # 27 automated unit tests (reliability, policy, fallbacks, FFmpeg, diversity cap)
npm run check-oauth                        # Safe OAuth diagnostic (never prints secrets)
DRY_RUN=true node bot/health-check.mjs     # Dry-run daily health check & Telegram preview
DRY_RUN=true node bot/generate-and-upload.mjs  # Dry-run Stage A generation, 6-format rotation & quality gate
DRY_RUN=true node bot/publish-approved.mjs # Dry-run Stage B auto-publisher & bench queue check
DRY_RUN=true node bot/weekly-analytics.mjs # Dry-run diversity-capped director-dna update
```

## 30-Day Unattended Pre-Departure Checklist
- [ ] **Google OAuth App is in "Production" status** (Testing mode expires refresh tokens every 7 days!).
- [ ] All required GitHub Secrets (`YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`, `GEMINI_API_KEY`, `TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID`) are saved.
- [ ] Repository variable `PAUSED` is created and set to `false`.
- [ ] Run `Daily Health Check & Keep-Alive` manually via Actions and confirm you receive the one-line Telegram status message.
- [ ] Seed **3–5 pre-rendered approved Shorts** into `bench/` and register them in `bench/manifest.json` so Stage B can cover any unexpected outage.
- [ ] Place local royalty-free music tracks in `music/` with a matching `<track>.licence.json` file next to each track.
- [ ] Verify any clips placed in `clips/` have `source`, `creator`, `licence`, and `verificationStatus: "verified"` in `assets/asset-manifest.json`.
- [ ] Run `Anime Shorts Management AI` once with `dry_run: true`, then once live, and verify the uploaded Short shows YouTube's altered/synthetic content flag and clean audio/captions.
