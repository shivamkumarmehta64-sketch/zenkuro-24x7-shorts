#!/usr/bin/env node
/**
 * ZENKURO Multi-Platform Reference Evaluator & Shorts Router (@ZenkuroAnime)
 *
 * Accepts style/topic references from Pinterest, Instagram, or YouTube and strictly
 * enforces copyright/monetization safety:
 * - Third-party Pins/Reels/Shorts -> NEVER copied; routes to GENERATE_NEW_SHORT
 *   using extracted structure only (hook archetype, palette, cut rhythm, franchise).
 * - Verified creator-owned/licensed vertical clips -> routes to EDIT_WITH_ZENKURO_TEMPLATE
 *   with exact 1080x1920 @ 30fps (-14 LUFS) FFmpeg template command.
 * - Off-niche gaming, generic compilations, or blocked topics (health/finance/news)
 *   -> BLOCKED cleanly before wasting GPU or risking channel audience drift.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  auditChannelTitleAndFranchise,
  resolveStudioPlan,
} from './skills-engine.mjs';
import { buildStoryboard } from './personal-editor.mjs';
import { isBlockedPolicyTopic } from './v14-core.mjs';
import {
  ZAPIER_EVENT_TYPES,
  buildZapierEventPayload,
  sendZapierEvent,
} from './zapier-bridge.mjs';

const CHANNEL_STUDY_FILE = path.resolve('analytics', 'channel-study.json');
const QUEUE_FILE = path.resolve('References', 'intake-queue.json');
const ALLOWED_PLATFORMS = new Set(['pinterest', 'instagram', 'youtube']);

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) {
      out[a.slice(2, eq)] = a.slice(eq + 1);
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      out[a.slice(2)] = argv[++i];
    } else {
      out[a.slice(2)] = 'true';
    }
  }
  return out;
}

export function detectReferencePlatform(url = '', explicitPlatform = '') {
  const p = String(explicitPlatform || '').trim().toLowerCase();
  if (ALLOWED_PLATFORMS.has(p)) return p;
  const u = String(url || '').toLowerCase();
  if (u.includes('pinterest.') || u.includes('pin.it')) return 'pinterest';
  if (u.includes('instagram.com') || u.includes('instagr.am')) return 'instagram';
  if (u.includes('youtube.com') || u.includes('youtu.be')) return 'youtube';
  return 'pinterest';
}

export function inferFranchise(text = '') {
  const lower = String(text || '').toLowerCase();
  const map = [
    ['black clover', 'Black Clover'],
    ['asta', 'Black Clover'],
    ['yami', 'Black Clover'],
    ['yuno', 'Black Clover'],
    ['mereoleona', 'Black Clover'],
    ['lucifero', 'Black Clover'],
    ['jujutsu kaisen', 'Jujutsu Kaisen'],
    ['jjk', 'Jujutsu Kaisen'],
    ['gojo', 'Jujutsu Kaisen'],
    ['toji', 'Jujutsu Kaisen'],
    ['mahoraga', 'Jujutsu Kaisen'],
    ['sukuna', 'Jujutsu Kaisen'],
    ['one piece', 'One Piece'],
    ['luffy', 'One Piece'],
    ['zoro', 'One Piece'],
    ['whitebeard', 'One Piece'],
    ['bleach', 'Bleach'],
    ['aizen', 'Bleach'],
    ['ichigo', 'Bleach'],
    ['solo leveling', 'Solo Leveling'],
    ['jinwoo', 'Solo Leveling'],
    ['demon slayer', 'Demon Slayer'],
    ['apothecary diaries', 'The Apothecary Diaries'],
    ['maomao', 'The Apothecary Diaries'],
    ['eminence in shadow', 'The Eminence in Shadow'],
  ];
  for (const [needle, franchise] of map) {
    if (lower.includes(needle)) return franchise;
  }
  return 'General Anime';
}

export function inferFormatFromReference(text = '', durationSec = 0) {
  const lower = String(text || '').toLowerCase();
  if (/\b(top\s*\d|rank|tier|strongest|vs\.?|versus)\b/.test(lower)) return 'ranking';
  if (/\b(what if|theory|alternate)\b/.test(lower)) return 'what_if';
  if (/\b(hidden|detail|missed|easter egg|explained|secret|why)\b/.test(lower)) return 'explainer_30s';
  if (/\b(fact|trivia|did you know)\b/.test(lower)) return 'trivia';
  if (durationSec > 24 || /\b(story|arc|backstory)\b/.test(lower)) return 'mini_story';
  return 'character_spotlight';
}

/**
 * Evaluates a Pinterest / Instagram / YouTube reference and decides strictly between:
 * - BLOCKED
 * - EDIT_WITH_ZENKURO_TEMPLATE (only verified creator_owned/licensed vertical clips)
 * - GENERATE_NEW_SHORT (default for all third-party references; structure only)
 */
