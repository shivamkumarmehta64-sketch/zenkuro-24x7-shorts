---
name: "librosa-beat-sync"
description: >
  Frame-accurate music beat detection and onset export using librosa with kick-band
  low-pass filtering (30-180 Hz) so visual cuts land tightly on real kicks instead of
  drifting off-beat.
---

# Librosa Beat Sync Skill (`librosa`)

- **Script:** `studio/librosa_beat_sync.py`
- **Why Kick-Band Matters:** Default `librosa.beat.beat_track` on full-mix phonk/EDM tracks can drift ~200ms+ off the kick drum (snare/hi-hat bias). Isolating the `30-180 Hz` kick band snaps cuts onto the true low-end pulse.

## Install
```bash
pip install librosa scipy numpy soundfile
```

## Usage
```bash
python3 studio/librosa_beat_sync.py music/track.wav --fps 30 --out Output/beats.json
```

## Output Contract (`beats.json`)
- `bpm`: Detected tempo (BPM)
- `beatTimesSec`: Low-end kick-aligned beat timestamps in seconds
- `beatFrames`: Integer frame numbers at `30fps` for Manim, HyperFrames, Remotion/ShotCraft, React Three Rapier, and Blender
- `onsetTimesSec`: Strong transient onset peaks for impact frames & Pixel FX hit-sparks
- `band`: `"kick_30_180hz"` (records whether kick-band filtering was used)

## Post-Render Verification
Decode the finished MP4 audio and confirm visual cuts/flashes land within `±1 frame (33ms)` of `beatFrames`.
