"""ZenkuroAnime Video Creator, Editor & Watermark Renderer.

Takes an approved episode JSON and a background video clip, generates a
voiceover with edge-tts, crops/scales to 1080x1920 (9:16), burns in the
@zenkuroanime watermark via FFmpeg, and outputs a ready-to-upload bundle
under `Output/ready_to_upload/<episode_id>/`.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import subprocess
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
BRAIN_PATH = ROOT / "brain" / "zenkuro_brain.json"
READY_DIR = ROOT / "Output" / "ready_to_upload"
CLIPS_DIR = ROOT / "clips"


def load_brain() -> dict[str, Any]:
    return json.loads(BRAIN_PATH.read_text(encoding="utf-8"))


async def _synthesize_edge_tts(text: str, voice: str, rate: str, out_mp3: Path) -> None:
    import edge_tts

    communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
    await communicate.save(str(out_mp3))


def generate_voiceover(script: str, brain: dict[str, Any], out_mp3: Path) -> Path:
    voice = brain["voice"]["default_voice"]
    rate = brain["voice"]["rate"]
    asyncio.run(_synthesize_edge_tts(script, voice, rate, out_mp3))
    return out_mp3


def get_duration(media_path: Path) -> float:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(media_path),
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return float(result.stdout.strip())


def escape_drawtext(text: str) -> str:
    return text.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")


def render_short(
    episode_path: Path,
    bg_video: Path,
    music_path: Path | None = None,
    audio_override: Path | None = None,
) -> Path:
    brain = load_brain()
    episode = json.loads(episode_path.read_text(encoding="utf-8-sig"))
    if episode.get("status") != "approved":
        raise RuntimeError(f"Refusing to render non-approved episode (status={episode.get('status')}).")

    ep_id = episode["id"]
    out_dir = READY_DIR / ep_id
    out_dir.mkdir(parents=True, exist_ok=True)

    voice_mp3 = audio_override or out_dir / "voiceover.mp3"
    if not audio_override:
        print(f"[video_editor] Generating voiceover with edge-tts...")
        generate_voiceover(episode["script"], brain, voice_mp3)

    duration = max(5.0, get_duration(voice_mp3) + 0.6)
    wm = brain["watermark"]
    wm_text = escape_drawtext(wm["text"])
    hook_text = escape_drawtext((episode.get("title") or "")[:55])
    w, h = brain["video_spec"]["width"], brain["video_spec"]["height"]
    fps = brain["video_spec"]["fps"]

    # 9:16 crop + scale + watermark + subtle top title bar
    vf = (
        f"scale={w}:{h}:force_original_aspect_ratio=increase,"
        f"crop={w}:{h},"
        f"fps={fps},"
        f"drawbox=x=0:y=0:w={w}:h=170:color=black@0.45:t=fill,"
        f"drawtext=text='{hook_text}':fontcolor=white:fontsize=44:x=(w-text_w)/2:y=68:shadowcolor=black@0.7:shadowx=2:shadowy=2,"
        f"drawtext=text='{wm_text}':fontcolor=white@{wm['opacity']}:fontsize={wm['font_size']}:x=w-tw-{wm['margin_x']}:y=h-th-{wm['margin_y']}:shadowcolor=black@0.8:shadowx=2:shadowy=2"
    )

    final_mp4 = out_dir / f"{ep_id}_watermarked.mp4"
    cmd = ["ffmpeg", "-y", "-stream_loop", "-1", "-i", str(bg_video), "-i", str(voice_mp3)]

    if music_path and music_path.exists():
        cmd += ["-stream_loop", "-1", "-i", str(music_path)]
        filter_complex = (
            f"[0:v]{vf}[v];"
            f"[1:a]volume=1.0[va];"
            f"[2:a]volume=0.14[ma];"
            f"[va][ma]amix=inputs=2:duration=first:dropout_transition=2[a]"
        )
        cmd += ["-filter_complex", filter_complex, "-map", "[v]", "-map", "[a]"]
    else:
        cmd += ["-vf", vf, "-map", "0:v", "-map", "1:a"]

    cmd += [
        "-t",
        f"{duration:.2f}",
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "22",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        str(final_mp4),
    ]

    print(f"[video_editor] Rendering {duration:.1f}s 9:16 watermarked Short -> {final_mp4}")
    subprocess.run(cmd, check=True)

    upload_kit = {
        "id": ep_id,
        "video_file": str(final_mp4),
        "title": episode.get("title"),
        "description": f"{episode.get('description', '')}\n\n{' '.join(episode.get('hashtags', []))}",
        "tags": [t.lstrip("#") for t in episode.get("hashtags", [])],
        "privacy_default": "private",
        "contains_synthetic_media": bool(brain["qc_rules"]["youtube_disclosure_required"]),
        "status": "ready_for_manual_upload",
    }
    kit_path = out_dir / "upload_kit.json"
    kit_path.write_text(json.dumps(upload_kit, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"[video_editor] Upload kit staged at {kit_path}")
    return final_mp4


def main() -> None:
    parser = argparse.ArgumentParser(description="ZenkuroAnime Video Editor & Watermarker")
    parser.add_argument("episode", type=Path, help="Path to approved episode JSON")
    parser.add_argument("--bg", type=Path, required=True, help="Background .mp4 clip")
    parser.add_argument("--music", type=Path, default=None, help="Optional royalty-free background music")
    parser.add_argument("--audio", type=Path, default=None, help="Optional pre-generated voiceover audio")
    args = parser.parse_args()
    render_short(args.episode, args.bg, music_path=args.music, audio_override=args.audio)


if __name__ == "__main__":
    main()
