#!/usr/bin/env python3
"""Main orchestrator for Zenkuro original vertical anime fight Shorts.

Pipeline stages:
  1. Validate episode YAML (schema, timing, characters, original-only & non-gore policy)
  2. Generate keyframes via ComfyUI (Animagine XL 4.0 + IP-Adapter + ControlNet);
     STOP for human approval before animating.
  3. Animate 2-4s (or 5s test) shots via Wan 2.2 TI2V-5B; retry failures twice.
  4. Interpolate (RIFE) and upscale (Real-ESRGAN Anime 6B).
  5. Reuse/generate music (ACE-Step 1.5) & procedural SFX in library/ + beats.
  6. Kokoro TTS narration, faster-whisper captions, FFmpeg beat-sync edit -> MP4 + thumbnail.
  7. Save artifact bundle locally (NEVER auto-publishes).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from pipeline.audio_engine import (
    detect_beats,
    ensure_music_track,
    ensure_sfx_assets,
    generate_ass_captions,
    synthesize_narration_lines,
)
from pipeline.comfy_client import ComfyUIClient, inject_workflow_params, load_workflow
from pipeline.library_manager import LibraryManager
from pipeline.postprocess import assemble_episode_mp4, interpolate_and_upscale
from pipeline.validate_episode import load_episode, validate_episode_dict

ROOT = Path(__file__).resolve().parent.parent
GPU_PROFILES_PATH = ROOT / "pipeline" / "gpu_profiles.json"
VERSIONS_PATH = ROOT / "pipeline" / "versions.json"


def select_gpu_profile(vram_gb: float | None = None, profile_name: str | None = None) -> tuple[str, dict[str, Any]]:
    data = json.loads(GPU_PROFILES_PATH.read_text(encoding="utf-8"))
    profiles = data["profiles"]
    if profile_name and profile_name in profiles:
        return profile_name, profiles[profile_name]
    if vram_gb is None:
        return "cpu_only", profiles["cpu_only"]
    for name, cfg in profiles.items():
        if cfg["min_vram_gb"] <= vram_gb <= cfg["max_vram_gb"]:
            return name, cfg
    return "colab_t4_16gb", profiles["colab_t4_16gb"]


def _build_keyframe_prompt(episode: dict[str, Any], shot: dict[str, Any]) -> tuple[str, str]:
    style = episode["style"]
    char_map = {c["id"]: c for c in episode["characters"]}
    char_desc = "; ".join(
        f"{char_map[cid]['name']}: {char_map[cid]['appearance']}"
        for cid in shot["characters"]
        if cid in char_map
    )
    pos = f"{style['positive_tags']}, {shot['prompt']}, {char_desc}"
    neg = style["negative_tags"]
    return pos, neg


def _step_keyframes(
    episode: dict[str, Any],
    run_dir: Path,
    profile: dict[str, Any],
    comfy_url: str,
    dry_run: bool,
) -> list[Path]:
    kf_dir = run_dir / "keyframes"
    kf_dir.mkdir(parents=True, exist_ok=True)
    versions = json.loads(VERSIONS_PATH.read_text(encoding="utf-8"))
    style = episode["style"]
    ckpt_file = versions["keyframe_models"][style["keyframe_model"]]["file"]
    char_map = {c["id"]: c for c in episode["characters"]}
    w, h = profile["keyframe_resolution"]
    template = load_workflow("keyframe_animagine_ip_cn.json")
    client = ComfyUIClient(comfy_url)
    outputs: list[Path] = []

    for idx, shot in enumerate(episode["shots"]):
        out_png = kf_dir / f"{shot['id']}.png"
        lead_char = char_map[shot["characters"][0]]
        pos, neg = _build_keyframe_prompt(episode, shot)
        wf = inject_workflow_params(
            template,
            {
                "CHECKPOINT_NAME": ckpt_file,
                "POSITIVE_PROMPT": pos,
                "NEGATIVE_PROMPT": neg,
                "WIDTH": w,
                "HEIGHT": h,
                "CHARACTER_REF_IMAGE": lead_char["reference_image"],
                "IP_ADAPTER_WEIGHT": float(lead_char.get("ip_adapter_weight", 0.72)),
                "POSE_REF_IMAGE": shot.get("pose_ref", "poses/default.png"),
                "CONTROLNET_STRENGTH": 0.65,
                "SEED": int(episode.get("seed_base", 1000)) + idx * 31,
                "STEPS": 26,
                "OUTPUT_PREFIX": f"zenkuro/{episode['episode_id']}/{shot['id']}",
            },
        )
        if dry_run:
            (kf_dir / f"{shot['id']}.workflow.json").write_text(json.dumps(wf, indent=2) + "\n", encoding="utf-8")
            outputs.append(out_png)
            print(f"[Keyframes] DRY-RUN wrote workflow -> {shot['id']}.workflow.json")
        else:
            ref_local = ROOT / lead_char["reference_image"]
            if ref_local.is_file():
                uploaded_ref = client.upload_image(ref_local, remote_name=ref_local.name)
                wf["5"]["inputs"]["image"] = uploaded_ref
            pose_local = ROOT / shot.get("pose_ref", "poses/default.png")
            if pose_local.is_file():
                uploaded_pose = client.upload_image(pose_local, remote_name=pose_local.name)
                wf["9"]["inputs"]["image"] = uploaded_pose
            client.run_with_retries(wf, out_png, max_retries=2)
            outputs.append(out_png)

    if not dry_run and profile.get("sequential_vram_unload"):
        client.free_vram()
    return outputs


def _step_animate(
    episode: dict[str, Any],
    run_dir: Path,
    keyframes: list[Path],
    profile: dict[str, Any],
    comfy_url: str,
    dry_run: bool,
) -> list[Path]:
    raw_dir = run_dir / "raw_clips"
    raw_dir.mkdir(parents=True, exist_ok=True)
    versions = json.loads(VERSIONS_PATH.read_text(encoding="utf-8"))
    wan_meta = versions["video_models"]["wan2.2_ti2v_5b"]
    w, h = profile["wan_resolution"]
    wan_prec = profile["wan_precision"]
    is_gguf = wan_prec == "gguf_q4_k_m"
    wan_file = wan_meta["gguf_file"] if is_gguf else wan_meta["fp16_target"]
    template = load_workflow("animate_wan22_ti2v_5b.json")
    client = ComfyUIClient(comfy_url)
    outputs: list[Path] = []

    for idx, shot in enumerate(episode["shots"]):
        out_mp4 = raw_dir / f"{shot['id']}.mp4"
        frames = max(25, int(round(float(shot["duration_sec"]) * 24)) | 1)
        wf = inject_workflow_params(
            template,
            {
                "WAN_MODEL_FILE": wan_file,
                "WAN_DTYPE": "default",
                "MOTION_PROMPT": shot["motion_prompt"],
                "NEGATIVE_PROMPT": episode["style"]["negative_tags"],
                "KEYFRAME_IMAGE": keyframes[idx].name,
                "WIDTH": w,
                "HEIGHT": h,
                "NUM_FRAMES": frames,
                "SEED": int(episode.get("seed_base", 1000)) + 5000 + idx * 43,
                "STEPS": int(profile.get("wan_steps", 20)) or 20,
                "OUTPUT_PREFIX": f"zenkuro/{episode['episode_id']}/anim_{shot['id']}",
            },
        )
        if is_gguf:
            wf["1"] = {
                "class_type": "UnetLoaderGGUF",
                "inputs": {"unet_name": wan_file},
            }
        if dry_run:
            (raw_dir / f"{shot['id']}.workflow.json").write_text(json.dumps(wf, indent=2) + "\n", encoding="utf-8")
            outputs.append(out_mp4)
            print(f"[Animate] DRY-RUN wrote Wan 2.2 workflow ({wan_file}, {frames} frames, {w}x{h}) -> {shot['id']}.workflow.json")
        else:
            uploaded_kf = client.upload_image(keyframes[idx], remote_name=f"{episode['episode_id']}_{keyframes[idx].name}")
            wf["6"]["inputs"]["image"] = uploaded_kf
            client.run_with_retries(wf, out_mp4, max_retries=2)
            outputs.append(out_mp4)

    if not dry_run and profile.get("sequential_vram_unload"):
        client.free_vram()
    return outputs


def run_pipeline(args: argparse.Namespace) -> int:
    ep_path = Path(args.episode)
    episode = load_episode(ep_path)
    ok, errors, summary = validate_episode_dict(episode)
    if not ok:
        print(f"[Validate] FAIL: {ep_path}", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1
    print(f"[Validate] PASS: {summary['episode_id']} ({summary['shot_count']} shots, {summary['total_duration_sec']}s)")
    if args.mode == "validate":
        return 0

    profile_name, profile = select_gpu_profile(vram_gb=args.vram_gb, profile_name=args.gpu_profile)
    print(f"[Profile] {profile_name}: {profile['label']} (wan={profile['wan_precision']})")

    run_dir = Path(args.out_dir) / episode["episode_id"]
    artifact_dir = run_dir / "artifact"
    artifact_dir.mkdir(parents=True, exist_ok=True)
    approval_file = run_dir / "approval_required.json"

    keyframes: list[Path] = []
    if args.mode in ("keyframes", "test-5s", "full"):
        keyframes = _step_keyframes(episode, run_dir, profile, args.comfy_url, args.dry_run)
        approval_file.write_text(
            json.dumps(
                {
                    "episode_id": episode["episode_id"],
                    "status": "awaiting_keyframe_approval",
                    "keyframes": [str(p) for p in keyframes],
                    "next_command": (
                        f"python3 -m pipeline.run_episode {ep_path} "
                        f"--mode animate --approved --out-dir {args.out_dir}"
                    ),
                },
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )
        if not args.approved and not args.dry_run:
            print(f"[Gate] STOPPED after Step 2 (keyframes). Inspect {run_dir / 'keyframes'} and rerun with --approved.")
            return 0
    else:
        keyframes = [run_dir / "keyframes" / f"{s['id']}.png" for s in episode["shots"]]

    raw_clips: list[Path] = []
    if args.mode in ("animate", "test-5s", "full"):
        if not args.approved and not args.dry_run:
            print("[Gate] Refusing to animate without --approved (Step 2 human approval gate).", file=sys.stderr)
            return 2
        raw_clips = _step_animate(episode, run_dir, keyframes, profile, args.comfy_url, args.dry_run)
    else:
        raw_clips = [run_dir / "raw_clips" / f"{s['id']}.mp4" for s in episode["shots"]]

    enhanced_clips: list[Path] = []
    enh_dir = run_dir / "enhanced_clips"
    if args.mode in ("animate", "post", "test-5s", "full"):
        for idx, shot in enumerate(episode["shots"]):
            enh = enh_dir / f"{shot['id']}.mp4"
            interpolate_and_upscale(raw_clips[idx], enh, profile=profile, dry_run=args.dry_run)
            enhanced_clips.append(enh)

    library = LibraryManager()
    music_path = ensure_music_track(
        episode["music"],
        library,
        dry_run=args.dry_run,
        allow_synth_music=args.allow_synth_music,
    )
    sfx_map = ensure_sfx_assets(
        summary["unique_sfx"],
        library,
        seed_base=int(episode.get("seed_base", 1000)),
        dry_run=args.dry_run,
    )
    beats_data = detect_beats(music_path, run_dir / "beats.json", fps=int(episode.get("fps", 30)), dry_run=args.dry_run)
    narration_items = synthesize_narration_lines(episode.get("narration"), run_dir / "narration", dry_run=args.dry_run)
    ass_path = generate_ass_captions(
        Path(narration_items[0]["wav"]) if narration_items else None,
        narration_items,
        run_dir / "captions.ass",
        compute_type=str(profile.get("whisper_compute_type", "int8")),
        dry_run=args.dry_run,
    )

    out_mp4 = artifact_dir / f"{episode['episode_id']}.mp4"
    out_thumb = artifact_dir / f"{episode['episode_id']}_thumb.png"
    plan = assemble_episode_mp4(
        episode=episode,
        shot_clips=enhanced_clips,
        music_path=music_path,
        sfx_map=sfx_map,
        narration_items=narration_items,
        beats_data=beats_data,
        ass_path=ass_path,
        out_mp4=out_mp4,
        out_thumb=out_thumb,
        dry_run=args.dry_run,
    )

    manifest_out = artifact_dir / "artifact_manifest.json"
    manifest_out.write_text(
        json.dumps(
            {
                "episode_id": episode["episode_id"],
                "title": episode["title"],
                "mode": args.mode,
                "dry_run": args.dry_run,
                "gpu_profile": profile_name,
                "auto_publish": False,
                "summary": summary,
                "edit_plan": plan,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"[Done] Saved artifact bundle (never auto-published) -> {artifact_dir}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Zenkuro original anime fight Shorts orchestrator.")
    p.add_argument("episode", help="Path to episodes/*.yaml")
    p.add_argument(
        "--mode",
        choices=("validate", "test-5s", "keyframes", "animate", "post", "full"),
        default="full",
    )
    p.add_argument("--dry-run", action="store_true", help="Validate & emit workflow/edit plans with no GPU calls")
    p.add_argument("--approved", action="store_true", help="Confirm human approval after Step 2 keyframes")
    p.add_argument("--allow-synth-music", action="store_true", help="Allow procedural CC0 backing beat when ACE-Step 1.5 is not configured")
    p.add_argument("--gpu-profile", default=None, help="Override gpu_profiles.json key")
    p.add_argument("--vram-gb", type=float, default=None, help="Detected GPU VRAM in GB")
    p.add_argument("--comfy-url", default="http://127.0.0.1:8188", help="Headless ComfyUI server URL")
    p.add_argument("--out-dir", default="fight_runs", help="Base output directory")
    return p


def main() -> None:
    args = build_parser().parse_args()
    sys.exit(run_pipeline(args))


if __name__ == "__main__":
    main()
