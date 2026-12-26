"""ZenkuroAnime Trend Finder & Researcher.

Fetches trending anime topics from AniList GraphQL (free, no key) and
Anime News Network RSS, then uses Gemini API (gemini-3.5-flash-lite) to
research and write a ready-to-produce YouTube Shorts episode JSON.
"""

from __future__ import annotations

import json
import os
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
BRAIN_PATH = ROOT / "brain" / "zenkuro_brain.json"
QUEUE_DIR = ROOT / "Output" / "queue"
IDEAS_FILE = ROOT / "Output" / "ideas_log.json"


def load_brain() -> dict[str, Any]:
    return json.loads(BRAIN_PATH.read_text(encoding="utf-8"))


def fetch_anilist_trending(limit: int = 8) -> list[dict[str, str]]:
    query = """
    query ($perPage: Int) {
      Page(perPage: $perPage) {
        media(type: ANIME, sort: TRENDING_DESC) {
          title { romaji english }
          genres
          averageScore
          description(asHtml: false)
        }
      }
    }
    """
    payload = json.dumps({"query": query, "variables": {"perPage": limit}}).encode("utf-8")
    req = urllib.request.Request(
        "https://graphql.anilist.co",
        data=payload,
        headers={"Content-Type": "application/json", "User-Agent": "ZenkuroAnimeBot/1.0"},
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    results = []
    for item in data.get("data", {}).get("Page", {}).get("media", []):
        title = item["title"].get("english") or item["title"].get("romaji") or "Unknown"
        desc = re.sub(r"<[^>]+>", "", item.get("description") or "")[:240]
        results.append(
            {
                "source": "anilist",
                "title": title,
                "summary": f"Score: {item.get('averageScore')} | Genres: {', '.join(item.get('genres', [])[:3])} | {desc}",
            }
        )
    return results


def fetch_ann_rss(limit: int = 8) -> list[dict[str, str]]:
    url = load_brain()["sources"]["ann_rss"]
    req = urllib.request.Request(url, headers={"User-Agent": "ZenkuroAnimeBot/1.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        xml_bytes = resp.read()
    root = ET.fromstring(xml_bytes)
    results = []
    for item in root.findall("./channel/item")[:limit]:
        title = (item.findtext("title") or "").strip()
        desc = re.sub(r"<[^>]+>", "", item.findtext("description") or "").strip()[:240]
        if title:
            results.append({"source": "ann_rss", "title": title, "summary": desc})
    return results


def gather_trends() -> list[dict[str, str]]:
    trends: list[dict[str, str]] = []
    for fn in (fetch_anilist_trending, fetch_ann_rss):
        try:
            trends.extend(fn())
        except Exception as exc:
            print(f"[trend_finder] warning: {fn.__name__} failed: {exc}")
    return trends


def generate_episode_with_gemini(trends: list[dict[str, str]], brain: dict[str, Any]) -> dict[str, Any]:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY environment variable is not set.")

    from google import genai

    client = genai.Client(api_key=api_key)
    trends_text = "\n".join(f"- [{t['source']}] {t['title']}: {t['summary']}" for t in trends[:12])

    prompt = f"""You are the head writer for the YouTube Shorts channel **{brain['channel_name']}** ({brain['handle']}).

CHANNEL BRAIN RULES:
- Tone: {brain['content_rules']['tone']}
- Hook style: {brain['content_rules']['hook_style']}
- Word count: {brain['content_rules']['min_words']} to {brain['content_rules']['max_words']} words.
- Target video duration: {brain['video_spec']['target_duration_sec'][0]}-{brain['video_spec']['target_duration_sec'][1]} seconds.
- Must be transformative commentary/storytelling/news (never unverified leaks or piracy links).
- For `visual_prompt`, describe an **original anime-style scene** without naming copyrighted characters.

TODAY'S TRENDING ANIME DATA:
{trends_text}

Pick the single strongest, most viral-worthy topic and return ONLY valid JSON with these exact keys:
{{
  "topic": "short topic name",
  "source": "anilist or ann_rss",
  "title": "clickworthy YouTube Shorts title <= 70 chars",
  "hook": "opening 1-sentence hook (first 2 seconds)",
  "script": "full voiceover script (65-120 words, natural spoken English, no emojis)",
  "description": "2-sentence YouTube description with call to action",
  "hashtags": ["#anime", "#shorts", "#zenkuroanime"],
  "visual_prompt": "original anime-style vertical 9:16 scene description for AI video generation (no trademarked characters)",
  "music_mood": "e.g. dark phonk, cinematic orchestral, tense synthwave"
}}
"""
    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
    )
    raw = (response.text or "").strip()
    match = re.search(r"\{[\s\S]*\}", raw)
    if not match:
        raise ValueError(f"Gemini did not return JSON:\n{raw}")
    episode = json.loads(match.group(0))
    episode["id"] = datetime.now(timezone.utc).strftime("ep_%Y%m%d_%H%M%S")
    episode["created_at"] = datetime.now(timezone.utc).isoformat()
    episode["status"] = "draft"
    return episode


def save_episode(episode: dict[str, Any]) -> Path:
    QUEUE_DIR.mkdir(parents=True, exist_ok=True)
    out_path = QUEUE_DIR / f"{episode['id']}.json"
    out_path.write_text(json.dumps(episode, indent=2, ensure_ascii=False), encoding="utf-8")

    IDEAS_FILE.parent.mkdir(parents=True, exist_ok=True)
    history = json.loads(IDEAS_FILE.read_text(encoding="utf-8")) if IDEAS_FILE.exists() else []
    history.append({"id": episode["id"], "topic": episode.get("topic"), "title": episode.get("title"), "status": "draft"})
    IDEAS_FILE.write_text(json.dumps(history[-100:], indent=2, ensure_ascii=False), encoding="utf-8")
    return out_path


def main() -> None:
    brain = load_brain()
    trends = gather_trends()
    if not trends:
        raise RuntimeError("Could not fetch any trending anime topics.")
    print(f"[trend_finder] Fetched {len(trends)} trending items.")
    episode = generate_episode_with_gemini(trends, brain)
    path = save_episode(episode)
    print(f"[trend_finder] Saved draft episode: {path}")


if __name__ == "__main__":
    main()
