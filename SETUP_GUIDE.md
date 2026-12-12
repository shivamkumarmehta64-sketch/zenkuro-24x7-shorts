# Cutline v15 Setup & Operations Checklist (@ZenkuroAnime)

1. **Review & Merge PR (`feat/cutline-v14` → `main`)**: Confirm the **Cutline CI** check is green (`npm test`, `npm run check-oauth`, dual-format `npm run dry-run`).
2. **Verify OAuth Scopes**: Ensure `YT_REFRESH_TOKEN` authorizes `youtube.upload`, `youtube.readonly`, and `yt-analytics.readonly`.
3. **Optional Channel ID Lock**: Put your exact YouTube Channel ID (`UC...`) into `bot/config.json` under `geminiBrain.channelFleet[0].expectedChannelId` (and `youtubeChannelId`) to enforce strict channel matching.
4. **Daily Auto-Upload (`cutline-24x7-shorts.yml`)**: Runs daily on schedule and supports `video_format` (`both_daily`, `short_9x16`, `video_16x9`). Switch `publish_mode` to `artifact_only` if you want manual inspection before **Stage B** (`cutline-stage-b-publish.yml`).
