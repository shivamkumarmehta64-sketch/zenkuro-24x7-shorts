/**
 * ZENKURO Cutline v15 — 18-Scenario Automated Verification Suite (Node.js Built-In Test Runner)
 * Runs with ZERO production YouTube/Gemini credentials and ZERO network uploads:
 *   node --test bot/v14.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { selectReferenceSet, buildStoryboard, buildQaReport, buildHyperframesComposition } from './personal-editor.mjs';
import {
  PIPELINE_OUTCOMES,
  validateBotConfig,
  resolveChannelCredentialsStrict,
  diagnoseOAuthReadiness,
  exchangeRefreshTokenForAccessToken,
  verifyAuthenticatedChannelId,
  fetchYouTubeAnalyticsV2,
  classifyVideoDataSource,
  decontaminateDirectorDna,
  computeHumanLearningSignal,
  buildSeparatedMemoryRecords,
  validateAssetRightsManifest,
  appendAttributionsToDescription,
  validateCreatorClipCandidate,
  buildContentFingerprint,
  resolvePostGeminiPublishPolicy,
  checkDuplicateAndDailyCap,
  evaluateStageBApproval,
  validatePublicationRequest,
  classifyStageAOutcome,
  trimTitleAndHashtagsCleanly,
  validateDualFormatSpec,
  evaluatePrePublishQualityCritic,
  ROTATING_VIDEO_FORMATS,
  isKillSwitchPaused,
  readPauseFile,
  writePauseFile,
  clearPauseFile,
  setGitHubRepoPausedVariable,
  computeBufferSha256,
  findExistingUploadByHash,
  recordIdempotentUploadState,
  calculateYouTubeDailyQuota,
  evaluateCircuitBreaker,
  evaluateAutomaticQualityGate,
  buildRunSummaryTelegramPayload,
  evaluateNoUploadStreak,
  addVideoToBenchManifest,
  selectNextBenchVideo,
  isBlockedPolicyTopic,
  pickNextRotatingFormat,
  extractOriginalAngleFromDirectorDna,
  validateClipManifestEntryStrict,
  discoverFreeGeminiModelChain,
  validateRenderProbeMetrics,
  updateDirectorDnaWithDiversityCap,
} from './v14-core.mjs';

test('1. JSON config validity: bot/config.json parses and enforces fail-closed active channels', () => {
  const cfgPath = path.resolve('bot', 'config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  const result = validateBotConfig(cfg);
  assert.equal(result.valid, true, `Config errors: ${result.errors.join(', ')}`);
  const activeChannels = cfg.geminiBrain.channelFleet.filter((c) => c.active);
  assert.ok(activeChannels.length >= 1, 'At least primary channel must be active');
  assert.equal(activeChannels[0].handle, '@ZenkuroAnime');
  assert.equal(activeChannels[0].refreshTokenSecretName, 'YT_REFRESH_TOKEN');
  for (const ch of activeChannels) {
    if (ch.refreshTokenSecretName !== 'YT_REFRESH_TOKEN') {
      assert.match(
        String(ch.expectedChannelId || ''),
        /^UC[a-zA-Z0-9_-]{18,30}$/,
        `Secondary channel ${ch.handle} cannot be active without a valid expectedChannelId`
      );
    }
  }
});

test('2. OAuth token validation & check-oauth diagnostic never exposes secret values', async () => {
  const cfg = JSON.parse(fs.readFileSync(path.resolve('bot', 'config.json'), 'utf8'));
  const secretSentinel = 'SUPER_SECRET_TOKEN_VALUE_DO_NOT_LEAK';
  const diag = diagnoseOAuthReadiness(cfg, {
    GEMINI_API_KEY: secretSentinel,
    YT_CLIENT_ID: secretSentinel,
    YT_CLIENT_SECRET: secretSentinel,
    YT_REFRESH_TOKEN: secretSentinel,
  });
  const serialized = JSON.stringify(diag);
  assert.equal(serialized.includes(secretSentinel), false);
  assert.equal(diag.secretsStatus.YT_REFRESH_TOKEN, 'PRESENT');
  assert.equal(diag.secretsStatus.YT_REFRESH_TOKEN_AMV, 'MISSING');

  const okTok = await exchangeRefreshTokenForAccessToken(
    { ok: true, clientId: 'id', clientSecret: 'sec', refreshToken: 'ref' },
    async () => ({ ok: true, status: 200, json: async () => ({ access_token: 'tok123', scope: 'youtube.readonly yt-analytics.readonly' }) })
  );
  assert.equal(okTok.ok, true);
  assert.equal(okTok.grantedScopes.length, 2);

  const badTok = await exchangeRefreshTokenForAccessToken(
    { ok: true, clientId: 'id', clientSecret: 'sec', refreshToken: 'bad' },
    async () => ({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) })
  );
  assert.equal(badTok.ok, false);
  assert.equal(badTok.outcomeCode, PIPELINE_OUTCOMES.AUTH_BLOCKED);
});

test('3. Channel identity mismatch: blocks upload with AUTH_BLOCKED when live ID differs', async () => {
  const expectedId = 'UC1234567890123456789012';
  const otherId = 'UC9999999999999999999999';

  const matched = await verifyAuthenticatedChannelId({
    accessToken: 'fake-token',
    expectedChannelId: expectedId,
    expectedHandle: '@ZenkuroAnime',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ items: [{ id: expectedId, snippet: { title: 'Zenkuro Anime' } }] }),
    }),
  });
  assert.equal(matched.ok, true);

  const mismatch = await verifyAuthenticatedChannelId({
    accessToken: 'fake-token',
    expectedChannelId: expectedId,
    expectedHandle: '@ZenkuroAnime',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ items: [{ id: otherId, snippet: { title: 'Wrong Channel' } }] }),
    }),
  });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.outcomeCode, PIPELINE_OUTCOMES.AUTH_BLOCKED);
  assert.match(mismatch.reason, /CHANNEL_ID_MISMATCH/);

  const missingExpected = await verifyAuthenticatedChannelId({
    accessToken: 'fake-token',
    expectedChannelId: '',
    expectedHandle: '@ZenkuroAnime',
  });
  assert.equal(missingExpected.ok, false);
  assert.equal(missingExpected.outcomeCode, PIPELINE_OUTCOMES.AUTH_BLOCKED);
});

test('4. Missing credentials & zero fallback: secondary channel NEVER falls back to YT_REFRESH_TOKEN', () => {
  const amvProfile = {
    handle: '@ZenkuroPhonkAMV',
    refreshTokenSecretName: 'YT_REFRESH_TOKEN_AMV',
    active: true,
  };
  const res = resolveChannelCredentialsStrict(amvProfile, {
    YT_CLIENT_ID: 'cid',
    YT_CLIENT_SECRET: 'csec',
    YT_REFRESH_TOKEN: 'main-only-token',
  });
  assert.equal(res.ok, false);
  assert.equal(res.outcomeCode, PIPELINE_OUTCOMES.AUTH_BLOCKED);
  assert.match(res.reason, /MISSING_CHANNEL_REFRESH_TOKEN/);

  const inactiveAmv = resolveChannelCredentialsStrict(
    { ...amvProfile, active: false },
    { YT_CLIENT_ID: 'cid', YT_CLIENT_SECRET: 'csec', YT_REFRESH_TOKEN_AMV: 'tok' }
  );
  assert.equal(inactiveAmv.ok, false);
  assert.match(inactiveAmv.reason, /CHANNEL_INACTIVE/);
});

test('5. Analytics HTTP 403 & 429: reports honest status without fabricating zeros and supports engagedViews', async () => {
  const res403 = await fetchYouTubeAnalyticsV2({
    accessToken: 'tok',
    fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({}) }),
  });
  assert.equal(res403.status, 'scope_missing');
  assert.equal(res403.httpStatus, 403);
  assert.equal(res403.channelSummary, null);

  const res429 = await fetchYouTubeAnalyticsV2({
    accessToken: 'tok',
    fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({}) }),
  });
  assert.equal(res429.status, 'quota_exceeded');
  assert.equal(res429.channelSummary, null);

  const resOk = await fetchYouTubeAnalyticsV2({
    accessToken: 'tok',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ rows: [[1200, 890, 95, 14, 410, 26, 84.5, 12]] }),
    }),
  });
  assert.equal(resOk.status, 'ok');
  assert.equal(resOk.channelSummary.engagedViews, 890);
  assert.equal(resOk.channelSummary.averageViewPercentage, 84.5);
});

test('6. Empty analytics & zero bot-learning fallback: preserves previous valid strategy', () => {
  const res = computeHumanLearningSignal({
    humanRows: [],
    botRows: [
      { videoId: 'bot11111111', title: 'Bot Video 1', views: 50000, averageViewPercentage: 110 },
      { videoId: 'bot22222222', title: 'Bot Video 2', views: 40000, averageViewPercentage: 105 },
      { videoId: 'bot33333333', title: 'Bot Video 3', views: 30000, averageViewPercentage: 98 },
    ],
    minHumanCount: 3,
    minViews: 100,
    currentWinningHook: 'villain_monologue',
  });
  assert.equal(res.status, 'INSUFFICIENT_HUMAN_DATA');
  assert.equal(res.mutated, false);
  assert.equal(res.winningHookPattern, 'villain_monologue');
  assert.equal(res.avgHumanViews, null);
  assert.equal(res.botShortsExcluded, 3);
});

test('7. Data-source classification & director-dna decontamination strips bot video IDs', () => {
  const botLog = [
    { youtubeVideoId: 'botVidId001' },
    { youtubeVideoId: 'botVidId002' },
    { youtubeVideoId: 'botVidId003' },
  ];
  const botSet = new Set(['botVidId001', 'botVidId002', 'botVidId003']);
  assert.equal(classifyVideoDataSource({ videoId: 'botVidId001', ownChannelId: 'UC1', videoChannelId: 'UC1', botUploadVideoIds: botSet }), 'bot_generated');
  assert.equal(classifyVideoDataSource({ videoId: 'humVidId001', ownChannelId: 'UC1', videoChannelId: 'UC1', botUploadVideoIds: botSet }), 'creator_human');
  assert.equal(classifyVideoDataSource({ videoId: 'extVidId001', ownChannelId: 'UC1', videoChannelId: 'UC2', botUploadVideoIds: botSet }), 'external_competitor');

  const contaminatedDna = {
    humanShortsStudiedCount: 8,
    botShortsExcludedCount: 0,
    studiedHumanShorts: [
      { videoId: 'humVidId001', title: 'Human 1' },
      { videoId: 'humVidId002', title: 'Human 2' },
      { videoId: 'humVidId003', title: 'Human 3' },
      { videoId: 'humVidId004', title: 'Human 4' },
      { videoId: 'humVidId005', title: 'Human 5' },
      { videoId: 'botVidId001', title: 'Bot 1' },
      { videoId: 'botVidId002', title: 'Bot 2' },
      { videoId: 'botVidId003', title: 'Bot 3' },
    ],
  };
  const { cleaned, removedBotIds, contaminatedCount } = decontaminateDirectorDna({
    directorDna: contaminatedDna,
    uploadLog: botLog,
  });
  assert.equal(contaminatedCount, 3);
  assert.equal(removedBotIds.length, 3);
  assert.equal(cleaned.humanShortsStudied, 5);
  assert.equal(cleaned.humanShortsStudiedCount, 5);
  assert.equal(cleaned.studiedHumanShorts.length, 5);
  assert.ok(cleaned.botShortsExcludedCount >= 3);

  const mem = buildSeparatedMemoryRecords({
    channelHandle: '@ZenkuroAnime',
    humanRows: cleaned.studiedHumanShorts,
    botRows: [{ videoId: 'botVidId001', views: 500 }],
    competitorRows: [{ videoId: 'extVidId001', views: 90000 }],
    learningSignal: { status: 'LEARNED', learningConfidence: 'high', winningHookPattern: 'curiosity_gap' },
  });
  assert.equal(mem.competitorResearchMemory.publicStatsOnly, true);
  assert.equal(mem.competitorResearchMemory.records[0].retentionAvailable, false);
});

test('8. Asset licence verification & automatic description attribution preservation', () => {
  const validManifest = {
    version: 'v14',
    renderMode: 'verified_creator_clips',
    assets: [
      {
        assetId: 'clip-1',
        filename: 'clips/original-edit.mp4',
        originalUrl: 'local://clips/original-edit.mp4',
        sourceProvider: 'creator_vault',
        assetType: 'video',
        ownershipCategory: 'creator_owned',
        licenceName: 'Creator Original Edit',
        licenceUrl: 'local://assets/asset-manifest.json',
        attributionRequired: false,
        attributionText: '',
        verificationDate: '2026-12-10',
        verificationStatus: 'verified',
      },
      {
        assetId: 'audio-1',
        filename: 'music/ncs-royalty.mp3',
        originalUrl: 'https://ncs.io/Royalty',
        sourceProvider: 'NCS',
        assetType: 'audio',
        ownershipCategory: 'licensed',
        licenceName: 'NoCopyrightSounds Usage Policy',
        licenceUrl: 'https://ncs.io/usage-policy',
        attributionRequired: true,
        attributionText: 'Song: Egzod - Royalty [NCS Release]',
        verificationDate: '2026-12-10',
        verificationStatus: 'verified',
      },
    ],
  };
  assert.equal(validateAssetRightsManifest(validManifest).passed, true);
  const desc = appendAttributionsToDescription('Watch till the end! #Shorts', validManifest);
  assert.match(desc, /Egzod - Royalty/);

  const anilistBlocked = validateAssetRightsManifest({
    version: 'v14',
    assets: [
      {
        filename: 'cover.jpg',
        originalUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx1.jpg',
        sourceProvider: 'AniList',
        assetType: 'image',
        ownershipCategory: 'licensed',
        licenceName: 'Claimed',
        licenceUrl: 'https://anilist.co',
        attributionRequired: false,
        attributionText: '',
        verificationDate: '2026-12-10',
        verificationStatus: 'verified',
      },
    ],
  });
  assert.equal(anilistBlocked.passed, false);
  assert.equal(anilistBlocked.outcomeCode, PIPELINE_OUTCOMES.RIGHTS_BLOCKED);
});

test('8b. Studio procedural provenance is allowlisted only with exact evidence', () => {
  const manifest = {
    version: 3,
    scriptGeneration: {
      provider: 'hermes_viral_template',
      model: 'project-authored-script-template',
      originalUrl: 'local://hermes_agent.py#build_fallback_package',
      ownershipCategory: 'generated_with_documented_rights',
      licenceName: 'Original project-authored script template; no external text source',
      licenceUrl: 'local://hermes_agent.py',
      rightsEvidence: 'local://hermes_agent.py#build_fallback_package',
      verificationStatus: 'verified',
    },
    assets: [
      {
        filename: 'manga_1.png',
        originalUrl: 'local://procedural_art.py#create_procedural_manga_frame',
        sourceProvider: 'ZeroManaHQ procedural art',
        assetType: 'image',
        model: 'procedural-manga-frame-v1',
        ownershipCategory: 'generated_with_documented_rights',
        licenceName: 'Original procedural artwork generated by project code; no external image inputs',
        licenceUrl: 'local://procedural_art.py',
        rightsEvidence: 'local://procedural_art.py#create_procedural_manga_frame',
        attributionRequired: false,
        verificationDate: '2026-12-13',
        verificationStatus: 'verified',
      },
      {
        filename: 'ambient_dark_auto.mp3',
        originalUrl: 'local://soundtrack/ambient_dark_auto.mp3',
        sourceProvider: 'FFmpeg lavfi',
        assetType: 'audio',
        model: 'procedural sine-wave soundtrack',
        sourceCode: 'local://media_pipeline.py#ensure_default_bgm',
        ownershipCategory: 'generated_with_documented_rights',
        licenceName: 'Original procedural sine-wave soundtrack generated with FFmpeg lavfi; no external samples',
        licenceUrl: 'local://media_pipeline.py',
        rightsEvidence: 'local://media_pipeline.py#ensure_default_bgm',
        attributionRequired: false,
        verificationDate: '2026-12-13',
        verificationStatus: 'verified',
      },
    ],
  };

  assert.equal(validateAssetRightsManifest(manifest).passed, true);

  const withExternalVoice = {
    ...manifest,
    assets: [
      ...manifest.assets,
      {
        filename: 'voice.mp3',
        originalUrl: 'service://microsoft-edge-tts',
        sourceProvider: 'Microsoft Edge TTS',
        assetType: 'voiceover',
        model: 'hi-IN-MadhurNeural',
        ownershipCategory: 'unverified',
        licenceName: 'Microsoft service terms; generated speech rights not established',
        licenceUrl: '',
        attributionRequired: false,
        verificationDate: '2026-12-13',
        verificationStatus: 'unverified',
      },
    ],
  };
  const voiceBlocked = validateAssetRightsManifest(withExternalVoice);
  assert.equal(voiceBlocked.passed, false);
  assert.ok(voiceBlocked.blockers.some((message) => message.includes('voice.mp3') && message.includes('unverified')));

  const spoofedArt = structuredClone(manifest);
  spoofedArt.assets[0].model = 'unrecognized-model';
  assert.equal(validateAssetRightsManifest(spoofedArt).passed, false);

  const spoofedScript = structuredClone(manifest);
  spoofedScript.scriptGeneration.rightsEvidence = 'service://unverified';
  assert.equal(validateAssetRightsManifest(spoofedScript).passed, false);

  const missingScriptEvidence = structuredClone(manifest);
  delete missingScriptEvidence.scriptGeneration;
  assert.equal(validateAssetRightsManifest(missingScriptEvidence).passed, false);
});

test('9. Creator clip vault selection: validates MP4/MOV/WebM, resolution, portrait crop & duplicate SHA-256', () => {
  const verifiedEntry = {
    filename: 'clips/edit1.mov',
    originalUrl: 'local://clips/edit1.mov',
    sourceProvider: 'creator_vault',
    assetType: 'video',
    ownershipCategory: 'creator_owned',
    licenceName: 'Creator Original',
    licenceUrl: 'local://assets/asset-manifest.json',
    attributionRequired: false,
    attributionText: '',
    verificationDate: '2026-12-10',
    verificationStatus: 'verified',
  };
  const okPortrait = validateCreatorClipCandidate({
    filename: 'clips/edit1.mov',
    width: 1080,
    height: 1920,
    durationSec: 12,
    sha256: 'abc123',
    seenHashes: new Set(),
    manifestEntry: verifiedEntry,
  });
  assert.equal(okPortrait.valid, true);
  assert.equal(okPortrait.priorityTier, 1);

  const dupBlocked = validateCreatorClipCandidate({
    filename: 'clips/edit1.mov',
    width: 1080,
    height: 1920,
    durationSec: 12,
    sha256: 'abc123',
    seenHashes: new Set(['abc123']),
    manifestEntry: verifiedEntry,
  });
  assert.equal(dupBlocked.valid, false);

  const lowResBlocked = validateCreatorClipCandidate({
    filename: 'clips/tiny.mp4',
    width: 320,
    height: 240,
    durationSec: 10,
    manifestEntry: verifiedEntry,
  });
  assert.equal(lowResBlocked.valid, false);

  const badExtBlocked = validateCreatorClipCandidate({
    filename: 'clips/raw.avi',
    width: 1080,
    height: 1920,
    durationSec: 10,
    manifestEntry: verifiedEntry,
  });
  assert.equal(badExtBlocked.valid, false);
});

test('10. Mandatory daily publishing cap: blocks cap overflow even when forceRun=true', () => {
  const now = Date.now();
  const recentLog = [
    {
      targetChannelHandle: '@ZenkuroAnime',
      youtubeVideoId: 'vid12345678',
      contentFingerprint: 'fp_earlier',
      uploadedAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
    },
  ];
  const blocked = checkDuplicateAndDailyCap({
    uploadLog: recentLog,
    channelHandle: '@ZenkuroAnime',
    contentFingerprint: 'fp_new',
    dailyCap: 1,
    nowMs: now,
    forceRun: true,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, 'DAILY_CAP_REACHED');
  assert.equal(blocked.forceRunIgnored, true);
});

test('11. Duplicate video prevention: blocks identical content fingerprint on same channel', () => {
  const now = Date.now();
  const fp = buildContentFingerprint({
    channelHandle: '@ZenkuroAnime',
    animeTitle: 'Solo Leveling',
    episodeNumber: 12,
    youtubeTitle: 'Why Jinwoo Broke The System #Shorts',
  });
  const log = [
    {
      targetChannelHandle: '@ZenkuroAnime',
      youtubeVideoId: 'vid99999999',
      contentFingerprint: fp,
      uploadedAt: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString(),
    },
  ];
  const dup = checkDuplicateAndDailyCap({
    uploadLog: log,
    channelHandle: '@ZenkuroAnime',
    contentFingerprint: fp,
    dailyCap: 2,
    nowMs: now,
  });
  assert.equal(dup.allowed, false);
  assert.equal(dup.reason, 'DUPLICATE_CONTENT_BLOCKED');
});

test('12. Gemini failure safety: NEVER falls back to automatic public upload', () => {
  const failed = resolvePostGeminiPublishPolicy({ geminiSucceeded: false, requestedPrivacy: 'public' });
  assert.equal(failed.allowedPublishMode, 'artifact_only');
  assert.equal(failed.autoPublicBlocked, true);
  assert.equal(failed.outcomeCode, PIPELINE_OUTCOMES.ARTIFACT_READY);
});

test('13. Upload failure state: cleanly separates UPLOAD_FAILED from ARTIFACT_READY and PUBLISHED', () => {
  const all10 = [
    'GENERATION_STARTED',
    'RENDERED',
    'QUALITY_BLOCKED',
    'RIGHTS_BLOCKED',
    'AUTH_BLOCKED',
    'ARTIFACT_READY',
    'AWAITING_APPROVAL',
    'UPLOADED_UNLISTED',
    'PUBLISHED',
    'UPLOAD_FAILED',
  ];
  for (const state of all10) {
    assert.equal(PIPELINE_OUTCOMES[state], state);
  }
  assert.notEqual(PIPELINE_OUTCOMES.UPLOAD_FAILED, PIPELINE_OUTCOMES.PUBLISHED);
  assert.notEqual(PIPELINE_OUTCOMES.UPLOAD_FAILED, PIPELINE_OUTCOMES.ARTIFACT_READY);
});

test('14. Human approval & workflow result classification: enforces APPROVE_PUBLISH + rights + channel match', () => {
  assert.equal(classifyStageAOutcome({ technicalQualityPassed: false, rightsPassed: true }), PIPELINE_OUTCOMES.QUALITY_BLOCKED);
  assert.equal(classifyStageAOutcome({ technicalQualityPassed: true, rightsPassed: false }), PIPELINE_OUTCOMES.RIGHTS_BLOCKED);
  assert.equal(classifyStageAOutcome({ technicalQualityPassed: true, rightsPassed: true, authBlocked: true }), PIPELINE_OUTCOMES.AUTH_BLOCKED);
  assert.equal(classifyStageAOutcome({ technicalQualityPassed: true, rightsPassed: true }), PIPELINE_OUTCOMES.AWAITING_APPROVAL);

  const baseArgs = {
    approvalConfirmation: 'APPROVE_PUBLISH',
    targetVisibility: 'unlisted',
    technicalQualityPassed: true,
    rightsResult: { passed: true, blockers: [] },
    channelVerify: { ok: true, authenticatedChannelId: 'UC1234567890123456789012' },
    capCheck: { allowed: true, reason: 'OK' },
    renderMode: 'verified_creator_clips',
  };
  assert.equal(evaluateStageBApproval(baseArgs).outcomeCode, PIPELINE_OUTCOMES.UPLOADED_UNLISTED);
  assert.equal(evaluateStageBApproval({ ...baseArgs, targetVisibility: 'public' }).outcomeCode, PIPELINE_OUTCOMES.PUBLISHED);
  assert.equal(evaluateStageBApproval({ ...baseArgs, approvalConfirmation: '' }).approved, false);
  assert.equal(evaluateStageBApproval({ ...baseArgs, channelVerify: { ok: false, reason: 'CHANNEL_ID_MISMATCH' } }).outcomeCode, PIPELINE_OUTCOMES.AUTH_BLOCKED);
  assert.equal(evaluateStageBApproval({ ...baseArgs, targetVisibility: 'public', rightsResult: { passed: false, blockers: ['Unverified clip'] } }).outcomeCode, PIPELINE_OUTCOMES.RIGHTS_BLOCKED);
  assert.equal(evaluateStageBApproval({ ...baseArgs, targetVisibility: 'public', renderMode: 'original_motion_graphics_preview' }).outcomeCode, PIPELINE_OUTCOMES.PUBLISHED);
});

test('15. Intact Title & Hashtag Guard: prevents mid-word clipped trailing hashtags', () => {
  const cleanShort = trimTitleAndHashtagsCleanly(
    "Fran's True Power Awakens! #ReincarnatedasaSwordSeason2 #Fran #Anime #Shorts #ReincarnatedAsASword",
    ['#ReincarnatedasaSwordSeason2', '#Fran', '#Anime', '#ReincarnatedAsASword'],
    95,
    true
  );
  assert.ok(cleanShort.length <= 95);
  assert.ok(cleanShort.endsWith('#Shorts'));
  assert.equal(/#ReincarnatedAsA\b/i.test(cleanShort), false, 'Must never slice a hashtag mid-word');

  const cleanLong = trimTitleAndHashtagsCleanly(
    "Why Fran's Evolution Breaks Every Rule of the Sword System",
    ['#Tenken', '#AnimeBreakdown'],
    90,
    false
  );
  assert.ok(cleanLong.length <= 90);
  assert.equal(/#Shorts/i.test(cleanLong), false, '16:9 long-form videos should not include #Shorts');
});

test('16. Dual-format daily cap: allows 1 Short + 1 Video 16:9 under dailyCap=2, blocks same-format second upload', () => {
  const now = Date.now();
  const log = [
    {
      targetChannelHandle: '@ZenkuroAnime',
      format: 'short_9x16',
      youtubeVideoId: 'shortVid001',
      contentFingerprint: 'fp_short_today',
      uploadedAt: new Date(now - 60 * 60 * 1000).toISOString(),
    },
  ];
  const allowVideo16x9 = checkDuplicateAndDailyCap({
    uploadLog: log,
    channelHandle: '@ZenkuroAnime',
    contentFingerprint: 'fp_long_today',
    dailyCap: 2,
    videoFormat: 'video_16x9',
    perFormatDailyCap: 1,
    nowMs: now,
  });
  assert.equal(allowVideo16x9.allowed, true);

  const blockSecondShort = checkDuplicateAndDailyCap({
    uploadLog: log,
    channelHandle: '@ZenkuroAnime',
    contentFingerprint: 'fp_short_2',
    dailyCap: 2,
    videoFormat: 'short_9x16',
    perFormatDailyCap: 1,
    nowMs: now,
  });
  assert.equal(blockSecondShort.allowed, false);
  assert.equal(blockSecondShort.reason, 'FORMAT_DAILY_CAP_REACHED');
});

test('17. Dual-format technical spec validation: enforces 1080x1920 Shorts and 1920x1080 16:9 Videos', () => {
  assert.equal(
    validateDualFormatSpec({ width: 1080, height: 1920, durationSec: 21, videoFormat: 'short_9x16' }).valid,
    true
  );
  assert.equal(
    validateDualFormatSpec({ width: 1920, height: 1080, durationSec: 21, videoFormat: 'short_9x16' }).valid,
    false
  );
  assert.equal(
    validateDualFormatSpec({ width: 1920, height: 1080, durationSec: 185, videoFormat: 'video_16x9' }).valid,
    true
  );
  assert.equal(
    validateDualFormatSpec({ width: 1920, height: 1080, durationSec: 22, videoFormat: 'video_16x9' }).valid,
    false
  );
});

test('18. Pre-publish AI quality critic: distinguishes AUTO_PUBLISH (>=85) from ARTIFACT_ONLY blockers', () => {
  const strong = evaluatePrePublishQualityCritic({
    videoFormat: 'short_9x16',
    meanDb: -14.2,
    rightsResult: { passed: true },
    minPublishScore: 85,
    blueprint: {
      title: "Fran's Secret Black Lightning Evolution #Tenken #Shorts",
      hookLine: "Nobody noticed the hidden seal breaking inside Fran's sword.",
      script:
        "Nobody noticed the hidden seal breaking inside Fran's sword. Right before the demon general struck, Teacher unlocked a forgotten tier that rewrote the entire battle and sealed her rank among true legends today.",
      loopConnectorLine: 'Which is exactly why nobody saw what happened when',
      hashtags: ['#Tenken', '#Fran', '#Anime', '#Shorts'],
    },
  });
  assert.equal(strong.publishDecision, 'AUTO_PUBLISH');
  assert.ok(strong.totalScore >= 85);

  const weak = evaluatePrePublishQualityCritic({
    videoFormat: 'short_9x16',
    meanDb: -28.0,
    rightsResult: { passed: false },
    minPublishScore: 85,
    blueprint: {
      title: 'Hey',
      hookLine: 'Hey guys welcome',
      script: 'Too short.',
      loopConnectorLine: '',
    },
  });
  assert.equal(weak.publishDecision, 'ARTIFACT_ONLY');
  assert.ok(weak.blockers.length >= 3);
});

test('19. Kill switch & daily quota cap: honors PAUSED=true and caps YouTube uploads at 3/day (1600 units each)', () => {
  assert.equal(isKillSwitchPaused({ PAUSED: 'true' }), true);
  assert.equal(isKillSwitchPaused({ PAUSED: 'false' }), false);

  const now = Date.now();
  const threeUploads = [1, 2, 3].map((i) => ({
    platform: 'youtube',
    platformPostId: `vid_${i}`,
    outcomeCode: 'PUBLISHED',
    uploadedAt: new Date(now - i * 3600000).toISOString(),
  }));
  const q = calculateYouTubeDailyQuota({ uploadLog: threeUploads, nowMs: now, maxUploadsPerDay: 3 });
  assert.equal(q.allowed, false);
  assert.equal(q.uploadsToday, 3);
  assert.equal(q.estimatedUsedUnits, 4800);
});

test('20. Idempotent uploads: detects existing videoHash and prevents duplicate upload on retry', () => {
  const hash = computeBufferSha256(Buffer.from('rendered-mp4-bytes'));
  const log = recordIdempotentUploadState([], {
    videoHash: hash,
    platform: 'youtube',
    platformPostId: 'yt_abc12345',
    outcomeCode: 'PUBLISHED',
  });
  const hit = findExistingUploadByHash(log, hash, 'youtube');
  assert.ok(hit);
  assert.equal(hit.platformPostId, 'yt_abc12345');
});

test('21. Circuit breaker: trips PAUSED=true after 3 consecutive failures or any video rejection/removal', () => {
  let state = { consecutiveFailures: 0 };
  state = evaluateCircuitBreaker({ circuitState: state, recentEvent: 'failure', maxConsecutiveFailures: 3 });
  assert.equal(state.shouldPause, false);
  state = evaluateCircuitBreaker({ circuitState: state, recentEvent: 'failure', maxConsecutiveFailures: 3 });
  assert.equal(state.shouldPause, false);
  state = evaluateCircuitBreaker({ circuitState: state, recentEvent: 'failure', maxConsecutiveFailures: 3 });
  assert.equal(state.shouldPause, true);

  const rejected = evaluateCircuitBreaker({ circuitState: { consecutiveFailures: 0 }, recentEvent: 'rejected_or_removed' });
  assert.equal(rejected.shouldPause, true);
});

test('22. Automatic quality gate & bench queue: publishes >= threshold, retries once with different format, then skips to bench', () => {
  const pass = evaluateAutomaticQualityGate({ hookScore: 88, originalityScore: 85, policyRiskScore: 95, threshold: 80, attempt: 1 });
  assert.equal(pass.decision, 'publish');

  const retry = evaluateAutomaticQualityGate({ hookScore: 60, originalityScore: 65, policyRiskScore: 90, threshold: 80, attempt: 1 });
  assert.equal(retry.decision, 'regenerate_different_format');

  const skip = evaluateAutomaticQualityGate({ hookScore: 60, originalityScore: 65, policyRiskScore: 90, threshold: 80, attempt: 2 });
  assert.equal(skip.decision, 'skip_to_bench');

  const nextBench = selectNextBenchVideo({
    benchManifest: {
      videos: [
        { id: 'b1', approved: true, published: true, videoHash: 'h1' },
        { id: 'b2', approved: true, published: false, videoHash: 'h2' },
      ],
    },
    uploadLog: [],
  });
  assert.equal(nextBench?.id, 'b2');
});

test('23. 6 rotating formats & director-dna angle: never uses same format twice in a row', () => {
  assert.ok(ROTATING_VIDEO_FORMATS.length >= 6);
  const next = pickNextRotatingFormat({ lastFormatId: 'ranking', directorDna: {} });
  assert.notEqual(next.id, 'ranking');
  const angle = extractOriginalAngleFromDirectorDna({}, next.id, 'Solo Leveling');
  assert.ok(angle.length > 20);
});

test('24. Policy safety blocklist & clip manifest strict check: skips health/finance/news and unmanifested clips', () => {
  assert.equal(isBlockedPolicyTopic('Best crypto investing advice for passive income').blocked, true);
  assert.equal(isBlockedPolicyTopic('Breaking news election update').blocked, true);
  assert.equal(isBlockedPolicyTopic('Medical cure for weight loss').blocked, true);
  assert.equal(isBlockedPolicyTopic('Cid Kagenou atomic aura character spotlight').blocked, false);

  assert.equal(validateClipManifestEntryStrict({ source: 'local', creator: 'Zenkuro' }).valid, false);
  assert.equal(
    validateClipManifestEntryStrict({ source: 'local', creator: 'Zenkuro', licence: 'CC0', verificationStatus: 'verified' }).valid,
    true
  );
});

test('25. Runtime Gemini model discovery: orders Flash -> Flash-Lite -> Gemma without hardcoded names', async () => {
  const fakeFetch = async () => ({
    ok: true,
    json: async () => ({
      models: [
        { name: 'models/gemma-3-27b-it', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-2.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-2.5-flash-tts', supportedGenerationMethods: ['generateContent'] },
      ],
    }),
  });
  const chain = await discoverFreeGeminiModelChain({ apiKey: 'test-key', fetchImpl: fakeFetch });
  assert.deepEqual(chain, ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemma-3-27b-it']);
});

test('26. FFmpeg render & caption cut-off validation: catches bad resolution, silence, black frames, and cut-off captions', () => {
  const ok = validateRenderProbeMetrics({
    width: 1080,
    height: 1920,
    durationSec: 26,
    hasAudioStream: true,
    audioMeanDb: -15.5,
    maxBlackDurationSec: 0,
    captions: ['HE NEVER WASTED A SECOND', 'SILENT DAILY GRIND'],
    captionPositionYRatio: 0.74,
  });
  assert.equal(ok.passed, true);

  const bad = validateRenderProbeMetrics({
    width: 1920,
    height: 1080,
    durationSec: 26,
    hasAudioStream: true,
    audioMeanDb: -60,
    maxBlackDurationSec: 1.2,
    captions: ['THIS CAPTION LINE IS WAY TOO LONG AND WILL BE CUT OFF ON A 1080X1920 VERTICAL SCREEN'],
    captionPositionYRatio: 0.92,
  });
  assert.equal(bad.passed, false);
  assert.ok(bad.blockers.length >= 4);
});

test('27. Weekly analytics diversity cap: prevents director-dna.json from collapsing into one template', () => {
  const skewedUploads = Array.from({ length: 40 }, () => ({ formatId: 'ranking', views: 500000, qualityScore: 95 }));
  const updated = updateDirectorDnaWithDiversityCap({
    directorDna: {},
    uploadLog: skewedUploads,
    maxFormatWeight: 0.35,
    minFormatWeight: 0.08,
  });
  for (const weight of Object.values(updated.formatWeights)) {
    assert.ok(Number(weight) <= 0.3501, `Expected weight <= 0.35, got ${weight}`);
    assert.ok(Number(weight) >= 0.0799, `Expected weight >= 0.08, got ${weight}`);
  }
});

test('28. Silent-failure run-summary & health-check no-upload streak: formats published, failed, stale (>60m), warn@3, critical@7', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  const published = buildRunSummaryTelegramPayload({
    uploadLog: [{ youtubeVideoId: 'abc12345678', youtubeTitle: 'Cid Aura Test', youtubeUrl: 'https://youtube.com/shorts/abc12345678', outcomeCode: 'PUBLISHED', uploadedAt: '2026-12-12T11:45:00Z' }],
    reviewReport: null,
    nowMs: now,
  });
  assert.equal(published.status, 'PUBLISHED');
  assert.ok(published.message.includes('Cid Aura Test') && published.message.includes('https://youtube.com/shorts/abc12345678'));

  const blocked = buildRunSummaryTelegramPayload({
    uploadLog: [],
    reviewReport: {
      generatedAt: '2026-12-12T11:55:00Z',
      outcomeCode: 'QUALITY_BLOCKED',
      compositeQualityScore: 76,
      hasVoiceover: false,
      voiceDurationSec: 0,
      technicalIssues: ['Missing voiceover', 'Audio silent', 'Low score', 'Fourth issue ignored'],
    },
    nowMs: now,
  });
  assert.equal(blocked.status, 'NOT_UPLOADED');
  assert.equal(blocked.urgent, true);
  assert.ok(blocked.message.includes('QUALITY_BLOCKED'));
  assert.ok(blocked.message.includes('score=76'));
  assert.ok(blocked.message.includes('voiceover=NO'));
  assert.ok(blocked.message.includes('Missing voiceover') && !blocked.message.includes('Fourth issue ignored'));

  const stale = buildRunSummaryTelegramPayload({
    uploadLog: [{ uploadedAt: '2026-12-12T09:00:00Z', outcomeCode: 'PUBLISHED', youtubeVideoId: 'old12345678' }],
    reviewReport: { generatedAt: '2026-12-12T09:00:00Z' },
    nowMs: now,
  });
  assert.equal(stale.status, 'PAUSED_OR_SKIPPED');
  assert.ok(stale.message.toLowerCase().includes('paused or skipped'));

  const warn3 = evaluateNoUploadStreak({
    uploadLog: [
      { outcomeCode: 'QUALITY_BLOCKED' },
      { outcomeCode: 'VOICEOVER_FAILED' },
      { outcomeCode: 'QUALITY_BLOCKED' },
      { outcomeCode: 'PUBLISHED', youtubeVideoId: 'good1234567' },
    ],
  });
  assert.equal(warn3.consecutiveNoUploadRuns, 3);
  assert.equal(warn3.severity, 'WARN');

  const crit7 = evaluateNoUploadStreak({
    uploadLog: Array.from({ length: 7 }, () => ({ outcomeCode: 'QUALITY_BLOCKED' })),
  });
  assert.equal(crit7.consecutiveNoUploadRuns, 7);
  assert.equal(crit7.severity, 'CRITICAL');
});

test('29. PAT-free pause.json & resume: circuit breaker writes pause.json when REPO_ADMIN_TOKEN absent and isKillSwitchPaused honors it', async () => {
  const tmpPause = path.resolve('.tmp-test-pause.json');
  try {
    clearPauseFile(tmpPause);
    assert.equal(isKillSwitchPaused({ PAUSED: 'false' }, tmpPause), false);
    const res = await setGitHubRepoPausedVariable({
      paused: true,
      reason: '3 consecutive failures',
      repo: 'owner/repo',
      token: '',
      dryRun: false,
      pauseFilePath: tmpPause,
    });
    assert.equal(res.method, 'LOCAL_PAUSE_FILE');
    assert.equal(isKillSwitchPaused({ PAUSED: 'false' }, tmpPause), true);
    assert.equal(readPauseFile(tmpPause).reason, '3 consecutive failures');

    clearPauseFile(tmpPause);
    assert.equal(isKillSwitchPaused({ PAUSED: 'false' }, tmpPause), false);
  } finally {
    if (fs.existsSync(tmpPause)) fs.unlinkSync(tmpPause);
  }
});

test('30. Bench queue CLI helper: copies MP4 into bench/, computes SHA-256 and appends approved:false entry to manifest', () => {
  const tmpDir = path.resolve('.tmp-bench-test');
  const tmpSrc = path.join(tmpDir, 'sample-short.mp4');
  const tmpBenchDir = path.join(tmpDir, 'bench');
  const tmpManifest = path.join(tmpBenchDir, 'manifest.json');
  try {
    fs.mkdirSync(tmpDir, { recursive: true });
    const fakeVideoBytes = Buffer.from('FAKE_MP4_HEADER_ZENKURO_TEST_DATA');
    fs.writeFileSync(tmpSrc, fakeVideoBytes);

    const expectedHash = computeBufferSha256(fakeVideoBytes);
    const { entry, destFullPath } = addVideoToBenchManifest({
      mp4Path: tmpSrc,
      title: 'Cid Kagenou Coldest Entrance',
      benchDir: tmpBenchDir,
      manifestPath: tmpManifest,
    });
    assert.equal(fs.existsSync(destFullPath), true);
    assert.equal(entry.videoHash, expectedHash);
    assert.equal(entry.approved, false);
    assert.equal(entry.published, false);
    const saved = JSON.parse(fs.readFileSync(tmpManifest, 'utf8'));
    assert.equal(saved.videos.length, 1);
    assert.equal(saved.videos[0].videoHash, expectedHash);
    assert.equal(saved.videos[0].approved, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('31. Reanimate & Remotion skills engine: deterministic spring overshoot + 2.2s-3.8s visual reset schedule', async () => {
  const skills = await import('./skills-engine.mjs');
  const s0 = skills.computeReanimateSpring({ frame: 0, fps: 30, stiffness: 260, damping: 16 });
  const sPeak = skills.computeReanimateSpring({ frame: 9, fps: 30, stiffness: 260, damping: 16 });
  const sSettled = skills.computeReanimateSpring({ frame: 45, fps: 30, stiffness: 260, damping: 16 });
  assert.equal(s0, 0);
  assert.ok(sPeak > 0.9, `Expected responsive spring rise, got ${sPeak}`);
  assert.ok(Math.abs(sSettled - 1) < 0.05, `Expected spring to settle near 1.0, got ${sSettled}`);

  const sched = skills.buildVisualResetSchedule({ durationSec: 28, fps: 30, formatId: 'character_spotlight' });
  assert.equal(sched.beats[0].endSec, 1.7);
  assert.equal(sched.beats[0].role, 'pattern_interrupt_hook');
  assert.ok(sched.averageBeatIntervalSec >= 2.2 && sched.averageBeatIntervalSec <= 3.8);
});

test('32. Remotion-Shorts safe-zone guard & procedural SFX schedule: blocks YouTube UI collisions', async () => {
  const skills = await import('./skills-engine.mjs');
  const safe = skills.validateShortsSafeZone({
    captions: ['ASTA NEVER NEEDED MAGIC', 'HE BROKE THE SYSTEM'],
    boxX: 90,
    boxY: 1180,
    boxWidth: 800,
    fontSizePx: 60,
  });
  assert.equal(safe.passed, true);

  const colliding = skills.validateShortsSafeZone({
    captions: ['THIS CAPTION IS FAR TOO LONG FOR A 9:16 VERTICAL YOUTUBE SHORT'],
    boxX: 40,
    boxY: 1420,
    boxWidth: 980,
    fontSizePx: 72,
  });
  assert.equal(colliding.passed, false);
  assert.ok(colliding.issues.length >= 3);

  const sched = skills.buildVisualResetSchedule({ durationSec: 24, fps: 30, formatId: 'ranking' });
  const sfx = skills.buildProceduralSfxSchedule(sched);
  assert.equal(sfx.length, sched.beats.length);
  assert.equal(sfx[0].cue, 'hook_slam');
});

test('33. Claude-Shorts 5-dimension viral rubric, word-boundary cut snapping & seamless loop check', async () => {
  const skills = await import('./skills-engine.mjs');
  const snapped = skills.snapSceneCutsToWordBoundaries(
    [1.65, 4.2],
    [
      { word: 'Asta', start: 1.4, end: 1.72 },
      { word: 'never', start: 4.0, end: 4.5 },
    ]
  );
  assert.equal(snapped[0], 1.72);
  assert.equal(snapped[1], 4.0);

  const rubric = skills.scoreShortFiveDimensions({
    hookLine: 'Why Lucifero feared Asta before a single swing',
    narrationScript: Array(55).fill('word').join(' ') + ' real reason nobody noticed',
    loopConnectorLine: 'Every devil misread his silence, and that is why',
    debateAnchor: 'Who wins at full power: Demon Asta or Prime Yami?',
    resetSchedule: skills.buildVisualResetSchedule({ durationSec: 26, fps: 30, formatId: 'character_spotlight' }),
    hasVoiceover: true,
    safeZonePassed: true,
  });
  assert.equal(rubric.passed, true);
  assert.ok(rubric.totalScore >= 85);
  assert.equal(rubric.loopCheck.seamlessBridgeDetected, true);
});

test('34. @ZenkuroAnime channel study guard: blocks off-niche gaming drift and cleans hashtag-stuffed titles', async () => {
  const skills = await import('./skills-engine.mjs');
  const gamingDrift = skills.auditChannelTitleAndFranchise('GAMING #gaming #games #shorts #gta5 #godofwar');
  assert.equal(gamingDrift.allowed, false);
  assert.equal(gamingDrift.offNicheDriftBlocked, true);

  const messyClover = skills.auditChannelTitleAndFranchise(
    'THE MOST INSANE BLACK CLOVER MOMENT🔥🥶 #BlackClover #AnimeEdit #Shorts#newepisode #blackcloverseason2'
  );
  assert.equal(messyClover.allowed, true);
  assert.equal(messyClover.hadHashtagStuffing, true);
  assert.ok(messyClover.cleanTitle.length <= 54);
  assert.ok(messyClover.cleanTitle.endsWith('#Shorts'));
  assert.equal(messyClover.matchedFranchise, 'Black Clover');
});

test('35. Full-bleed render & cropdetect fix: zero black letterbox bars in HTML canvas and max-frame cropdetect=limit=2', () => {
  const genSrc = fs.readFileSync(path.resolve('bot', 'generate-and-upload.mjs'), 'utf8');
  assert.equal(genSrc.includes("ctx.fillStyle = '#000000';\n      ctx.fillRect(0, 0, W"), false, 'Must not draw #000000 letterbox bars');
  assert.ok(genSrc.includes('cropdetect=limit=2:round=2:reset=0'), 'Must use cropdetect=limit=2 so dark anime skies do not false-fail');
  assert.ok(genSrc.includes('gemini-2.5-flash-preview-tts'), 'Must include live Gemini TTS model in fallback chain');
  assert.ok(genSrc.includes('isValidImageBuffer'), 'Must validate magic bytes before saving AI art');
});

test('36. End-to-end voiced Stage A -> Stage B contract: 105-word 34s Short passes critic (>=80), probe, and publish gate', () => {
  const script105 = Array(102).fill('Asta').join(' ') + ' shattered every limit!';
  const critic = evaluatePrePublishQualityCritic({
    videoFormat: 'short_9x16',
    meanDb: -14.2,
    rightsResult: { passed: true },
    minPublishScore: 80,
    blueprint: {
      title: 'Why Lucifero Feared Asta Before One Swing #Shorts',
      hookLine: 'Why Lucifero feared Asta before a single swing',
      script: script105,
      loopConnectorLine: 'Every devil misread his silence, and that is why',
      hashtags: ['#BlackClover', '#Asta', '#Shorts'],
    },
  });
  assert.equal(critic.publishDecision, 'AUTO_PUBLISH');
  assert.ok(critic.totalScore >= 85, `Expected critic score >= 85, got ${critic.totalScore}`);

  const probe = validateRenderProbeMetrics({
    width: 1080,
    height: 1920,
    durationSec: 34,
    hasAudioStream: true,
    audioMeanDb: -14.2,
    maxBlackDurationSec: 0,
    captions: ['LUCIFERO FEARED ASTA', 'ANTI-MAGIC NEVER BLINKED'],
    captionPositionYRatio: 0.72,
  });
  assert.equal(probe.passed, true);

  const gate = evaluateAutomaticQualityGate({
    hookScore: 88,
    originalityScore: 86,
    policyRiskScore: 96,
    threshold: 80,
    attempt: 1,
  });
  assert.equal(gate.decision, 'publish');
});

test('37. Shorts runner uses the headless renderer and keeps scheduled runs artifact-only', () => {
  const cfg = JSON.parse(fs.readFileSync(path.resolve('bot', 'config.json'), 'utf8'));
  assert.equal(cfg.winnerBlueprint?.referenceVideoId, 'niplKiLJ7eY');
  assert.equal(cfg.winnerBlueprint?.uniqueVariationRequired, true);
  assert.ok(cfg.reliability.maxShortsPerDay >= 1 && cfg.reliability.maxShortsPerDay <= 3);
  assert.ok(cfg.reliability.maxShortsPerDay * cfg.reliability.quotaUnitsPerUpload <= 4800);
  assert.ok(cfg.qualityGate.minCompositeScore >= 80);

  const wf = fs.readFileSync(path.resolve('.github', 'workflows', 'anime-shorts-ai-manager.yml'), 'utf8');
  assert.ok(wf.includes('headless_render.py'), 'Workflow must invoke the ZeroManaHQ headless renderer');
  assert.ok(wf.includes("default: 'private'"), 'Workflow must default to private draft review');
  assert.ok(wf.includes("environment:") && wf.includes("'youtube-public'"), 'Public publishing must use a protected environment');
  assert.ok(wf.includes("inputs.dry_run != true"), 'Dry-runs must never enter the publishing job');
  assert.ok(wf.includes('stage_a_ready='), 'Workflow must compute strict stage_a_ready from review-report.json');
  const cronMatches = wf.match(/- cron:/g) || [];
  assert.ok(cronMatches.length >= 1, 'Workflow must include a daily private-draft launch slot');
});

test('38. YouTube upload requires explicit approval and a supported visibility', () => {
  assert.equal(validatePublicationRequest({ approvalConfirmation: 'true', targetVisibility: 'public' }).authorized, true);
  assert.equal(validatePublicationRequest({ approvalConfirmation: 'false', targetVisibility: 'public' }).authorized, false);
  assert.equal(validatePublicationRequest({ approvalConfirmation: 'true', targetVisibility: 'default' }).authorized, false);
});

test('39. Personal editor uses structural references and produces storyboard-first QA artifacts', () => {
  const manifest = JSON.parse(fs.readFileSync(path.resolve('References', 'manifest.json'), 'utf8'));
  const channelStudy = JSON.parse(fs.readFileSync(path.resolve('analytics', 'channel-study.json'), 'utf8'));
  const references = selectReferenceSet(channelStudy, manifest);
  assert.equal(references.winners.length, 5);
  assert.equal(references.misses.length, 2);
  assert.equal(references.allocation.blackClover, 45);
  assert.equal(references.allocation.highVelocityShonen, 35);
  assert.equal(references.allocation.breakoutSeasonal, 20);

  const storyboard = buildStoryboard({
    topic: 'Asta Defies the Devil',
    franchise: 'Black Clover',
    referenceSet: references,
  });
  assert.equal(storyboard.canvas.width, 1080);
  assert.equal(storyboard.canvas.height, 1920);
  assert.equal(storyboard.canvas.fps, 30);
  assert.equal(storyboard.acts[0].endSec, 1.7);
  assert.ok(storyboard.resetSchedule.averageBeatIntervalSec >= 2.0);

  const qa = buildQaReport(storyboard, channelStudy);
  assert.equal(qa.humanReviewRequired, true);
  assert.ok(qa.scoreOutOf100 >= 80);
  assert.equal(qa.safeZone.passed, true);
  assert.match(storyboard.title, /#Shorts$/);
});

test('40. HyperFrames composition is 1080x1920 and uses storyboard reset beats', () => {
  const storyboard = buildStoryboard({
    topic: 'Asta Defies the Devil',
    franchise: 'Black Clover',
  });
  const html = buildHyperframesComposition(storyboard);
  assert.match(html, /width: 1080px/);
  assert.match(html, /height: 1920px/);
  assert.match(html, /data-composition-id="zenkuro-short"/);
  assert.match(html, /hookPunch/);
  assert.ok((html.match(/class="reset/g) || []).length >= 7);
});

test('41. Claude editing skill adapters are present and linked to their upstream sources', () => {
  const skillNames = [
    'faster-whisper',
    'video-use',
    'herk-edit-kit',
    'short-form-edit',
    'claude-video-effects',
    'earshot',
    'ffmpeg',
  ];
  for (const name of skillNames) {
    const skillFile = path.resolve('.claude', 'skills', name, 'SKILL.md');
    assert.equal(fs.existsSync(skillFile), true, `Missing Claude skill adapter: ${name}`);
    const content = fs.readFileSync(skillFile, 'utf8');
    assert.match(content, /^---\nname: /);
  }
  assert.match(fs.readFileSync(path.resolve('CLAUDE.md'), 'utf8'), /faster-whisper/);
});

test('42. Production brief enforces one private draft, 80-point QA and 45/35/20 allocation', () => {
  const brief = JSON.parse(fs.readFileSync(path.resolve('automation', 'shorts-production-brief.json'), 'utf8'));
  const cfg = JSON.parse(fs.readFileSync(path.resolve('bot', 'config.json'), 'utf8'));
  assert.equal(brief.goal, 'maximize_views');
  assert.equal(brief.cadence.draftsPerDay, 1);
  assert.equal(brief.cadence.scheduleUtc, '10:00');
  assert.equal(brief.publishing.defaultVisibility, 'private');
  assert.equal(brief.franchiseAllocation.blackClover, 45);
  assert.equal(brief.franchiseAllocation.highVelocityPillars, 35);
  assert.equal(brief.franchiseAllocation.seasonalBreakout, 20);
  assert.equal(brief.style.durationSec[0], 16);
  assert.equal(brief.style.durationSec[1], 20);
  assert.equal(brief.quality.minimumScore, 80);
  assert.equal(brief.metadata.titleMaxChars, 52);
  assert.equal(cfg.reliability.maxShortsPerDay, 1);
  assert.equal(cfg.youtubePrivacy, 'private');
  assert.equal(cfg.visualSourceMode, 'licensed_or_generated_only');

  const wf = fs.readFileSync(path.resolve('.github', 'workflows', 'anime-shorts-ai-manager.yml'), 'utf8');
  assert.equal((wf.match(/- cron:/g) || []).length, 1);
  assert.ok(wf.includes("- cron: '0 10 * * *'"));
  assert.ok(wf.includes("default: 'private'"));
});

