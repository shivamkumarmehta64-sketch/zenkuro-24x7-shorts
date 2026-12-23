/**
 * ZENKURO Claude Video Skills Motion, Safe-Zone, Rubric & Channel Alignment Engine
 *
 * Synthesizes patterns from:
 * - NiazMorshed2007/reanimate (spring physics + 2.2s-3.8s visual reset beats)
 * - remotion-dev/skills (frame-deterministic 1080x1920 30fps timeline math)
 * - social-media-skills/remotion-shorts-skill (YouTube Shorts UI safe zone + procedural SFX)
 * - AgriciDaniel/claude-shorts (5-dimension viral rubric + word-boundary cut snapping)
 * - @ZenkuroAnime live channel study (<=52 char clean titles + 80/20 franchise focus)
 */
export {
  STUDIO_TOOLS_REGISTRY,
  YOUTUBE_AGENT_SKILLS,
  resolveStudioPlan,
  snapBeatGridFrames,
  buildAgnesFightSpec,
  validateBlenderMcpConfig,
} from './studio-integrations.mjs';

export const SHORTS_CANVAS = Object.freeze({
  width: 1080,
  height: 1920,
  fps: 30,
});

// YouTube Shorts UI Safe Zone (remotion-shorts-skill best practices)
// Keeps kinetic captions & HUD clear of top search/status bar, right action rail (150px), and bottom channel/caption area (460px).
export const SHORTS_SAFE_ZONE = Object.freeze({
  leftPx: 72,
  rightPx: 930,
  topPx: 230,
  bottomPx: 1460,
  maxLineChars: 28,
  maxLinesPerBeat: 2,
});

// Reverse-engineered spring presets (inspired by NiazMorshed2007/reanimate)
export const REANIMATE_SPRING_PRESETS = Object.freeze({
  overshoot_punch: {
    id: 'overshoot_punch',
    label: 'Overshoot Punch-In (Hook 0.0s-1.7s)',
    stiffness: 260,
    damping: 16,
    mass: 1.0,
    fromScale: 1.0,
    toScale: 1.13,
    impactFlashFrames: 2,
  },
  whip_pan_snap: {
    id: 'whip_pan_snap',
    label: 'Whip-Pan Beat Cut (2.8s Visual Reset)',
    stiffness: 320,
    damping: 22,
    mass: 0.9,
    fromScale: 1.02,
    toScale: 1.11,
    impactFlashFrames: 1,
  },
  impact_flash_drop: {
    id: 'impact_flash_drop',
    label: 'Sakuga Impact-Frame Bass Drop',
    stiffness: 410,
    damping: 14,
    mass: 0.85,
    fromScale: 1.0,
    toScale: 1.16,
    impactFlashFrames: 3,
  },
  kinetic_stagger_reveal: {
    id: 'kinetic_stagger_reveal',
    label: 'Kinetic Word Stagger Reveal',
    stiffness: 220,
    damping: 20,
    mass: 1.0,
    fromScale: 0.96,
    toScale: 1.06,
    impactFlashFrames: 0,
  },
  zero_drift_parallax: {
    id: 'zero_drift_parallax',
    label: 'Zero-Drift Cold Aura Parallax',
    stiffness: 150,
    damping: 24,
    mass: 1.1,
    fromScale: 1.0,
    toScale: 1.09,
    impactFlashFrames: 0,
  },
});

export function interpolateClamped(frame, inStart, inEnd, outStart, outEnd) {
  if (inEnd === inStart) return outEnd;
  const t = Math.max(0, Math.min(1, (Number(frame) - inStart) / (inEnd - inStart)));
  return outStart + (outEnd - outStart) * t;
}

/**
 * Deterministic damped harmonic spring evaluator (0 -> 1 with realistic overshoot).
 * Matches Remotion spring() + Reanimate motion curves with zero runtime dependencies.
 */