export function evaluateReferenceCandidate(ref = {}, { channelStudy = null } = {}) {
  const url = String(ref.url || '').trim();
  const platform = detectReferencePlatform(url, ref.platform);
  const title = String(ref.title || ref.caption || 'Anime Power Breakdown').trim();
  const description = String(ref.description || ref.notes || '').trim();
  const combinedText = `${title} ${description}`.trim();

  const durationSec = Number(ref.durationSec || 0);
  const aspectRatio = String(ref.aspectRatio || '9:16').trim();
  const rightsStatus = String(ref.rightsStatus || 'unverified').trim().toLowerCase();
  const ownerCategory = String(ref.ownerCategory || 'third_party_reference_only').trim().toLowerCase();
  const localFilePath = String(ref.localFilePath || '').trim();
  const isFightRef = /\b(fight|battle|clash|sword|sakuga|combat|duel)\b/i.test(combinedText);
  const is3dRef = /\b(3d|blender|physics|shatter|monolith|rapier)\b/i.test(combinedText);

  const policyTopicCheck = isBlockedPolicyTopic(combinedText);
  const policyTopicBlocked = Boolean(policyTopicCheck?.blocked);
  const titleAudit = auditChannelTitleAndFranchise(title, channelStudy);
  const franchise = inferFranchise(combinedText);
  const formatId = inferFormatFromReference(combinedText, durationSec);

  if (policyTopicBlocked || !titleAudit.allowed) {
    return {
      schemaVersion: 1,
      evaluatedAt: new Date().toISOString(),
      platform,
      sourceUrl: url,
      decision: 'BLOCKED',
      confidenceScore: 0,
      reason: policyTopicBlocked
        ? `BLOCKED_POLICY_TOPIC (${policyTopicCheck.matchedRule}): health/finance/news topics are prohibited on @ZenkuroAnime.`
        : titleAudit.reason,
      franchise,
      formatId,
      rightsSafe: false,
      reuploadSourceMedia: false,
    };
  }

  const isOwnedOrLicensed = ownerCategory === 'creator_owned' || ownerCategory === 'licensed';
  const isVerticalSafe = ['9:16', '3:4', '4:5', '1:1'].includes(aspectRatio);
  const isDurationSafe = durationSec === 0 || (durationSec >= 8 && durationSec <= 59);
  const canEditDirectly = Boolean(
    isOwnedOrLicensed &&
    rightsStatus === 'verified' &&
    localFilePath &&
    isVerticalSafe &&
    isDurationSafe
  );

  // Compute alignment & hook potential score (0-100)
  let score = 58;
  if (franchise === 'Black Clover') score += 22;
  else if (['Jujutsu Kaisen', 'One Piece', 'Bleach'].includes(franchise)) score += 18;
  else if (franchise !== 'General Anime') score += 12;
  if (isVerticalSafe) score += 8;
  if (durationSec >= 14 && durationSec <= 24) score += 7;
  if (isFightRef) score += 5;
  score = Math.min(100, score);

  const studioPlan = resolveStudioPlan({
    formatId,
    needsFightScene: isFightRef,
    needsPhysics3d: is3dRef,
    needsExplainerMath: formatId === 'explainer_30s' || formatId === 'ranking',
    needsPixelVfx: true,
    needsBlender3d: is3dRef,
  });

  if (canEditDirectly) {
    return {
      schemaVersion: 1,
      evaluatedAt: new Date().toISOString(),
      platform,
      sourceUrl: url,
      decision: 'EDIT_WITH_ZENKURO_TEMPLATE',
      confidenceScore: score,
      reason: 'Verified creator-owned/licensed vertical clip fits @ZenkuroAnime template editing.',
      franchise,
      formatId,
      cleanTitle: titleAudit.cleanTitle,
      rightsSafe: true,
      reuploadSourceMedia: false,
      templateEdit: {
        localFilePath,
        canvas: '1080x1920@30fps',
        loudnessTarget: '-14 LUFS / -1.5 dBTP',
        brandAccentHex: '#FF2D38',
        captionSafeZone: { x: [72, 930], y: [230, 1460], maxCharsPerLine: 28 },
        ffmpegCommand:
          `ffmpeg -y -i "${localFilePath}" ` +
          `-vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,eq=contrast=1.10:saturation=1.08" ` +
          `-af "loudnorm=I=-14:TP=-1.5:LRA=11" -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 192k "Output/template-edit-${Date.now()}.mp4"`,
      },
      studioPlan,
    };
  }

  const cleanTopic = titleAudit.cleanTitle.replace(/\s*#Shorts$/i, '').trim();
  const storyboard = buildStoryboard({ topic: cleanTopic, franchise, formatId });

  return {
    schemaVersion: 1,
    evaluatedAt: new Date().toISOString(),
    platform,
    sourceUrl: url,
    decision: 'GENERATE_NEW_SHORT',
    confidenceScore: score,
    reason: isOwnedOrLicensed
      ? 'Clip lacks verified rights, local file, or Short-safe aspect/duration — generating a fresh original Short instead.'
      : 'Third-party reference: extract structure/hook/palette ONLY (never copy footage or art) and generate a new original Short.',
    franchise,
    formatId,
    cleanTitle: titleAudit.cleanTitle,
    rightsSafe: true,
    reuploadSourceMedia: false,
    extractedStructure: {
      hookStyle: isFightRef ? 'action_clash_cold_open' : 'curiosity_gap',
      paletteHint: ref.paletteHex || '#080A12 / #FF2D38 / #FFCC66',
      moodHint: ref.mood || 'dark_aggressive_phonk',
      targetDurationSec: 18,
      suggestedBeatBand: 'kick_30_180hz',
    },
    studioPlan,
    storyboardPreview: {
      title: storyboard.title,
      hookLine: storyboard.hookLine,
      debateAnchor: storyboard.debateAnchor,
      loopConnectorLine: storyboard.loopConnectorLine,
    },
    githubDispatchPayload: {
      event_type: 'zenkuro_zapier_trigger',
      client_payload: {
        topic_override: `${franchise}: ${cleanTopic}`.slice(0, 80),
        dry_run: 'false',
        job_id: `ref-${platform}-${Date.now()}`,
      },
    },
  };
}

export function appendReferenceToQueue(queue = {}, evaluation = {}) {
  const base = queue && typeof queue === 'object' ? queue : { schemaVersion: 1, items: [] };
  const items = Array.isArray(base.items) ? base.items : [];
  const key = String(evaluation.sourceUrl || evaluation.cleanTitle || '').trim().toLowerCase();
  if (key && items.some((i) => String(i.sourceUrl || i.cleanTitle || '').trim().toLowerCase() === key)) {
    return { queue: base, added: false, reason: 'DUPLICATE_REFERENCE', total: items.length };
  }
  const updated = {
    schemaVersion: 1,
    policyNote: 'Metadata and structural references only. Never store or publish copyrighted third-party footage.',
    updatedAt: new Date().toISOString(),
    items: [evaluation, ...items].slice(0, 200),
  };
  return { queue: updated, added: true, reason: 'ADDED', total: updated.items.length };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = String(args['dry-run'] || process.env.DRY_RUN || 'false').toLowerCase() === 'true';
  const shouldQueue = args.queue === 'true';
  const channelStudy = fs.existsSync(CHANNEL_STUDY_FILE)
    ? JSON.parse(fs.readFileSync(CHANNEL_STUDY_FILE, 'utf8'))
    : null;

  const evaluation = evaluateReferenceCandidate(
    {
      platform: args.platform || '',
      url: args.url || '',
      title: args.title || 'Black Clover Asta Anti-Magic Reveal',
      description: args.description || '',
      durationSec: Number(args.duration || 0),
      aspectRatio: args.aspect || '9:16',
      rightsStatus: args.rights || 'unverified',
      ownerCategory: args.owner || 'third_party_reference_only',
      localFilePath: args.file || '',
      paletteHex: args.palette || '',
      mood: args.mood || '',
    },
    { channelStudy }
  );

  let queueResult = { skipped: true };
  if (shouldQueue && !dryRun) {
    const existing = fs.existsSync(QUEUE_FILE)
      ? JSON.parse(fs.readFileSync(QUEUE_FILE, 'utf8'))
      : { schemaVersion: 1, items: [] };
    queueResult = appendReferenceToQueue(existing, evaluation);
    if (queueResult.added) {
      fs.mkdirSync(path.dirname(QUEUE_FILE), { recursive: true });
      fs.writeFileSync(QUEUE_FILE, JSON.stringify(queueResult.queue, null, 2) + '\n');
    }
  }

  const zapRes = evaluation.decision !== 'BLOCKED'
    ? await sendZapierEvent({
        event: buildZapierEventPayload({
          eventType: ZAPIER_EVENT_TYPES.SHORT_GENERATED,
          source: `reference_${evaluation.platform}`,
          title: evaluation.cleanTitle || '',
          animeTitle: evaluation.franchise,
          formatId: evaluation.formatId,
          outcomeCode: evaluation.decision,
          qualityScore: evaluation.confidenceScore,
          reason: evaluation.reason,
        }),
        dryRun,
      })
    : { skipped: true, reason: 'BLOCKED' };

  console.log(JSON.stringify({
    evaluation,
    queued: queueResult.added ?? false,
    dryRun,
    zapier: zapRes,
  }, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('reference-to-short error:', err?.message || err);
    process.exit(1);
  });
}
