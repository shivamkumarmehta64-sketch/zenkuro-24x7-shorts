"""Steps 4 & 6: RIFE interpolation, Real-ESRGAN anime upscale, and beat-synced FFmpeg editor."""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path
from typing import Any


def snap_to_nearest_beat(target_sec: float, beat_times_sec: list[float], max_shift_sec: float = 0.25) -> float:
    """Snap a shot hit timestamp to the closest kick beat within max_shift_sec."""
    if not beat_times_sec:
        return target_sec
    closest = min(beat_times_sec, key=lambda b: abs(b - target_sec))
    return closest if abs(closest - target_sec) <= max_shift_sec else target_sec


def build_shot_video_filter(shot: dict[str, Any], target_w: int = 1080, target_h: int = 1920, fps: int = 30) -> str:
    """Build FFmpeg filter chain for vertical fit, camera shake, impact flash, and speed ramp."""
    dur = float(shot.get("duration_sec", 3.0))
    fx = shot.get("fx") or {}
    shake = float(fx.get("shake", 0.0))
    flash = float(fx.get("flash", 0.0))
    ramp = shot.get("speed_ramp") or {}

    filters = [
        f"scale={target_w}:{target_h}:force_original_aspect_ratio=increase",
        f"crop={target_w}:{target_h}",
        "setsar=1",
        f"fps={fps}",
    ]

    if shake > 0.05:
        amp_x = max(2, int(round(shake * 18)))
        amp_y = max(4, int(round(amp_x * (target_h / target_w))))
        filters.append(
            f"crop=w=iw-{amp_x * 2}:h=ih-{amp_y * 2}"
            f":x='{amp_x}+{amp_x}*sin(t*58)'"
            f":y='{amp_y}+{amp_y}*cos(t*47)'"
        )
        filters.append(f"scale={target_w}:{target_h}")
        filters.append("setsar=1")

    if ramp.get("enabled"):
        slow = max(0.35, min(1.0, float(ramp.get("slow_factor", 0.5))))
        if slow < 0.99:
            impact_t = round(dur * float(ramp.get("impact_at_ratio", 0.6)), 3)
            # Mild slow-mo stretch around impact window via PTS expression.
            filters.append(
                f"setpts='if(between(T,{impact_t:.3f},{impact_t + 0.45:.3f}),PTS*{1.0 / slow:.3f},PTS)'"
            )
            filters.append(f"fps={fps}")

    if flash > 0.1:
        impact_t = round(dur * float(ramp.get("impact_at_ratio", 0.55)), 3)
        strength = min(0.85, round(flash * 0.75, 2))
        filters.append(
            f"eq=brightness='{strength}*between(t,{impact_t:.3f},{impact_t + 0.09:.3f})':eval=frame"
        )

    filters.append(f"trim=duration={dur:.3f},setpts=PTS-STARTPTS,format=yuv420p")
    return ",".join(filters)


def interpolate_and_upscale(
    raw_clip: Path,
    enhanced_clip: Path,
    *,
    profile: dict[str, Any],
    dry_run: bool = False,
) -> Path:
    """Apply Practical-RIFE smoothing + Real-ESRGAN Anime 6B upscale when GPU binaries are present."""
    if dry_run:
        print(f"[Enhance] DRY-RUN RIFE(scale={profile.get('rife_scale')}) + Real-ESRGAN(tile={profile.get('esrgan_tile')}) -> {enhanced_clip.name}")
        return enhanced_clip

    enhanced_clip.parent.mkdir(parents=True, exist_ok=True)
    current = raw_clip

    rife_cmd = os.environ.get("RIFE_BIN")
    if rife_cmd:
        rife_out = enhanced_clip.with_suffix(".rife.mp4")
        subprocess.run([rife_cmd, "-i", str(current), "-o", str(rife_out), "-s", str(profile.get("rife_scale", 0.5))], check=True)
        current = rife_out

    esrgan_cmd = os.environ.get("REALESRGAN_BIN")
    if esrgan_cmd:
        upscaled_out = enhanced_clip.with_suffix(".esrgan.mp4")
        tile = str(profile.get("esrgan_tile", 256))
        subprocess.run([esrgan_cmd, "-i", str(current), "-o", str(upscaled_out), "-n", "realesrgan-x4plus-anime", "-t", tile], check=True)
        current = upscaled_out

    if current != enhanced_clip:
        shutil.copy2(current, enhanced_clip)
    return enhanced_clip


