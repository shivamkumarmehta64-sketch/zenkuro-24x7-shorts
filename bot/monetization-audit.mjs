#!/usr/bin/env node
/**
 * ZENKURO YouTube Partner Program (YPP) & Shorts Monetization Readiness Auditor
 *
 * Checks repo config, rights manifests, title hygiene, format diversity, voiceover rules,
 * audio loudness targets, and bench queue readiness against YouTube monetization & reused-content policies.
 * Zero secrets required; runs locally or in CI.
 */
import fs from 'node:fs';
import path from 'node:path';
import { validateBotConfig } from './v14-core.mjs';

function readJson(relPath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(path.resolve(relPath), 'utf8'));
  } catch {
    return fallback;
  }
}

export function runMonetizationAudit({
  cfg = {},
  uploads = [],
  benchManifest = {},
  assetManifest = {},
} = {}) {
  const checks = [];
  const add = (id, passed, severity, detail) => checks.push({ id, passed: Boolean(passed), severity, detail });

  // 1. Config validity & active channel lock
  const cfgValid = validateBotConfig(cfg);
  add('config_valid', cfgValid.valid, 'blocker', cfgValid.valid ? 'bot/config.json valid' : cfgValid.errors.join('; '));

  // 2. Transformative originality: voiceover always required + synthetic media disclosure
  add(
    'voiceover_required',
    cfg?.qualityGate?.requireVoiceover === true && cfg?.requireVoiceover !== false,
    'blocker',
    'Narration (Gemini TTS -> kokoro-onnx INT8) must stay mandatory to avoid reused-content flags.'
  );
  add(
    'synthetic_media_disclosure',
    cfg?.policySafety?.setContainsSyntheticMediaFlag === true,
    'blocker',
    'YouTube altered/synthetic media flag must stay enabled for AI-assisted Shorts.'
  );

  // 3. Reference footage isolation (never upload raw TV anime episodes)
  add(
    'reference_footage_blocked',
    cfg?.measuredStyleTuning?.rights?.referenceFootagePublishable === false,
    'blocker',
    'Third-party TV anime reference footage must remain non-publishable.'
  );

  // 4. Format diversity cap (anti-repetitive-content policy)
  const maxW = Number(cfg?.weeklyAnalytics?.maxFormatWeight ?? 1);
  add(
    'format_diversity_cap',
    maxW <= 0.35 && cfg?.policySafety?.forbidConsecutiveSameFormat === true,
    'high',
    `maxFormatWeight=${maxW} (target <=0.35) & forbidConsecutiveSameFormat=${Boolean(cfg?.policySafety?.forbidConsecutiveSameFormat)}`
  );

  // 5. Blocked sensitive niches (health/finance/news)
  const blockedTopics = Array.isArray(cfg?.policySafety?.blockedTopicCategories) ? cfg.policySafety.blockedTopicCategories : [];
  add(
    'sensitive_topics_blocked',
    blockedTopics.includes('health') && blockedTopics.includes('finance') && blockedTopics.includes('news'),
    'high',
    `blockedTopicCategories=[${blockedTopics.join(', ')}]`
  );

  // 6. Recent published Shorts title hygiene (<=52 chars + single #Shorts)
  const published = (Array.isArray(uploads) ? uploads : []).filter(
    (u) => String(u?.outcomeCode || '').toUpperCase() === 'PUBLISHED' && u?.youtubeTitle
  );
  const bloatedTitles = published.slice(0, 5).filter((u) => {
    const t = String(u.youtubeTitle || '');
    const tags = (t.match(/#[a-zA-Z0-9_]+/g) || []).length;
    return t.length > 52 || tags > 1;
  });
  add(
    'recent_titles_clean',
    bloatedTitles.length === 0,
    'warn',
    bloatedTitles.length === 0
      ? `Last ${Math.min(5, published.length)} published titles are <=52 chars with <=1 hashtag.`
      : `${bloatedTitles.length} historical published title(s) exceeded 52 chars or had >1 hashtag (fixed in generate-and-upload.mjs for new runs).`
  );

  // 7. Loudness target & music licensing check
  const lufs = Number(cfg?.measuredStyleTuning?.loudness?.integratedLufs ?? 0);
  add(
    'loudness_standard',
    lufs <= -13 && lufs >= -18,
    'medium',
    `Target integrated loudness=${lufs} LUFS (YouTube Shorts sweet spot: -14 LUFS).`
  );
  add(
    'music_licence_required',
    cfg?.fallbacks?.musicRequirePerTrackLicenceFile === true,
    'high',
    'Every track in music/ must have a paired <track>.licence.json file.'
  );

  // 8. Bench fallback queue depth
  const readyBench = (Array.isArray(benchManifest?.videos) ? benchManifest.videos : []).filter(
    (v) => v?.approved && !v?.published
  );
  add(
    'bench_queue_seeded',
    readyBench.length >= 1,
    'warn',
    `Approved unused bench Shorts=${readyBench.length} (recommended: 3-5 via Colab ingest or npm run bench:add).`
  );

  // 9. Rights manifest check (allow quarantined non-publishable reference-only study entries)
  const assetEntries = Array.isArray(assetManifest?.assets) ? assetManifest.assets : [];
  const quarantinedRefs = assetEntries.filter(
    (a) => a?.publishable === false && String(a?.ownershipCategory || '') === 'third_party_reference_only'
  );
  const publishableAssets = assetEntries.filter((a) => !quarantinedRefs.includes(a));
  const unverifiedPublishable = publishableAssets.filter((a) => String(a?.verificationStatus || '') !== 'verified');
  add(
    'asset_manifest_verified',
    unverifiedPublishable.length === 0,
    'blocker',
    `Publishable assets verified: ${publishableAssets.length - unverifiedPublishable.length}/${publishableAssets.length} (quarantined reference-only: ${quarantinedRefs.length})`
  );

  // 10. Zapier + Colab + Studio integrations ready
  add(
    'studio_and_colab_enabled',
    cfg?.studioIntegrations?.enabled === true && cfg?.studioIntegrations?.googleColab?.enabled === true,
    'medium',
    'Google Colab GPU worker & extended studio stack enabled in bot/config.json.'
  );

  const blockersFailed = checks.filter((c) => !c.passed && c.severity === 'blocker');
  const score = Math.round((checks.filter((c) => c.passed).length / checks.length) * 100);

  return {
    schemaVersion: 'zenkuro-monetization-audit-v1',
    checkedAt: new Date().toISOString(),
    channelHandle: cfg?.channelHandle || '@ZenkuroAnime',
    score,
    yppPolicySafe: blockersFailed.length === 0,
    blockersFailed: blockersFailed.map((b) => b.id),
    checks,
  };
}

function main() {
  const strict = process.argv.includes('--strict');
  const report = runMonetizationAudit({
    cfg: readJson('bot/config.json', {}),
    uploads: readJson('analytics/uploads.json', []),
    benchManifest: readJson('bench/manifest.json', {}),
    assetManifest: readJson('assets/asset-manifest.json', {}),
  });
  console.log(JSON.stringify(report, null, 2));
  if (strict && !report.yppPolicySafe) {
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
