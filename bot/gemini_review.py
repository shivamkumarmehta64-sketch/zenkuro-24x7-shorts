#!/usr/bin/env python3
"""ZENKURO Gemini final-review bot (stdlib only).

Reads bench/review-input.json, asks Gemini to score hook/title/script,
writes bench/gemini-review.json. Key comes ONLY from GEMINI_API_KEY env
(GitHub Secrets at runtime) and is never printed or logged.
429 / missing key = soft exit 0 with a status file, no retry loop.
Public inputs only: titles/scripts/analytics summaries, never credentials.
"""
import json, os, sys, urllib.request, urllib.error
from datetime import datetime, timezone
from pathlib import Path

MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
IN = Path(sys.argv[1] if len(sys.argv) > 1 else "bench/review-input.json")
OUT = Path("bench/gemini-review.json")

def save(status, **kw):
    OUT.parent.mkdir(parents=True, exist_ok=True)
    data = {"status": status, "model": MODEL,
            "at": datetime.now(timezone.utc).isoformat(), **kw}
    OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False))
    print(f"gemini-review: {status}")
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a") as f:
            f.write(f"## Gemini review: {status}\n\n```json\n"
                    f"{json.dumps(data, indent=2, ensure_ascii=False)[:6000]}\n```\n")

def main():
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        save("skipped_no_key", note="Secret GEMINI_API_KEY not set/empty. Confirm secret NAME in repo Settings > Secrets > Actions.")
        return 0
    if not IN.exists():
        save("skipped_no_input", note=f"{IN} missing; Muse writes it before dispatch.")
        return 0
    payload_in = IN.read_text()[:12000]
    prompt = (
        "You are the final feedback reviewer for ZENKURO, a faceless anime "
        "Shorts channel (120 subs, median 17 views, winner bar 51). Rules: "
        "hook in first 2s (face/eye + spoken tension + 4-7 word text), "
        "named character + emotion, question title, scene-matched narration, "
        "13-20s punch or 35-45s VS or 57-60s story, loud audio, pinned "
        "binary vote question, original commentary, no copied footage/music, "
        "AI disclosure. Review the JSON input and reply ONLY with JSON: "
        '{"score":0-100,"verdict":"publish|fix|kill","top_3_fixes":[".."],'
        '"better_title":"..","better_hook_2s":"..","trend_angle":"..",'
        '"copyright_risk":"low|medium|high","why":"one line"}\n\nINPUT:\n'
        + payload_in)
    body = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 800,
                             "responseMimeType": "application/json"},
    }).encode()
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent",
        data=body, method="POST",
        headers={"Content-Type": "application/json", "x-goog-api-key": key})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            resp = json.loads(r.read())
    except urllib.error.HTTPError as e:
        if e.code == 429:
            save("rate_limited_429", note="Free quota hit; stop, retry tomorrow. No loop.")
            return 0
        save(f"http_{e.code}", note="Check model name GEMINI_MODEL / secret name. Key not logged.")
        return 0
    except Exception as e:  # network etc: soft fail, never block publish queue
        save("error", note=type(e).__name__)
        return 0
    try:
        text = resp["candidates"][0]["content"]["parts"][0]["text"]
        review = json.loads(text)
    except Exception:
        save("unparsable_response")
        return 0
    save("ok", review=review)
    return 0

if __name__ == "__main__":
    sys.exit(main())
