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
