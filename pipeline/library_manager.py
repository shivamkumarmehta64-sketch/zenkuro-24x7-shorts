"""Reuse-first manager for library/ music and SFX assets + manifest.json."""

from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
LIBRARY_DIR = ROOT / "library"
MANIFEST_PATH = LIBRARY_DIR / "manifest.json"
REQUIRED_FIELDS = ("prompt", "seed", "model", "license", "date")


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _tokens(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9]+", text.lower()) if len(t) > 2}


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


class LibraryManager:
    def __init__(self, library_dir: Path = LIBRARY_DIR):
        self.library_dir = Path(library_dir)
        self.manifest_path = self.library_dir / "manifest.json"

    def load(self) -> dict[str, Any]:
        if not self.manifest_path.exists():
            return {
                "schema_version": 1,
                "updated_at": _utc_now_iso(),
                "policy": "reuse_before_generate",
                "entries": [],
            }
        return json.loads(self.manifest_path.read_text(encoding="utf-8"))

    def save(self, manifest: dict[str, Any]) -> None:
        self.library_dir.mkdir(parents=True, exist_ok=True)
        manifest["updated_at"] = _utc_now_iso()
        self.manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    def find_reusable(
        self,
        kind: str,
        prompt: str,
        reuse_tag: str | None = None,
        min_duration_sec: float | None = None,
        min_similarity: float = 0.65,
        require_file_exists: bool = True,
    ) -> dict[str, Any] | None:
        """Return an existing matching library entry before generating new audio."""
        manifest = self.load()
        target_tokens = _tokens(prompt)
        best_entry: dict[str, Any] | None = None
        best_score = 0.0

        for entry in manifest.get("entries") or []:
            if entry.get("kind") != kind:
                continue
            file_path = self.library_dir / str(entry.get("file", ""))
            if require_file_exists and not file_path.is_file():
                continue
            if min_duration_sec is not None:
                entry_dur = float(entry.get("duration_sec") or 0.0)
                if entry_dur > 0 and entry_dur < min_duration_sec:
                    continue

            if reuse_tag and entry.get("reuse_tag") == reuse_tag:
                return entry

            entry_tokens = _tokens(str(entry.get("prompt", "")))
            if not target_tokens or not entry_tokens:
                continue
            jaccard = len(target_tokens & entry_tokens) / len(target_tokens | entry_tokens)
            if jaccard >= min_similarity and jaccard > best_score:
                best_score = jaccard
                best_entry = entry

        return best_entry

    def register(
        self,
        *,
        kind: str,
        file_path: Path,
        prompt: str,
        seed: int,
        model: str,
        license_name: str,
        duration_sec: float,
        reuse_tag: str | None = None,
        bpm: int | None = None,
        date: str | None = None,
    ) -> dict[str, Any]:
        """Validate required provenance metadata and record asset in manifest.json."""
        if kind not in ("music", "sfx"):
            raise ValueError(f"Unsupported library kind: {kind}")

        rel_path = file_path.resolve().relative_to(self.library_dir.resolve()).as_posix()
        digest = sha256_file(file_path) if file_path.is_file() else ""
        entry_id = f"{kind}_{hashlib.sha1(f'{rel_path}:{seed}'.encode()).hexdigest()[:10]}"
        entry: dict[str, Any] = {
            "id": entry_id,
            "kind": kind,
            "file": rel_path,
            "prompt": prompt,
            "seed": int(seed),
            "model": model,
            "license": license_name,
            "duration_sec": round(float(duration_sec), 3),
            "date": date or _utc_now_iso(),
            "sha256": digest,
        }
        if reuse_tag:
            entry["reuse_tag"] = reuse_tag
        if bpm is not None:
            entry["bpm"] = int(bpm)

        for field in REQUIRED_FIELDS:
            if entry.get(field) in (None, ""):
                raise ValueError(f"Library manifest entry missing required field '{field}'")

        manifest = self.load()
        entries = [e for e in (manifest.get("entries") or []) if e.get("file") != rel_path]
        entries.append(entry)
        manifest["entries"] = entries
        self.save(manifest)
        return entry
