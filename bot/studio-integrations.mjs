/**
 * ZENKURO Extended Studio Integrations Registry & Helpers
 *
 * Unifies:
 * - Google Colab GPU Worker (colab/zenkuro_studio_gpu.ipynb)
 * - Lemo Opuscar (lemomo-ai/lemo-opuscar — 99 film styles)
 * - Pixel FX (patch-gg/pixelfx — 244 pixel-art effects)
 * - Manim Community (ManimCommunity/manim — vertical power-scaling explainers)
 * - Librosa kick-band beat sync (30-180 Hz -> 30fps beats.json)
 * - Video ShotCraft (Vincentwei1021/video-shotcraft — 124 Remotion shot recipes)
 * - React Three Rapier (pmndrs/react-three-rapier — WASM 3D rigid-body physics)
 * - Blender MCP (ahujasid/mcp-for-blender — safe-mode localhost 3D scenes)
 * - Agnes Video Generator (lcy362/agnes-video-generator — anime fight scenes with 9:16 rotation fix)
 * - YouTube Agent Skills (Jakeschincariol/youtube-agent-skill — all 11 creator skills)
 */

export const STUDIO_TOOLS_REGISTRY = Object.freeze({
  google_colab_gpu: Object.freeze({
    id: 'google_colab_gpu',
    name: 'Google Colab GPU Worker',
    kind: 'compute_runtime',
    notebookPath: 'colab/zenkuro_studio_gpu.ipynb',
    skillPath: '.claude/skills/google-colab-gpu/SKILL.md',
    runtime: 'T4 / L4 / A100 GPU',
    executionTarget: 'colab',
  }),
  lemo_opuscar: Object.freeze({
    id: 'lemo_opuscar',
    name: 'Lemo Opuscar',
    kind: 'claude_skill_library',
    repoUrl: 'https://github.com/lemomo-ai/lemo-opuscar',
    skillPath: '.claude/skills/lemo-opuscar/SKILL.md',
    styleCount: 99,
    categories: 15,
    executionTarget: 'local_or_colab',
  }),
  pixelfx: Object.freeze({
    id: 'pixelfx',
    name: 'Pixel FX',
    kind: 'js_vfx_library',
    repoUrl: 'https://github.com/patch-gg/pixelfx',
    skillPath: '.claude/skills/pixelfx/SKILL.md',
    effectCount: 244,
    license: 'MIT',
    nearestNeighborRequired: true,
    executionTarget: 'local_or_colab',
  }),
  manim: Object.freeze({
    id: 'manim',
    name: 'Manim Community',
    kind: 'python_explainer_engine',
    repoUrl: 'https://github.com/ManimCommunity/manim',
    skillPath: '.claude/skills/manim/SKILL.md',
    templatePath: 'studio/manim_power_scale.py',
    executionTarget: 'colab_or_local',
  }),
  librosa_beat_sync: Object.freeze({
    id: 'librosa_beat_sync',
    name: 'Librosa Kick-Band Beat Sync',
    kind: 'audio_analysis',
    repoUrl: 'https://github.com/librosa/librosa',
    skillPath: '.claude/skills/librosa-beat-sync/SKILL.md',
    scriptPath: 'studio/librosa_beat_sync.py',
    kickBandHz: [30, 180],
    executionTarget: 'local_or_colab',
  }),
  video_shotcraft: Object.freeze({
    id: 'video_shotcraft',
    name: 'Video ShotCraft',
    kind: 'remotion_motion_skill',
    repoUrl: 'https://github.com/Vincentwei1021/video-shotcraft',
    skillPath: '.claude/skills/video-shotcraft/SKILL.md',
    recipeCount: 124,
    license: 'Apache-2.0',
    executionTarget: 'local_or_colab',
  }),
  react_three_rapier: Object.freeze({
    id: 'react_three_rapier',
    name: 'React Three Rapier',
    kind: 'wasm_3d_physics',
    repoUrl: 'https://github.com/pmndrs/react-three-rapier',
    skillPath: '.claude/skills/react-three-rapier/SKILL.md',
    templatePath: 'studio/react_three_rapier_scene.tsx',
    executionTarget: 'local_or_colab',
  }),
  blender_mcp: Object.freeze({
    id: 'blender_mcp',
    name: 'Blender MCP',
    kind: 'mcp_3d_server',
    repoUrl: 'https://github.com/ahujasid/mcp-for-blender',
    skillPath: '.claude/skills/blender-mcp/SKILL.md',
    configExamplePath: 'studio/mcp.blender.example.json',
    headlessTemplatePath: 'studio/blender_scene_template.py',
    packageName: 'mcp-for-blender',
    safeModeRequired: true,
    localhostOnly: true,
    executionTarget: 'local_or_headless_colab',
  }),
  agnes_video_generator: Object.freeze({
    id: 'agnes_video_generator',
    name: 'Agnes Video Generator',
    kind: 'ai_video_generator',
    repoUrl: 'https://github.com/lcy362/agnes-video-generator',
    skillPath: '.claude/skills/agnes-video-generator/SKILL.md',
    clientPath: 'studio/agnes_fight_client.py',
    model: 'agnes-video-2.5-flash',
    safeAspectRatios: ['3:4', '16:9', '1:1'],
    portraitRotationWorkaround: true,
    containsSyntheticMedia: true,
    executionTarget: 'colab_or_local',
  }),
  youtube_agent_skills: Object.freeze({
    id: 'youtube_agent_skills',
    name: 'YouTube Agent Skills',
    kind: 'channel_ops_skills_pack',
    repoUrl: 'https://github.com/Jakeschincariol/youtube-agent-skill',
    skillPath: '.claude/skills/youtube-agent-skills/SKILL.md',
    skillCount: 11,
    license: 'MIT',
    executionTarget: 'agent',
  }),
});

