# Zapier Automation Setup for `@ZenkuroAnime` (Free-Tier Budget)

Zapier Free includes **100 tasks/month**. To stay comfortably under that cap:
- Only fire Zapier webhooks on **high-signal events**: `short_published`, `short_blocked`, `colab_asset_ingested`, and `health_alert` (never on dry-runs or routine cap-skipped slots).
- Expected usage at 1 Short/day: **~30–45 tasks/month**.

## Step 1 — Create Zap 1 (Catch Hook → Sheets + Alerts)
1. In Zapier, create a new Zap → **Webhooks by Zapier → Catch Hook**.
2. Copy the generated `https://hooks.zapier.com/hooks/catch/...` URL.
3. Add it in GitHub: **Settings → Secrets and variables → Actions → New repository secret**:
   - Name: `ZAPIER_WEBHOOK_URL`
   - Value: your Catch Hook URL
   - *(Optional)* Add `ZAPIER_WEBHOOK_SECRET` for HMAC-SHA256 verification header `X-Zenkuro-Zapier-Signature`.
4. Map these flat fields to **Google Sheets** (or Gmail/Slack/Telegram):
   `timestamp`, `eventType`, `channelHandle`, `videoId`, `youtubeUrl`, `title`, `animeTitle`, `formatId`, `hookPattern`, `qualityScore`, `privacy`, `benchQueueSize`, `outcomeCode`, `reason`.

## Step 2 — Create Zap 2 (Optional: Trigger GitHub Short from Zapier)
Send a `POST` request to:
`https://api.github.com/repos/shivamkumarmehta64-sketch/zenkuro-24x7-shorts/dispatches`

Headers:
- `Accept: application/vnd.github+json`
- `Authorization: Bearer <GITHUB_PAT_WITH_CONTENTS_WRITE>`
- `Content-Type: application/json`

Body:
```json
{
  "event_type": "zenkuro_zapier_trigger",
  "client_payload": {
    "topic_override": "Black Clover Asta Anti-Magic",
    "dry_run": "false",
    "job_id": "zap-manual-001"
  }
}
```
This triggers `.github/workflows/anime-shorts-ai-manager.yml` immediately.

## Step 3 — Create Zap 3 (YouTube Connected App → Growth Tracking)
Since your YouTube account is connected in Zapier:
- Trigger: **YouTube → New Video in Channel** (`UCHZtyjEhdx6MFqo7HDt4Sfw`).
- Action: Log URL to your tracker sheet or share to social channels cleanly.

## Step 4 — Multi-Platform References (Pinterest + Instagram + YouTube)
Add **Pinterest**, **Instagram for Business** (requires Creator/Business IG account linked to a Facebook Page), and **YouTube** inside Zapier (or `mcp.zapier.com`):

- **Pinterest Reference Intake (Zap 4):** Trigger on *New Pin in Board* → `POST` to GitHub `dispatches` with `event_type: "zenkuro_reference_intake"` and `platform: "pinterest"`.
- **Instagram Cross-Post (Zap 5):** Trigger from Zap 1 when `eventType == "short_published"` → post `@ZenkuroAnime`'s original Short to **Instagram for Business** Reels.
- **YouTube Study Playlist (Zap 6):** Trigger on *New Video in Playlist* → `POST` `event_type: "zenkuro_reference_intake"` with `platform: "youtube"`.

### How `bot/reference-to-short.mjs` Decides
- **`EDIT_WITH_ZENKURO_TEMPLATE`**: **Only** for verified, `creator_owned` or `licensed` vertical clips with a local file path. Emits the exact `1080x1920 @ 30fps` (`-14 LUFS`) FFmpeg command.
- **`GENERATE_NEW_SHORT`**: Default for **all** third-party Pinterest Pins, Instagram Reels, and YouTube Shorts. Extracts hook/palette/beat structure ONLY (zero copied footage or art) and outputs a fresh `<= 52` char `#Shorts` storyboard + Colab/GitHub dispatch payload.
- **`BLOCKED`**: Off-niche gaming, generic anime-girl compilations, or sensitive topics (`health`/`finance`/`news`).

See [zenkuro-zapier-blueprint.json](./zenkuro-zapier-blueprint.json) for full machine-readable config.

