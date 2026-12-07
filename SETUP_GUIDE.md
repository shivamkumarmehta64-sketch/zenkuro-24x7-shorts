# Cutline Free 24/7 YouTube Shorts Bot Setup (@ZenkuroAnime)

This bundle runs **100% free** on GitHub Actions Linux servers — generating and auto-uploading **2 Shorts every day** while your computer is completely off.

- **Schedule**: `10:00` (narrator_recap) & `20:00` (silent_amv) in `UTC`
- **Free Limits**: GitHub Actions gives **2,000 free minutes/month** on private repos (unlimited on public repos). 2 Shorts/day uses only ~90 minutes/month. YouTube Data API v3 gives **10,000 free daily quota units** (~6 uploads/day).

## Step 1 — Create Your Free GitHub Repository
1. Go to https://github.com/new and create a repository (e.g., `zenkuro-24x7-shorts`).
2. Upload these exact files preserving the paths:
   - `.github/workflows/cutline-24x7-shorts.yml`
   - `bot/generate-and-upload.mjs`
   - `music/credits.json`
   - `package.json`

## Step 2 — Add Official No Copyright Music / NCS Tracks (Optional)
- The bot works immediately out of the box with its built-in copyright-free synth audio.
- To rotate real **NoCopyrightSounds (NCS)** or **No Copyright Music** tracks, download free official MP3s from `https://ncs.io` or the official **No Copyright Music** channel release links and upload them into the `music/` folder using the filenames in `music/credits.json`. The bot automatically auto-ducks music beneath the AI narrator voice and writes the exact required channel credit into every YouTube description.

## Step 3 — Add Your Free Secrets in GitHub
In your GitHub repo, open **Settings → Secrets and variables → Actions → New repository secret** and add:

1. `GEMINI_API_KEY` *(Required, 100% free from https://aistudio.google.com/apikey)*
2. `YT_CLIENT_ID` *(Free Google Cloud OAuth 2.0 Client ID with YouTube Data API v3 enabled)*
3. `YT_CLIENT_SECRET` *(Matching Google Cloud OAuth Client Secret)*
4. `YT_REFRESH_TOKEN` *(One-time OAuth refresh token for `https://www.googleapis.com/auth/youtube.upload`)*
5. `PEXELS_API_KEY` *(Optional, 100% free watermark-free motion loops from https://www.pexels.com/api/)*

> Never paste secrets directly into code files — always keep them inside GitHub Repository Secrets.

## Step 4 — Enable Actions & View Analytics in Cutline
1. Open the **Actions** tab in your GitHub repo and click **Cutline 24x7 Free Anime Shorts Bot → Run workflow** to test your first Short right away.
2. Paste your repo name (`your-username/zenkuro-24x7-shorts`) into Cutline's **Auto 24/7 → Schedule & Queue** settings and connect your YouTube account in **Analytics** to monitor real views, likes, comments, and daily bot runs.
