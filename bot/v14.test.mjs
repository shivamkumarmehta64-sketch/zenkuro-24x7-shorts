/**
 * ZENKURO Cutline v15 — 18-Scenario Automated Verification Suite (Node.js Built-In Test Runner)
 * Runs with ZERO production YouTube/Gemini credentials and ZERO network uploads:
 *   node --test bot/v14.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
  recordQuotaUsageInState,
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
  parseIsoDurationSeconds,
  classifyPublicYouTubeShortCandidate,
  verifyYouTubeShortEndpoint,
  buildTrendDiscoveryQueries,
  deduplicateTrendCandidates,
  collectYouTubeTrendCandidates,
  updateTrendVelocitySnapshots,
  detectCrossCreatorClustersAndHooks,
  scoreAndSelectTrendOpportunity,
  buildTrendDirectorBrief,
  checkDirectorScriptOriginality,
  resolveRendererEngineSpec,
  probeVideoFileWithFfprobe,
  reconcileRecentYouTubeUploads,
  signN8nPayload,
  verifyN8nDispatchPayload,
  checkAndRecordDispatchJobId,
  sendSignedN8nCallback,
  resolvePublishOperationalMode,
  buildStagingVerificationReceipt,
  identifyDueAnalyticsCheckpoints,
  recordIsolatedAnalyticsSnapshot,
  computeAdaptivePublishingCadence,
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

test('19. Kill switch & official split YouTube quota buckets: honors PAUSED=true, 100/day search & insert calls, and 10k general pool', () => {
  assert.equal(isKillSwitchPaused({ PAUSED: 'true' }), true);
  assert.equal(isKillSwitchPaused({ PAUSED: 'false' }, null), false);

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
  assert.equal(q.buckets.videosInsert.limitCalls, 100);
  assert.equal(q.buckets.videosInsert.usedCalls, 3);
  assert.equal(q.buckets.searchList.limitCalls, 100);
  assert.equal(q.buckets.generalPool.limitUnits, 10000);
  assert.equal(q.estimatedUsedUnits, 306);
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

test('41. Phase 1 OAuth HTTP 400 diagnosis: classifies invalid_grant vs invalid_client and redacts secret values', async () => {
  const secretToken = '1//0g_FAKE_REFRESH_SECRET_TOKEN_XYZ';
  const secretClient = 'GOCSPX-FAKE-CLIENT-SECRET-999';
  const expiredRes = await exchangeRefreshTokenForAccessToken(
    { ok: true, clientId: '123.apps.googleusercontent.com', clientSecret: secretClient, refreshToken: secretToken },
    async () => ({
      ok: false,
      status: 400,
      json: async () => ({
        error: 'invalid_grant',
        error_description: `Token ${secretToken} has been expired or revoked for ${secretClient}.`,
      }),
    })
  );
  assert.equal(expiredRes.ok, false);
  assert.equal(expiredRes.outcomeCode, PIPELINE_OUTCOMES.AUTH_BLOCKED);
  assert.equal(expiredRes.httpStatus, 400);
  assert.equal(expiredRes.googleError, 'invalid_grant');
  assert.equal(expiredRes.probableCause, 'REFRESH_TOKEN_EXPIRED_OR_REVOKED');
  assert.equal(JSON.stringify(expiredRes).includes(secretToken), false);
  assert.equal(JSON.stringify(expiredRes).includes(secretClient), false);

  const clientErr = await exchangeRefreshTokenForAccessToken(
    { ok: true, clientId: 'bad-id', clientSecret: 'bad-sec', refreshToken: 'ref' },
    async () => ({
      ok: false,
      status: 401,
      json: async () => ({ error: 'invalid_client', error_description: 'The OAuth client was not found.' }),
    })
  );
  assert.equal(clientErr.probableCause, 'OAUTH_CLIENT_ID_OR_SECRET_MISMATCH');
});

test('42. Phase 1 Fail-closed provenance: blocks savefromins/user-provided and unreviewed AI visuals into humanReviewQueue', () => {
  const rawDownloaderBlocked = validateAssetRightsManifest({
    version: 'v2-phase1',
    assets: [
      {
        assetId: 'raw-footage-user-source',
        filename: 'clips/savefromins.com_TV_999_0_720P.mp4',
        originalUrl: 'local://Raw Footage/savefromins.com_TV_999_0_720P.mp4',
        sourceProvider: 'user-provided',
        assetType: 'video',
        ownershipCategory: 'creator_owned',
        licenceName: 'User-provided source / uploader rights',
        licenceUrl: 'local://Raw Footage/',
        attributionRequired: false,
        attributionText: '',
        verificationDate: '2026-12-13',
        verificationStatus: 'verified',
      },
    ],
  });
  assert.equal(rawDownloaderBlocked.passed, false);
  assert.equal(rawDownloaderBlocked.outcomeCode, PIPELINE_OUTCOMES.RIGHTS_BLOCKED);
  assert.equal(rawDownloaderBlocked.humanReviewQueue.length, 1);

  const aiImageUnreviewed = validateAssetRightsManifest({
    version: 'v2-phase1',
    assets: [
      {
        assetId: 'ai-plate-1',
        filename: 'output/frame-1.png',
        originalUrl: 'local://output/frame-1.png',
        sourceProvider: 'cloudflare_flux',
        assetType: 'image',
        ownershipCategory: 'generated_with_documented_rights',
        licenceName: 'Cloudflare Workers AI',
        licenceUrl: 'https://developers.cloudflare.com/workers-ai/',
        attributionRequired: false,
        attributionText: '',
        verificationDate: '2026-12-13',
        verificationStatus: 'verified',
      },
    ],
  });
  assert.equal(aiImageUnreviewed.passed, false);
  assert.equal(aiImageUnreviewed.outcomeCode, PIPELINE_OUTCOMES.RIGHTS_BLOCKED);
  assert.equal(aiImageUnreviewed.humanReviewQueue.length, 1);

  const aiImageApproved = validateAssetRightsManifest({
    version: 'v2-phase1',
    assets: [
      {
        assetId: 'ai-plate-2',
        filename: 'output/original-oc.png',
        originalUrl: 'local://output/original-oc.png',
        sourceProvider: 'cloudflare_flux',
        assetType: 'image',
        ownershipCategory: 'generated_with_documented_rights',
        licenceName: 'Original non-infringing character concept',
        licenceUrl: 'local://assets/asset-manifest.json',
        attributionRequired: false,
        attributionText: '',
        verificationDate: '2026-12-13',
        verificationStatus: 'verified',
        originalDesignConfirmed: true,
        humanReviewStatus: 'approved',
      },
    ],
  });
  assert.equal(aiImageApproved.passed, true);
});

test('43. Phase 1 Clip quarantine: validateClipManifestEntryStrict & validateCreatorClipCandidate block pending_human_review & downloader files', () => {
  const strictFail = validateClipManifestEntryStrict({
    filename: 'savefromins.com_TV_999_0_720P.mp4',
    source: 'User-provided source',
    creator: 'Uploader',
    licence: 'User-provided source / uploader rights',
    verificationStatus: 'verified',
  });
  assert.equal(strictFail.valid, false);

  const candidateFail = validateCreatorClipCandidate({
    filename: 'clips/savefromins.com_TV_999_0_720P.mp4',
    width: 1080,
    height: 1920,
    durationSec: 18,
    manifestEntry: {
      filename: 'clips/savefromins.com_TV_999_0_720P.mp4',
      originalUrl: 'local://Raw Footage/savefromins.com_TV_999_0_720P.mp4',
      sourceProvider: 'user-provided',
      assetType: 'video',
      ownershipCategory: 'creator_owned',
      licenceName: 'User-provided source / uploader rights',
      licenceUrl: 'local://Raw Footage/',
      attributionRequired: false,
      attributionText: '',
      verificationDate: '2026-12-13',
      verificationStatus: 'verified',
      humanReviewStatus: 'pending_human_review',
    },
  });
  assert.equal(candidateFail.valid, false);
  assert.ok(candidateFail.blockers.length >= 2);
});

test('44. Phase 2 Official Quota Buckets: enforces separate search.list (100/day), videos.insert (100/day), and general pool (10k/day)', () => {
  const now = Date.now();
  let state = recordQuotaUsageInState({}, { endpoint: 'search.list', calls: 98, nowMs: now });
  const lowSearch = calculateYouTubeDailyQuota({
    uploadLog: [],
    quotaState: state,
    plannedSearchCalls: 5,
    nowMs: now,
  });
  assert.equal(lowSearch.allowed, false);
  assert.match(lowSearch.reason, /YOUTUBE_SEARCH_LIMIT_LOW/);
  assert.equal(lowSearch.buckets.searchList.remainingCalls, 2);

  const okPool = calculateYouTubeDailyQuota({
    uploadLog: [],
    quotaState: recordQuotaUsageInState({}, { endpoint: 'general', units: 250, nowMs: now }),
    plannedSearchCalls: 6,
    plannedGeneralUnits: 120,
    nowMs: now,
  });
  assert.equal(okPool.allowed, true);
  assert.equal(okPool.buckets.videosInsert.remainingCalls, 100);
  assert.equal(okPool.buckets.generalPool.remainingUnits, 9750);
});

test('45. Phase 2 Shorts Classification & fileDetails Limitation: <=180s without dimensions stays unverified_short_candidate', () => {
  assert.equal(parseIsoDurationSeconds('PT2M45S'), 165);
  assert.equal(parseIsoDurationSeconds('PT48S'), 48);

  const apiOnly = classifyPublicYouTubeShortCandidate({
    videoId: 'abc12345678',
    durationSeconds: 142,
    dimensions: null,
    verifiedShortsRoute: null,
  });
  assert.equal(apiOnly.shortClassification, 'unverified_short_candidate');
  assert.equal(apiOnly.aspectRatioStatus, 'unverified');
  assert.deepEqual(apiOnly.dimensions, { width: null, height: null });

  const ffprobeVertical = classifyPublicYouTubeShortCandidate({
    videoId: 'own12345678',
    durationSeconds: 142,
    dimensions: { width: 1080, height: 1920 },
  });
  assert.equal(ffprobeVertical.shortClassification, 'confirmed_short');
  assert.equal(ffprobeVertical.aspectRatioStatus, 'verified_vertical');
  assert.equal(ffprobeVertical.classificationConfidence, 'high');

  const tooLong = classifyPublicYouTubeShortCandidate({
    videoId: 'lng12345678',
    durationSeconds: 215,
    dimensions: { width: 1080, height: 1920 },
  });
  assert.equal(tooLong.shortClassification, 'long_form_or_ineligible');
});

test('46. Phase 2 Two-Snapshot Velocity & Zero-Short Clean Skip: never fabricates velocity and records rejections cleanly', () => {
  const t0 = Date.parse('2026-12-13T08:00:00Z');
  const t1 = Date.parse('2026-12-13T12:00:00Z');
  const cold = updateTrendVelocitySnapshots({
    snapshotStore: {},
    candidates: [{ videoId: 'vidA1111111', views: 5000, likes: 300, comments: 25, baselineViewsPerHour: 250 }],
    nowMs: t0,
  });
  assert.equal(cold.velocityByVideoId['vidA1111111'].velocityMethod, 'single_snapshot');
  assert.equal(cold.velocityByVideoId['vidA1111111'].deltaViewsPerHour, null);

  const warm = updateTrendVelocitySnapshots({
    snapshotStore: cold.snapshotStore,
    candidates: [{ videoId: 'vidA1111111', views: 21000, likes: 1800, comments: 140, baselineViewsPerHour: 800 }],
    nowMs: t1,
  });
  assert.equal(warm.velocityByVideoId['vidA1111111'].velocityMethod, 'two_snapshot');
  assert.equal(warm.velocityByVideoId['vidA1111111'].deltaViewsPerHour, 4000);

  const picked = scoreAndSelectTrendOpportunity({
    candidates: [
      {
        videoId: 'vidA1111111',
        title: 'Nobody noticed this hidden Black Clover anti-magic awakening',
        descriptionSnippet: 'Black Clover anime episode power reveal',
        channelId: 'UCc1',
        channelTitle: 'AnimeLab1',
        ageHours: 6,
        views: 21000,
        likes: 1800,
        comments: 140,
        baselineViewsPerHour: 3500,
        durationSeconds: 32,
        shortClassification: 'unverified_short_candidate',
        aspectRatioStatus: 'unverified',
      },
      {
        videoId: 'vidB2222222',
        title: 'Best crypto passive income trick',
        descriptionSnippet: 'forex crypto signals',
        channelId: 'UCc2',
        channelTitle: 'Spam1',
        ageHours: 2,
        views: 90000,
        likes: 1000,
        comments: 50,
        durationSeconds: 20,
        shortClassification: 'unverified_short_candidate',
        aspectRatioStatus: 'unverified',
      },
    ],
    velocityByVideoId: warm.velocityByVideoId,
    minConfidenceScore: 55,
    nowMs: t1,
  });
  assert.equal(picked.decision, 'SELECTED');
  assert.equal(picked.selected.videoId, 'vidA1111111');
  assert.equal(picked.rejections.some((r) => r.videoId === 'vidB2222222' && r.reasonCode === 'POLICY_BLOCKED'), true);

  const zeroDay = scoreAndSelectTrendOpportunity({
    candidates: [
      {
        videoId: 'vidC3333333',
        title: 'Random long essay',
        descriptionSnippet: 'unrelated podcast',
        channelId: 'UCc3',
        ageHours: 140,
        views: 50,
        likes: null,
        comments: null,
        durationSeconds: 320,
        shortClassification: 'long_form_or_ineligible',
        aspectRatioStatus: 'non_short',
      },
    ],
    velocityByVideoId: {},
    minConfidenceScore: 55,
    nowMs: t1,
  });
  assert.equal(zeroDay.selected, null);
  assert.equal(zeroDay.decision, 'SKIP_NO_ELIGIBLE_TREND');
  assert.equal(zeroDay.outcomeCode, PIPELINE_OUTCOMES.NO_ELIGIBLE_TREND);
  assert.equal(zeroDay.shouldGenerate, false);
});

test('47. Phase 3 Trend-to-Director Brief & Anti-Verbatim Guard: injects trend context and blocks verbatim title cloning', () => {
  const brief = buildTrendDirectorBrief({
    selectedTrend: {
      videoId: 'trd12345678',
      title: 'Nobody noticed Yami broke the devil barrier in one slash',
      topicCluster: 'black clover',
      detectedHookPattern: 'curiosity_gap',
      trendScore: 86,
      velocityMethod: 'two_snapshot',
      shortClassification: 'unverified_short_candidate',
    },
    animeTitle: 'Black Clover',
    epNum: 167,
    channelHandle: '@ZenkuroAnime',
  });
  assert.equal(brief.usedLiveTrend, true);
  assert.equal(brief.detectedHookPattern, 'curiosity_gap');
  assert.match(brief.promptBlock, /NEVER COPY SOURCE TITLE OR SCRIPT VERBATIM/);

  const copied = checkDirectorScriptOriginality({
    sourceTitle: 'Nobody noticed Yami broke the devil barrier in one slash',
    generatedTitle: 'Nobody noticed Yami broke the devil barrier in one slash',
    generatedHook: 'Nobody noticed Yami broke the devil barrier',
    maxOverlapRatio: 0.65,
  });
  assert.equal(copied.passed, false);

  const original = checkDirectorScriptOriginality({
    sourceTitle: 'Nobody noticed Yami broke the devil barrier in one slash',
    generatedTitle: 'Why Captain Yami Hid His True Dark Dimension Limit',
    generatedHook: 'Everyone underestimated dark magic until the final silence',
    maxOverlapRatio: 0.65,
  });
  assert.equal(original.passed, true);
});

test('48. Phase 3 Node.js 22 LTS Feature-Flagged Renderer & Kokoro Fallback Contract: rejects obsolete Node 17 and preserves rollback flag', () => {
  const defaultSpec = resolveRendererEngineSpec({
    botConfig: { rendererEngine: { primary: 'node22_canvas_ffmpeg', legacyFallbackRetained: true } },
    env: {},
    nodeVersion: 'v22.12.0',
  });
  assert.equal(defaultSpec.activeEngine, 'node22_canvas_ffmpeg');
  assert.equal(defaultSpec.runtimeTarget, 'node-22-lts');
  assert.equal(defaultSpec.runtimeCompliant, true);
  assert.equal(defaultSpec.legacyFallbackRetained, true);
  assert.equal(defaultSpec.allowLegacyPythonRenderer, false);
  assert.deepEqual(defaultSpec.voiceFallbackChain, ['gemini_tts', 'kokoro_onnx_int8']);

  const obsoleteNode17 = resolveRendererEngineSpec({ env: {}, nodeVersion: 'v17.9.1' });
  assert.equal(obsoleteNode17.runtimeCompliant, false);
  assert.match(obsoleteNode17.warning, /Node.js 22 LTS/);

  const legacyRollback = resolveRendererEngineSpec({
    env: { ZENKURO_RENDERER_ENGINE: 'legacy_compat' },
    nodeVersion: 'v22.12.0',
  });
  assert.equal(legacyRollback.activeEngine, 'legacy_compat');
  assert.equal(legacyRollback.allowLegacyPythonRenderer, true);
});

test('49. Phase 4 FFprobe Own-Video Shorts Verification: validates 9:16 1080x1920 & <=180s eligibility while rejecting 16:9 or >180s', () => {
  const valid110s = validateRenderProbeMetrics({
    width: 1080,
    height: 1920,
    durationSec: 110,
    hasAudioStream: true,
    audioMeanDb: -14.8,
    maxBlackDurationSec: 0,
    captions: ['BLACK CLOVER BREAKDOWN'],
  });
  assert.equal(valid110s.passed, true);
  assert.equal(valid110s.ffprobeVerification.aspectRatioStatus, 'verified_vertical');
  assert.equal(valid110s.ffprobeVerification.shortClassification, 'confirmed_short');
  assert.equal(valid110s.warnings.length, 1);

  const over180s = validateRenderProbeMetrics({
    width: 1080,
    height: 1920,
    durationSec: 195,
    hasAudioStream: true,
    audioMeanDb: -14.8,
    maxBlackDurationSec: 0,
    captions: ['TOO LONG FOR SHORTS'],
  });
  assert.equal(over180s.passed, false);
  assert.equal(over180s.ffprobeVerification.shortClassification, 'long_form_or_ineligible');

  const landscape = validateRenderProbeMetrics({
    width: 1920,
    height: 1080,
    durationSec: 25,
    hasAudioStream: true,
    audioMeanDb: -14.8,
    maxBlackDurationSec: 0,
    captions: ['WRONG ASPECT'],
  });
  assert.equal(landscape.passed, false);
  assert.equal(landscape.ffprobeVerification.aspectRatioStatus, 'non_short');
});

test('50. Phase 4 Live YouTube & Local Duplicate Reconciliation: catches duplicate in live channel uploads playlist even when local log is empty', async () => {
  const now = Date.parse('2026-12-13T12:00:00Z');
  const liveDup = await reconcileRecentYouTubeUploads({
    uploadLog: [],
    candidateTitle: 'Why Captain Yami Hid His True Dark Dimension Limit #Shorts',
    candidateVideoHash: 'hash_new_999',
    accessToken: 'fake_tok',
    channelId: 'UCHZtyjEhdx6MFqo7HDt4Sfw',
    nowMs: now,
    fetchImpl: async (url) => {
      if (String(url).includes('/channels?')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ items: [{ contentDetails: { relatedPlaylists: { uploads: 'UUHZtyjEhdx6MFqo7HDt4Sfw' } } }] }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          items: [
            {
              snippet: {
                title: 'Why Captain Yami Hid His True Dark Dimension Limit #BlackClover #Shorts',
                publishedAt: '2026-12-12T10:00:00Z',
                resourceId: { videoId: 'liveVid0001' },
              },
            },
          ],
        }),
      };
    },
  });
  assert.equal(liveDup.duplicate, true);
  assert.equal(liveDup.source, 'live_youtube_playlist');
  assert.equal(liveDup.matchedVideoId, 'liveVid0001');
  assert.equal(liveDup.liveChecked, true);

  const uniqueOk = await reconcileRecentYouTubeUploads({
    uploadLog: [],
    candidateTitle: 'How Asta Broke Lucifero Gravity Domain #Shorts',
    candidateVideoHash: 'hash_unique_123',
    accessToken: '',
    nowMs: now,
  });
  assert.equal(uniqueOk.duplicate, false);
});

test('51. Phase 4 Fail-Closed Human-Review IP Gate: uncertain character likeness or unreviewed music triggers RIGHTS_BLOCKED and queues review', () => {
  const uncertainIp = validateAssetRightsManifest({
    version: 'v2-phase4',
    assets: [
      {
        assetId: 'ai-char-1',
        filename: 'output/scene-1.png',
        originalUrl: 'local://output/scene-1.png',
        sourceProvider: 'cloudflare_flux',
        assetType: 'image',
        ownershipCategory: 'generated_with_documented_rights',
        licenceName: 'Cloudflare Workers AI',
        licenceUrl: 'https://developers.cloudflare.com/workers-ai/',
        attributionRequired: false,
        attributionText: '',
        verificationDate: '2026-12-13',
        verificationStatus: 'verified',
        uncertainIpStatus: true,
        humanReviewStatus: 'pending_human_review',
      },
    ],
  });
  assert.equal(uncertainIp.passed, false);
  assert.equal(uncertainIp.outcomeCode, PIPELINE_OUTCOMES.RIGHTS_BLOCKED);
  assert.equal(uncertainIp.humanReviewQueue.length, 1);
  assert.equal(uncertainIp.humanReviewQueue[0].humanReviewStatus, 'pending_human_review');
});

test('52. Phase 5 n8n HMAC-SHA256 Dispatch Verification: accepts valid signed payload and blocks forged or stale (>300s) requests', () => {
  const secret = 'test_n8n_hmac_secret_2026';
  const nowMs = Date.parse('2026-12-13T18:00:00Z');
  const rawPayload = JSON.stringify({
    job_id: 'zenkuro-job-20261213-001',
    timestamp: Math.floor(nowMs / 1000),
    topic_override: 'Black Clover',
    dry_run: true,
  });
  const sig = signN8nPayload({ payload: rawPayload, secret });

  const valid = verifyN8nDispatchPayload({ rawPayload, signatureHeader: sig, secret, maxSkewSec: 300, nowMs });
  assert.equal(valid.ok, true);
  assert.equal(valid.jobId, 'zenkuro-job-20261213-001');
  assert.equal(valid.topicOverride, 'Black Clover');
  assert.equal(valid.dryRun, true);

  const forged = verifyN8nDispatchPayload({
    rawPayload,
    signatureHeader: 'sha256=' + 'a'.repeat(64),
    secret,
    maxSkewSec: 300,
    nowMs,
  });
  assert.equal(forged.ok, false);
  assert.equal(forged.code, 'INVALID_HMAC_SIGNATURE');

  const stale = verifyN8nDispatchPayload({
    rawPayload,
    signatureHeader: sig,
    secret,
    maxSkewSec: 300,
    nowMs: nowMs + 601 * 1000,
  });
  assert.equal(stale.ok, false);
  assert.equal(stale.code, 'REPLAY_TIMESTAMP_EXPIRED');
});

test('53. Phase 5 n8n job_id Deduplication Ledger: accepts first job_id and blocks replay cleanly', () => {
  const t0 = Date.parse('2026-12-13T18:00:00Z');
  const first = checkAndRecordDispatchJobId({ jobStore: {}, jobId: 'zenkuro-job-001', nowMs: t0 });
  assert.equal(first.duplicate, false);
  assert.equal(first.code, 'OK');

  const replay = checkAndRecordDispatchJobId({ jobStore: first.jobStore, jobId: 'zenkuro-job-001', nowMs: t0 + 10000 });
  assert.equal(replay.duplicate, true);
  assert.equal(replay.code, 'DUPLICATE_JOB_ID');
});

test('54. Phase 5 Signed n8n Status Callback: enforces HTTPS, signs X-Zenkuro-Signature-256, and honors DRY_RUN', async () => {
  const secret = 'test_n8n_cb_secret';
  const httpBlocked = await sendSignedN8nCallback({
    callbackUrl: 'http://insecure.example.com/webhook',
    webhookSecret: secret,
    event: { job_id: 'zenkuro-job-001', outcomeCode: 'ARTIFACT_READY' },
    dryRun: false,
  });
  assert.equal(httpBlocked.sent, false);
  assert.equal(httpBlocked.code, 'INSECURE_CALLBACK_URL');

  const dryPreview = await sendSignedN8nCallback({
    callbackUrl: 'https://n8n.example.com/webhook/zenkuro-autopilot-callback',
    webhookSecret: secret,
    event: { job_id: 'zenkuro-job-001', outcomeCode: 'PUBLISHED', youtubeVideoId: 'abc12345678', qualityScore: 91 },
    dryRun: true,
  });
  assert.equal(dryPreview.skipped, true);
  assert.equal(dryPreview.code, 'DRY_RUN');
  assert.match(dryPreview.signatureHeader, /^sha256=[a-f0-9]{64}$/);
  assert.equal(
    signN8nPayload({ payload: JSON.stringify(dryPreview.payload), secret }),
    dryPreview.signatureHeader
  );
});

test('55. Phase 6 Unlisted Staging Gate: enforces STAGING_UNLISTED_ONLY fail-closed and validates staging receipt', () => {
  const cfg = { youtubeChannelId: 'UCHZtyjEhdx6MFqo7HDt4Sfw', reliability: { maxShortsPerDay: 3 } };
  const blockedPublic = resolvePublishOperationalMode({
    env: { STAGING_UNLISTED_ONLY: 'true', TARGET_VISIBILITY: 'public', EXPECTED_CHANNEL_ID: 'UCHZtyjEhdx6MFqo7HDt4Sfw' },
    botConfig: cfg,
    pauseFilePath: 'bot/pause.test-absent.json',
  });
  assert.equal(blockedPublic.allowed, false);
  assert.equal(blockedPublic.code, 'STAGING_PUBLIC_FORBIDDEN');

  const okStaging = resolvePublishOperationalMode({
    env: { STAGING_UNLISTED_ONLY: 'true', TARGET_VISIBILITY: 'unlisted', EXPECTED_CHANNEL_ID: 'UCHZtyjEhdx6MFqo7HDt4Sfw' },
    botConfig: cfg,
    pauseFilePath: 'bot/pause.test-absent.json',
  });
  assert.equal(okStaging.allowed, true);
  assert.equal(okStaging.effectiveVisibility, 'unlisted');
  assert.equal(okStaging.environmentName, 'youtube-staging');

  const receipt = buildStagingVerificationReceipt({
    videoId: 'stgVideo001',
    channelId: 'UCHZtyjEhdx6MFqo7HDt4Sfw',
    expectedChannelId: 'UCHZtyjEhdx6MFqo7HDt4Sfw',
    privacyStatus: 'unlisted',
    ffprobeVerification: { aspectRatioStatus: 'verified_vertical', shortClassification: 'confirmed_short' },
    rightsPassed: true,
    humanReviewQueueCount: 0,
    qualityScore: 89,
    postUploadVerified: true,
  });
  assert.equal(receipt.readyForPhase7Cutover, true);
  assert.equal(receipt.isUnlisted, true);
});

test('56. Phase 7 Unattended Public Cutover & Legacy Retirement: requires AUTOPUBLISH_ENABLED=true, preserves manual youtube-public, and retires legacy renderer', () => {
  const cfg = { youtubeChannelId: 'UCHZtyjEhdx6MFqo7HDt4Sfw', reliability: { maxShortsPerDay: 3 } };
  const disabledAuto = resolvePublishOperationalMode({
    env: { UNATTENDED_AUTOPILOT_MODE: 'true', AUTOPUBLISH_ENABLED: 'false', EXPECTED_CHANNEL_ID: 'UCHZtyjEhdx6MFqo7HDt4Sfw' },
    botConfig: cfg,
    pauseFilePath: 'bot/pause.test-absent.json',
  });
  assert.equal(disabledAuto.allowed, false);
  assert.equal(disabledAuto.code, 'AUTOPUBLISH_DISABLED');

  const activeAuto = resolvePublishOperationalMode({
    env: { UNATTENDED_AUTOPILOT_MODE: 'true', AUTOPUBLISH_ENABLED: 'true', AUTOPILOT_DAILY_CAP: '1', TARGET_VISIBILITY: 'public', EXPECTED_CHANNEL_ID: 'UCHZtyjEhdx6MFqo7HDt4Sfw' },
    botConfig: cfg,
    pauseFilePath: 'bot/pause.test-absent.json',
  });
  assert.equal(activeAuto.allowed, true);
  assert.equal(activeAuto.environmentName, 'youtube-autopilot-public');
  assert.equal(activeAuto.maxDailyCap, 1);

  const manualProtected = resolvePublishOperationalMode({
    env: { UNATTENDED_AUTOPILOT_MODE: 'false', STAGING_UNLISTED_ONLY: 'false', TARGET_VISIBILITY: 'public' },
    botConfig: cfg,
    pauseFilePath: 'bot/pause.test-absent.json',
  });
  assert.equal(manualProtected.mode, 'manual_protected');
  assert.equal(manualProtected.environmentName, 'youtube-public');

  const retiredLegacy = resolveRendererEngineSpec({
    botConfig: { rendererEngine: { primary: 'node22_canvas_ffmpeg', legacyRetired: true } },
    env: { ZENKURO_RENDERER_ENGINE: 'legacy_compat' },
    nodeVersion: 'v22.23.5',
  });
  assert.equal(retiredLegacy.activeEngine, 'node22_canvas_ffmpeg');
  assert.equal(retiredLegacy.legacyOverrideRejected, true);
});

test('57. Phase 8 Analytics Checkpoints: schedules exact 2h / 24h / 48h / 7d windows without duplicates', () => {
  const nowMs = Date.parse('2026-12-14T12:00:00Z');
  const uploadLog = [
    { youtubeVideoId: 'vid2h', uploadedAt: new Date(nowMs - 3 * 3600000).toISOString(), outcomeCode: 'PUBLISHED' },
    { youtubeVideoId: 'vid50h', uploadedAt: new Date(nowMs - 50 * 3600000).toISOString(), outcomeCode: 'PUBLISHED' },
  ];
  const existingBotMem = {
    videos: {
      vid50h: { checkpoints: { '2h': { views: 400 }, '24h': { views: 2900 } } },
    },
  };
  const due = identifyDueAnalyticsCheckpoints({ uploadLog, botMemoryStore: existingBotMem, nowMs });
  assert.deepEqual(
    due.map((d) => `${d.videoId}:${d.checkpointLabel}`),
    ['vid2h:2h', 'vid50h:48h']
  );
});

test('58. Phase 8 Strict Analytics Store Isolation: bot checkpoints never write into creator-editing-memory', () => {
  const resBot = recordIsolatedAnalyticsSnapshot({
    botMemoryStore: { videos: {} },
    creatorMemoryStore: { videos: { humanVid1: { title: 'Human Edit' } } },
    uploadRecord: { videoId: 'botVid1', title: 'Bot Short', formatId: 'ranking', hookPattern: 'curiosity_gap' },
    checkpointLabel: '24h',
    metrics: { views: 3400, likes: 280, comments: 22, averageViewPercentage: 82 },
    dataSource: 'bot_autopilot',
  });
  assert.equal(resBot.targetStore, 'bot_performance_memory');
  assert.equal(Boolean(resBot.botMemoryStore.videos.botVid1?.checkpoints?.['24h']), true);
  assert.equal(Boolean(resBot.creatorMemoryStore.videos.botVid1), false);
  assert.equal(Boolean(resBot.creatorMemoryStore.videos.humanVid1), true);
});

test('59. Phase 8 Evidence-Driven Adaptive Cadence (0-2/day): scales cleanly between 0, 1, and 2 Shorts/day', () => {
  const lowConf = computeAdaptivePublishingCadence({
    botMemoryStore: { videos: {} },
    trendConfidenceHistory: [41, 44, 48],
  });
  assert.equal(lowConf.recommendedDailyCap, 0);
  assert.equal(lowConf.tier, 'zero_low_confidence');

  const baseline = computeAdaptivePublishingCadence({
    botMemoryStore: { videos: { v1: { checkpoints: { '24h': { views: 4000, averageViewPercentage: 85 } } } } },
    trendConfidenceHistory: [74, 78],
  });
  assert.equal(baseline.recommendedDailyCap, 1);
  assert.equal(baseline.tier, 'baseline_1_per_day');

  const strongVideos = {};
  for (let i = 1; i <= 5; i++) {
    strongVideos[`v${i}`] = {
      formatId: 'character_spotlight',
      hookPattern: 'curiosity_gap',
      checkpoints: { '24h': { views: 3200 + i * 200, averageViewPercentage: 81 } },
    };
  }
  const scaleUp = computeAdaptivePublishingCadence({
    botMemoryStore: { videos: strongVideos },
    trendConfidenceHistory: [72, 76, 80],
  });
  assert.equal(scaleUp.recommendedDailyCap, 2);
  assert.equal(scaleUp.tier, 'scale_up_2_per_day');
  assert.equal(scaleUp.topHookPatterns[0].pattern, 'curiosity_gap');
});

test('60. End-to-End ZENKURO Autopilot V2 Blueprint Integrity: verifies all workflows, Node 22 LTS, channel lock, and split quota config', () => {
  const wfDir = path.resolve('.github', 'workflows');
  for (const name of [
    'anime-shorts-ai-manager.yml',
    'zenkuro-staging-unlisted.yml',
    'zenkuro-manual-publish.yml',
    'analytics-feedback-loop.yml',
    'daily-health-check.yml',
  ]) {
    const content = fs.readFileSync(path.join(wfDir, name), 'utf8');
    assert.match(content, /node-version:\s*'22'/, `${name} must run on Node.js 22 LTS`);
    assert.doesNotMatch(content, /node-version:\s*'17'/, `${name} must never use obsolete Node.js 17`);
  }
  const mainWf = fs.readFileSync(path.join(wfDir, 'anime-shorts-ai-manager.yml'), 'utf8');
  assert.match(mainWf, /environment:\s*youtube-autopilot-public/);
  const stagingWf = fs.readFileSync(path.join(wfDir, 'zenkuro-staging-unlisted.yml'), 'utf8');
  assert.match(stagingWf, /environment:\s*youtube-staging/);
  assert.match(stagingWf, /STAGING_UNLISTED_ONLY:\s*'true'/);
  const manualWf = fs.readFileSync(path.join(wfDir, 'zenkuro-manual-publish.yml'), 'utf8');
  assert.match(manualWf, /environment:\s*youtube-public/);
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

test('37. Berserk 3M-Views Winner Blueprint & Official Split YouTube Quota: niplKiLJ7eY DNA, split buckets, and kokoro verification', () => {
  const cfg = JSON.parse(fs.readFileSync(path.resolve('bot', 'config.json'), 'utf8'));
  assert.equal(cfg.winnerBlueprint?.referenceVideoId, 'niplKiLJ7eY');
  assert.equal(cfg.winnerBlueprint?.uniqueVariationRequired, true);
  assert.ok(cfg.reliability.maxShortsPerDay >= 1 && cfg.reliability.maxShortsPerDay <= 3);
  assert.equal(cfg.reliability.searchDailyCallLimit, 100);
  assert.equal(cfg.reliability.insertDailyCallLimit, 100);
  assert.equal(cfg.reliability.youtubeDailyQuotaLimit, 10000);
  assert.equal(cfg.trendResearch?.enabled, true);
  assert.ok(cfg.qualityGate.minCompositeScore >= 80);

  const wf = fs.readFileSync(path.resolve('.github', 'workflows', 'anime-shorts-ai-manager.yml'), 'utf8');
  assert.ok(wf.includes("import kokoro_onnx, soundfile"), 'Workflow must verify kokoro-onnx import');
  assert.ok(wf.includes('stage_a_ready='), 'Workflow must compute strict stage_a_ready from review-report.json');
  const cronMatches = wf.match(/- cron:/g) || [];
  assert.ok(cronMatches.length >= 2, 'Workflow must include multiple daily launch slots');
});

test('38. Peak v10 Fusion (v10 + v11 + v13 + v16): 3-plate sakuga art, beat-grid SFX, silenceremove, and Stage B debate comment', () => {
  const cfg = JSON.parse(fs.readFileSync(path.resolve('bot', 'config.json'), 'utf8'));
  assert.equal(cfg.peakV10Fusion?.enabled, true);
  assert.equal(cfg.peakV10Fusion?.edition, 'peak_v10_fusion');
  assert.equal(cfg.peakV10Fusion?.scenePlateCount, 3);
  assert.equal(cfg.peakV10Fusion?.preferredAtmosphere, 'peak_op_sakuga');
  assert.equal(cfg.peakV10Fusion?.preferredBpm, 130);

  const genSrc = fs.readFileSync(path.resolve('bot', 'generate-and-upload.mjs'), 'utf8');
  assert.ok(genSrc.includes('peak_v10_fusion_sakuga'), 'Must tag Peak v10 Fusion sakuga renderer');
  assert.ok(genSrc.includes('ai-art-scene-'), 'Must generate multi-plate anime scene keyframes');
  assert.ok(genSrc.includes('silenceremove='), 'Must keep v10 dead-air silence trimming');
  assert.ok(genSrc.includes('analyzeAudioBeatGrid'), 'Must keep v11 audio beat-grid lock');
  assert.ok(genSrc.includes('generateTransitionSfxWav'), 'Must keep v11 procedural transition SFX');
  assert.ok(genSrc.includes('engagementQuestion,'), 'Must pass engagementQuestion in review-report.json');

  const pubSrc = fs.readFileSync(path.resolve('bot', 'publish-approved.mjs'), 'utf8');
  assert.ok(pubSrc.includes('postDebateCommentSafe'), 'Stage B must restore Peak v10 auto-debate comment safely');
});

test('39. 4 Pillars of Shorts Engagement, critique-guided quality gate (>=80), memoized Gemini discovery & crash-safe WORK_DIR', () => {
  const cfg = JSON.parse(fs.readFileSync(path.resolve('bot', 'config.json'), 'utf8'));
  assert.equal(cfg.fourPillarsEngine?.enabled, true);
  assert.ok(cfg.fourPillarsEngine.pillar1HookMaxSec <= 1.7);
  assert.equal(cfg.fourPillarsEngine.pillar4SeamlessSyntaxLoop, true);
  assert.ok(cfg.fourPillarsEngine.maxLoopTailMarginSec <= 0.5);
  assert.ok(cfg.qualityGate.minCompositeScore >= 80, 'Quality gate threshold must remain >= 80');

  const genSrc = fs.readFileSync(path.resolve('bot', 'generate-and-upload.mjs'), 'utf8');
  assert.ok(genSrc.includes('_cachedFreeGeminiModels'), 'Must memoize runtime Gemini model discovery');
  assert.ok(genSrc.includes('FIX PREVIOUS QUALITY-GATE CRITIQUE IMMEDIATELY'), 'Attempt 2 must pass critique feedback');
  assert.ok(genSrc.includes('PILLAR 1 — THE HOOK') && genSrc.includes('PILLAR 4 — SEAMLESS SYNTAX LOOP'), 'Director prompt must enforce all 4 Pillars');
  assert.ok(genSrc.includes('STAGE_A_ERROR'), 'main().catch must write crash-safe diagnostic review-report.json');
});

test('40. True A/V Sync (speech-island syllable sync + zero-drift loop mux) & Nafay3D.com Million-View Style Library', () => {
  const cfg = JSON.parse(fs.readFileSync(path.resolve('bot', 'config.json'), 'utf8'));
  assert.equal(cfg.nafay3dStyleLibrary?.enabled, true);
  assert.equal(cfg.nafay3dStyleLibrary?.referenceUrl, 'https://nafay3d.com');
  assert.ok(Array.isArray(cfg.nafay3dStyleLibrary?.activePresets) && cfg.nafay3dStyleLibrary.activePresets.length >= 5);
  for (const preset of ['nafay_punch_sakuga', 'nafay_comic_panels', 'nafay_versus_split', 'nafay_tier_countdown', 'nafay_visual_novel_lore']) {
    assert.ok(cfg.nafay3dStyleLibrary.activePresets.includes(preset), `Missing Nafay3D preset: ${preset}`);
  }

  const genSrc = fs.readFileSync(path.resolve('bot', 'generate-and-upload.mjs'), 'utf8');
  assert.ok(genSrc.includes('silencedetect=noise=-32dB'), 'Must detect real speech islands via FFmpeg silencedetect');
  assert.ok(genSrc.includes('speech_island_syllable_sync_v17'), 'Must run syllable-weighted speech-island A/V sync');
  assert.ok(genSrc.includes('asetpts=PTS-STARTPTS'), 'Must lock audio PTS for zero-drift loop muxing');
  assert.ok(genSrc.includes('fourPillarsTiming'), 'Must pass 4-Pillar cut timestamps into HTML5 canvas engine');
  assert.ok(genSrc.includes('nafay_comic_panels') && genSrc.includes('nafay_versus_split') && genSrc.includes('nafay_tier_countdown'), 'Canvas engine must render Nafay3D style overlays');
});

test('61. Extended Studio Stack: Colab GPU notebook, Lemo Opuscar, Pixel FX, Manim, Librosa, Video ShotCraft, Rapier, Blender MCP safe-mode, Agnes fight gen & 11 YT Agent Skills', async () => {
  const {
    STUDIO_TOOLS_REGISTRY,
    YOUTUBE_AGENT_SKILLS,
    resolveStudioPlan,
    snapBeatGridFrames,
    buildAgnesFightSpec,
    validateBlenderMcpConfig,
  } = await import('./skills-engine.mjs');

  // 1. Config & registry completeness
  const cfg = JSON.parse(fs.readFileSync(path.resolve('bot', 'config.json'), 'utf8'));
  assert.equal(cfg.studioIntegrations?.enabled, true);
  assert.equal(validateBotConfig(cfg).valid, true);
  assert.equal(Object.keys(STUDIO_TOOLS_REGISTRY).length, 10);
  assert.equal(YOUTUBE_AGENT_SKILLS.length, 11);
  assert.equal(cfg.studioIntegrations.youtubeAgentSkills.skills.length, 11);

  // 2. All 10 new skill guides & studio artifacts exist and parse cleanly
  const expectedFiles = [
    '.claude/skills/lemo-opuscar/SKILL.md',
    '.claude/skills/pixelfx/SKILL.md',
    '.claude/skills/manim/SKILL.md',
    '.claude/skills/librosa-beat-sync/SKILL.md',
    '.claude/skills/video-shotcraft/SKILL.md',
    '.claude/skills/react-three-rapier/SKILL.md',
    '.claude/skills/blender-mcp/SKILL.md',
    '.claude/skills/agnes-video-generator/SKILL.md',
    '.claude/skills/youtube-agent-skills/SKILL.md',
    '.claude/skills/google-colab-gpu/SKILL.md',
    'studio/librosa_beat_sync.py',
    'studio/manim_power_scale.py',
    'studio/blender_scene_template.py',
    'studio/agnes_fight_client.py',
    'studio/react_three_rapier_scene.tsx',
    'studio/mcp.blender.example.json',
    'studio/install-studio-skills.sh',
    'colab/zenkuro_studio_gpu.ipynb',
  ];
  for (const rel of expectedFiles) {
    assert.ok(fs.existsSync(path.resolve(rel)), `Missing studio file: ${rel}`);
  }

  // 3. Colab notebook is valid nbformat 4 JSON with GPU accelerator
  const nb = JSON.parse(fs.readFileSync(path.resolve('colab/zenkuro_studio_gpu.ipynb'), 'utf8'));
  assert.equal(nb.nbformat, 4);
  assert.equal(nb.metadata?.accelerator, 'GPU');
  assert.ok(Array.isArray(nb.cells) && nb.cells.length >= 8);

  // 4. Blender MCP safe-mode & localhost guardrails
  const mcpExample = JSON.parse(fs.readFileSync(path.resolve('studio/mcp.blender.example.json'), 'utf8'));
  assert.equal(validateBlenderMcpConfig(mcpExample).valid, true);
  assert.equal(validateBlenderMcpConfig({ mcpServers: { blender: { args: ['mcp-for-blender'], env: { BLENDER_HOST: '0.0.0.0', SAFE_MODE: 'true' } } } }).valid, false);
  assert.equal(validateBlenderMcpConfig({ mcpServers: { blender: { args: ['mcp-for-blender'], env: { BLENDER_HOST: '127.0.0.1', SAFE_MODE: 'false' } } } }).valid, false);

  // 5. Agnes Video Generator forces safe 3:4 aspect ratio when 9:16 is requested (rotation bug workaround)
  const agnesSpec = buildAgnesFightSpec({
    prompt: 'Two original swordsmen clash',
    startFrameUrl: 'https://example.com/start.png',
    endFrameUrl: 'https://example.com/end.png',
    aspectRatio: '9:16',
    durationSec: 5,
  });
  assert.equal(agnesSpec.mode, 'keyframes');
  assert.equal(agnesSpec.aspectRatio, '3:4');
  assert.equal(agnesSpec.rotationWorkaroundApplied, true);
  assert.equal(agnesSpec.containsSyntheticMedia, true);

  // 6. Librosa beat-frame snapping & studio plan routing
  assert.deepEqual(snapBeatGridFrames([0, 0.5, 1.0, 1.001, -2], 30), [0, 15, 30]);
  const fightPlan = resolveStudioPlan({ formatId: 'ranking', needsFightScene: true, needsPhysics3d: true, needsBlender3d: true });
  assert.equal(fightPlan.executionTarget, 'google_colab_gpu');
  for (const reqTool of ['librosa_beat_sync', 'lemo_opuscar', 'video_shotcraft', 'pixelfx', 'manim', 'react_three_rapier', 'blender_mcp', 'agnes_video_generator', 'google_colab_gpu', 'youtube_agent_skills']) {
    assert.ok(fightPlan.tools.includes(reqTool), `Expected tool in fightPlan: ${reqTool}`);
  }
});

test('62. Zapier Production Bridge: HMAC-SHA256 replay protection, HTTPS-only guard, flat payload & DRY_RUN safety', async () => {
  const {
    ZAPIER_EVENT_TYPES,
    signZapierPayload,
    verifyZapierDispatchPayload,
    buildZapierEventPayload,
    isValidZapierWebhookUrl,
    sendZapierEvent,
  } = await import('./zapier-bridge.mjs');

  const secret = 'test-zapier-secret-value';
  const nowSec = 1798000000;
  const rawPayload = JSON.stringify({
    job_id: 'zap-001',
    timestamp: nowSec - 10,
    topic_override: 'Black Clover Asta',
    dry_run: 'false',
  });
  const sig = signZapierPayload(rawPayload, secret);

  const ok = verifyZapierDispatchPayload({ rawPayload, signatureHeader: sig, secret, maxSkewSec: 300, nowSec });
  assert.equal(ok.ok, true);
  assert.equal(ok.jobId, 'zap-001');
  assert.equal(ok.topicOverride, 'Black Clover Asta');

  const forged = verifyZapierDispatchPayload({ rawPayload, signatureHeader: 'sha256=deadbeef', secret, nowSec });
  assert.equal(forged.ok, false);
  assert.equal(forged.code, 'INVALID_SIGNATURE');

  const stale = verifyZapierDispatchPayload({ rawPayload, signatureHeader: sig, secret, maxSkewSec: 300, nowSec: nowSec + 999 });
  assert.equal(stale.ok, false);
  assert.equal(stale.code, 'STALE_TIMESTAMP');

  assert.equal(isValidZapierWebhookUrl('https://hooks.zapier.com/hooks/catch/123/abc/'), true);
  assert.equal(isValidZapierWebhookUrl('http://hooks.zapier.com/hooks/catch/123/abc/'), false);

  const evt = buildZapierEventPayload({
    eventType: ZAPIER_EVENT_TYPES.SHORT_PUBLISHED,
    videoId: 'abc123XYZ',
    title: 'Asta Broke the Rules #Shorts',
    hookPattern: 'curiosity_gap',
    qualityScore: 92,
  });
  assert.equal(evt.youtubeUrl, 'https://youtube.com/shorts/abc123XYZ');
  assert.equal(evt.hookPattern, 'curiosity_gap');

  const skipped = await sendZapierEvent({ webhookUrl: '', event: evt });
  assert.equal(skipped.skipped, true);

  const dry = await sendZapierEvent({ webhookUrl: 'https://hooks.zapier.com/hooks/catch/1/2/', secret, event: evt, dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.dryRun, true);
  assert.equal(dry.signed, true);

  const httpBlocked = await sendZapierEvent({ webhookUrl: 'http://example.com/hook', event: evt, dryRun: false });
  assert.equal(httpBlocked.ok, false);
  assert.equal(httpBlocked.reason, 'ZAPIER_WEBHOOK_URL_MUST_BE_HTTPS');

  const bp = JSON.parse(fs.readFileSync(path.resolve('zapier', 'zenkuro-zapier-blueprint.json'), 'utf8'));
  assert.ok(Array.isArray(bp.zaps) && bp.zaps.length >= 3);
});

test('63. Colab Ingest, Monetization Audit, Clean <=52 Title Fix, hookPattern Propagation & Zapier Dispatch Gate', async () => {
  const { buildColabBenchEntry, registerColabClipInManifest } = await import('./colab-ingest.mjs');
  const { runMonetizationAudit } = await import('./monetization-audit.mjs');

  // Colab bench entry builds clean <=52 char title, verified rights & synthetic flag
  const built = buildColabBenchEntry({
    id: 'colab-test-1',
    filePath: 'bench/colab-test-1.mp4',
    title: 'Asta Anti-Magic True Limit Revealed #blackclover #asta #anime #Shorts',
    animeTitle: 'Black Clover',
    formatId: 'ranking',
    videoHash: 'abc123hash',
  });
  assert.equal(built.ok, true);
  assert.ok(built.entry.title.length <= 52, `Expected <=52 chars, got ${built.entry.title.length}: ${built.entry.title}`);
  assert.ok(built.entry.title.endsWith('#Shorts'));
  assert.equal((built.entry.title.match(/#/g) || []).length, 1);
  assert.equal(built.entry.containsSyntheticMedia, true);
  assert.equal(built.entry.rightsManifest.assets[0].verificationStatus, 'verified');

  // Blocks off-niche gaming clips
  const blocked = buildColabBenchEntry({ title: 'GTA5 Crazy Stunt #gaming #Shorts', filePath: 'bench/x.mp4', videoHash: 'h1' });
  assert.equal(blocked.ok, false);

  // Deduplicates by videoHash
  const first = registerColabClipInManifest({ manifest: { version: 'v16', videos: [] }, entry: built.entry });
  assert.equal(first.added, true);
  assert.equal(first.queueSize, 1);
  const second = registerColabClipInManifest({ manifest: first.manifest, entry: built.entry });
  assert.equal(second.added, false);
  assert.equal(second.reason, 'DUPLICATE_VIDEO_HASH');

  // Monetization audit passes all blocker policies on live repo config
  const cfg = JSON.parse(fs.readFileSync(path.resolve('bot', 'config.json'), 'utf8'));
  const uploads = JSON.parse(fs.readFileSync(path.resolve('analytics', 'uploads.json'), 'utf8'));
  const benchManifest = JSON.parse(fs.readFileSync(path.resolve('bench', 'manifest.json'), 'utf8'));
  const assetManifest = JSON.parse(fs.readFileSync(path.resolve('assets', 'asset-manifest.json'), 'utf8'));
  const audit = runMonetizationAudit({ cfg, uploads, benchManifest, assetManifest });
  assert.equal(audit.yppPolicySafe, true, `YPP blockers failed: ${audit.blockersFailed.join(', ')}`);

  // Live bug regression guards
  const genSrc = fs.readFileSync(path.resolve('bot', 'generate-and-upload.mjs'), 'utf8');
  assert.ok(genSrc.includes('isLongForm ? 68 : 52'), 'Shorts title builder must cap at 52 chars');
  assert.ok(genSrc.includes('isLongForm ? hashtags : []'), 'Shorts title builder must strip inline hashtag spam');
  assert.ok(genSrc.includes('detectedHookPattern:'), 'review-report.json must include detectedHookPattern');
  assert.ok(genSrc.includes('zenkuro_zapier_trigger'), 'Stage A must distinguish zenkuro_zapier_trigger from n8n dispatches');

  const pubSrc = fs.readFileSync(path.resolve('bot', 'publish-approved.mjs'), 'utf8');
  assert.ok(pubSrc.includes("storyboardData?.trendBrief?.detectedHookPattern"), 'Stage B must fall back to storyboard.json for hookPattern');
  assert.ok(pubSrc.includes('sendZapierEvent'), 'Stage B must notify Zapier on publish/failure');

  const wfSrc = fs.readFileSync(path.resolve('.github/workflows/anime-shorts-ai-manager.yml'), 'utf8');
  assert.ok(wfSrc.includes('zenkuro_zapier_trigger'), 'Main workflow must accept zenkuro_zapier_trigger');
  assert.ok(wfSrc.includes('monetization-audit.mjs --strict'), 'Main workflow must enforce strict monetization policy gate');
  assert.ok(fs.existsSync(path.resolve('.github/workflows/colab-studio-ingest.yml')), 'Colab ingest workflow must exist');
  const nb = JSON.parse(fs.readFileSync(path.resolve('colab/zenkuro_studio_gpu.ipynb'), 'utf8'));
  assert.ok(nb.cells.length >= 10, 'Colab notebook must include Cell 10 GitHub handoff');
});

test('64. Multi-Platform Reference Evaluator (Pinterest/Instagram/YouTube): rights-safe template edit vs new Short vs block', async () => {
  const {
    detectReferencePlatform,
    evaluateReferenceCandidate,
    appendReferenceToQueue,
  } = await import('./reference-to-short.mjs');

  assert.equal(detectReferencePlatform('https://pin.it/abc123'), 'pinterest');
  assert.equal(detectReferencePlatform('https://www.instagram.com/reel/xyz/'), 'instagram');
  assert.equal(detectReferencePlatform('https://youtube.com/shorts/dMCdGuFEWZ4'), 'youtube');

  // 1. Third-party Pinterest Pin -> NEVER edits/reuploads; routes to GENERATE_NEW_SHORT
  const pinEval = evaluateReferenceCandidate({
    platform: 'pinterest',
    url: 'https://www.pinterest.com/pin/123456/',
    title: 'Black Clover Asta Anti-Magic Sword Fight Aesthetic',
    rightsStatus: 'unverified',
    ownerCategory: 'third_party_reference_only',
  });
  assert.equal(pinEval.decision, 'GENERATE_NEW_SHORT');
  assert.equal(pinEval.franchise, 'Black Clover');
  assert.equal(pinEval.reuploadSourceMedia, false);
  assert.ok(pinEval.cleanTitle.length <= 52 && pinEval.cleanTitle.endsWith('#Shorts'));
  assert.ok(pinEval.studioPlan.tools.includes('agnes_video_generator'));

  // 2. Verified creator-owned vertical clip -> EDIT_WITH_ZENKURO_TEMPLATE
  const ownedEval = evaluateReferenceCandidate({
    platform: 'instagram',
    url: 'https://www.instagram.com/reel/owned1/',
    title: 'Gojo Hidden Limit Detail',
    durationSec: 18,
    aspectRatio: '9:16',
    rightsStatus: 'verified',
    ownerCategory: 'creator_owned',
    localFilePath: 'clips/my-gojo-edit.mp4',
  });
  assert.equal(ownedEval.decision, 'EDIT_WITH_ZENKURO_TEMPLATE');
  assert.equal(ownedEval.franchise, 'Jujutsu Kaisen');
  assert.ok(ownedEval.templateEdit.ffmpegCommand.includes('1080:1920'));

  // 3. Off-niche gaming or sensitive topics -> BLOCKED
  const gamingBlock = evaluateReferenceCandidate({
    platform: 'youtube',
    url: 'https://youtube.com/shorts/g1',
    title: 'GTA5 Best Drift Compilation #gaming',
  });
  assert.equal(gamingBlock.decision, 'BLOCKED');

  const financeBlock = evaluateReferenceCandidate({
    platform: 'pinterest',
    url: 'https://pin.it/fin1',
    title: 'Best crypto finance tips to get rich',
  });
  assert.equal(financeBlock.decision, 'BLOCKED');

  // 4. Queue deduplicates by sourceUrl
  const q1 = appendReferenceToQueue({ schemaVersion: 1, items: [] }, pinEval);
  assert.equal(q1.added, true);
  assert.equal(q1.total, 1);
  const q2 = appendReferenceToQueue(q1.queue, pinEval);
  assert.equal(q2.added, false);
  assert.equal(q2.reason, 'DUPLICATE_REFERENCE');

  // 5. Blueprint includes Pinterest, Instagram, and YouTube Zaps + workflow exists
  const bp = JSON.parse(fs.readFileSync(path.resolve('zapier', 'zenkuro-zapier-blueprint.json'), 'utf8'));
  assert.ok(bp.zaps.some((z) => z.id.includes('pinterest')));
  assert.ok(bp.zaps.some((z) => z.id.includes('instagram')));
  assert.ok(bp.zaps.some((z) => z.id.includes('youtube')));
  assert.ok(fs.existsSync(path.resolve('.github/workflows/reference-evaluator.yml')));
  assert.ok(fs.existsSync(path.resolve('References/intake-queue.json')));
});



