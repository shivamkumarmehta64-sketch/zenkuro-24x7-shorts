"""ZenkuroAnime QC Gatekeeper (Katran-style Quality & Safety Controller).

Evaluates a draft episode JSON against `brain/zenkuro_brain.json`:
1. Deterministic checks (word count, banned IP in visual_prompt, banned claims).
2. Optional Gemini LLM-as-a-Judge check (scores hook, originality, accuracy, pacing).
Writes pass/fail results into `Output/qa-report.json`.
"""

from __future__ import annotations

import argparse
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
BRAIN_PATH = ROOT / "brain" / "zenkuro_brain.json"
QA_REPORT_PATH = ROOT / "Output" / "qc-gate-report.json"


def load_brain() -> dict[str, Any]:
    return json.loads(BRAIN_PATH.read_text(encoding="utf-8"))


def deterministic_checks(episode: dict[str, Any], brain: dict[str, Any]) -> list[str]:
    issues: list[str] = []
    script = (episode.get("script") or "").strip()
    words = len(script.split())
    min_w = brain["content_rules"]["min_words"]
    max_w = brain["content_rules"]["max_words"]
    if words < min_w or words > max_w:
        issues.append(f"Script word count {words} outside allowed range [{min_w}, {max_w}].")

    visual = (episode.get("visual_prompt") or "").lower()
    for banned in brain["qc_rules"]["banned_ai_generation_ips"]:
        if banned in visual:
            issues.append(f"Copyright risk: visual_prompt references trademarked IP '{banned}'.")

    combined = f"{episode.get('title', '')} {script}".lower()
    for claim in brain["qc_rules"]["banned_claims"]:
        if claim in combined:
            issues.append(f"Policy risk: contains banned claim '{claim}'.")

    if not episode.get("hook"):
        issues.append("Missing opening hook.")
    return issues


def llm_judge(episode: dict[str, Any], brain: dict[str, Any]) -> dict[str, Any]:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        return {"score": 8, "reason": "GEMINI_API_KEY absent; passed deterministic checks only.", "llm_checked": False}

    from google import genai

    client = genai.Client(api_key=api_key)
    prompt = f"""Act as a strict YouTube Shorts Quality & Monetization Controller for {brain['channel_name']}.

Evaluate this draft episode JSON:
{json.dumps(episode, indent=2)}

Score from 1 to 10 on:
- Hook strength (first 2 seconds)
- Transformative originality / YouTube Partner Program safety
- Factual safety (no fake leaks)
- Shorts pacing & clarity

Return ONLY valid JSON:
{{"score": <int 1-10>, "reason": "<one concise sentence>"}}
"""
    response = client.models.generate_content(model="gemini-3.5-flash-lite", contents=prompt)
    raw = (response.text or "").strip()
    match = re.search(r"\{[\s\S]*\}", raw)
    if not match:
        return {"score": 0, "reason": "LLM judge returned invalid JSON.", "llm_checked": True}
    verdict = json.loads(match.group(0))
    verdict["llm_checked"] = True
    return verdict


def evaluate_episode(episode_path: Path, dry_run: bool = False) -> dict[str, Any]:
    brain = load_brain()
    episode = json.loads(episode_path.read_text(encoding="utf-8-sig"))
    issues = deterministic_checks(episode, brain)
    min_score = brain["qc_rules"]["min_pass_score"]

    if issues:
        result = {
            "id": episode.get("id", episode_path.stem),
            "title": episode.get("title"),
            "status": "rejected",
            "score": 0,
            "issues": issues,
            "reason": "; ".join(issues),
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }
    else:
        verdict = {"score": 8, "reason": "Dry-run deterministic pass.", "llm_checked": False} if dry_run else llm_judge(episode, brain)
        passed = int(verdict.get("score", 0)) >= min_score
        result = {
            "id": episode.get("id", episode_path.stem),
            "title": episode.get("title"),
            "status": "approved" if passed else "rejected",
            "score": verdict.get("score", 0),
            "issues": [] if passed else [f"Score {verdict.get('score')} below threshold {min_score}"],
            "reason": verdict.get("reason", ""),
            "llm_checked": verdict.get("llm_checked", False),
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }

    if not dry_run:
        episode["status"] = result["status"]
        episode["qc"] = result
        episode_path.write_text(json.dumps(episode, indent=2, ensure_ascii=False), encoding="utf-8")

        QA_REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
        report = json.loads(QA_REPORT_PATH.read_text(encoding="utf-8")) if QA_REPORT_PATH.exists() else []
        report.append(result)
        QA_REPORT_PATH.write_text(json.dumps(report[-200:], indent=2, ensure_ascii=False), encoding="utf-8")

    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="ZenkuroAnime QC Gatekeeper")
    parser.add_argument("episode", type=Path, help="Path to episode JSON file")
    parser.add_argument("--dry-run", action="store_true", help="Do not modify episode or qa-report.json")
    args = parser.parse_args()
    result = evaluate_episode(args.episode, dry_run=args.dry_run)
    print(json.dumps(result, indent=2))
    if result["status"] != "approved":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
