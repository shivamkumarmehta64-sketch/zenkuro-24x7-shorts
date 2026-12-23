#!/usr/bin/env python3
"""Step 1: Validate episodes/*.yaml against schema, timing, character refs, and policy rules."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from pipeline.policy import check_episode_policy

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_PATH = ROOT / "episodes" / "schema" / "episode.schema.json"


def load_episode(path: Path) -> dict:
    raw = path.read_text(encoding="utf-8")
    if path.suffix.lower() == ".json":
        return json.loads(raw)
    try:
        import yaml
    except ImportError as exc:
        raise RuntimeError(
            "PyYAML is required to parse .yaml episode files. "
            "Install with: pip install -r pipeline/requirements.txt"
        ) from exc
    data = yaml.safe_load(raw)
    if not isinstance(data, dict):
        raise ValueError(f"{path}: top-level YAML document must be a mapping")
    return data


def _validate_with_schema(episode: dict, schema: dict) -> list[str]:
    try:
        from jsonschema import Draft202012Validator
    except ImportError:
        # Lightweight structural fallback if jsonschema isn't installed yet.
        errors: list[str] = []
        for req in schema.get("required", []):
            if req not in episode:
                errors.append(f"missing required field '{req}'")
        return errors
    validator = Draft202012Validator(schema)
    return [
        f"{'.'.join(str(p) for p in err.absolute_path) or '<root>'}: {err.message}"
        for err in sorted(validator.iter_errors(episode), key=lambda e: list(e.absolute_path))
    ]


def validate_episode_dict(episode: dict) -> tuple[bool, list[str], dict]:
    """Validate an episode dictionary. Returns (ok, errors, summary)."""
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    errors: list[str] = []
    errors.extend(_validate_with_schema(episode, schema))

    characters = episode.get("characters") or []
    char_ids = [c.get("id") for c in characters if isinstance(c, dict)]
    if len(char_ids) != len(set(char_ids)):
        errors.append("characters: duplicate character ids found")
    char_set = set(char_ids)

    shots = episode.get("shots") or []
    shot_ids = [s.get("id") for s in shots if isinstance(s, dict)]
    if len(shot_ids) != len(set(shot_ids)):
        errors.append("shots: duplicate shot ids found")

    total_sec = 0.0
    mode = episode.get("mode", "episode")
    for idx, shot in enumerate(shots):
        if not isinstance(shot, dict):
            continue
        dur = float(shot.get("duration_sec", 0.0))
        total_sec += dur
        if mode == "episode" and not (2.0 <= dur <= 4.0):
            errors.append(
                f"shots[{idx}].duration_sec ({dur}s): episode shots must be between 2.0s and 4.0s"
            )
        if mode == "test_5s" and not (4.0 <= dur <= 5.5):
            errors.append(
                f"shots[{idx}].duration_sec ({dur}s): test_5s shot must be between 4.0s and 5.5s"
            )
        for cid in shot.get("characters") or []:
            if cid not in char_set:
                errors.append(f"shots[{idx}].characters: unknown character id '{cid}'")

    if mode == "episode" and not (30.0 <= total_sec <= 45.0):
        errors.append(
            f"total shot duration ({total_sec:.1f}s): episode must total 30-45 seconds"
        )
    if mode == "test_5s":
        if len(shots) != 1:
            errors.append(f"test_5s mode must contain exactly 1 shot (found {len(shots)})")
        if not (4.0 <= total_sec <= 5.5):
            errors.append(f"test_5s total duration ({total_sec:.1f}s): expected ~5s (4.0-5.5s)")

    title = str(episode.get("title", ""))
    if len(title) > 52:
        errors.append(f"title length ({len(title)}) exceeds 52-char limit")
    if title.count("#Shorts") != 1 or not title.endswith("#Shorts"):
        errors.append("title must end with exactly one trailing '#Shorts'")

    narration = episode.get("narration") or {}
    for idx, line in enumerate(narration.get("lines") or []):
        if float(line.get("start_sec", 0.0)) >= total_sec:
            errors.append(
                f"narration.lines[{idx}].start_sec ({line.get('start_sec')}s) >= total duration ({total_sec:.1f}s)"
            )

    errors.extend(check_episode_policy(episode))

    summary = {
        "episode_id": episode.get("episode_id"),
        "title": title,
        "mode": mode,
        "characters": char_ids,
        "shot_count": len(shots),
        "total_duration_sec": round(total_sec, 2),
        "hit_beats": sum(1 for s in shots if s.get("hit_beat")),
        "unique_sfx": sorted({fx for s in shots for fx in (s.get("sfx") or [])}),
        "keyframe_model": (episode.get("style") or {}).get("keyframe_model"),
        "video_model": (episode.get("style") or {}).get("video_model"),
    }
    return len(errors) == 0, errors, summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate a Zenkuro fight Short episode YAML.")
    parser.add_argument("episode", help="Path to episodes/*.yaml")
    parser.add_argument("--json", action="store_true", help="Print JSON summary")
    args = parser.parse_args()

    path = Path(args.episode)
    episode = load_episode(path)
    ok, errors, summary = validate_episode_dict(episode)
    payload = {"ok": ok, "errors": errors, "summary": summary}

    if args.json:
        print(json.dumps(payload, indent=2))
    else:
        status = "PASS" if ok else "FAIL"
        print(f"[{status}] {path.name} — {summary['shot_count']} shots, {summary['total_duration_sec']}s ({summary['mode']})")
        for err in errors:
            print(f"  - {err}", file=sys.stderr)

    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
