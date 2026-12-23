# Commercial-Use License Audit (`pipeline/`)

Checked on **2026-12-23** before downloading any weights. Re-verify upstream model cards before updating pinned versions in `pipeline/versions.json`.

| Tool / Model | Upstream | License | Commercial Video Use | Caveats |
| --- | --- | --- | --- | --- |
| ComfyUI | `Comfy-Org/ComfyUI` | GPL-3.0 | Yes | Copyleft applies if redistributing modified ComfyUI source. |
| Animagine XL 4.0 *(default)* | `cagliostrolab/animagine-xl-4.0` | CreativeML Open RAIL++-M | Yes | Standard safety restrictions apply; no harmful/illegal content. |
| Illustrious XL | `OnomaAIResearch/Illustrious-xl-early-release-v0` | FAIPL-1.0-SD (v0.1) / Open RAIL++-M (v1.0+) | Yes (outputs) | v0.1 requires derivative *models* to remain open-source and prohibits closed-source model monetization. |
| IP-Adapter SDXL | `h94/IP-Adapter` | Apache-2.0 | Yes | Verify encoder weights if using custom loaders. |
| ControlNet Union SDXL | `xinsir/controlnet-union-sdxl-1.0` | Apache-2.0 | Yes | Single file supports OpenPose, Canny, Lineart, Depth. |
| Wan 2.2 TI2V-5B | `Wan-AI/Wan2.2-TI2V-5B` | Apache-2.0 | Yes | Text encoder & Lightning LoRAs also Apache-2.0. |
| Practical-RIFE | `hzwer/Practical-RIFE` | MIT (code) | Yes (caveat) | Some upstream training datasets carry non-commercial research terms; document model provenance and avoid unverified mirrors. |
| Real-ESRGAN Anime 6B | `xinntao/Real-ESRGAN` (`v0.2.2.4`) | BSD-3-Clause | Yes | SHA-256 pinned in `versions.json`. |
| ACE-Step 1.5 | `ACE-Step/ACE-Step-1.5` | MIT | Yes | Generated instrumental music explicitly permitted for commercial use. |
| Kokoro TTS 82M | `hexgrad/Kokoro-82M` | Apache-2.0 | Yes | Commercial deployment explicitly welcomed. |
| faster-whisper | `SYSTRAN/faster-whisper` | MIT | Yes | OpenAI Whisper weights are also MIT. |
| FFmpeg | FFmpeg | LGPL / GPL (`libx264`) | Yes (rendered MP4) | Output videos carry no copyleft restriction. |
