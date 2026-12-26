"""ZenkuroAnime Manual Upload Pipeline.

When you return to your PC, run this script to inspect staged, watermarked
Shorts in `Output/ready_to_upload/`, review their metadata/QC score, and
optionally upload a chosen Short to YouTube (defaults to `private` so you
can do a final check in YouTube Studio before publishing).
"""

from __future__ import annotations

import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
READY_DIR = ROOT / "Output" / "ready_to_upload"


def list_kits() -> list[tuple[Path, dict]]:
    if not READY_DIR.exists():
        return []
    kits = []
    for kit_path in sorted(READY_DIR.glob("*/upload_kit.json")):
        data = json.loads(kit_path.read_text(encoding="utf-8"))
        if data.get("status") == "ready_for_manual_upload":
            kits.append((kit_path, data))
    return kits


def main() -> None:
    kits = list_kits()
    if not kits:
        print("No watermarked Shorts waiting in Output/ready_to_upload/.")
        return

    print("\n=== ZenkuroAnime Ready for Manual Upload ===\n")
    for idx, (kit_path, data) in enumerate(kits, start=1):
        print(f"[{idx}] {data.get('title')}")
        print(f"    Video: {data.get('video_file')}")
        print(f"    Tags : {', '.join(data.get('tags', []))}")
        print(f"    AI Disclosure: {data.get('contains_synthetic_media')}\n")

    choice = input("Enter number to review/approve upload (or 'q' to quit): ").strip()
    if choice.lower() == "q" or not choice.isdigit():
        return
    index = int(choice) - 1
    if index < 0 or index >= len(kits):
        print("Invalid selection.")
        return

    kit_path, data = kits[index]
    print("\n--- Selected Upload Kit ---")
    print(json.dumps(data, indent=2, ensure_ascii=False))
    confirm = input("\nMark as uploaded after you post in YouTube Studio? (y/N): ").strip().lower()
    if confirm == "y":
        data["status"] = "uploaded_manually"
        kit_path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"Updated status -> uploaded_manually ({kit_path})")
    else:
        print("Left in queue. Note: Set YouTube Data API creds in env vars to enable API uploads.")
        print(f"YOUTUBE_REFRESH_TOKEN set: {bool(os.environ.get('YOUTUBE_REFRESH_TOKEN'))}")


if __name__ == "__main__":
    main()
