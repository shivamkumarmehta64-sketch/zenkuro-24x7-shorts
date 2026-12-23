---
name: "react-three-rapier"
description: >
  WASM Rapier 3D rigid-body physics in React Three Fiber (pmndrs/react-three-rapier)
  for dramatic falling, bouncing, shattering debris, and impact shockwave sequences
  in @ZenkuroAnime Shorts.
---

# React Three Rapier 3D Physics Skill (`pmndrs/react-three-rapier`)

- **Upstream Repo:** https://github.com/pmndrs/react-three-rapier
- **Version Pairing:** `@react-three/rapier` v2 pairs with `@react-three/fiber` v9 + React 19 (use v1 for React 18 / R3F v8).
- **Starter Component:** `studio/react_three_rapier_scene.tsx`

## Install (Remotion / Vite / WebGL Capture Project)
```bash
npm install three @react-three/fiber @react-three/rapier
npm install -D @types/three
```

## ZenkuroAnime Use Cases
- **Power-Scaling Rank Slams:** Metallic rank monoliths (`#3`, `#2`, `#1`) drop onto a dark arena floor with restitution bounce and crater debris.
- **Impact Shockwaves:** Trigger radial impulse on the exact frame from `Output/beats.json` (`librosa_beat_sync.py`) for beat-synced debris bursts.
- **Portrait Framing:** Use `fov: 42`, `aspect: 9/16` (`1080x1920`), obsidian fog (`#080A12`), crimson rim light (`#FF2D38`), and gold key light (`#FFCC66`).
- **Deterministic Recording:** Use fixed physics timestep (`timeStep={1/60}`) and seeded spawn offsets so frame captures stay reproducible across renders.
