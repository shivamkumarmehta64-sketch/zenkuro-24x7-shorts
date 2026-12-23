#!/usr/bin/env python3
"""Helper client for lcy362/agnes-video-generator anime fight scene generation.

Supports first-and-last-frame interpolation using safe 3:4 / 16:9 aspect ratios to avoid
the known upstream 9:16 rotation defect on agnes-video-2.5-* models, then prints or runs
the exact FFmpeg command to crop cleanly to 1080x1920 @ 30fps.
"""

from __future__ import annotations

import argparse
import json
import os
import urllib.error
import urllib.request

DEFAULT_SERVER = "http://127.0.0.1:8765"
SAFE_ASPECT_RATIOS = {"3:4", "16:9", "1:1"}


def normalize_aspect_ratio(requested: str) -> str:
    """Force safe ratio because 2.5-series upstream models have a known 9:16 rotation defect."""
    ratio = (requested or "3:4").strip()
    if ratio == "9:16":
        return "3:4"
    if ratio not in SAFE_ASPECT_RATIOS:
        return "3:4"
    return ratio


def build_fight_payload(
    prompt: str,
    start_frame_url: str = "",
    end_frame_url: str = "",
    aspect_ratio: str = "3:4",
    duration_sec: int = 5,
    model: str = "agnes-video-2.5-flash",
) -> dict:
    safe_ratio = normalize_aspect_ratio(aspect_ratio)
    mode = "keyframes" if (start_frame_url and end_frame_url) else "i2v" if start_frame_url else "t2v"
    payload = {
        "model": model,
        "mode": mode,
        "prompt": prompt,
        "aspect_ratio": safe_ratio,
        "duration": max(4, min(12, int(duration_sec))),
        "fast_retry": True,
        "metadata": {
            "channel": "@ZenkuroAnime",
            "requestedAspectRatio": aspect_ratio,
            "rotationWorkaroundApplied": aspect_ratio == "9:16",
            "containsSyntheticMedia": True,
        },
    }
    if start_frame_url:
        payload["first_frame"] = start_frame_url
    if end_frame_url:
        payload["last_frame"] = end_frame_url
    return payload


def build_ffmpeg_vertical_cmd(input_path: str, output_path: str, fps: int = 30) -> str:
    return (
        f'ffmpeg -y -i "{input_path}" '
        f'-vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps={fps}" '
        f'-c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 192k "{output_path}"'
    )


def submit_task(server: str, payload: dict, api_key: str = "") -> dict:
    url = f"{server.rstrip('/')}/api/tasks/simple"
    data = json.dumps(payload).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        return {"ok": False, "status": exc.code, "error": body, "retryable": exc.code == 503}


def main() -> None:
    parser = argparse.ArgumentParser(description="Agnes Video Generator anime fight helper.")
    parser.add_argument("--prompt", required=True, help="Fight choreography motion prompt")
    parser.add_argument("--start-frame", default="", help="Optional first-frame image URL/path")
    parser.add_argument("--end-frame", default="", help="Optional last-frame image URL/path")
    parser.add_argument("--aspect-ratio", default="3:4", help="Output aspect ratio (9:16 maps to safe 3:4)")
    parser.add_argument("--duration", type=int, default=5, help="Clip length 4-12s")
    parser.add_argument("--server", default=DEFAULT_SERVER, help="Agnes local/Colab server URL")
    parser.add_argument("--submit", action="store_true", help="POST task to running Agnes server")
    parser.add_argument("--in-file", default="Output/agnes_raw.mp4", help="FFmpeg input path preview")
    parser.add_argument("--out-file", default="Output/agnes_fight_9x16.mp4", help="FFmpeg 1080x1920 output path")
    args = parser.parse_args()

    payload = build_fight_payload(
        prompt=args.prompt,
        start_frame_url=args.start_frame,
        end_frame_url=args.end_frame,
        aspect_ratio=args.aspect_ratio,
        duration_sec=args.duration,
    )
    output = {
        "payload": payload,
        "ffmpegVerticalCropCmd": build_ffmpeg_vertical_cmd(args.in_file, args.out_file),
    }
    if args.submit:
        api_key = os.environ.get("AGNES_API_KEY", "")
        output["response"] = submit_task(args.server, payload, api_key=api_key)
    print(json.dumps(output, indent=2))


if __name__ == "__main__":
    main()