export const YOUTUBE_AGENT_SKILLS = Object.freeze([
  { id: 'yt-script', stage: 'preproduction', rule: '21 hook formulas, 0.0-1.7s cold open, seamless syntax loop' },
  { id: 'yt-package', stage: 'metadata', rule: 'Title+thumbnail paired lint, <=52 chars + single #Shorts' },
  { id: 'yt-edit', stage: 'edit', rule: 'Transcript EDL aligned with librosa kick-band & word boundaries' },
  { id: 'yt-comment', stage: 'engagement', rule: '4-pile triage + pin high-friction debate question' },
  { id: 'yt-plan', stage: 'strategy', rule: 'Weekly cadence respecting 45/35/20 franchise allocation' },
  { id: 'yt-viral', stage: 'research', rule: 'Channel-median outlier multiples (structure only, zero cloning)' },
  { id: 'yt-retention', stage: 'analytics', rule: 'Hook leak & drop-off reader isolated to bot-performance-memory' },
  { id: 'yt-shorts', stage: 'repurpose', rule: 'Self-contained 16-22s 1080x1920 cuts with fresh hook line' },
  { id: 'yt-seo', stage: 'metadata', rule: 'Search queries & tags placed in description/tags array' },
  { id: 'yt-chapters', stage: 'longform', rule: 'Validated chapter timestamps for optional 16:9 deep dives' },
  { id: 'yt-audit', stage: 'analytics', rule: 'End-to-end channel audit prioritizing ONE highest-leverage fix' },
]);

/**
 * Selects the recommended studio tool stack and runtime target for a given Short brief.
 */