export function computeReanimateSpring({
  frame = 0,
  fps = 30,
  stiffness = 260,
  damping = 16,
  mass = 1.0,
} = {}) {
  const f = Math.max(0, Number(frame) || 0);
  if (f === 0) return 0;
  const t = f / Math.max(1, Number(fps) || 30);
  const omega0 = Math.sqrt(Math.max(1, stiffness) / Math.max(0.1, mass));
  const zeta = Math.max(0.05, damping) / (2 * Math.sqrt(Math.max(1, stiffness) * Math.max(0.1, mass)));
  if (zeta < 1) {
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    const envelope = Math.exp(-zeta * omega0 * t);
    const val = 1 - envelope * (Math.cos(omegaD * t) + (zeta * omega0 / omegaD) * Math.sin(omegaD * t));
    return Number(val.toFixed(5));
  }
  const val = 1 - Math.exp(-omega0 * t) * (1 + omega0 * t);
  return Number(val.toFixed(5));
}

/**
 * Builds deterministic 2.2s - 3.8s visual reset beats across a Short (reanimate + remotion-dev/skills).
 */
export function buildVisualResetSchedule({
  durationSec = 28,
  fps = 30,
  formatId = 'character_spotlight',
} = {}) {
  const dur = Math.max(14, Math.min(58, Number(durationSec) || 28));
  const presetCycleByFormat = {
    ranking: ['overshoot_punch', 'impact_flash_drop', 'whip_pan_snap', 'kinetic_stagger_reveal'],
    explainer_30s: ['overshoot_punch', 'kinetic_stagger_reveal', 'zero_drift_parallax', 'whip_pan_snap'],
    character_spotlight: ['overshoot_punch', 'impact_flash_drop', 'zero_drift_parallax', 'whip_pan_snap'],
    what_if: ['overshoot_punch', 'zero_drift_parallax', 'whip_pan_snap', 'impact_flash_drop'],
    trivia: ['overshoot_punch', 'whip_pan_snap', 'kinetic_stagger_reveal', 'impact_flash_drop'],
    mini_story: ['overshoot_punch', 'zero_drift_parallax', 'kinetic_stagger_reveal', 'impact_flash_drop'],
  };
  const cycle = presetCycleByFormat[formatId] || presetCycleByFormat.character_spotlight;
  const beats = [];
  let cursor = 0;
  let index = 0;

  while (cursor < dur - 0.5) {
    // Hook beat is strictly 0.0s -> 1.7s pattern interrupt; subsequent beats cycle cleanly between 2.4s and 3.4s
    const rawStep = index === 0 ? 1.7 : 2.6 + ((index % 3) * 0.35);
    const endSec = Math.min(dur, Number((cursor + rawStep).toFixed(2)));
    const presetKey = cycle[index % cycle.length];
    const preset = REANIMATE_SPRING_PRESETS[presetKey];
    beats.push({
      beatIndex: index,
      role: index === 0 ? 'pattern_interrupt_hook' : endSec >= dur - 0.2 ? 'seamless_loop_closer' : 'visual_reset_beat',
      startSec: Number(cursor.toFixed(2)),
      endSec,
      durationSec: Number((endSec - cursor).toFixed(2)),
      startFrame: Math.round(cursor * fps),
      endFrame: Math.round(endSec * fps),
      presetId: preset.id,
      fromScale: preset.fromScale,
      toScale: preset.toScale,
      impactFlashFrames: preset.impactFlashFrames,
      sfxCue: index === 0 ? 'hook_slam' : preset.impactFlashFrames >= 2 ? 'sub_bass_drop' : 'whoosh_cut',
    });
    cursor = endSec;
    index += 1;
  }

  return {
    canvas: SHORTS_CANVAS,
    formatId,
    totalDurationSec: dur,
    totalFrames: Math.round(dur * fps),
    averageBeatIntervalSec: beats.length > 1
      ? Number(((dur - 1.7) / Math.max(1, beats.length - 1)).toFixed(2))
      : dur,
    beats,
  };
}

/**
 * Validates caption placement against YouTube Shorts 1080x1920 UI Safe Zone (remotion-shorts-skill).
 */
