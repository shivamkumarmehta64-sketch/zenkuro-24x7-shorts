# Anime Shorts Management AI — Setup Checklist (@ZenkuroAnime)

1. **Single Public Workflow (`anime-shorts-ai-manager.yml`)**: Syncing from Studio automatically removes all 3 legacy workflows and installs the single public daily workflow.
2. **Verify OAuth Scopes**: Ensure `YT_REFRESH_TOKEN` authorizes `youtube.upload`, `youtube.readonly`, and `yt-analytics.readonly`.
3. **Clips Vault First**: Drop creator-owned 9:16 clips into `clips/` (registered in `assets/asset-manifest.json`). Whenever no clip matches, the bot seamlessly renders your 1 locked Style-Sheet code animation.
4. **Videos-to-Backup**: Download any daily Short MP4, `storyboard.json`, or `style-sheet.json` directly from the GitHub Actions `Videos-to-Backup` artifact.
