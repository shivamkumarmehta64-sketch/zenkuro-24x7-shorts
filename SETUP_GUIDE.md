# Cutline v14 Setup & Operations Checklist (@ZenkuroAnime)

1. **Review & Merge PR (`feat/cutline-v14` → `main`)**: Confirm the **Cutline v14 CI** check is green (`npm test`, `npm run check-oauth`, `npm run dry-run`).
2. **Protect `main` Branch**: Enable branch protection rules in GitHub Settings requiring the Cutline v14 CI check before merging.
3. **Set Expected Channel ID**: Put your exact YouTube Channel ID (`UC...`) into `bot/config.json` under `geminiBrain.channelFleet[0].expectedChannelId` (and `youtubeChannelId`). Stage B blocks uploads with `AUTH_BLOCKED` if the live OAuth channel does not match.
4. **Verify OAuth Scopes**: Ensure `YT_REFRESH_TOKEN` authorizes `youtube.upload`, `youtube.readonly`, and `yt-analytics.readonly` so real watch time, engaged views, and retention sync cleanly.
5. **Keep Inactive Channels Disabled**: Leave `@ZenkuroPhonkAMV` and `@ZenkuroLoreVault` inactive until their dedicated refresh token secrets and distinct `expectedChannelId` values are configured.
6. **Register Creator Footage**: Drop original vertical `.mp4`, `.mov`, or `.webm` clips into `clips/` and register all 12 required rights fields in `assets/asset-manifest.json` (`verificationStatus: "verified"`).
7. **Two-Stage Publishing Flow**:
   - Let **Stage A** run (Mon/Wed/Fri/Sun or manual dispatch) and inspect the `cutline-stage-a-preview` artifact, thumbnail, rights manifest, and review report.
   - Run **Stage B** (`cutline-stage-b-publish.yml`), enter the Stage A Run ID, type `APPROVE_PUBLISH`, and choose `unlisted` (recommended first) or `public`.