export function validateShortsSafeZone({
  captions = [],
  boxX = 100,
  boxY = 1220,
  boxWidth = 800,
  fontSizePx = 64,
} = {}) {
  const issues = [];
  if (boxX < SHORTS_SAFE_ZONE.leftPx) {
    issues.push(`Caption left edge ${boxX}px encroaches left margin (< ${SHORTS_SAFE_ZONE.leftPx}px)`);
  }
  if (boxX + boxWidth > SHORTS_SAFE_ZONE.rightPx) {
    issues.push(`Caption right edge ${boxX + boxWidth}px collides with YouTube Shorts right rail (> ${SHORTS_SAFE_ZONE.rightPx}px)`);
  }
  if (boxY < SHORTS_SAFE_ZONE.topPx) {
    issues.push(`Caption top ${boxY}px collides with top Shorts overlay (< ${SHORTS_SAFE_ZONE.topPx}px)`);
  }
  if (boxY + fontSizePx * 2.4 > SHORTS_SAFE_ZONE.bottomPx) {
    issues.push(`Caption bottom ${Math.round(boxY + fontSizePx * 2.4)}px collides with YouTube Shorts title/subscribe bar (> ${SHORTS_SAFE_ZONE.bottomPx}px)`);
  }
  for (const line of Array.isArray(captions) ? captions : []) {
    const clean = String(line || '').trim();
    if (clean.length > SHORTS_SAFE_ZONE.maxLineChars) {
      issues.push(`Caption line too wide (${clean.length} chars > ${SHORTS_SAFE_ZONE.maxLineChars}): "${clean.slice(0, 32)}..."`);
    }
  }
  return {
    passed: issues.length === 0,
    safeZone: SHORTS_SAFE_ZONE,
    issues,
  };
}

/**
 * Builds procedural SFX schedule & FFmpeg audio synthesis commands (zero copyrighted SFX files needed).
 */
export function buildProceduralSfxSchedule(resetSchedule) {
  const beats = Array.isArray(resetSchedule?.beats) ? resetSchedule.beats : [];
  return beats.map((beat) => {
    const cue = beat.sfxCue || 'whoosh_cut';
    if (cue === 'hook_slam') {
      return {
        atSec: beat.startSec,
        cue,
        gainDb: -9,
        ffmpegSource: 'sine=frequency=58:duration=0.22',
      };
    }
    if (cue === 'sub_bass_drop') {
      return {
        atSec: beat.startSec,
        cue,
        gainDb: -11,
        ffmpegSource: 'sine=frequency=46:duration=0.35',
      };
    }
    return {
      atSec: beat.startSec,
      cue: 'whoosh_cut',
      gainDb: -15,
      ffmpegSource: 'anoisesrc=color=pink:duration=0.16',
    };
  });
}

/**
 * Snaps scene cut timestamps to nearest spoken word boundary (AgriciDaniel/claude-shorts).
 * Prevents awkward mid-word audio cuts.
 */
export function snapSceneCutsToWordBoundaries(cutTimestampsSec = [], wordTimings = []) {
  if (!Array.isArray(cutTimestampsSec) || cutTimestampsSec.length === 0) return [];
  if (!Array.isArray(wordTimings) || wordTimings.length === 0) return [...cutTimestampsSec];

  return cutTimestampsSec.map((cutSec) => {
    const target = Number(cutSec) || 0;
    // Check if target falls strictly inside a spoken word
    const insideWord = wordTimings.find((w) => target > Number(w.start) + 0.02 && target < Number(w.end) - 0.02);
    if (!insideWord) return Number(target.toFixed(2));
    // Snap cleanly to the closer edge (word start or word end)
    const distStart = Math.abs(target - Number(insideWord.start));
    const distEnd = Math.abs(Number(insideWord.end) - target);
    const snapped = distEnd <= distStart ? Number(insideWord.end) : Number(insideWord.start);
    return Number(snapped.toFixed(2));
  });
}

/**
 * Validates seamless syntax loop (last spoken connector flows into hook word #1 without a dead stop).
 */
