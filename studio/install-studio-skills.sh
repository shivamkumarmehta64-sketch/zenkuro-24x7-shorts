#!/usr/bin/env bash
set -euo pipefail

# One-command installer for @ZenkuroAnime external studio repos & skills.
# Installs into $STUDIO_HOME (default: ~/zenkuro-studio) so this repo stays clean.

STUDIO_HOME="${STUDIO_HOME:-$HOME/zenkuro-studio}"
mkdir -p "$STUDIO_HOME"

clone_or_pull() {
  local name="$1"
  local url="$2"
  if [ -d "$STUDIO_HOME/$name/.git" ]; then
    echo "[update] $name"
    git -C "$STUDIO_HOME/$name" pull --ff-only || true
  else
    echo "[clone]  $name -> $STUDIO_HOME/$name"
    git clone --depth 1 "$url" "$STUDIO_HOME/$name"
  fi
}

echo "=== Installing @ZenkuroAnime Studio Stack into $STUDIO_HOME ==="
clone_or_pull "lemo-opuscar"          "https://github.com/lemomo-ai/lemo-opuscar.git"
clone_or_pull "pixelfx"               "https://github.com/patch-gg/pixelfx.git"
clone_or_pull "video-shotcraft"       "https://github.com/Vincentwei1021/video-shotcraft.git"
clone_or_pull "agnes-video-generator" "https://github.com/lcy362/agnes-video-generator.git"
clone_or_pull "youtube-agent-skill"   "https://github.com/Jakeschincariol/youtube-agent-skill.git"

echo ""
echo "=== Optional Python / Node packages ==="
echo "  Python (Manim + Librosa): pip install manim librosa scipy numpy soundfile"
echo "  3D Physics (R3F/Rapier):  npm install three @react-three/fiber @react-three/rapier"
echo "  Blender MCP:              uvx mcp-for-blender install-addon"
echo "  YT Agent Skills copy:     cp -r \"$STUDIO_HOME/youtube-agent-skill/skills/yt-\"* .claude/skills/"
echo "  Pixel FX quick check:     node \"$STUDIO_HOME/pixelfx/tools/render.mjs\" --help"
echo ""
echo "Done. Review studio/mcp.blender.example.json and colab/zenkuro_studio_gpu.ipynb next."
