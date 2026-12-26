---
name: zenkuro-shorts
description: Run and manage the ZenkuroAnime automated YouTube Shorts pipeline (find trends, research, QC filter, create voiceover, edit 9:16 video with watermark, cloud sync, dashboard, and manual upload queue).
---

# ZenkuroAnime Operations Workflow

Use this skill whenever managing, running, or auditing the `ZenkuroAnime` Shorts channel in `c:\Users\shiva\projects\zenkuro-24x7-shorts`.

## Standard Commands

1. **Find → Research → QC Filter → Create → Edit → Watermark (Local):**
   ```powershell
   python agents\run_pipeline.py --bg "path\to\clip.mp4"
   ```
   Optional: add `--music "path\to\royalty_free_track.mp3"` or `--skip-render` (cloud/Colab mode).

2. **QC Check Only (Dry-Run):**
   ```powershell
   python agents\qc_gatekeeper.py Output\queue\<episode>.json --dry-run
   ```

3. **Build Channel Command Center (Katran-Style Kanban Dashboard):**
   ```powershell
   python agents\dashboard.py
   ```
   Outputs `Output\dashboard.html` showing Ideas/Drafts, Approved, QC Rejected, Ready to Upload, and Uploaded counts + QC scores.

4. **Manual Review & Upload Queue:**
   ```powershell
   python agents\manual_upload.py
   ```

## Cloud Execution (When Away from PC)
- Workflow: `.github/workflows/zenkuro-cloud-pipeline.yml` (runs daily at **9:00 AM IST** / `03:30 UTC`).
- Requires `GEMINI_API_KEY` set in GitHub repo **Settings → Secrets and variables → Actions**.
- Downloads approved episode JSONs & `qa-report.json` as artifacts (`zenkuro-queue-<run_id>`).

## Rules Checklist Before Any Change
- Config source of truth: `brain/zenkuro_brain.json`.
- Always check `Output/qa-report.json` before rendering or uploading.
- Never auto-publish public videos without user confirmation.