export function validateSeamlessSyntaxLoop(hookLine = '', loopConnectorLine = '') {
  const hook = String(hookLine || '').trim();
  const loop = String(loopConnectorLine || '').trim();
  const issues = [];
  if (!hook || hook.split(/\s+/).length < 4) {
    issues.push('Hook line must be at least 4 words for an immediate curiosity open loop.');
  }
  if (!loop || loop.split(/\s+/).length < 3) {
    issues.push('Loop connector line is missing or too short.');
  }
  if (/^(hey guys|welcome back|what is up|in this video|today we)/i.test(hook)) {
    issues.push('Hook opens with filler greeting instead of 0.0s pattern interrupt.');
  }
  if (/(subscribe|like and share|comment below|follow for more)/i.test(loop)) {
    issues.push('Loop connector ends with generic CTA instead of syntax bridge back to hook.');
  }
  const hasTrailingBridge = /(that['’]?s why|that is why|which is why|and that proves|because|until|before|making|proving|so when|and that is how)$/i.test(
    loop.replace(/[.,!?…]+$/, '').trim()
  );
  return {
    passed: issues.length === 0,
    seamlessBridgeDetected: hasTrailingBridge,
    issues,
  };
}

/**
 * 5-Dimension Viral Shorts Scoring Rubric (inspired by AgriciDaniel/claude-shorts).
 * Each dimension is 0-20 => total 0-100.
 */
export function scoreShortFiveDimensions({
  hookLine = '',
  narrationScript = '',
  loopConnectorLine = '',
  debateAnchor = '',
  resetSchedule = null,
  hasVoiceover = false,
  safeZonePassed = true,
} = {}) {
  const hookWords = String(hookLine || '').trim().split(/\s+/).filter(Boolean);
  const scriptWords = String(narrationScript || '').trim().split(/\s+/).filter(Boolean);
  const loopCheck = validateSeamlessSyntaxLoop(hookLine, loopConnectorLine);

  // 1. Hook Tension (0-20)
  let hookTension = 12;
  if (hookWords.length >= 4 && hookWords.length <= 12) hookTension += 4;
  if (!/^(hey guys|welcome|today we)/i.test(String(hookLine))) hookTension += 4;

  // 2. Narrative Arc & Density (0-20)
  let narrativeArc = 10;
  if (scriptWords.length >= 40 && scriptWords.length <= 105) narrativeArc += 6;
  if (hasVoiceover) narrativeArc += 4;

  // 3. Visual Payoff & Reanimate Cadence (0-20)
  let visualPayoff = 10;
  const avgBeat = Number(resetSchedule?.averageBeatIntervalSec || 0);
  if (avgBeat >= 2.0 && avgBeat <= 3.8) visualPayoff += 6;
  if (safeZonePassed) visualPayoff += 4;

  // 4. Loopability (0-20)
  let loopability = loopCheck.passed ? 16 : 8;
  if (loopCheck.seamlessBridgeDetected) loopability += 4;

  // 5. Debate / Share Trigger (0-20)
  let debateShareTrigger = 12;
  if (String(debateAnchor || '').trim().length >= 12) debateShareTrigger += 5;
  if (/\?|vs|stronger|underrated|wrong|real reason|secret|nobody noticed/i.test(`${hookLine} ${debateAnchor} ${narrationScript}`)) {
    debateShareTrigger += 3;
  }

  const totalScore = Math.min(100, hookTension + narrativeArc + visualPayoff + loopability + debateShareTrigger);
  return {
    totalScore,
    dimensions: {
      hookTension,
      narrativeArc,
      visualPayoff,
      loopability,
      debateShareTrigger,
    },
    passed: totalScore >= 80 && hasVoiceover && safeZonePassed,
    loopCheck,
  };
}

/**
 * @ZenkuroAnime Channel Alignment & Title Bloat Cleaner
 * Prevents off-niche gaming drift and hashtag-stuffed/clipped titles observed in channel study.
 */
export function auditChannelTitleAndFranchise(rawTitle = '', channelStudy = null) {
  const title = String(rawTitle || '').trim();
  const blockedPatterns = [
    /\b(gta5|gta\s*v|god\s*of\s*war|fortnite|minecraft|valorant|call\s*of\s*duty)\b/i,
    /#gaming\b/i,
    /^all\s+anime\s+girls\b/i,
  ];
  const offNiche = blockedPatterns.some((rx) => rx.test(title));
  const rawHashtags = title.match(/#+[a-zA-Z0-9_]+/g) || [];
  const hasMalformedHashtags = /##[a-zA-Z]|#[a-zA-Z0-9_]+#[a-zA-Z]/.test(title);

  // Build clean <= 52 char title front-loaded with anime/character + single #Shorts
  let cleanedCore = title
    .replace(/#+[a-zA-Z0-9_]+/g, ' ')
    .replace(/\b(BLACK CLOVER EDIT|ANIME EDIT|PHONK EDIT|AMV)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleanedCore.length > 44) {
    cleanedCore = cleanedCore.slice(0, 44).replace(/\s+\S*$/, '').trim();
  }
  cleanedCore = cleanedCore.replace(/[|—–\-:,\s]+$/, '').trim();
  const cleanTitle = `${cleanedCore || 'The Hidden Anime Detail Nobody Noticed'} #Shorts`;

  const coreWatchlist = Array.isArray(channelStudy?.recommendedWatchlist) && channelStudy.recommendedWatchlist.length > 0
    ? channelStudy.recommendedWatchlist
    : ['Black Clover', 'Jujutsu Kaisen', 'One Piece', 'Solo Leveling', 'Bleach', 'The Apothecary Diaries', 'Demon Slayer'];

  const matchedFranchise = coreWatchlist.find((f) => title.toLowerCase().includes(String(f).toLowerCase())) || 'General Anime';

  return {
    allowed: !offNiche,
    offNicheDriftBlocked: offNiche,
    hadHashtagStuffing: rawHashtags.length > 2 || hasMalformedHashtags,
    originalLength: title.length,
    cleanTitle,
    cleanTitleLength: cleanTitle.length,
    matchedFranchise,
    reason: offNiche ? 'OFF_NICHE_DRIFT_BLOCKED: Keep @ZenkuroAnime strictly focused on anime lore, power-scaling, and aura Shorts.' : 'OK',
  };
}

/**
 * Builds the complete Remotion/Reanimate frame-accurate production spec saved to output/remotion-reanimate-spec.json.
 */
export function buildRemotionReanimateSpec({
  title = '',
  formatId = 'character_spotlight',
  durationSec = 28,
  hookLine = '',
  narrationScript = '',
  loopConnectorLine = '',
  debateAnchor = '',
  captions = [],
  hasVoiceover = true,
  channelStudy = null,
} = {}) {
  const titleAudit = auditChannelTitleAndFranchise(title, channelStudy);
  const resetSchedule = buildVisualResetSchedule({ durationSec, fps: SHORTS_CANVAS.fps, formatId });
  const safeZone = validateShortsSafeZone({ captions });
  const sfxSchedule = buildProceduralSfxSchedule(resetSchedule);
  const rubric = scoreShortFiveDimensions({
    hookLine,
    narrationScript,
    loopConnectorLine,
    debateAnchor,
    resetSchedule,
    hasVoiceover,
    safeZonePassed: safeZone.passed,
  });

  // Sample spring keyframes for frame 0, 6, 12, 18, 24 on beat 0
  const hookSpringSamples = [0, 6, 12, 18, 24].map((f) => ({
    frame: f,
    value: computeReanimateSpring({
      frame: f,
      fps: SHORTS_CANVAS.fps,
      stiffness: REANIMATE_SPRING_PRESETS.overshoot_punch.stiffness,
      damping: REANIMATE_SPRING_PRESETS.overshoot_punch.damping,
    }),
  }));

  return {
    engine: 'zenkuro-claude-skills-v1',
    skillsApplied: [
      'NiazMorshed2007/reanimate',
      'remotion-dev/skills',
      'social-media-skills/remotion-shorts-skill',
      'AgriciDaniel/claude-shorts',
      'digitalsamba/agent-video-toolkit',
    ],
    generatedAt: new Date().toISOString(),
    titleAudit,
    resetSchedule,
    hookSpringSamples,
    safeZone,
    sfxSchedule,
    rubric,
  };
}
