# Cutline v10 Master 6-Stage Zero-Touch & 6-Layer Copyright Shield Bot (@ZenkuroAnime)

Upgraded with the complete **6-Stage Zero-Touch Pipeline** + **6-Layer Copyright Shield**:
1. **Stage 1 — 3-Platform Social Video Scout (`yt-dlp` + AniList)**: Pulls vertical clips from saved Pinterest/Instagram URLs or Creative Commons search (plus optional `IG_COOKIES_B64` secret for login-gated Reels) with automatic fallback to 30fps Peak OP HTML Cinema.
2. **Stage 2 — OpenClaw + Gemini 6-Factor Tournament**: Scores 3–5 candidates on 0.5s Hook, Visual Fit, Fandom Velocity, Loop Architecture, Debate Trigger, Subscriber Conversion, and Copyright Transformability—only the #1 Winner enters the renderer.
3. **Stage 3 — 6-Layer Copyright Shield & Broadcast Remastering**: Strips 100% original audio, slices source video into rhythmic `<= 3.0s` micro-cuts at `1.06x` tempo + `hflip` + `1.10x` watermark-stripping crop (`scale=1188:2112,crop=1080:1920`) + `unsharp=5:5:0.8:5:5:0.0` + `eq=contrast=1.06:saturation=1.12,hue=h=3` encoded at `CRF 18` H.264.
4. **Stage 4 — Transformative Audio & Word-Level Karaoke**: 34–42w original analytical narration (`edge-tts` / Gemini TTS) + FFmpeg `silenceremove` + sidechain-ducked NCS/original beat + Faster-Whisper ASS gold karaoke captions inside the YouTube safe zone.
5. **Stage 5 — Broadcast + 5-Check Copyright Audit Gate**: Verifies `1080x1920`, `>= 92%` full-bleed, `-14 LUFS`, motion delta, and all 5 copyright checks (holds anything `< 85/100` as `unlisted`).
6. **Stage 6 — Auto-Upload, Fair-Use Attribution & Debate Comment**: Publishes across 3 channels (`YT_REFRESH_TOKEN`, `YT_REFRESH_TOKEN_AMV`, `YT_REFRESH_TOKEN_LORE`), appends Fair-Use + NCS credit, and auto-posts a debate comment to kick off comment velocity.

## Optional Secret for Login-Gated Instagram Reels
- Add `IG_COOKIES_B64` (base64-encoded Netscape `cookies.txt` from a dedicated bot account) under **GitHub Repo → Settings → Secrets → Actions**. The runner writes it temporarily to `/tmp` with `0600` permissions and deletes it immediately after download.
