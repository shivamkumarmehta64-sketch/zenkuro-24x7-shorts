#!/usr/bin/env python3
"""Kick-band (30-180 Hz) librosa beat tracker for frame-accurate @ZenkuroAnime Shorts cuts.

Isolating the low-end kick band prevents the common ~200ms off-beat drift caused by
hi-hats/snares in full-mix phonk and hype tracks.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path


def _butter_bandpass_filter(y, sr: int, low_hz: float = 30.0, high_hz: float = 180.0):
    from scipy.signal import butter, sosfiltfilt

    nyq = 0.5 * sr
    low = max(1e-4, low_hz / nyq)
    high = min(0.99, high_hz / nyq)
    sos = butter(4, [low, high], btype="bandpass", output="sos")
    return sosfiltfilt(sos, y)


def analyze_beats(audio_path: str, fps: int = 30, low_hz: float = 30.0, high_hz: float = 180.0) -> dict:
    import librosa
    import numpy as np

    y, sr = librosa.load(audio_path, sr=22050, mono=True)
    y_kick = _butter_bandpass_filter(y, sr, low_hz=low_hz, high_hz=high_hz)

    onset_env = librosa.onset.onset_strength(y=y_kick, sr=sr)
    tempo, beat_frames_audio = librosa.beat.beat_track(onset_envelope=onset_env, sr=sr)
    bpm = float(np.atleast_1d(tempo)[0])

    beat_times_sec = [round(float(t), 4) for t in librosa.frames_to_time(beat_frames_audio, sr=sr)]
    onset_frames = librosa.onset.onset_detect(onset_envelope=onset_env, sr=sr, backtrack=True)
    onset_times_sec = [round(float(t), 4) for t in librosa.frames_to_time(onset_frames, sr=sr)]

    beat_video_frames = sorted({int(round(t * fps)) for t in beat_times_sec})
    onset_video_frames = sorted({int(round(t * fps)) for t in onset_times_sec})
    duration_sec = round(float(len(y) / sr), 3)

    return {
        "schemaVersion": 1,
        "engine": "librosa_kick_band",
        "sourceAudio": str(audio_path),
        "band": f"kick_{int(low_hz)}_{int(high_hz)}hz",
        "fps": fps,
        "durationSec": duration_sec,
        "bpm": round(bpm, 2),
        "beatTimesSec": beat_times_sec,
        "beatFrames": beat_video_frames,
        "onsetTimesSec": onset_times_sec,
        "onsetFrames": onset_video_frames,
        "verificationTarget": f"+/-1 frame ({round(1000 / max(1, fps), 1)} ms)",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Export kick-band beat timings JSON for @ZenkuroAnime.")
    parser.add_argument("audio", help="Path to licensed WAV/MP3 track")
    parser.add_argument("--fps", type=int, default=30, help="Target video FPS (default: 30)")
    parser.add_argument("--low-hz", type=float, default=30.0, help="Kick band low cutoff Hz")
    parser.add_argument("--high-hz", type=float, default=180.0, help="Kick band high cutoff Hz")
    parser.add_argument("--out", default="Output/beats.json", help="Output JSON path")
    args = parser.parse_args()

    result = analyze_beats(args.audio, fps=args.fps, low_hz=args.low_hz, high_hz=args.high_hz)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"out": str(out_path), "bpm": result["bpm"], "beats": len(result["beatFrames"])}, indent=2))


if __name__ == "__main__":
    main()
