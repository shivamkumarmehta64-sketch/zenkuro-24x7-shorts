"""ZenkuroAnime End-to-End Orchestrator (Find -> Research -> QC Filter -> Create -> Edit -> Watermark).

Stages approved, watermarked Shorts in `Output/ready_to_upload/` for your manual upload pipeline.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from qc_gatekeeper import evaluate_episode
from trend_finder import gather_trends, generate_episode_with_gemini, load_brain, save_episode
from video_editor import render_short

ROOT = Path(__file__).resolve().parent.parent


def pick_default_bg() -> Path:
    clips = sorted((ROOT / "clips").glob("*.mp4"))
    if clips:
        return clips[0]
    raise RuntimeError("No background .mp4 found in clips/. Pass --bg <path> explicitly.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run full ZenkuroAnime pipeline")
    parser.add_argument("--bg", type=Path, default=None, help="Background .mp4 video")
    parser.add_argument("--music", type=Path, default=None, help="Optional background music file")
    parser.add_argument("--skip-render", action="store_true", help="Stop after QC approval (no FFmpeg render)")
    args = parser.parse_args()

    brain = load_brain()
    trends = gather_trends()
    if not trends:
        raise RuntimeError("No trends retrieved.")
    print(f"[pipeline] Retrieved {len(trends)} trending anime items.")

    episode = generate_episode_with_gemini(trends, brain)
    ep_path = save_episode(episode)
    print(f"[pipeline] Drafted episode: {ep_path}")

    qc = evaluate_episode(ep_path, dry_run=False)
    print(f"[pipeline] QC verdict: {qc['status']} (score={qc['score']}) — {qc['reason']}")
    if qc["status"] != "approved":
        print("[pipeline] Stopped before render to protect channel quality & monetization.")
        return

    if args.skip_render:
        print(f"[pipeline] Approved episode ready for Colab/cloud render: {ep_path}")
        return

    bg = args.bg or pick_default_bg()
    render_short(ep_path, bg_video=bg, music_path=args.music)
    print("[pipeline] Complete! Review Output/ready_to_upload/ and run agents/manual_upload.py when ready.")


if __name__ == "__main__":
    main()