export function resolveStudioPlan({
  formatId = 'character_spotlight',
  needsFightScene = false,
  needsPhysics3d = false,
  needsExplainerMath = false,
  needsPixelVfx = true,
  needsBlender3d = false,
} = {}) {
  const selectedTools = ['librosa_beat_sync', 'lemo_opuscar', 'youtube_agent_skills'];
  const shotRecipes = [];

  if (formatId === 'ranking') {
    shotRecipes.push('card-stack', 'text-as-mask');
    selectedTools.push('video_shotcraft');
  } else if (formatId === 'explainer_30s') {
    shotRecipes.push('spotlight-sweep');
    selectedTools.push('video_shotcraft');
  } else if (formatId === 'what_if' || formatId === 'character_spotlight') {
    shotRecipes.push('deck-deal-flyin', 'text-as-mask');
    selectedTools.push('video_shotcraft');
  }

  if (needsPixelVfx) selectedTools.push('pixelfx');
  if (needsExplainerMath || formatId === 'explainer_30s' || formatId === 'ranking') {
    selectedTools.push('manim');
  }
  if (needsPhysics3d) selectedTools.push('react_three_rapier');
  if (needsBlender3d) selectedTools.push('blender_mcp');
  if (needsFightScene) selectedTools.push('agnes_video_generator');

  const heavyGpuRecommended = needsFightScene || needsBlender3d || needsExplainerMath;
  if (heavyGpuRecommended) selectedTools.push('google_colab_gpu');

  return {
    formatId,
    executionTarget: heavyGpuRecommended ? 'google_colab_gpu' : 'github_actions_or_local',
    canvas: { width: 1080, height: 1920, fps: 30 },
    tools: [...new Set(selectedTools)],
    shotRecipes,
    beatSyncBand: 'kick_30_180hz',
    containsSyntheticMedia: true,
  };
}

/**
 * Converts librosa beat timestamps (seconds) into unique, sorted integer video frames.
 */
export function snapBeatGridFrames(beatTimesSec = [], fps = 30) {
  const safeFps = Math.max(1, Number(fps) || 30);
  if (!Array.isArray(beatTimesSec)) return [];
  const frames = new Set();
  for (const t of beatTimesSec) {
    const val = Number(t);
    if (Number.isFinite(val) && val >= 0) {
      frames.add(Math.round(val * safeFps));
    }
  }
  return [...frames].sort((a, b) => a - b);
}

/**
 * Builds a safe anime fight generation spec for lcy362/agnes-video-generator.
 * Automatically rewrites 9:16 -> 3:4 to avoid the known upstream 2.5-series rotation defect.
 */
export function buildAgnesFightSpec({
  prompt = '',
  startFrameUrl = '',
  endFrameUrl = '',
  aspectRatio = '9:16',
  durationSec = 5,
  model = 'agnes-video-2.5-flash',
} = {}) {
  const requested = String(aspectRatio || '9:16').trim();
  const safeAspectRatio = ['3:4', '16:9', '1:1'].includes(requested) ? requested : '3:4';
  const mode = startFrameUrl && endFrameUrl ? 'keyframes' : startFrameUrl ? 'i2v' : 't2v';
  const clampedDuration = Math.max(4, Math.min(12, Math.round(Number(durationSec) || 5)));

  return {
    provider: 'agnes-video-generator',
    repoUrl: 'https://github.com/lcy362/agnes-video-generator',
    model,
    mode,
    prompt: String(prompt || '').trim(),
    requestedAspectRatio: requested,
    aspectRatio: safeAspectRatio,
    rotationWorkaroundApplied: requested !== safeAspectRatio,
    durationSec: clampedDuration,
    fastRetry: true,
    containsSyntheticMedia: true,
    ffmpegVerticalCropFilter: 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30',
  };
}

/**
 * Enforces mandatory localhost-only + safe-mode guardrails on Blender MCP configs.
 */
export function validateBlenderMcpConfig(mcpConfig = {}) {
  const issues = [];
  const server = mcpConfig?.mcpServers?.blender;
  if (!server) {
    return { valid: false, issues: ['Missing mcpServers.blender configuration.'] };
  }
  const env = server.env || {};
  const host = String(env.BLENDER_HOST || '').trim();
  if (host !== '127.0.0.1' && host !== 'localhost') {
    issues.push(`BLENDER_HOST must be 127.0.0.1 or localhost (got "${host || 'unset'}"). Never expose unauthenticated Blender MCP.`);
  }
  if (String(env.SAFE_MODE || '').toLowerCase() !== 'true') {
    issues.push('SAFE_MODE must be set to "true" for Blender MCP.');
  }
  const args = Array.isArray(server.args) ? server.args : [];
  if (!args.some((a) => a === 'mcp-for-blender' || a === 'blender-mcp')) {
    issues.push('Blender MCP args must invoke mcp-for-blender (or legacy blender-mcp).');
  }
  return { valid: issues.length === 0, issues };
}
