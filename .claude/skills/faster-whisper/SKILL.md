---
name: faster-whisper
description: Transcribe Zenkuro raw footage and Short scripts with word-level timestamps using Faster-Whisper. Use before word-boundary cuts or karaoke captions.
---

# Faster-Whisper

Source: https://github.com/SYSTRAN/faster-whisper

Use word-level transcription data as the source of truth for edit decisions.

1. Confirm that the source file is local and authorized.
2. Run Faster-Whisper for the active language, preserving word timestamps.
3. Cache the transcript by source SHA-256 so unchanged footage is not reprocessed.
4. Use words, silence gaps, and speaker boundaries for cuts.
5. Never cut inside a word; pad cut boundaries by 30-200ms.
6. Retain timestamps in the edited timeline and verify them with ffprobe.

