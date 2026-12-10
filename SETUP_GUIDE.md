# Cutline v13 Channel-Safe Setup Guide (@ZenkuroAnime)

See `README.md` for full documentation. Quick checklist:
1. Delete any legacy `IG_COOKIES_B64` or `OPENCLAW_GATEWAY_URL` secrets from GitHub Repo Settings if previously added.
2. Keep only `GEMINI_API_KEY`, `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN` (with `youtube.upload` + `youtube.readonly`), and optional `PEXELS_API_KEY`.
3. Drop your own original vertical edits into `clips/` and NCS tracks into `music/`.
4. Trigger **Actions → Cutline Channel-Safe Anime Shorts Bot → Run workflow** to test.
