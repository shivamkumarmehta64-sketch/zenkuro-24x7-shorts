---
trigger: always_on
---

# ZenkuroAnime — Main Controller Brain Rules

Every agent session working in `zenkuro-24x7-shorts` MUST follow these rules:

1. **Channel Identity:** `ZenkuroAnime` (`@zenkuroanime`) — vertical `1080×1920` (9:16), `30 fps`, `30–45s` YouTube Shorts.
2. **Watermark Standard:** Every rendered Short MUST include the `@zenkuroanime` watermark (configured in `brain/zenkuro_brain.json`) before staging in `Output/ready_to_upload/`.
3. **Copyright & Monetization Safety (Zero-Strike Rule):**
   - Never name trademarked anime characters/IPs inside AI video generation `visual_prompt` fields.
   - Never include piracy links or unverified leak claims.
   - Always require transformative value (original hook, narration/commentary, title bar, pacing, watermark).
   - Never skip `agents/qc_gatekeeper.py` (minimum score `8/10`) before rendering.
4. **Publish Gate:** Default to `private` / `ready_for_manual_upload` via `agents/manual_upload.py` so the creator performs the final review and sets YouTube's AI/synthetic content disclosure when needed.
5. **Secret Hygiene:** Never commit, print, or hardcode `GEMINI_API_KEY`, YouTube refresh tokens, or client secret `.txt` files. Use environment variables and GitHub Actions Secrets only.
6. **Model Standard:** Use `gemini-3.5-flash-lite` (not deprecated `gemini-2.5-flash`) for Gemini API calls.
