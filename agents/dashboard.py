"""ZenkuroAnime Command Center Dashboard Generator (Zero Dependencies).

Builds a clean, dark-mode Katran-style Kanban dashboard at `Output/dashboard.html`
from:
  - `Output/queue/*.json`
  - `Output/ready_to_upload/*/upload_kit.json`
  - `Output/qa-report.json`
  - `brain/zenkuro_brain.json`
"""

from __future__ import annotations

import html
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
BRAIN_PATH = ROOT / "brain" / "zenkuro_brain.json"
QUEUE_DIR = ROOT / "Output" / "queue"
READY_DIR = ROOT / "Output" / "ready_to_upload"
QA_REPORT_PATH = ROOT / "Output" / "qc-gate-report.json"
OUT_HTML = ROOT / "Output" / "dashboard.html"


def _read_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8-sig"))


def collect_state() -> dict[str, Any]:
    brain = _read_json(BRAIN_PATH, {"channel_name": "ZenkuroAnime", "handle": "@zenkuroanime"})
    qa_report = _read_json(QA_REPORT_PATH, [])

    columns: dict[str, list[dict[str, Any]]] = {
        "draft": [],
        "approved": [],
        "rejected": [],
        "ready": [],
        "uploaded": [],
    }

    if QUEUE_DIR.exists():
        for p in sorted(QUEUE_DIR.glob("*.json")):
            ep = _read_json(p, {})
            status = ep.get("status", "draft")
            if status in ("draft", "approved", "rejected"):
                columns[status].append(
                    {
                        "id": ep.get("id", p.stem),
                        "title": ep.get("title", p.stem),
                        "meta": f"QC: {ep.get('qc', {}).get('score', '—')}/10 | {ep.get('source', 'manual')}",
                        "reason": ep.get("qc", {}).get("reason", ""),
                    }
                )

    if READY_DIR.exists():
        for p in sorted(READY_DIR.glob("*/upload_kit.json")):
            kit = _read_json(p, {})
            bucket = "uploaded" if kit.get("status") == "uploaded_manually" else "ready"
            columns[bucket].append(
                {
                    "id": kit.get("id", p.parent.name),
                    "title": kit.get("title", p.parent.name),
                    "meta": f"Watermarked | AI Disclosure: {kit.get('contains_synthetic_media')}",
                    "reason": kit.get("video_file", ""),
                }
            )

    qa_items = qa_report if isinstance(qa_report, list) else []
    approved_cnt = sum(1 for r in qa_items if isinstance(r, dict) and r.get("status") == "approved")
    pass_rate = f"{(approved_cnt / len(qa_items) * 100):.0f}%" if qa_items else "—"

    return {
        "brain": brain,
        "columns": columns,
        "qa_total": len(qa_items),
        "pass_rate": pass_rate,
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
    }


def _render_cards(items: list[dict[str, Any]], empty_text: str) -> str:
    if not items:
        return f'<div class="empty">{html.escape(empty_text)}</div>'
    chunks = []
    for item in items:
        title = html.escape(str(item.get("title", "")))
        meta = html.escape(str(item.get("meta", "")))
        reason = html.escape(str(item.get("reason", "")))
        chunks.append(
            f'<div class="card">'
            f'<div class="card-title">{title}</div>'
            f'<div class="card-meta">{meta}</div>'
            + (f'<div class="card-reason">{reason}</div>' if reason else "")
            + "</div>"
        )
    return "\n".join(chunks)


def build_dashboard() -> Path:
    state = collect_state()
    c = state["columns"]
    brain = state["brain"]

    doc = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>{html.escape(brain.get('channel_name', 'ZenkuroAnime'))} — Command Center</title>