def assemble_episode_mp4(
    *,
    episode: dict[str, Any],
    shot_clips: list[Path],
    music_path: Path | None,
    sfx_map: dict[str, Path],
    narration_items: list[dict[str, Any]],
    beats_data: dict[str, Any],
    ass_path: Path | None,
    out_mp4: Path,
    out_thumb: Path,
    dry_run: bool = False,
) -> dict[str, Any]:
    """Assemble final 1080x1920 MP4 + thumbnail with beat-aligned SFX, narration, and captions."""
    fps = int(episode.get("fps", 30))
    shots = episode["shots"]
    beat_times = [float(b) for b in (beats_data.get("beatTimesSec") or [])]

    timeline: list[dict[str, Any]] = []
    cursor = 0.0
    for idx, shot in enumerate(shots):
        dur = float(shot["duration_sec"])
        hit_sec = cursor + dur * float((shot.get("speed_ramp") or {}).get("impact_at_ratio", 0.55))
        if shot.get("hit_beat"):
            hit_sec = snap_to_nearest_beat(hit_sec, beat_times)
        timeline.append(
            {
                "id": shot["id"],
                "start_sec": round(cursor, 3),
                "duration_sec": dur,
                "hit_sec": round(hit_sec, 3),
                "hit_beat": bool(shot.get("hit_beat")),
                "sfx": shot.get("sfx") or [],
                "filter": build_shot_video_filter(shot, 1080, 1920, fps=fps),
                "clip": str(shot_clips[idx]) if idx < len(shot_clips) else "",
            }
        )
        cursor += dur

    total_sec = round(cursor, 3)
    plan = {
        "episode_id": episode["episode_id"],
        "resolution": "1080x1920",
        "fps": fps,
        "total_duration_sec": total_sec,
        "shots": timeline,
        "music": str(music_path) if music_path else None,
        "captions": str(ass_path) if ass_path else None,
        "out_mp4": str(out_mp4),
        "out_thumb": str(out_thumb),
    }

    if dry_run:
        print(f"[FFmpeg] DRY-RUN assembled edit plan ({total_sec}s, {len(timeline)} shots) -> {out_mp4.name}")
        return plan

    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg not found on PATH; install FFmpeg >= 6.1 to render final MP4.")

    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    work_dir = out_mp4.parent / "_work"
    work_dir.mkdir(parents=True, exist_ok=True)

    processed_clips: list[Path] = []
    for idx, entry in enumerate(timeline):
        src = Path(entry["clip"])
        dst = work_dir / f"seg_{idx:02d}.mp4"
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", str(src),
                "-vf", entry["filter"],
                "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "18",
                str(dst),
            ],
            check=True,
        )
        processed_clips.append(dst)

    concat_txt = work_dir / "concat.txt"
    concat_txt.write_text(
        "\n".join(f"file '{p.resolve().as_posix()}'" for p in processed_clips) + "\n",
        encoding="utf-8",
    )
    video_only = work_dir / "video_only.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_txt), "-c", "copy", str(video_only)],
        check=True,
    )

    # Mix music + beat-aligned SFX + narration.
    ffmpeg_inputs = ["-i", str(video_only)]
    filter_parts: list[str] = []
    mix_labels: list[str] = []
    input_idx = 1

    if music_path and music_path.is_file():
        ffmpeg_inputs.extend(["-stream_loop", "-1", "-i", str(music_path)])
        filter_parts.append(f"[{input_idx}:a]atrim=duration={total_sec:.3f},volume=0.42[mus]")
        mix_labels.append("[mus]")
        input_idx += 1

    for entry in timeline:
        for sfx_name in entry["sfx"]:
            sfx_file = sfx_map.get(sfx_name)
            if not sfx_file or not sfx_file.is_file():
                continue
            delay_ms = max(0, int(round(entry["hit_sec"] * 1000)))
            ffmpeg_inputs.extend(["-i", str(sfx_file)])
            lbl = f"[sfx{input_idx}]"
            filter_parts.append(f"[{input_idx}:a]adelay={delay_ms}|{delay_ms},volume=0.85{lbl}")
            mix_labels.append(lbl)
            input_idx += 1

    for item in narration_items:
        wav_file = Path(item["wav"])
        if not wav_file.is_file():
            continue
        delay_ms = max(0, int(round(float(item["start_sec"]) * 1000)))
        ffmpeg_inputs.extend(["-i", str(wav_file)])
        lbl = f"[nar{input_idx}]"
        filter_parts.append(f"[{input_idx}:a]adelay={delay_ms}|{delay_ms},volume=1.15{lbl}")
        mix_labels.append(lbl)
        input_idx += 1

    vf_final = []
    if ass_path and ass_path.is_file():
        escaped = str(ass_path.resolve()).replace("\\", "/").replace(":", r"\:").replace("'", r"\'")
        vf_final.extend(["-vf", f"ass='{escaped}'"])

    cmd = ["ffmpeg", "-y", *ffmpeg_inputs]
    if mix_labels:
        amix = (
            f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:normalize=0,"
            "aformat=sample_rates=48000:channel_layouts=stereo,"
            "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]"
        )
        filter_parts.append(amix)
        cmd.extend(["-filter_complex", ";".join(filter_parts), "-map", "0:v", "-map", "[aout]"])
    else:
        cmd.extend(["-map", "0:v"])

    cmd.extend([
        *vf_final,
        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-t", f"{total_sec:.3f}",
        "-movflags", "+faststart",
        str(out_mp4),
    ])
    subprocess.run(cmd, check=True)

    thumb_sec = round(total_sec * 0.45, 2)
    subprocess.run(
        ["ffmpeg", "-y", "-ss", str(thumb_sec), "-i", str(out_mp4), "-frames:v", "1", "-update", "1", "-q:v", "2", str(out_thumb)],
        check=True,
    )
    return plan
