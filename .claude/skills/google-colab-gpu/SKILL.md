---
name: "google-colab-gpu"
description: >
  Run heavy GPU/CPU rendering tasks (Manim, Librosa kick-band beat sync, Blender
  headless 3D scenes, Agnes fight clip stitching, Pixel FX overlays, and FFmpeg
  1080x1920 mastering) inside Google Colab using colab/zenkuro_studio_gpu.ipynb.
---

# Google Colab GPU Worker Skill

- **Notebook:** `colab/zenkuro_studio_gpu.ipynb`
- **Best Runtime:** `Runtime -> Change runtime type -> T4 GPU` (free tier) or `A100/L4` (Colab Pro).

## When to Use Colab vs GitHub Actions
- **GitHub Actions (`anime-shorts-ai-manager.yml`):** Automated daily scheduled generation, Gemini TTS -> `kokoro-onnx`, quality gate (`>= 80`), and unattended quota-safe YouTube upload.
- **Google Colab (`colab/zenkuro_studio_gpu.ipynb`):** Heavy visual studio work — Blender 3D scenes, Manim mathematical explainers, Librosa beat-grid analysis, Pixel FX / ShotCraft / Rapier renders, and Agnes anime fight clip assembly (`3:4` -> `9:16`).

## Safe Credential Rules
- Store API keys (e.g., `AGNES_API_KEY`, `GEMINI_API_KEY`) in **Colab Secrets** (key icon in the left sidebar), never hardcoded in notebook cells.
- Export finished `1080x1920 @ 30fps` clips to Google Drive or download directly, then register any clip added to `clips/` inside `assets/asset-manifest.json` with `source`, `creator`, `licence`, and `verificationStatus: "verified"`.