<style>
  :root {{
    --bg: #0b0d12; --panel: #131722; --card: #1a2030; --border: #262e42;
    --text: #e6ebf5; --muted: #8b95ad; --accent: #7c5cff; --ok: #22c55e; --bad: #ef4444; --warn: #f59e0b;
  }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; font-family: system-ui, -apple-system, Segoe UI, sans-serif; background: var(--bg); color: var(--text); padding: 24px; }}
  header {{ display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 20px; }}
  h1 {{ margin: 0; font-size: 1.4rem; }}
  .sub {{ color: var(--muted); font-size: 0.9rem; }}
  .stats {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 20px; }}
  .stat {{ background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 14px; }}
  .stat .label {{ color: var(--muted); font-size: 0.78rem; text-transform: uppercase; letter-spacing: .04em; }}
  .stat .val {{ font-size: 1.6rem; font-weight: 700; margin-top: 4px; }}
  .board {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; align-items: start; }}
  .col {{ background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 12px; min-height: 220px; }}
  .col h2 {{ margin: 0 0 10px; font-size: 0.9rem; display: flex; justify-content: space-between; align-items: center; }}
  .badge {{ font-size: 0.75rem; padding: 2px 8px; border-radius: 999px; background: var(--card); color: var(--muted); }}
  .card {{ background: var(--card); border: 1px solid var(--border); border-radius: 8px; padding: 10px; margin-bottom: 8px; }}
  .card-title {{ font-weight: 600; font-size: 0.9rem; margin-bottom: 4px; }}
  .card-meta {{ color: var(--muted); font-size: 0.78rem; }}
  .card-reason {{ color: #b7c0d6; font-size: 0.75rem; margin-top: 6px; word-break: break-word; }}
  .empty {{ color: var(--muted); font-size: 0.82rem; font-style: italic; padding: 12px 4px; }}
</style>
</head>
<body>
  <header>
    <div>
      <h1>{html.escape(brain.get('channel_name', 'ZenkuroAnime'))} — Command Center</h1>
      <div class="sub">{html.escape(brain.get('handle', '@zenkuroanime'))} · Katran-Style Shorts Pipeline · Cloud + Manual Upload Gate</div>
    </div>
    <div class="sub">Updated: {state['generated_at']}</div>
  </header>

  <section class="stats">
    <div class="stat"><div class="label">Drafts / Ideas</div><div class="val">{len(c['draft'])}</div></div>
    <div class="stat"><div class="label">Approved (QC ≥ 8)</div><div class="val" style="color:var(--ok)">{len(c['approved'])}</div></div>
    <div class="stat"><div class="label">QC Rejected</div><div class="val" style="color:var(--bad)">{len(c['rejected'])}</div></div>
    <div class="stat"><div class="label">Ready to Upload</div><div class="val" style="color:var(--warn)">{len(c['ready'])}</div></div>
    <div class="stat"><div class="label">Uploaded</div><div class="val" style="color:var(--accent)">{len(c['uploaded'])}</div></div>
    <div class="stat"><div class="label">QC Pass Rate</div><div class="val">{state['pass_rate']}</div></div>
  </section>

  <section class="board">
    <div class="col"><h2>Drafts / Ideas <span class="badge">{len(c['draft'])}</span></h2>{_render_cards(c['draft'], 'Run trend_finder.py or cloud workflow')}</div>
    <div class="col"><h2>QC Approved <span class="badge">{len(c['approved'])}</span></h2>{_render_cards(c['approved'], 'No approved scripts waiting')}</div>
    <div class="col"><h2>QC Rejected <span class="badge">{len(c['rejected'])}</span></h2>{_render_cards(c['rejected'], 'Clean record — nothing rejected')}</div>
    <div class="col"><h2>Ready to Upload <span class="badge">{len(c['ready'])}</span></h2>{_render_cards(c['ready'], 'Run video_editor.py to stage Shorts')}</div>
    <div class="col"><h2>Uploaded <span class="badge">{len(c['uploaded'])}</span></h2>{_render_cards(c['uploaded'], 'Mark items after posting in Studio')}</div>
  </section>
</body>
</html>
"""
    OUT_HTML.parent.mkdir(parents=True, exist_ok=True)
    OUT_HTML.write_text(doc, encoding="utf-8")

    # Write machine-readable manifest for Google Colab GPU runner
    manifest = {
        "generated_at": state["generated_at"],
        "approved": [item["id"] for item in c["approved"]],
        "rejected": [item["id"] for item in c["rejected"]],
        "draft": [item["id"] for item in c["draft"]],
    }
    manifest_path = QUEUE_DIR / "manifest.json"
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return OUT_HTML


if __name__ == "__main__":
    out = build_dashboard()
    print(f"[dashboard] Generated {out}")
