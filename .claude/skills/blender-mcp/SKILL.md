---
name: "blender-mcp"
description: >
  Control Blender from Claude via ahujasid/mcp-for-blender (formerly blender-mcp)
  and headless bpy scripts to build dramatic 3D anime environments, monoliths,
  volumetric auras, and camera flythroughs. Includes mandatory safe-mode guardrails.
---

# Blender MCP Skill (`ahujasid/mcp-for-blender`)

- **Upstream Repo:** https://github.com/ahujasid/mcp-for-blender
- **Package:** `uvx mcp-for-blender` (formerly `blender-mcp` — existing `uvx blender-mcp` configs keep working)
- **Example MCP Config:** `studio/mcp.blender.example.json`
- **Headless Template (Colab / CI):** `studio/blender_scene_template.py`

## Setup
```bash
# 1. Install uv (official installer)
curl -LsSf https://astral.sh/uv/install.sh | sh

# 2. Register MCP server with Claude Code
claude mcp add blender uvx mcp-for-blender

# 3. Install the Blender addon (enable "Interface: MCP for Blender" in Preferences)
uvx mcp-for-blender install-addon
```

## Security & Safe-Mode Guardrails (MANDATORY)
- Blender MCP exposes an **unauthenticated local socket** that can execute arbitrary Python inside Blender.
- **Bind strictly to `127.0.0.1`** — never expose the Blender MCP port on `0.0.0.0` or the public internet.
- **Save `.blend` files before running agent-generated scripts.**
- Only run **one** MCP client instance at a time against a running Blender session.
- For unattended Google Colab / batch rendering, prefer headless `blender --background --python studio/blender_scene_template.py` instead of opening a live MCP socket.

## Render Spec for @ZenkuroAnime
- Resolution: `1080x1920`, `30 fps`, color management `AgX`, obsidian world `#080A12`, crimson area rim `#FF2D38`.
