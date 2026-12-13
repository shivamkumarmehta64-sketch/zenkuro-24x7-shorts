# @ZenkuroAnime — Headless YouTube Shorts Rendering & Human-Gated Publishing

## Personal Editor Workspace

- `Raw Footage/`: source clips before rights verification.
- `References/`: structural Shorts references and miss patterns; never copy frames, audio, watermarks, or overlays.
- `Output/`: generated storyboard and QA reports.
- `CLAUDE.md`: Zenkuro-specific editing rules and render contract.

Generate a storyboard-first plan with:

```bash
npm run personal-editor -- --topic="Asta Defies the Devil" --franchise="Black Clover"
```

Generate and lint the optional HyperFrames motion-graphics overlay with:

```bash
npm run motion-graphics
```

## Daily Private-Draft Automation

The configured default produces one 16-20 second Shorts draft per day at 10:00 UTC.
It requires human private-draft approval before any YouTube upload and uses the
45/35/20 franchise allocation recorded in `automation/shorts-production-brief.json`.

## Claude Editing Skills

The repository includes project-level adapters for the technical editing stack:

- Faster-Whisper: word-level transcription and cut timing
- Video-Use: transcript-first cutting, EDL, overlays, subtitles, preview, and QA
- Herk Edit Kit / Short-Form Edit: edit policy, story beats, and vertical Shorts rules
- HyperFrames: HTML/CSS motion graphics and deterministic composition lint/render
- Claude Video Effects: named motion/zoom/overlay effects
- Earshot: procedural SFX and motion-audio placement
- FFmpeg: probe, encode, grade, concat, normalize, and verification

Upstream sources:

- https://github.com/SYSTRAN/faster-whisper
- https://github.com/browser-use/video-use
- https://github.com/nateherkai/herk-edit-kit
- https://github.com/heygen-com/hyperframes
- https://github.com/Vibha-Ramprakash/claude-video-effects
- https://github.com/Leonxlnx/earshot
- https://github.com/FFmpeg/FFmpeg

The scheduled pipeline renders a Shorts review package on CPU-only GitHub Actions runners. Uploads are opt-in, and public publishing requires an explicit dispatch approval plus approval from the protected `youtube-public` environment. Inference providers are optional free tiers; their quotas and availability are not guaranteed.

## Workflows
1. **`.github/workflows/anime-shorts-ai-manager.yml`**: Daily scheduled CPU render with concurrency lock and `PAUSED` kill switch. It checks out the pinned ZeroManaHQ renderer, runs technical/QC checks, and uploads a 14-day review artifact. Scheduled runs do not upload to YouTube.
2. **`.github/workflows/daily-health-check.yml`**: Daily 06:00 UTC keep-alive & health check verifying Google OAuth token refresh, YouTube quota (< 3 uploads/day), last upload freshness (< 36h), re-enabling any `disabled_inactivity` workflow via GitHub API, detecting rejected/removed videos, and sending a one-line Telegram status (or urgent alert).
3. **`.github/workflows/weekly-analytics.yml`**: Weekly Sunday 07:00 UTC analytics optimizer updating `analytics/director-dna.json` with a strict diversity cap (`maxFormatWeight: 0.35`, `minFormatWeight: 0.08`) so the channel never collapses into one repeated template.

## GitHub Secrets & Repository Variables

Configure under **Settings → Secrets and variables → Actions**:

### Secrets for uploads and health notifications

These are not needed for scheduled artifact-only rendering. YouTube secrets are needed only when an upload is explicitly requested.

| Secret | Purpose |
| --- | --- |
| `YT_CLIENT_ID` | Google OAuth Client ID (YouTube Data API v3) |
| `YT_CLIENT_SECRET` | Google OAuth Client Secret |
| `YT_REFRESH_TOKEN` | Long-lived OAuth refresh token for `@ZenkuroAnime` (Production OAuth app — not Testing mode!) |
| `GEMINI_API_KEY` | Optional Google AI Studio free-tier scripting/vision provider |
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

### Rendering, Review, and Publishing

Run **Anime Shorts Management AI** from Actions with `dry_run: true` for contract tests, or leave it false to render. The default `publish_visibility: artifact-only` never uploads. Review the `zenkuro-short-review` artifact, including its QC report and rights manifest. The publisher accepts automatic verification only for exact, documented local sources: ZeroManaHQ's `procedural-manga-frame-v1` artwork, FFmpeg `lavfi` sine-wave audio tied to a known `media_pipeline.py` generator, and the project-authored `hermes_viral_template`. All remote model output, custom/external media, and voice services—including Microsoft Edge TTS—remain unverified until their applicable rights are confirmed. A recorded service-terms URL or free-tier availability is not by itself proof of commercial-use rights. Unverified manifests remain blocked from publishing.

To request an upload, set `approve_publication: true` and choose `private`, `unlisted`, or `public`. Configure the `youtube-public` GitHub environment with required reviewers; the public job waits for that environment approval. Private/unlisted uploads use `youtube-staging`. YouTube OAuth secrets are only needed for these upload jobs. Never treat a QC score or environment approval as a substitute for rights verification.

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
