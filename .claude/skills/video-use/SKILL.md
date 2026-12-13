---
name: video-use
description: Conversation-first video cutting workflow for footage selection, word-boundary EDLs, overlays, graded segments, subtitles, preview, and final rendering.
---

# Video Use

Source: https://github.com/browser-use/video-use

## Rules

- Confirm the edit strategy before changing source footage.
- Use audio and word-level transcript boundaries first.
- Extract segments, add fades, and concat without unnecessary re-encoding.
- Apply subtitles last, after every overlay.
- Shift overlays using PTS-relative start times.
- Keep all edit artifacts under `edit/` and preserve source files.
- Run a frame and ffprobe QA pass before presenting a preview.

