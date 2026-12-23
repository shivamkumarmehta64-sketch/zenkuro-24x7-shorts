# Zenkuro Fight Shorts — Setup Guide (`episodes/*.yaml` → `1080x1920` MP4)

Turns declarative original-character fight scripts (`episodes/*.yaml`) into 30–45s vertical anime fight Shorts using free open-weight tools.

## Architecture (Colab GPU + GitHub Actions CPU)

Because GitHub-hosted runners (`ubuntu-latest`) have **no GPU**, GPU inference runs on **Google Colab** (or an optional self-hosted GPU runner):

| Stage | Runs On | Tool |
| --- | --- | --- |
| 1. Validate YAML + Policy | GitHub Actions CPU / Colab | `pipeline/validate_episode.py` + `pipeline/policy.py` |
| 2. Keyframes (STOP for approval) | Colab GPU / Self-Hosted GPU | ComfyUI + Animagine XL 4.0 + IP-Adapter + ControlNet Union |
| 3. Animate 2–4s shots (`retry=2`) | Colab GPU / Self-Hosted GPU | Wan 2.2 TI2V-5B (`Q4_K_M` on T4, `FP8` on L4, `BF16` on A100) |
| 4. Interpolate & Upscale | Colab GPU / Self-Hosted GPU | Practical-RIFE + Real-ESRGAN Anime 6B |
| 5. Music & SFX (Reuse-First) | Colab GPU + `library/` | ACE-Step 1.5 + procedural WAV synth (`library/manifest.json`) |
| 6. Edit, Mix, Captions & Export | Colab / GitHub Actions CPU | Kokoro TTS + faster-whisper + `studio/librosa_beat_sync.py` + FFmpeg |
| 7. Artifact & Manual Cross-Publish | GitHub Actions | Saved as Artifact (**never auto-publishes**); optional manual fetch & cross-publish |

## 1. Local / CPU Dry-Run (Zero GPU Needed)

```bash
pip install -r pipeline/requirements.txt

# Validate both sample episodes
python3 -m pipeline.validate_episode episodes/ep000_test_5s_shot.yaml
python3 -m pipeline.validate_episode episodes/ep001_ember_vs_frost.yaml

# Run the mandatory 5-second test shot in dry-run mode
python3 -m pipeline.run_episode episodes/ep000_test_5s_shot.yaml --mode test-5s --dry-run

# Run unit tests
python3 -m unittest discover -s pipeline -p "test_*.py" -v
```

## 2. Google Colab GPU Setup (Recommended)

1. Open [`colab/zenkuro_fight_gpu.ipynb`](../colab/zenkuro_fight_gpu.ipynb) in Google Colab and set **Runtime → Change runtime type → T4 / L4 / A100 GPU**.
2. Add your GitHub token as a Colab Secret named **`GH_PAT`** (if cloning private repos or uploading a draft release).
3. Run cells 1–4 first to detect VRAM, read `pipeline/LICENSES.md`, mount Google Drive cache, and verify `ep000_test_5s_shot.yaml`.
4. Tick **`LICENSES_ACCEPTED = True`** only after reviewing commercial-use licenses.
5. Run the **5s test shot first** (`EPISODE_YAML = 'episodes/ep000_test_5s_shot.yaml'`).
6. Inspect the generated keyframes in Drive (`ZenkuroFightShorts/fight_runs/.../keyframes/`).
7. Tick **`KEYFRAMES_APPROVED = True`** to run Step 3–7 (animate, RIFE/Real-ESRGAN, audio, FFmpeg `1080x1920` MP4 + thumbnail).
8. Optionally enable Step 9 to upload the output MP4, thumbnail, and `artifact_manifest.json` to a **draft GitHub Release** tag (e.g. `colab-fight-latest`).

## 3. Fetching & Cross-Publishing from GitHub Actions

Run **Actions → Fight Shorts — Fetch Colab MP4 & Manual Cross-Publish** (`fight-shorts-fetch-cross-publish.yml`):

- Choose `publish_action = artifact_only` (default) to fetch and store the Colab MP4 safely as a GitHub Artifact.
- Choose `staging_unlisted` or `approved_cross_publish` only after inspecting the MP4 & thumbnail.

## 4. Required GitHub Secrets & Environments

| Secret / Env | Purpose |
| --- | --- |
| `ZAPIER_WEBHOOK_URL` | Optional Zapier webhook for approved YouTube / Pinterest cross-posting |
| `YOUTUBE_REFRESH_TOKEN`, `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` | Existing repo YouTube upload secrets (kept strictly in GitHub Secrets) |
| Environment `keyframe-approval` | Required reviewer gate for `fight-shorts-gpu-pipeline.yml` before Step 3 runs |

## 5. Rules Enforced in Code

- **Original characters only** — franchise and artist style tags are rejected by `pipeline/policy.py`.
- **Stylized action, no gore** — blood/gore terms are rejected in positive prompts (allowed inside `negative_tags`).
- **Reuse before generate** — `pipeline/library_manager.py` checks `library/manifest.json` before creating new music/SFX.
- **Pinned versions** — see `pipeline/versions.json` and `pipeline/requirements.txt`.
- **Never auto-publish** — outputs stop at artifacts until you explicitly approve cross-publishing.
