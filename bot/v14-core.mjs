/**
 * ZENKURO Cutline v15 Core Engine (Zero-Dependency ES Module)
 * Shared by Stage A (generate-and-upload.mjs), Stage B (publish-approved.mjs),
 * OAuth diagnostics (check-oauth.mjs), State Migrator (migrate-analytics-state.mjs),
 * and the 30-scenario automated test suite (v14.test.mjs).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const PIPELINE_OUTCOMES = Object.freeze({
  GENERATION_STARTED: 'GENERATION_STARTED',
  RENDERED: 'RENDERED',
  QUALITY_BLOCKED: 'QUALITY_BLOCKED',
  RIGHTS_BLOCKED: 'RIGHTS_BLOCKED',
  AUTH_BLOCKED: 'AUTH_BLOCKED',
  ARTIFACT_READY: 'ARTIFACT_READY',
  AWAITING_APPROVAL: 'AWAITING_APPROVAL',
  ARTIFACT_ONLY: 'ARTIFACT_READY', // Backwards-compatible alias
  UPLOADED_UNLISTED: 'UPLOADED_UNLISTED',
  PUBLISHED: 'PUBLISHED',
  UPLOAD_FAILED: 'UPLOAD_FAILED',
});

export const VALID_RIGHTS_CATEGORIES = new Set([
  'creator_owned',
  'licensed',
  'generated_with_documented_rights',
  'ai_generated_documented', // Legacy alias mapped to generated_with_documented_rights
  'unverified',
]);

export const VALID_ASSET_TYPES = new Set([
  'video',
  'audio',
  'image',
  'motion_graphics',
  'voiceover',
]);

export const VALID_VERIFICATION_STATUSES = new Set([
  'verified',
  'unverified',
  'blocked',
]);

export const SUPPORTED_CLIP_EXTENSIONS = new Set(['.mp4', '.mov', '.webm']);

export const EXPECTED_SECRET_NAMES = Object.freeze([
  'GEMINI_API_KEY',
  'YT_CLIENT_ID',
  'YT_CLIENT_SECRET',
  'YT_REFRESH_TOKEN',
  'YT_REFRESH_TOKEN_AMV',
  'YT_REFRESH_TOKEN_LORE',
  'PEXELS_API_KEY',
]);

export function sanitizeSecretName(name) {
  const s = String(name || '').trim();
  return /^[A-Z0-9_]{3,64}$/.test(s) ? s : '';
}

export function validateBotConfig(cfg) {
  const errors = [];
  if (!cfg || typeof cfg !== 'object') {
    return { valid: false, errors: ['Config must be a valid JSON object.'] };
  }
  if (!cfg.channelHandle || typeof cfg.channelHandle !== 'string' || !cfg.channelHandle.startsWith('@')) {
    errors.push('channelHandle must start with "@".');
  }
  if (!Array.isArray(cfg.watchlist) || cfg.watchlist.length === 0) {
    errors.push('watchlist must be a non-empty array.');
  }
  const allowedPrivacy = new Set(['artifact_only', 'queue_only', 'unlisted', 'private', 'public']);
  if (!allowedPrivacy.has(String(cfg.youtubePrivacy || 'public'))) {
    errors.push('youtubePrivacy must be one of artifact_only, queue_only, unlisted, private, public.');
  }
  const fleet = cfg?.geminiBrain?.channelFleet;
  if (!Array.isArray(fleet) || fleet.length === 0) {
    errors.push('geminiBrain.channelFleet must contain at least one channel profile.');
  } else {
    const seenHandles = new Set();
    for (const ch of fleet) {
      if (!ch?.handle || typeof ch.handle !== 'string') {
        errors.push('Every channelFleet entry must have a handle.');
        continue;
      }
      const key = ch.handle.toLowerCase();
      if (seenHandles.has(key)) errors.push(`Duplicate channel handle in channelFleet: ${ch.handle}`);
      seenHandles.add(key);
      if (!sanitizeSecretName(ch.refreshTokenSecretName)) {
        errors.push(`Invalid refreshTokenSecretName for ${ch.handle}.`);
      }
      const cap = Number(ch.dailyUploadCap);
      if (!Number.isFinite(cap) || cap < 1 || cap > 5) {
        errors.push(`dailyUploadCap for ${ch.handle} must be between 1 and 5.`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * PHASE A — FAIL-CLOSED MULTI-CHANNEL OAUTH MANAGER
 * - One refresh token per active YouTube channel; zero secondary-to-primary fallback.
 * - Inactive channels are immediately rejected.
 * - Missing YT_CLIENT_ID, YT_CLIENT_SECRET, or channel-specific refresh token fails closed with AUTH_BLOCKED.
 */
export function resolveChannelCredentialsStrict(channelProfile, env = process.env) {
  if (!channelProfile || typeof channelProfile !== 'object') {
    return {
      ok: false,
      outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
      reason: 'CHANNEL_PROFILE_MISSING',
      secretName: '',
      active: false,
    };
  }
  if (channelProfile.active !== true) {
    return {
      ok: false,
      outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
      reason: `CHANNEL_INACTIVE: ${channelProfile.handle || 'unknown'} is disabled until its own refresh token and expectedChannelId are configured.`,
      secretName: String(channelProfile.refreshTokenSecretName || ''),
      active: false,
    };
  }
  const secretName = sanitizeSecretName(channelProfile.refreshTokenSecretName);
  if (!secretName) {
    return {
      ok: false,
      outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
      reason: `INVALID_SECRET_NAME for ${channelProfile.handle || 'unknown'}.`,
      secretName: '',
      active: true,
    };
  }
  const clientId = String(env?.YT_CLIENT_ID || '').trim();
  const clientSecret = String(env?.YT_CLIENT_SECRET || '').trim();
  const refreshToken = String(env?.[secretName] || '').trim();

  if (!clientId || !clientSecret) {
    return {
      ok: false,
      outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
      reason: 'MISSING_OAUTH_CLIENT_CREDENTIALS: YT_CLIENT_ID or YT_CLIENT_SECRET is not set.',
      secretName,
      active: true,
    };
  }
  if (!refreshToken) {
    return {
      ok: false,
      outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
      reason: `MISSING_CHANNEL_REFRESH_TOKEN: Required secret ${secretName} for ${channelProfile.handle} is missing (fail-closed: zero fallback to YT_REFRESH_TOKEN).`,
      secretName,
      active: true,
    };
  }
  return {
    ok: true,
    outcomeCode: 'OK',
    reason: 'OK',
    secretName,
    clientId,
    clientSecret,
    refreshToken,
    expectedChannelId: String(channelProfile.expectedChannelId || '').trim(),
    active: true,
  };
}

/**
 * Safe credential readiness diagnostic — NEVER returns or prints any secret values!
 */
export function diagnoseOAuthReadiness(cfg, env = process.env) {
  const secretsStatus = {};
  for (const name of EXPECTED_SECRET_NAMES) {
    const val = String(env?.[name] || '').trim();
    secretsStatus[name] = val.length > 0 ? 'PRESENT' : 'MISSING';
  }
  const fleet = Array.isArray(cfg?.geminiBrain?.channelFleet) ? cfg.geminiBrain.channelFleet : [];
  const channels = fleet.map((ch) => {
    const secretName = sanitizeSecretName(ch?.refreshTokenSecretName);
    const hasToken = secretName ? String(env?.[secretName] || '').trim().length > 0 : false;
    const expectedId = String(ch?.expectedChannelId || '').trim();
    const expectedChannelIdValid = /^UC[a-zA-Z0-9_-]{18,30}$/.test(expectedId);
    const creds = resolveChannelCredentialsStrict(ch, env);
    const publishReady = Boolean(ch?.active && creds.ok && expectedChannelIdValid);
    return {
      handle: String(ch?.handle || 'unknown'),
      active: Boolean(ch?.active),
      secretName,
      tokenPresent: hasToken,
      expectedChannelIdConfigured: expectedChannelIdValid,
      oauthReady: creds.ok,
      publishReady,
      statusNote: !ch?.active
        ? 'Disabled by config (safe until dedicated token + expectedChannelId are set)'
        : !creds.ok
        ? creds.reason
        : !expectedChannelIdValid
        ? 'Missing valid expectedChannelId (UC...) in bot/config.json'
        : 'Ready for fail-closed channel verification',
    };
  });
  const missingCoreSecrets = ['GEMINI_API_KEY', 'YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN'].filter(
    (k) => secretsStatus[k] !== 'PRESENT'
  );
  return {
    checkedAt: new Date().toISOString(),
    secretsStatus,
    missingCoreSecrets,
    channels,
    anyChannelPublishReady: channels.some((c) => c.publishReady),
  };
}

export async function exchangeRefreshTokenForAccessToken(creds, fetchImpl = fetch) {
  if (!creds?.ok || !creds.clientId || !creds.clientSecret || !creds.refreshToken) {
    return {
      ok: false,
      outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
      accessToken: null,
      grantedScopes: [],
      reason: creds?.reason || 'INVALID_CREDENTIALS',
    };
  }
  try {
    const res = await fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        refresh_token: creds.refreshToken,
        grant_type: 'refresh_token',
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.access_token) {
      return {
        ok: false,
        outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
        accessToken: null,
        grantedScopes: [],
        reason: `OAUTH_TOKEN_EXCHANGE_FAILED: HTTP ${res.status}`,
      };
    }
    const grantedScopes = typeof json.scope === 'string' ? json.scope.split(/\s+/).filter(Boolean) : [];
    return {
      ok: true,
      outcomeCode: 'OK',
      accessToken: String(json.access_token),
      grantedScopes,
      reason: 'OK',
    };
  } catch (err) {
    return {
      ok: false,
      outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
      accessToken: null,
      grantedScopes: [],
      reason: `OAUTH_NETWORK_ERROR: ${err?.message || 'unknown'}`,
    };
  }
}

export async function verifyAuthenticatedChannelId({
  accessToken,
  expectedChannelId,
  expectedHandle = '',
  allowEmptyExpected = false,
  fetchImpl = fetch,
}) {
  const expected = String(expectedChannelId || '').trim();
  const hasValidExpected = Boolean(expected && /^UC[a-zA-Z0-9_-]{18,30}$/.test(expected));
  if (!accessToken) {
    return {
      ok: false,
      outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
      authenticatedChannelId: null,
      authenticatedTitle: '',
      reason: 'MISSING_ACCESS_TOKEN',
    };
  }
  if (!hasValidExpected && !allowEmptyExpected) {
    return {
      ok: false,
      outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
      authenticatedChannelId: null,
      authenticatedTitle: '',
      reason: `EXPECTED_CHANNEL_ID_MISSING_OR_INVALID: Configure expectedChannelId (UC...) for ${expectedHandle || 'target channel'} before publishing.`,
    };
  }
  try {
    const res = await fetchImpl(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
        authenticatedChannelId: null,
        authenticatedTitle: '',
        reason: `CHANNEL_VERIFY_FORBIDDEN: HTTP ${res.status} (verify youtube.readonly scope).`,
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
        authenticatedChannelId: null,
        authenticatedTitle: '',
        reason: `CHANNEL_VERIFY_HTTP_${res.status}`,
      };
    }
    const json = await res.json().catch(() => ({}));
    const item = Array.isArray(json?.items) ? json.items[0] : null;
    const liveId = String(item?.id || '').trim();
    const liveTitle = String(item?.snippet?.title || '').trim();
    if (!liveId) {
      return {
        ok: false,
        outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
        authenticatedChannelId: null,
        authenticatedTitle: '',
        reason: 'NO_AUTHENTICATED_CHANNEL_RETURNED',
      };
    }
    if (hasValidExpected && liveId !== expected) {
      return {
        ok: false,
        outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
        authenticatedChannelId: liveId,
        authenticatedTitle: liveTitle,
        reason: `CHANNEL_ID_MISMATCH: Token authenticated as ${liveId} ("${liveTitle}") but target ${expectedHandle} expects ${expected}. Upload blocked.`,
      };
    }
    return {
      ok: true,
      outcomeCode: 'OK',
      authenticatedChannelId: liveId,
      authenticatedTitle: liveTitle,
      reason: 'VERIFIED_CHANNEL_MATCH',
    };
  } catch (err) {
    return {
      ok: false,
      outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
      authenticatedChannelId: null,
      authenticatedTitle: '',
      reason: `CHANNEL_VERIFY_ERROR: ${err?.message || 'unknown'}`,
    };
  }
}

/**
 * PHASE B — REAL YOUTUBE ANALYTICS API v2 (Includes engagedViews + Watch Time + Retention)
 * Never substitutes fake zeros when API data is unavailable, scope-blocked, or delayed.
 */
export async function fetchYouTubeAnalyticsV2({
  accessToken,
  videoIds = [],
  startDate,
  endDate,
  fetchImpl = fetch,
}) {
  if (!accessToken) {
    return {
      status: 'unavailable',
      httpStatus: null,
      scopeWarning: 'No OAuth access token available for YouTube Analytics API v2.',
      reportingDelayNote: null,
      byVideoId: {},
      channelSummary: null,
    };
  }
  const now = new Date();
  const end = endDate || now.toISOString().slice(0, 10);
  const start =
    startDate ||
    new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const fullMetrics = [
    'views',
    'engagedViews',
    'likes',
    'comments',
    'estimatedMinutesWatched',
    'averageViewDuration',
    'averageViewPercentage',
    'subscribersGained',
  ];
  const fallbackMetrics = [
    'views',
    'likes',
    'comments',
    'estimatedMinutesWatched',
    'averageViewDuration',
    'averageViewPercentage',
    'subscribersGained',
  ];

  const cleanIds = Array.isArray(videoIds)
    ? videoIds.filter((id) => /^[a-zA-Z0-9_-]{11}$/.test(String(id || ''))).slice(0, 30)
    : [];

  const queryReports = async (metricsList, extraParams = {}) => {
    const url = new URL('https://youtubeanalytics.googleapis.com/v2/reports');
    url.searchParams.set('ids', 'channel==MINE');
    url.searchParams.set('startDate', start);
    url.searchParams.set('endDate', end);
    url.searchParams.set('metrics', metricsList.join(','));
    for (const [k, v] of Object.entries(extraParams)) {
      url.searchParams.set(k, v);
    }
    return fetchImpl(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  };

  try {
    let usedMetrics = fullMetrics;
    let sumRes = await queryReports(fullMetrics);
    // If channel/region rejects engagedViews (HTTP 400), retry once with standard metrics
    if (sumRes.status === 400) {
      usedMetrics = fallbackMetrics;
      sumRes = await queryReports(fallbackMetrics);
    }

    if (sumRes.status === 401 || sumRes.status === 403) {
      return {
        status: 'scope_missing',
        httpStatus: sumRes.status,
        scopeWarning: `YouTube Analytics API v2 returned HTTP ${sumRes.status}. Re-authorize OAuth with https://www.googleapis.com/auth/yt-analytics.readonly.`,
        reportingDelayNote: null,
        byVideoId: {},
        channelSummary: null,
      };
    }
    if (sumRes.status === 429) {
      return {
        status: 'quota_exceeded',
        httpStatus: 429,
        scopeWarning: 'YouTube Analytics API v2 returned HTTP 429 (quota limit reached).',
        reportingDelayNote: null,
        byVideoId: {},
        channelSummary: null,
      };
    }
    if (!sumRes.ok) {
      return {
        status: 'unavailable',
        httpStatus: sumRes.status,
        scopeWarning: `YouTube Analytics API v2 returned HTTP ${sumRes.status}.`,
        reportingDelayNote: null,
        byVideoId: {},
        channelSummary: null,
      };
    }

    const parseRowByMetrics = (row, metricsList, offset = 0) => {
      const out = {
        views: null,
        engagedViews: null,
        likes: null,
        comments: null,
        estimatedMinutesWatched: null,
        averageViewDuration: null,
        averageViewPercentage: null,
        subscribersGained: null,
      };
      metricsList.forEach((m, idx) => {
        const raw = row?.[idx + offset];
        out[m] = raw !== undefined && raw !== null && Number.isFinite(Number(raw)) ? Number(raw) : null;
      });
      return out;
    };

    const sumJson = await sumRes.json().catch(() => ({}));
    const sumRow = Array.isArray(sumJson?.rows) && sumJson.rows.length > 0 ? sumJson.rows[0] : null;
    const channelSummary = sumRow ? parseRowByMetrics(sumRow, usedMetrics, 0) : null;

    const byVideoId = {};
    if (cleanIds.length > 0) {
      const vidRes = await queryReports(usedMetrics, {
        dimensions: 'video',
        filters: `video==${cleanIds.join(',')}`,
      });
      if (vidRes.ok) {
        const vidJson = await vidRes.json().catch(() => ({}));
        for (const row of Array.isArray(vidJson?.rows) ? vidJson.rows : []) {
          const vid = String(row?.[0] || '');
          if (!vid) continue;
          byVideoId[vid] = parseRowByMetrics(row, usedMetrics, 1);
        }
      }
    }

    return {
      status: 'ok',
      httpStatus: 200,
      scopeWarning: null,
      reportingDelayNote:
        !channelSummary && Object.keys(byVideoId).length === 0
          ? 'YouTube Analytics API v2 typically has a 24–72 hour reporting delay for newly published Shorts.'
          : null,
      byVideoId,
      channelSummary,
    };
  } catch (err) {
    return {
      status: 'unavailable',
      httpStatus: null,
      scopeWarning: `YouTube Analytics API v2 request failed: ${err?.message || 'network error'}`,
      reportingDelayNote: null,
      byVideoId: {},
      channelSummary: null,
    };
  }
}

/**
 * PHASE B & H — STRICT 3-CLASS DATA PROVENANCE & BOT-ID DECONTAMINATION
 * Separates: (1) creator_human, (2) bot_generated, (3) external_competitor.
 * Never allows bot-generated uploads to enter Creator Editing Memory or Director DNA human references.
 */
export function classifyVideoDataSource({
  videoId,
  videoChannelId = '',
  ownChannelId = '',
  botUploadVideoIds = new Set(),
}) {
  const id = String(videoId || '').trim();
  const botSet = botUploadVideoIds instanceof Set ? botUploadVideoIds : new Set(botUploadVideoIds || []);
  if (id && botSet.has(id)) {
    return 'bot_generated';
  }
  if (videoChannelId && ownChannelId && String(videoChannelId) !== String(ownChannelId)) {
    return 'external_competitor';
  }
  return 'creator_human';
}

export function extractBotUploadVideoIds(uploadLog = []) {
  const set = new Set();
  for (const row of Array.isArray(uploadLog) ? uploadLog : []) {
    const direct = String(row?.youtubeVideoId || row?.videoId || '').trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(direct)) {
      set.add(direct);
      continue;
    }
    const urlMatch = String(row?.youtubeUrl || '').match(/(?:v=|shorts\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (urlMatch && urlMatch[1]) {
      set.add(urlMatch[1]);
    }
  }
  return set;
}

/**
 * Removes any misclassified bot video IDs from director-dna.json (e.g., the 3 bot videos found inside
 * the 8 "human Shorts studied" list) without losing valid human reference records.
 */
export function decontaminateDirectorDna({ directorDna = {}, uploadLog = [] }) {
  const botIds = extractBotUploadVideoIds(uploadLog);
  const removedBotIds = new Set();
  const cleaned = JSON.parse(JSON.stringify(directorDna && typeof directorDna === 'object' ? directorDna : {}));

  const filterList = (list) => {
    if (!Array.isArray(list)) return list;
    return list.filter((entry) => {
      const id =
        typeof entry === 'string'
          ? entry.trim()
          : String(entry?.videoId || entry?.id || entry?.youtubeVideoId || '').trim();
      if (id && botIds.has(id)) {
        removedBotIds.add(id);
        return false;
      }
      return true;
    });
  };

  if (Array.isArray(cleaned.studiedHumanShorts)) {
    cleaned.studiedHumanShorts = filterList(cleaned.studiedHumanShorts);
  }
  if (Array.isArray(cleaned.studiedHumanVideos)) {
    cleaned.studiedHumanVideos = filterList(cleaned.studiedHumanVideos);
  }
  if (Array.isArray(cleaned.humanVideoIds)) {
    cleaned.humanVideoIds = filterList(cleaned.humanVideoIds);
  }
  if (Array.isArray(cleaned.topHumanShorts)) {
    cleaned.topHumanShorts = filterList(cleaned.topHumanShorts);
  }
  if (Array.isArray(cleaned.referenceVideos)) {
    cleaned.referenceVideos = filterList(cleaned.referenceVideos);
  }

  // Reconcile humanShortsStudied / humanShortsStudiedCount honestly across both v13 & v14 schemas
  const trackedArrays = [
    cleaned.studiedHumanShorts,
    cleaned.studiedHumanVideos,
    cleaned.humanVideoIds,
    cleaned.topHumanShorts,
    cleaned.referenceVideos,
  ].filter(Array.isArray);

  if (trackedArrays.length > 0) {
    const cleanCount = Math.max(...trackedArrays.map((a) => a.length));
    cleaned.humanShortsStudied = cleanCount;
    if ('humanShortsStudiedCount' in cleaned || Array.isArray(cleaned.studiedHumanShorts)) {
      cleaned.humanShortsStudiedCount = cleanCount;
    }
  } else if (removedBotIds.size > 0) {
    if (Number.isFinite(Number(cleaned.humanShortsStudied))) {
      cleaned.humanShortsStudied = Math.max(0, Number(cleaned.humanShortsStudied) - removedBotIds.size);
    }
    if (Number.isFinite(Number(cleaned.humanShortsStudiedCount))) {
      cleaned.humanShortsStudiedCount = Math.max(
        0,
        Number(cleaned.humanShortsStudiedCount) - removedBotIds.size
      );
    }
  }

  cleaned.botShortsExcludedFromHumanLearning = botIds.size;
  if ('botShortsExcludedCount' in cleaned || Array.isArray(cleaned.studiedHumanShorts)) {
    cleaned.botShortsExcludedCount = Math.max(
      Number(cleaned.botShortsExcludedCount) || 0,
      removedBotIds.size,
      botIds.size
    );
  }
  cleaned.decontaminatedAt = new Date().toISOString();
  cleaned.removedContaminatedBotIds = [...removedBotIds];

  return {
    cleaned,
    removedBotIds: [...removedBotIds],
    contaminatedCount: removedBotIds.size,
  };
}

/**
 * PHASE B & H — STRICT HUMAN-ONLY LEARNING GUARD + 3-STORE MEMORY BUILDER
 * Preserves previous valid strategy when analytics are unavailable or insufficient.
 */
export function computeHumanLearningSignal({
  humanRows = [],
  botRows = [],
  botUploadVideoIds = new Set(),
  minHumanCount = 3,
  minViews = 100,
  currentWinningHook = 'curiosity_gap',
}) {
  const botSet = botUploadVideoIds instanceof Set ? botUploadVideoIds : new Set(botUploadVideoIds || []);
  const rawHuman = Array.isArray(humanRows) ? humanRows : [];
  const safeBot = Array.isArray(botRows) ? botRows : [];

  // Double-enforce: strip any bot IDs even if caller mistakenly passed them in humanRows
  const verifiedHuman = rawHuman.filter((r) => {
    const id = String(r?.videoId || r?.id || '').trim();
    return !(id && botSet.has(id));
  });
  const strippedMisclassified = rawHuman.length - verifiedHuman.length;
  const qualifiedHuman = verifiedHuman.filter((r) => Number(r?.views) >= minViews);

  if (qualifiedHuman.length < minHumanCount) {
    return {
      status: 'INSUFFICIENT_HUMAN_DATA',
      mutated: false,
      winningHookPattern: currentWinningHook,
      learningConfidence: 'low',
      humanShortsStudied: verifiedHuman.length,
      qualifiedHumanCount: qualifiedHuman.length,
      botShortsExcluded: safeBot.length + strippedMisclassified,
      avgHumanViews:
        verifiedHuman.length > 0
          ? Math.round(verifiedHuman.reduce((s, r) => s + (Number(r?.views) || 0), 0) / verifiedHuman.length)
          : null,
      avgHumanRetentionPct: null,
      topHumanTitle: verifiedHuman[0]?.title || null,
      evidenceTrail: [],
      reason: `Need at least ${minHumanCount} verified human Shorts with >= ${minViews} views (currently ${qualifiedHuman.length}). Preserved previous valid strategy ("${currentWinningHook}"). Excluded ${safeBot.length + strippedMisclassified} bot upload(s).`,
    };
  }

  const ranked = [...qualifiedHuman].sort((a, b) => {
    const retA = Number.isFinite(Number(a?.averageViewPercentage)) ? Number(a.averageViewPercentage) : -1;
    const retB = Number.isFinite(Number(b?.averageViewPercentage)) ? Number(b.averageViewPercentage) : -1;
    if (retA >= 0 && retB >= 0 && retA !== retB) return retB - retA;
    const engA = Number.isFinite(Number(a?.engagedViews)) ? Number(a.engagedViews) : Number(a?.views) || 0;
    const engB = Number.isFinite(Number(b?.engagedViews)) ? Number(b.engagedViews) : Number(b?.views) || 0;
    return engB - engA;
  });

  const top = ranked[0];
  const titleLower = String(top?.title || '').toLowerCase();
  const winningHookPattern = /devil|villain|king|cold|mahoraga|dark/i.test(titleLower)
    ? 'villain_monologue'
    : /raid|insane|power|awakening|battle/i.test(titleLower)
    ? 'power_scaling_shock'
    : 'curiosity_gap';

  const retValues = ranked
    .map((r) => Number(r?.averageViewPercentage))
    .filter((n) => Number.isFinite(n) && n > 0);
  const learningConfidence =
    retValues.length >= minHumanCount ? 'high' : qualifiedHuman.length >= 5 ? 'medium' : 'moderate';

  return {
    status: 'LEARNED',
    mutated: true,
    winningHookPattern,
    learningConfidence,
    humanShortsStudied: verifiedHuman.length,
    qualifiedHumanCount: qualifiedHuman.length,
    botShortsExcluded: safeBot.length + strippedMisclassified,
    avgHumanViews: Math.round(
      verifiedHuman.reduce((s, r) => s + (Number(r?.views) || 0), 0) / verifiedHuman.length
    ),
    avgHumanRetentionPct:
      retValues.length > 0
        ? Number((retValues.reduce((s, n) => s + n, 0) / retValues.length).toFixed(1))
        : null,
    topHumanTitle: top?.title || null,
    evidenceTrail: ranked.slice(0, 5).map((r) => ({
      videoId: r.videoId || r.id || '',
      title: r.title || '',
      dataSource: 'creator_human',
      views: Number(r.views) || 0,
      engagedViews: r.engagedViews ?? null,
      averageViewPercentage: r.averageViewPercentage ?? null,
      averageViewDuration: r.averageViewDuration ?? null,
      estimatedMinutesWatched: r.estimatedMinutesWatched ?? null,
      studiedAt: new Date().toISOString(),
    })),
    reason: `Learned strictly from ${qualifiedHuman.length} verified human Shorts (>= ${minViews} views; confidence: ${learningConfidence}). Excluded ${safeBot.length + strippedMisclassified} bot uploads.`,
  };
}

export function buildSeparatedMemoryRecords({
  channelHandle,
  humanRows = [],
  botRows = [],
  competitorRows = [],
  learningSignal,
}) {
  const now = new Date().toISOString();
  const formatOwnRecord = (r, dataSource) => ({
    videoId: String(r?.videoId || r?.id || ''),
    title: String(r?.title || ''),
    dataSource,
    views: Number.isFinite(Number(r?.views)) ? Number(r.views) : null,
    engagedViews: r?.engagedViews ?? null,
    estimatedMinutesWatched: r?.estimatedMinutesWatched ?? null,
    averageViewDuration: r?.averageViewDuration ?? null,
    averageViewPercentage: r?.averageViewPercentage ?? null,
    likes: Number.isFinite(Number(r?.likes)) ? Number(r.likes) : null,
    comments: Number.isFinite(Number(r?.comments)) ? Number(r.comments) : null,
    studiedAt: now,
  });

  return {
    creatorEditingMemory: {
      version: 'v14',
      channelHandle,
      dataSource: 'creator_human',
      updatedAt: now,
      learningStatus: learningSignal?.status || 'INSUFFICIENT_HUMAN_DATA',
      learningConfidence: learningSignal?.learningConfidence || 'low',
      winningHookPattern: learningSignal?.winningHookPattern || 'curiosity_gap',
      recommendationReason: learningSignal?.reason || '',
      records: (Array.isArray(humanRows) ? humanRows : []).map((r) => formatOwnRecord(r, 'creator_human')),
    },
    botPerformanceMemory: {
      version: 'v14',
      channelHandle,
      dataSource: 'bot_generated',
      note: 'Self-optimization dataset for ZENKURO bot uploads ONLY. Never mixed into Creator Editing Memory.',
      updatedAt: now,
      records: (Array.isArray(botRows) ? botRows : []).map((r) => formatOwnRecord(r, 'bot_generated')),
    },
    competitorResearchMemory: {
      version: 'v14',
      channelHandle,
      dataSource: 'external_competitor',
      publicStatsOnly: true,
      note: 'External public statistics via YouTube Data API v3 only. Private retention/watch-time is unavailable and never inferred from public views.',
      updatedAt: now,
      records: (Array.isArray(competitorRows) ? competitorRows : []).map((r) => ({
        videoId: String(r?.videoId || r?.id || ''),
        title: String(r?.title || ''),
        channelTitle: String(r?.channelTitle || ''),
        dataSource: 'external_competitor',
        views: Number.isFinite(Number(r?.views)) ? Number(r.views) : null,
        likes: Number.isFinite(Number(r?.likes)) ? Number(r.likes) : null,
        comments: Number.isFinite(Number(r?.comments)) ? Number(r.comments) : null,
        watchTimeAvailable: false,
        retentionAvailable: false,
        studiedAt: now,
      })),
    },
  };
}

/**
 * PHASE C — CANONICAL 12-FIELD ASSET RIGHTS ENGINE & ATTRIBUTION PRESERVATION
 * Supports canonical fields (assetId, filename, originalUrl, sourceProvider, assetType,
 * ownershipCategory, licenceName, licenceUrl, attributionRequired, attributionText,
 * verificationDate, verificationStatus) with backwards-compat for sourceUrl/rightsCategory.
 * Never guarantees copyright immunity; strictly separates legal rights verification from video quality.
 */
export function normalizeAssetEntry(entry, index = 0) {
  const filename = String(entry?.filename || '').trim();
  const originalUrl = String(entry?.originalUrl || entry?.sourceUrl || '').trim();
  const ownershipCategory = String(entry?.ownershipCategory || entry?.rightsCategory || '').trim();
  return {
    assetId: String(entry?.assetId || `asset-${index + 1}-${crypto.createHash('sha256').update(filename || String(index)).digest('hex').slice(0, 8)}`),
    filename,
    originalUrl,
    sourceUrl: originalUrl,
    sourceProvider: String(entry?.sourceProvider || (originalUrl.startsWith('local://') ? 'local_creator' : 'external')).trim(),
    assetType: String(entry?.assetType || '').trim(),
    model: String(entry?.model || '').trim(),
    rightsEvidence: String(entry?.rightsEvidence || '').trim(),
    sourceCode: String(entry?.sourceCode || '').trim(),
    ownershipCategory:
      ownershipCategory === 'ai_generated_documented'
        ? 'generated_with_documented_rights'
        : ownershipCategory,
    rightsCategory:
      ownershipCategory === 'ai_generated_documented'
        ? 'generated_with_documented_rights'
        : ownershipCategory,
    licenceName: String(entry?.licenceName || '').trim(),
    licenceUrl: String(entry?.licenceUrl || '').trim(),
    attributionRequired: entry?.attributionRequired,
    attributionText: String(entry?.attributionText || '').trim(),
    verificationDate: String(entry?.verificationDate || new Date().toISOString().slice(0, 10)).trim(),
    verificationStatus: String(entry?.verificationStatus || '').trim(),
  };
}

export function validateAssetRightsManifest(manifest) {
  const blockers = [];
  if (!manifest || typeof manifest !== 'object' || !Array.isArray(manifest.assets) || manifest.assets.length === 0) {
    return {
      passed: false,
      outcomeCode: PIPELINE_OUTCOMES.RIGHTS_BLOCKED,
      blockers: ['Asset Rights Manifest is empty or missing.'],
      requiredAttributions: [],
    };
  }

  const requiredAttributions = [];
  if (Number(manifest.version) >= 3) {
    const script = manifest.scriptGeneration;
    if (!script || typeof script !== 'object') {
      blockers.push('Missing script-generation rights evidence.');
    } else if (
      script.provider === 'hermes_viral_template'
      && !(
        script.originalUrl === 'local://hermes_agent.py#build_fallback_package'
        && script.rightsEvidence === 'local://hermes_agent.py#build_fallback_package'
        && script.ownershipCategory === 'generated_with_documented_rights'
        && script.licenceName === 'Original project-authored script template; no external text source'
        && script.licenceUrl === 'local://hermes_agent.py'
        && script.verificationStatus === 'verified'
      )
    ) {
      blockers.push('Script template provenance does not match the documented local-generator policy.');
    } else if (
      !script.provider
      || !script.originalUrl
      || !script.licenceName
      || !script.licenceUrl
      || !script.rightsEvidence
      || script.verificationStatus !== 'verified'
    ) {
      blockers.push(`Script generation source "${script.provider || 'unrecorded'}" is not rights-verified.`);
    }
  }

  for (let i = 0; i < manifest.assets.length; i++) {
    const raw = manifest.assets[i];
    const a = normalizeAssetEntry(raw, i);
    const label = a.filename || `asset[${i}]`;

    if (!a.filename) blockers.push(`${label}: missing required field "filename".`);
    if (!a.originalUrl) blockers.push(`${label}: missing required field "originalUrl" / "sourceUrl".`);
    if (!a.sourceProvider) blockers.push(`${label}: missing required field "sourceProvider".`);
    if (!a.licenceName) blockers.push(`${label}: missing required field "licenceName".`);
    if (!a.licenceUrl) blockers.push(`${label}: missing required field "licenceUrl".`);
    if (!a.verificationDate || !/^\d{4}-\d{2}-\d{2}/.test(a.verificationDate)) {
      blockers.push(`${label}: missing or invalid ISO "verificationDate".`);
    }

    if (!VALID_ASSET_TYPES.has(a.assetType)) {
      blockers.push(`${label}: invalid assetType "${a.assetType}".`);
    }
    if (!VALID_RIGHTS_CATEGORIES.has(a.ownershipCategory)) {
      blockers.push(`${label}: invalid ownershipCategory "${a.ownershipCategory}".`);
    }
    if (!VALID_VERIFICATION_STATUSES.has(a.verificationStatus)) {
      blockers.push(`${label}: invalid verificationStatus "${a.verificationStatus}".`);
    }
    if (a.ownershipCategory === 'unverified') {
      blockers.push(`${label}: asset is marked "unverified" and cannot proceed to publishing.`);
    }
    if (a.verificationStatus !== 'verified') {
      blockers.push(`${label}: verificationStatus is "${a.verificationStatus}" (must be "verified").`);
    }
    if (a.sourceProvider === 'ZeroManaHQ procedural art' && !(
      a.assetType === 'image'
      && a.model === 'procedural-manga-frame-v1'
      && a.originalUrl === 'local://procedural_art.py#create_procedural_manga_frame'
      && a.ownershipCategory === 'generated_with_documented_rights'
      && a.licenceName === 'Original procedural artwork generated by project code; no external image inputs'
      && a.licenceUrl === 'local://procedural_art.py'
      && a.rightsEvidence === 'local://procedural_art.py#create_procedural_manga_frame'
      && a.verificationStatus === 'verified'
    )) {
      blockers.push(`${label}: procedural-art provenance does not match the documented local-generator policy.`);
    }
    if (a.sourceProvider === 'FFmpeg lavfi' && !(
      a.assetType === 'audio'
      && a.model === 'procedural sine-wave soundtrack'
      && a.originalUrl === `local://soundtrack/${a.filename}`
      && a.sourceCode === a.rightsEvidence
      && ['local://media_pipeline.py#ensure_default_bgm', 'local://media_pipeline.py#ensure_emotion_bgm'].includes(a.rightsEvidence)
      && a.ownershipCategory === 'generated_with_documented_rights'
      && a.licenceName === 'Original procedural sine-wave soundtrack generated with FFmpeg lavfi; no external samples'
      && a.licenceUrl === 'local://media_pipeline.py'
      && a.verificationStatus === 'verified'
    )) {
      blockers.push(`${label}: FFmpeg soundtrack provenance does not match the documented local-generator policy.`);
    }
    if (typeof a.attributionRequired !== 'boolean') {
      blockers.push(`${label}: attributionRequired must be boolean.`);
    } else if (a.attributionRequired) {
      if (!a.attributionText) {
        blockers.push(`${label}: attributionRequired is true but attributionText is empty.`);
      } else {
        requiredAttributions.push(a.attributionText);
      }
    }
    if (/anilist\.co/i.test(a.originalUrl) && a.assetType !== 'motion_graphics') {
      blockers.push(`${label}: AniList promotional artwork is discovery metadata only and does not establish redistribution rights.`);
    }
    if (a.ownershipCategory === 'licensed' && !/^https?:\/\//i.test(a.licenceUrl)) {
      blockers.push(`${label}: licensed assets require a concrete http(s) licenceUrl.`);
    }
    // Reject generic/placeholder music licence strings
    if (a.assetType === 'audio' && /unknown|tbd|none|unverified|placeholder/i.test(a.licenceName)) {
      blockers.push(`${label}: audio track lacks specific licence evidence ("${a.licenceName}").`);
    }
  }

  return {
    passed: blockers.length === 0,
    outcomeCode: blockers.length === 0 ? PIPELINE_OUTCOMES.RENDERED : PIPELINE_OUTCOMES.RIGHTS_BLOCKED,
    blockers,
    requiredAttributions: [...new Set(requiredAttributions)],
  };
}

export function appendAttributionsToDescription(description, manifest) {
  const base = String(description || '').trim();
  const check = validateAssetRightsManifest(manifest);
  const attrs = check.requiredAttributions || [];
  if (attrs.length === 0) return base;
  const missing = attrs.filter((line) => !base.toLowerCase().includes(line.toLowerCase().slice(0, 28)));
  if (missing.length === 0) return base;
  return `${base}\n\n---\nMusic & Asset Attributions:\n${missing.join('\n')}`.trim();
}

/**
 * PHASE D — CREATOR CLIP VAULT VALIDATOR
 * Validates MP4/MOV/WebM format, resolution floor, portrait/crop compatibility,
 * SHA-256 duplicate prevention, and manifest verification status.
 */
export function validateCreatorClipCandidate({
  filename,
  exists = true,
  width = 1080,
  height = 1920,
  durationSec = 10,
  sha256 = '',
  seenHashes = new Set(),
  manifestEntry = null,
}) {
  const blockers = [];
  const ext = path.extname(String(filename || '')).toLowerCase();
  if (!exists) blockers.push(`Clip file missing on disk: ${filename}`);
  if (!SUPPORTED_CLIP_EXTENSIONS.has(ext)) {
    blockers.push(`Unsupported clip format "${ext}" (supported: .mp4, .mov, .webm).`);
  }
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (w < 540 || h < 720) {
    blockers.push(`Resolution too low (${w}x${h}); minimum 540x720 required for 1080x1920 Shorts.`);
  }
  // Portrait or cleanly center-croppable HD (16:9 >= 1080p can crop to 9:16; warn/block extreme ultrawide)
  const aspect = h > 0 ? w / h : 0;
  const portraitNative = h >= w;
  const cropSafeLandscape = w >= 1280 && h >= 720 && aspect <= 2.0;
  if (!portraitNative && !cropSafeLandscape) {
    blockers.push(`Aspect ratio (${w}x${h}) is not portrait-native or clean HD crop-safe.`);
  }
  if (!Number.isFinite(Number(durationSec)) || Number(durationSec) < 2) {
    blockers.push(`Clip duration too short (${durationSec}s; minimum 2s).`);
  }
  if (sha256 && seenHashes instanceof Set && seenHashes.has(sha256)) {
    blockers.push(`Duplicate clip hash detected (${sha256.slice(0, 12)}).`);
  }
  if (!manifestEntry) {
    blockers.push(`Clip "${filename}" is not registered in assets/asset-manifest.json or clips/asset-manifest.json.`);
  } else {
    const norm = normalizeAssetEntry(manifestEntry);
    if (norm.verificationStatus !== 'verified' || norm.ownershipCategory === 'unverified') {
      blockers.push(`Clip "${filename}" rights are not verified (${norm.ownershipCategory} / ${norm.verificationStatus}).`);
    }
  }
  return {
    valid: blockers.length === 0,
    portraitNative,
    needsCenterCrop: !portraitNative && cropSafeLandscape,
    priorityTier:
      manifestEntry?.ownershipCategory === 'creator_owned' || manifestEntry?.rightsCategory === 'creator_owned'
        ? 1
        : manifestEntry?.ownershipCategory === 'licensed' || manifestEntry?.rightsCategory === 'licensed'
        ? 2
        : 3,
    blockers,
  };
}

export function buildContentFingerprint({ channelHandle, animeTitle, episodeNumber, youtubeTitle }) {
  const normalized = [
    String(channelHandle || '').trim().toLowerCase(),
    String(animeTitle || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ''),
    String(episodeNumber || 1),
    String(youtubeTitle || '').trim().toLowerCase().replace(/#shorts/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 48),
  ].join('|');
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 20);
}

/**
 * PHASE G — GEMINI FAILURE SAFETY POLICY
 * Gemini failure MUST NEVER trigger automatic public upload fallback!
 */
export function resolvePostGeminiPublishPolicy({ geminiSucceeded, requestedPrivacy = 'artifact_only' }) {
  if (!geminiSucceeded) {
    return {
      allowedPublishMode: 'artifact_only',
      autoPublicBlocked: true,
      outcomeCode: PIPELINE_OUTCOMES.ARTIFACT_READY,
      reason: 'Gemini generation degraded/failed: locked strictly to artifact_only (never auto-publishes Public).',
    };
  }
  return {
    allowedPublishMode: requestedPrivacy === 'public' ? 'awaiting_approval' : 'artifact_only',
    autoPublicBlocked: true,
    outcomeCode: PIPELINE_OUTCOMES.AWAITING_APPROVAL,
    reason: 'Stage A never auto-publishes; human Stage B approval required.',
  };
}

/**
 * CLEAN WORD-BOUNDARY TITLE & HASHTAG GUARD (Fixes clipped trailing tags like #ReincarnatedAsA)
 */
export function trimTitleAndHashtagsCleanly(
  rawTitle,
  hashtags = [],
  maxChars = 95,
  appendShortsTag = true
) {
  const safeMax = Math.max(40, Math.min(100, Number(maxChars) || 95));
  const cleanBody = String(rawTitle || '')
    .replace(/#[a-zA-Z0-9_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[\s|:;,-]+$/, '')
    .trim();

  const normalizedTags = [];
  const seen = new Set();
  for (const rawTag of Array.isArray(hashtags) ? hashtags : []) {
    const token = String(rawTag || '').replace(/[^a-zA-Z0-9#]/g, '').trim();
    if (!token || token === '#') continue;
    const tag = token.startsWith('#') ? token : `#${token}`;
    const low = tag.toLowerCase();
    if (low === '#shorts') continue;
    if (!seen.has(low) && tag.length >= 3 && tag.length <= 28) {
      seen.add(low);
      normalizedTags.push(tag);
    }
  }

  const requiredSuffix = appendShortsTag ? ' #Shorts' : '';
  const bodyBudget = Math.max(24, safeMax - requiredSuffix.length);
  let base = cleanBody || 'Anime Breakdown';
  if (base.length > bodyBudget) {
    const sliced = base.slice(0, bodyBudget);
    const lastSpace = sliced.lastIndexOf(' ');
    base = (lastSpace > 18 ? sliced.slice(0, lastSpace) : sliced).replace(/[\s|:;,-]+$/, '').trim();
  }

  let result = `${base}${requiredSuffix}`;
  // Only append extra intact hashtags if the full hashtag fits cleanly (never slice mid-hashtag!)
  for (const tag of normalizedTags) {
    if (result.length + 1 + tag.length <= safeMax) {
      result = appendShortsTag
        ? `${result.slice(0, result.length - requiredSuffix.length)} ${tag}${requiredSuffix}`
        : `${result} ${tag}`;
    } else {
      break;
    }
  }
  return result.trim();
}

export function validateDualFormatSpec({ width, height, durationSec, videoFormat = 'short_9x16' }) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  const dur = Number(durationSec) || 0;
  const blockers = [];
  if (videoFormat === 'video_16x9') {
    if (w !== 1920 || h !== 1080) {
      blockers.push(`16:9 video must be 1920x1080 (got ${w}x${h}).`);
    }
    if (dur < 60 || dur > 900) {
      blockers.push(`16:9 video duration must be 60s-900s (got ${dur.toFixed(1)}s).`);
    }
  } else {
    if (w !== 1080 || h !== 1920) {
      blockers.push(`9:16 Short must be 1080x1920 (got ${w}x${h}).`);
    }
    if (dur < 12 || dur > 60) {
      blockers.push(`9:16 Short duration must be 12s-60s (got ${dur.toFixed(1)}s).`);
    }
  }
  return { valid: blockers.length === 0, videoFormat, blockers };
}

export function evaluatePrePublishQualityCritic({
  blueprint = {},
  videoFormat = 'short_9x16',
  meanDb = -16,
  rightsResult = { passed: true },
  minPublishScore = 85,
}) {
  const title = String(blueprint?.title || blueprint?.youtubeTitle || '').trim();
  const script = String(blueprint?.script || blueprint?.scriptText || '').trim();
  const hookLine = String(blueprint?.hookLine || '').trim();
  const loopConnector = String(blueprint?.loopConnectorLine || '').trim();
  const hashtags = Array.isArray(blueprint?.hashtags)
    ? blueprint.hashtags
    : Array.isArray(blueprint?.youtubeHashtags)
    ? blueprint.youtubeHashtags
    : [];
  const words = script.split(/\s+/).filter(Boolean).length;
  const clippedTag = /#[a-z0-9_]*$/i.test(title) && !/\s#Shorts$/i.test(title) && title.length >= 96;

  const hookOk = hookLine.length >= 12 && !/^(hey guys|welcome back|hello everyone)/i.test(hookLine);
  const titleOk = title.length >= 10 && title.length <= 98 && !clippedTag;
  const pacingOk =
    videoFormat === 'video_16x9'
      ? words >= 180 && (!Array.isArray(blueprint?.chapters) || blueprint.chapters.length >= 4)
      : words >= 24 && words <= 125;
  const audioOk = Number(meanDb) > -22;
  const loopOrEndOk = loopConnector.length >= 10 || /\?|!|\.$/.test(script);
  const rightsOk = Boolean(rightsResult?.passed);

  const pillars = [
    { key: 'hook', label: '0-1.7s Pattern Interrupt Hook', weight: 20, passed: hookOk },
    { key: 'pacing', label: 'Format Pacing & Structure', weight: 20, passed: pacingOk },
    { key: 'title', label: 'Intact Title & Hashtag Guard', weight: 20, passed: titleOk },
    { key: 'audio', label: 'Broadcast Audio & Ducking (-14 LUFS)', weight: 15, passed: audioOk },
    { key: 'loop', label: 'Loop / Retention Payoff Continuity', weight: 10, passed: loopOrEndOk },
    { key: 'rights', label: 'Canonical Rights Manifest Check', weight: 15, passed: rightsOk },
  ];
  const totalScore = pillars.reduce((s, p) => s + (p.passed ? p.weight : Math.round(p.weight * 0.35)), 0);
  const blockers = pillars.filter((p) => !p.passed).map((p) => p.label);
  if (hashtags.length > 10) blockers.push('Excessive hashtags (>10)');
  const passed = totalScore >= Number(minPublishScore || 85) && rightsOk && audioOk && titleOk;
  return {
    totalScore,
    publishDecision: passed ? 'AUTO_PUBLISH' : 'ARTIFACT_ONLY',
    pillars,
    blockers,
  };
}

/**
 * PHASE G — MANDATORY CHANNEL-SPECIFIC DAILY CAP & DUPLICATE PREVENTION
 * Supports dual-format cap (1 Short 9:16 + 1 Video 16:9 daily on @ZenkuroAnime).
 * Unrestricted FORCE_RUN bypass has been permanently removed.
 */
export function checkDuplicateAndDailyCap({
  uploadLog = [],
  channelHandle,
  contentFingerprint,
  dailyCap = 1,
  videoFormat = 'short_9x16',
  perFormatDailyCap = 1,
  nowMs = Date.now(),
  forceRun = false, // Ignored intentionally — mandatory cap cannot be bypassed by forceRun!
}) {
  const safeLog = Array.isArray(uploadLog) ? uploadLog : [];
  const targetHandle = String(channelHandle || '').toLowerCase();
  const safeCap = Math.max(1, Math.min(5, Number(dailyCap) || 1));
  const safeFormatCap = Math.max(1, Math.min(3, Number(perFormatDailyCap) || 1));

  // 1. Duplicate fingerprint guard (last 14 days for same channel)
  const dupCutoff = nowMs - 14 * 24 * 60 * 60 * 1000;
  const duplicateEntry = contentFingerprint
    ? safeLog.find((item) => {
        const ts = new Date(item?.uploadedAt || 0).getTime();
        const sameCh = String(item?.targetChannelHandle || '').toLowerCase() === targetHandle;
        const publishedOrUploaded =
          Boolean(item?.youtubeVideoId) ||
          item?.outcomeCode === PIPELINE_OUTCOMES.PUBLISHED ||
          item?.outcomeCode === PIPELINE_OUTCOMES.UPLOADED_UNLISTED;
        return ts >= dupCutoff && sameCh && publishedOrUploaded && item?.contentFingerprint === contentFingerprint;
      })
    : null;

  if (duplicateEntry) {
    return {
      allowed: false,
      reason: 'DUPLICATE_CONTENT_BLOCKED',
      detail: `Duplicate fingerprint ${contentFingerprint} was already uploaded to ${channelHandle} on ${duplicateEntry.uploadedAt}.`,
      uploadsLast24h: 0,
      sameFormatUploadsLast24h: 0,
      dailyCap: safeCap,
      forceRunIgnored: Boolean(forceRun),
    };
  }

  // 2. Mandatory channel-specific 24h daily cap & per-format guard (NO forceRun bypass!)
  const cutoff24h = nowMs - 24 * 60 * 60 * 1000;
  const recentUploads = safeLog.filter((item) => {
    const ts = new Date(item?.uploadedAt || 0).getTime();
    const sameCh = String(item?.targetChannelHandle || '').toLowerCase() === targetHandle;
    return ts >= cutoff24h && sameCh && Boolean(item?.youtubeVideoId);
  });
  const uploadsLast24h = recentUploads.length;
  const sameFormatUploadsLast24h = recentUploads.filter(
    (item) => String(item?.format || 'short_9x16') === videoFormat
  ).length;

  if (uploadsLast24h >= safeCap) {
    return {
      allowed: false,
      reason: 'DAILY_CAP_REACHED',
      detail: `Channel ${channelHandle} reached mandatory daily cap (${uploadsLast24h}/${safeCap} uploads in last 24h). FORCE_RUN bypass is permanently disabled.`,
      uploadsLast24h,
      sameFormatUploadsLast24h,
      dailyCap: safeCap,
      forceRunIgnored: Boolean(forceRun),
    };
  }

  if (sameFormatUploadsLast24h >= safeFormatCap) {
    return {
      allowed: false,
      reason: 'FORMAT_DAILY_CAP_REACHED',
      detail: `Channel ${channelHandle} already uploaded ${sameFormatUploadsLast24h}/${safeFormatCap} ${videoFormat} in the last 24h.`,
      uploadsLast24h,
      sameFormatUploadsLast24h,
      dailyCap: safeCap,
      forceRunIgnored: Boolean(forceRun),
    };
  }

  return {
    allowed: true,
    reason: 'OK',
    detail: `Within mandatory daily cap (${uploadsLast24h}/${safeCap}; ${videoFormat}: ${sameFormatUploadsLast24h}/${safeFormatCap}).`,
    uploadsLast24h,
    sameFormatUploadsLast24h,
    dailyCap: safeCap,
    forceRunIgnored: Boolean(forceRun),
  };
}

/**
 * PHASE G — STAGE B EXPLICIT HUMAN APPROVAL GATE
 * Blocks publication unless explicit human confirmation, technical audit, rights manifest,
 * live channel-ID match, and mandatory cap/duplicate checks all pass.
 */
export function evaluateStageBApproval({
  approvalConfirmation,
  targetVisibility = 'public',
  technicalQualityPassed,
  rightsResult,
  channelVerify,
  capCheck,
  renderMode = 'verified_creator_clips',
}) {
  const blockers = [];
  if (String(approvalConfirmation || '').trim() !== 'APPROVE_PUBLISH') {
    blockers.push('Human approval missing: approval_confirmation must equal "APPROVE_PUBLISH".');
  }
  if (!['public', 'unlisted'].includes(String(targetVisibility || ''))) {
    blockers.push(`Invalid targetVisibility "${targetVisibility}" (allowed: public, unlisted).`);
  }
  if (technicalQualityPassed !== true) {
    blockers.push('Technical quality audit did not pass (QUALITY_BLOCKED).');
  }
  if (!rightsResult?.passed) {
    blockers.push(`Asset rights verification failed: ${(rightsResult?.blockers || ['RIGHTS_BLOCKED']).join('; ')}`);
  }
  if (!channelVerify?.ok) {
    blockers.push(`OAuth channel verification failed: ${channelVerify?.reason || 'AUTH_BLOCKED'}`);
  }
  if (!capCheck?.allowed) {
    blockers.push(`Cap/duplicate guard blocked upload: ${capCheck?.detail || capCheck?.reason || 'BLOCKED'}`);
  }

  if (blockers.length > 0) {
    let outcomeCode = PIPELINE_OUTCOMES.AWAITING_APPROVAL;
    if (!channelVerify?.ok) outcomeCode = PIPELINE_OUTCOMES.AUTH_BLOCKED;
    else if (!technicalQualityPassed) outcomeCode = PIPELINE_OUTCOMES.QUALITY_BLOCKED;
    else if (!rightsResult?.passed) outcomeCode = PIPELINE_OUTCOMES.RIGHTS_BLOCKED;
    return { approved: false, outcomeCode, blockers };
  }

  return {
    approved: true,
    outcomeCode:
      targetVisibility === 'public'
        ? PIPELINE_OUTCOMES.PUBLISHED
        : PIPELINE_OUTCOMES.UPLOADED_UNLISTED,
    blockers: [],
  };
}

export function validatePublicationRequest({ approvalConfirmation, targetVisibility }) {
  const blockers = [];
  const visibility = String(targetVisibility || '').trim();
  if (!['private', 'unlisted', 'public'].includes(visibility)) {
    blockers.push(`Invalid targetVisibility "${visibility}" (allowed: private, unlisted, public).`);
  }
  if (String(approvalConfirmation || '').trim() !== 'true') {
    blockers.push('Explicit publication approval is required (APPROVE_PUBLISH=true).');
  }
  return { authorized: blockers.length === 0, blockers };
}

export function classifyStageAOutcome({
  technicalQualityPassed,
  rightsPassed,
  authBlocked = false,
  readyForReview = true,
}) {
  if (authBlocked) return PIPELINE_OUTCOMES.AUTH_BLOCKED;
  if (!technicalQualityPassed) return PIPELINE_OUTCOMES.QUALITY_BLOCKED;
  if (!rightsPassed) return PIPELINE_OUTCOMES.RIGHTS_BLOCKED;
  return readyForReview ? PIPELINE_OUTCOMES.AWAITING_APPROVAL : PIPELINE_OUTCOMES.ARTIFACT_READY;
}

// ===========================================================================
// ZENKURO 30+ DAY UNATTENDED RELIABILITY, POLICY SAFETY & FALLBACK ENGINE
// ===========================================================================

export const YOUTUBE_DAILY_QUOTA_LIMIT = 10000;
export const YOUTUBE_UPLOAD_QUOTA_COST = 1600;
export const MAX_DAILY_YOUTUBE_UPLOADS = 3;

export const ROTATING_VIDEO_FORMATS = Object.freeze([
  {
    id: 'ranking',
    label: 'Top-3 Power Ranking',
    kokoroVoice: 'am_adam',
    pacingWpm: 162,
    bpm: 138,
    visualStyle: 'brag_kinetic_slam',
    targetDurationSec: 28,
    promptDirective: 'Fast #3 to #1 countdown ranking with sharp contrast beats and a bold #1 reveal.',
  },
  {
    id: 'explainer_30s',
    label: '30-Second Lore Explainer',
    kokoroVoice: 'bf_george',
    pacingWpm: 152,
    bpm: 120,
    visualStyle: 'manim_power_graph',
    targetDurationSec: 32,
    promptDirective: 'Tight 30-second lore or power-system breakdown explaining one hidden mechanic clearly.',
  },
  {
    id: 'character_spotlight',
    label: 'Character Spotlight',
    kokoroVoice: 'am_michael',
    pacingWpm: 156,
    bpm: 132,
    visualStyle: 'anidoodle_sumi_ink',
    targetDurationSec: 24,
    promptDirective: 'High-contrast cold-aura character study contrasting their calm facade with decisive action.',
  },
  {
    id: 'what_if',
    label: 'Anime What-If Scenario',
    kokoroVoice: 'af_heart',
    pacingWpm: 154,
    bpm: 126,
    visualStyle: 'lemo_cinema_noir',
    targetDurationSec: 34,
    promptDirective: 'Alternate timeline hypothesis exploring what changes if one iconic anime choice flipped.',
  },
  {
    id: 'trivia',
    label: 'Hidden Detail & Trivia',
    kokoroVoice: 'af_bella',
    pacingWpm: 160,
    bpm: 128,
    visualStyle: 'huashu_art_motion',
    targetDurationSec: 22,
    promptDirective: 'Rapid-fire overlooked foreshadowing or production detail fans missed on first watch.',
  },
  {
    id: 'mini_story',
    label: '30-Second Mini Story',
    kokoroVoice: 'bm_lewis',
    pacingWpm: 148,
    bpm: 114,
    visualStyle: 'lemo_cinema_noir',
    targetDurationSec: 35,
    promptDirective: 'Complete 3-beat narrative arc (setup, twist, payoff) inside 35 seconds with seamless loop ending.',
  },
]);

export const BLOCKED_POLICY_TOPIC_PATTERNS = Object.freeze([
  // Health / Medical YMYL
  /\b(medical|medicine|diagnosis|cure|cancer|diabetes|vaccine|prescription|weight\s*loss|supplement|mental\s*health\s*advice|depression\s*cure|dosage|clinic|doctor\s*advice|disease\s*treatment)\b/i,
  // Finance / Crypto / Investment YMYL
  /\b(stock\s*pick|crypto|bitcoin|ethereum|forex|trading\s*signal|invest(ing|ment)?\s*advice|get\s*rich|passive\s*income\s*hack|credit\s*score|loan|mortgage|tax\s*loophole|financial\s*freedom|day\s*trading)\b/i,
  // Breaking News / Politics / Current Events
  /\b(breaking\s*news|election|president|prime\s*minister|parliament|senate|geopolitics|war\s*update|ceasefire|inflation\s*report|stock\s*market\s*crash|headline\s*news|political\s*scandal)\b/i,
]);

export const DEFAULT_PAUSE_FILE = 'bot/pause.json';

export function readPauseFile(pauseFilePath = DEFAULT_PAUSE_FILE) {
  try {
    const resolved = path.resolve(pauseFilePath);
    if (!fs.existsSync(resolved)) return { paused: false, reason: '' };
    const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
    return {
      paused: parsed?.paused === true,
      reason: String(parsed?.reason || ''),
      updatedAt: String(parsed?.updatedAt || ''),
    };
  } catch {
    return { paused: false, reason: '' };
  }
}

export function writePauseFile(reason = 'Circuit breaker tripped', pauseFilePath = DEFAULT_PAUSE_FILE) {
  const resolved = path.resolve(pauseFilePath);
  const payload = {
    paused: true,
    reason: String(reason || 'Circuit breaker tripped'),
    updatedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return payload;
}

export function clearPauseFile(pauseFilePath = DEFAULT_PAUSE_FILE) {
  const resolved = path.resolve(pauseFilePath);
  const payload = {
    paused: false,
    reason: '',
    updatedAt: new Date().toISOString(),
  };
  if (fs.existsSync(resolved)) {
    fs.writeFileSync(resolved, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  }
  return payload;
}

export function isKillSwitchPaused(env = process.env, pauseFilePath = DEFAULT_PAUSE_FILE) {
  if (String(env?.PAUSED || '').trim().toLowerCase() === 'true') return true;
  if (pauseFilePath) {
    const fileState = readPauseFile(pauseFilePath);
    if (fileState.paused === true) return true;
  }
  return false;
}

export async function withExponentialBackoff(
  fn,
  {
    maxAttempts = 4,
    baseDelayMs = 800,
    maxDelayMs = 12000,
    retryableStatuses = [429, 500, 502, 503, 504],
    sleepFn = (ms) => new Promise((r) => setTimeout(r, ms)),
    onRetry = null,
  } = {}
) {
  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await fn(attempt);
      if (result && typeof result === 'object' && 'status' in result && retryableStatuses.includes(Number(result.status))) {
        if (attempt < maxAttempts) {
          const delayMs = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
          if (typeof onRetry === 'function') onRetry({ attempt, delayMs, status: result.status });
          await sleepFn(delayMs);
          continue;
        }
      }
      return result;
    } catch (err) {
      lastError = err;
      const status = Number(err?.status || err?.statusCode || 0);
      const isNonRetryableClientErr = status >= 400 && status < 500 && !retryableStatuses.includes(status);
      if (isNonRetryableClientErr || attempt >= maxAttempts) {
        throw err;
      }
      const delayMs = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
      if (typeof onRetry === 'function') onRetry({ attempt, delayMs, error: err?.message || String(err) });
      await sleepFn(delayMs);
    }
  }
  throw lastError || new Error('Operation failed after exponential backoff retries.');
}

export async function sendTelegramAlert({
  title = 'Zenkuro Bot',
  message = '',
  urgent = false,
  dryRun = String(process.env.DRY_RUN || '').toLowerCase() === 'true',
  env = process.env,
  fetchImpl = globalThis.fetch,
}) {
  const token = String(env?.TELEGRAM_TOKEN || '').trim();
  const chatId = String(env?.TELEGRAM_CHAT_ID || '').trim();
  const prefix = urgent ? '[URGENT] ' : '[STATUS] ';
  const text = `${prefix}${title}: ${String(message || '').trim()}`.slice(0, 3900);

  if (dryRun || !token || !chatId) {
    return {
      sent: false,
      skipped: true,
      reason: dryRun ? 'DRY_RUN' : 'TELEGRAM_NOT_CONFIGURED',
      preview: text,
    };
  }

  try {
    const res = await withExponentialBackoff(
      () =>
        fetchImpl(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            disable_web_page_preview: true,
          }),
        }),
      { maxAttempts: 3, baseDelayMs: 600 }
    );
    return { sent: Boolean(res?.ok), status: res?.status || 0, preview: text };
  } catch (err) {
    return { sent: false, error: err?.message || String(err), preview: text };
  }
}

export function computeBufferSha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function findExistingUploadByHash(uploadLog = [], videoHash = '', platform = 'youtube') {
  const cleanHash = String(videoHash || '').trim().toLowerCase();
  if (!cleanHash || !Array.isArray(uploadLog)) return null;
  return (
    uploadLog.find((entry) => {
      const h = String(entry?.videoHash || '').trim().toLowerCase();
      const plat = String(entry?.platform || 'youtube').trim().toLowerCase();
      const postId = String(entry?.platformPostId || entry?.youtubeVideoId || '').trim();
      const status = String(entry?.outcomeCode || entry?.status || '').toUpperCase();
      const isUploadedOrInFlight =
        Boolean(postId) ||
        status === 'PUBLISHED' ||
        status === 'UPLOADED_UNLISTED' ||
        status === 'UPLOADING';
      return h === cleanHash && plat === platform.toLowerCase() && isUploadedOrInFlight;
    }) || null
  );
}

export function recordIdempotentUploadState(uploadLog = [], record = {}) {
  const list = Array.isArray(uploadLog) ? [...uploadLog] : [];
  const cleanHash = String(record.videoHash || '').trim().toLowerCase();
  const plat = String(record.platform || 'youtube').trim().toLowerCase();
  const idx = cleanHash
    ? list.findIndex(
        (item) =>
          String(item?.videoHash || '').trim().toLowerCase() === cleanHash &&
          String(item?.platform || 'youtube').trim().toLowerCase() === plat
      )
    : -1;
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...record, updatedAt: new Date().toISOString() };
  } else {
    list.unshift({ ...record, updatedAt: new Date().toISOString() });
  }
  return list.slice(0, 300);
}

export function calculateYouTubeDailyQuota({
  uploadLog = [],
  nowMs = Date.now(),
  dailyLimit = YOUTUBE_DAILY_QUOTA_LIMIT,
  costPerUpload = YOUTUBE_UPLOAD_QUOTA_COST,
  maxUploadsPerDay = MAX_DAILY_YOUTUBE_UPLOADS,
}) {
  const dayAgo = nowMs - 24 * 60 * 60 * 1000;
  const successfulToday = (Array.isArray(uploadLog) ? uploadLog : []).filter((item) => {
    const ts = Date.parse(item?.uploadedAt || item?.createdAt || 0);
    if (!Number.isFinite(ts) || ts < dayAgo) return false;
    const postId = String(item?.platformPostId || item?.youtubeVideoId || '').trim();
    const outcome = String(item?.outcomeCode || '').toUpperCase();
    return Boolean(postId) || outcome === 'PUBLISHED' || outcome === 'UPLOADED_UNLISTED';
  });
  const uploadsToday = successfulToday.length;
  const estimatedUsedUnits = uploadsToday * costPerUpload;
  const remainingUnits = Math.max(0, dailyLimit - estimatedUsedUnits);
  const safeMax = Math.max(1, Math.min(MAX_DAILY_YOUTUBE_UPLOADS, Number(maxUploadsPerDay) || MAX_DAILY_YOUTUBE_UPLOADS));
  const allowed = uploadsToday < safeMax && remainingUnits >= costPerUpload;
  return {
    allowed,
    uploadsToday,
    maxUploadsPerDay: safeMax,
    estimatedUsedUnits,
    remainingUnits,
    dailyLimit,
    reason: allowed
      ? 'OK'
      : uploadsToday >= safeMax
      ? `DAILY_UPLOAD_CAP_REACHED (${uploadsToday}/${safeMax})`
      : `YOUTUBE_QUOTA_LOW (${remainingUnits} < ${costPerUpload})`,
  };
}

export function evaluateCircuitBreaker({
  circuitState = {},
  recentEvent = 'ok', // 'ok' | 'failure' | 'rejected_or_removed'
  maxConsecutiveFailures = 3,
  reason = '',
}) {
  const prevFailures = Number(circuitState?.consecutiveFailures || 0);
  if (recentEvent === 'ok') {
    return {
      consecutiveFailures: 0,
      shouldPause: false,
      pauseReason: '',
      lastCheckedAt: new Date().toISOString(),
    };
  }
  if (recentEvent === 'rejected_or_removed') {
    return {
      consecutiveFailures: Math.max(prevFailures + 1, maxConsecutiveFailures),
      shouldPause: true,
      pauseReason: reason || 'Published video was rejected or removed by YouTube.',
      lastCheckedAt: new Date().toISOString(),
    };
  }
  const nextFailures = prevFailures + 1;
  const shouldPause = nextFailures >= Math.max(1, Number(maxConsecutiveFailures) || 3);
  return {
    consecutiveFailures: nextFailures,
    shouldPause,
    pauseReason: shouldPause
      ? `Circuit breaker tripped after ${nextFailures} consecutive failures: ${reason || 'pipeline failure'}`
      : '',
    lastCheckedAt: new Date().toISOString(),
  };
}

export async function setGitHubRepoPausedVariable({
  paused = true,
  reason = '',
  repo = String(process.env.GITHUB_REPOSITORY || '').trim(),
  token = String(process.env.REPO_ADMIN_TOKEN || '').trim(),
  dryRun = String(process.env.DRY_RUN || '').toLowerCase() === 'true',
  pauseFilePath = DEFAULT_PAUSE_FILE,
  fetchImpl = globalThis.fetch,
}) {
  const value = paused ? 'true' : 'false';
  const writeLocalPauseFallback = () => {
    if (dryRun) {
      return { updated: false, skipped: true, fallback: 'pause.json', reason: 'DRY_RUN', value };
    }
    const fileResult = paused
      ? writePauseFile(reason || 'Circuit breaker tripped (PAT-free pause.json)', pauseFilePath)
      : clearPauseFile(pauseFilePath);
    return { updated: true, method: 'LOCAL_PAUSE_FILE', filePath: pauseFilePath, value, state: fileResult };
  };

  if (dryRun) {
    return {
      updated: false,
      skipped: true,
      reason: 'DRY_RUN',
      value,
    };
  }

  // Without REPO_ADMIN_TOKEN, persist PAT-free bot/pause.json so workflows commit & honor it automatically
  if (!token || !repo || !repo.includes('/')) {
    return writeLocalPauseFallback();
  }

  const [owner, name] = repo.split('/');
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'zenkuro-24x7-shorts-bot',
  };
  const patchUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/actions/variables/PAUSED`;
  const patchRes = await fetchImpl(patchUrl, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ name: 'PAUSED', value }),
  });
  if (patchRes.ok) {
    if (!paused) clearPauseFile(pauseFilePath);
    return { updated: true, method: 'PATCH', value };
  }
  if (patchRes.status === 404) {
    const createUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/actions/variables`;
    const postRes = await fetchImpl(createUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'PAUSED', value }),
    });
    if (postRes.ok) {
      if (!paused) clearPauseFile(pauseFilePath);
      return { updated: true, method: 'POST', status: postRes.status, value };
    }
  }
  // If GitHub Variables API denied permission (e.g. token lacks variables:write), fall back to bot/pause.json
  return writeLocalPauseFallback();
}

export function evaluateAutomaticQualityGate({
  hookScore = 0,
  originalityScore = 0,
  policyRiskScore = 0, // 0-100 where 100 = completely policy-safe (lowest risk)
  overallScore = null,
  threshold = 80,
  minPolicySafety = 70,
  attempt = 1,
}) {
  const h = Math.max(0, Math.min(100, Number(hookScore) || 0));
  const o = Math.max(0, Math.min(100, Number(originalityScore) || 0));
  const p = Math.max(0, Math.min(100, Number(policyRiskScore) || 0));
  const computed = overallScore === null ? Math.round(h * 0.35 + o * 0.35 + p * 0.3) : Math.max(0, Math.min(100, Number(overallScore) || 0));
  const safeThreshold = Math.max(50, Math.min(98, Number(threshold) || 80));
  const safePolicyMin = Math.max(50, Math.min(95, Number(minPolicySafety) || 70));
  const passed = computed >= safeThreshold && p >= safePolicyMin;
  if (passed) {
    return {
      decision: 'publish',
      action: 'PUBLISH',
      passed: true,
      score: computed,
      compositeScore: computed,
      threshold: safeThreshold,
      hookScore: h,
      originalityScore: o,
      policyRiskScore: p,
    };
  }
  if (attempt < 2) {
    return {
      decision: 'regenerate_different_format',
      action: 'REGENERATE_DIFFERENT_FORMAT',
      passed: false,
      score: computed,
      compositeScore: computed,
      threshold: safeThreshold,
      hookScore: h,
      originalityScore: o,
      policyRiskScore: p,
      reason: `Score ${computed} below threshold ${safeThreshold} (or policy safety ${p} < ${safePolicyMin}); regenerating once with a different format.`,
    };
  }
  return {
    decision: 'skip_to_bench',
    action: 'SKIP',
    passed: false,
    score: computed,
    compositeScore: computed,
    threshold: safeThreshold,
    hookScore: h,
    originalityScore: o,
    policyRiskScore: p,
    reason: `Second attempt scored ${computed} (< ${safeThreshold}); skipping to avoid publishing junk.`,
  };
}

export function buildRunSummaryTelegramPayload({
  uploadLog = [],
  reviewReport = null,
  nowMs = Date.now(),
  staleMinutes = 60,
} = {}) {
  const latestUpload = Array.isArray(uploadLog) && uploadLog.length > 0 ? uploadLog[0] : null;
  const uploadTs = Date.parse(latestUpload?.uploadedAt || latestUpload?.updatedAt || latestUpload?.createdAt || 0);
  const reportTs = Date.parse(reviewReport?.generatedAt || 0);
  const newestTs = Math.max(Number.isFinite(uploadTs) ? uploadTs : 0, Number.isFinite(reportTs) ? reportTs : 0);
  const ageMin = newestTs > 0 ? (nowMs - newestTs) / 60000 : Infinity;

  if (!Number.isFinite(ageMin) || ageMin > staleMinutes) {
    return {
      status: 'PAUSED_OR_SKIPPED',
      urgent: false,
      title: 'Zenkuro Run Summary (Paused / Skipped)',
      message: `Run was paused or skipped (newest record is ${Number.isFinite(ageMin) ? `${Math.round(ageMin)}m` : 'missing'} old, > ${staleMinutes}m threshold).`,
    };
  }

  const uploadFresh = Number.isFinite(uploadTs) && (nowMs - uploadTs) / 60000 <= staleMinutes;
  const publishedId =
    (uploadFresh && String(latestUpload?.platformPostId || latestUpload?.youtubeVideoId || '').trim()) ||
    String(reviewReport?.youtubeVideoId || '').trim();
  const publishedOutcome = String(
    (uploadFresh ? latestUpload?.outcomeCode : '') || reviewReport?.outcomeCode || ''
  ).toUpperCase();

  if (publishedId && (publishedOutcome === 'PUBLISHED' || publishedOutcome === 'UPLOADED_UNLISTED' || !reviewReport?.outcomeCode)) {
    const title = String((uploadFresh && latestUpload?.youtubeTitle) || reviewReport?.youtubeTitle || 'Untitled Short').trim();
    const url =
      String((uploadFresh && latestUpload?.youtubeUrl) || reviewReport?.youtubeUrl || '').trim() ||
      `https://youtube.com/shorts/${publishedId}`;
    return {
      status: 'PUBLISHED',
      urgent: false,
      title: 'Zenkuro Published Short',
      message: `${title} -> ${url}`,
    };
  }

  const outcomeCode = String(reviewReport?.outcomeCode || (uploadFresh ? latestUpload?.outcomeCode : '') || 'NOT_UPLOADED');
  const score = Number(reviewReport?.compositeQualityScore ?? reviewReport?.criticScore ?? (uploadFresh ? latestUpload?.qualityScore : 0) ?? 0);
  const rawIssues = Array.isArray(reviewReport?.technicalIssues)
    ? reviewReport.technicalIssues
    : Array.isArray(reviewReport?.criticBlockers)
      ? reviewReport.criticBlockers
      : [];
  const top3Issues = rawIssues.slice(0, 3).map((x) => String(x || '').trim()).filter(Boolean);
  const voiceGenerated =
    typeof reviewReport?.hasVoiceover === 'boolean'
      ? reviewReport.hasVoiceover
      : Number(reviewReport?.voiceDurationSec || 0) > 0;

  return {
    status: 'NOT_UPLOADED',
    urgent: true,
    title: 'Zenkuro Run NOT Uploaded',
    message: [
      `outcomeCode=${outcomeCode}`,
      `score=${score}`,
      `voiceover=${voiceGenerated ? `yes (${Number(reviewReport?.voiceDurationSec || 0).toFixed(1)}s)` : 'NO'}`,
      `issues=[${top3Issues.length ? top3Issues.join(' | ') : 'none recorded'}]`,
    ].join(' | '),
  };
}

export function evaluateNoUploadStreak({
  uploadLog = [],
  warnThreshold = 3,
  criticalThreshold = 7,
} = {}) {
  const list = Array.isArray(uploadLog) ? uploadLog : [];
  let consecutiveNoUploadRuns = 0;
  for (const item of list) {
    const postId = String(item?.platformPostId || item?.youtubeVideoId || '').trim();
    const outcome = String(item?.outcomeCode || '').toUpperCase();
    const didUpload = Boolean(postId) || outcome === 'PUBLISHED' || outcome === 'UPLOADED_UNLISTED';
    if (didUpload) break;
    consecutiveNoUploadRuns += 1;
  }
  const severity =
    consecutiveNoUploadRuns >= criticalThreshold
      ? 'CRITICAL'
      : consecutiveNoUploadRuns >= warnThreshold
        ? 'WARN'
        : 'OK';
  return {
    consecutiveNoUploadRuns,
    severity,
    warnThreshold,
    criticalThreshold,
    message:
      severity === 'CRITICAL'
        ? `CRITICAL: ${consecutiveNoUploadRuns} consecutive runs with no upload (>= ${criticalThreshold}).`
        : severity === 'WARN'
          ? `WARNING: ${consecutiveNoUploadRuns} consecutive runs with no upload (>= ${warnThreshold}).`
          : 'OK',
  };
}

export function addVideoToBenchManifest({
  mp4Path,
  title,
  benchDir = path.resolve('bench'),
  manifestPath = path.resolve('bench', 'manifest.json'),
} = {}) {
  const srcPath = path.resolve(String(mp4Path || ''));
  if (!mp4Path || !fs.existsSync(srcPath)) {
    throw new Error(`Source MP4 not found: ${mp4Path || '(empty)'}`);
  }
  if (!/\.mp4$/i.test(srcPath)) {
    throw new Error(`Expected an .mp4 file, received: ${path.basename(srcPath)}`);
  }
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) {
    throw new Error('Title is required: npm run bench:add -- <mp4> <title>');
  }

  fs.mkdirSync(benchDir, { recursive: true });
  const slug = cleanTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42) || 'bench-short';
  const id = `bench-${Date.now()}-${slug.slice(0, 16)}`;
  const destFilename = `${id}.mp4`;
  const destFullPath = path.join(benchDir, destFilename);
  fs.copyFileSync(srcPath, destFullPath);

  const bytes = fs.readFileSync(destFullPath);
  const videoHash = computeBufferSha256(bytes);
  const relPath = path.relative(process.cwd(), destFullPath).replace(/\\/g, '/');

  let manifest = { version: 'v16', videos: [] };
  if (fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch {
      manifest = { version: 'v16', videos: [] };
    }
  }
  if (!Array.isArray(manifest.videos)) manifest.videos = [];

  const entry = {
    id,
    filePath: relPath.startsWith('bench/') ? relPath : `bench/${destFilename}`,
    title: cleanTitle,
    description: `${cleanTitle}\n\n#Anime #Shorts`,
    tags: ['anime', 'anime shorts', 'shorts'],
    formatId: 'character_spotlight',
    animeTitle: cleanTitle.slice(0, 48),
    videoHash,
    approved: false,
    published: false,
    containsSyntheticMedia: true,
    addedAt: new Date().toISOString(),
    rightsManifest: {
      assets: [
        {
          assetId: `bench-asset-${videoHash.slice(0, 10)}`,
          filename: relPath.startsWith('bench/') ? relPath : `bench/${destFilename}`,
          originalUrl: `local://bench/${destFilename}`,
          sourceProvider: 'creator_vault',
          assetType: 'video',
          ownershipCategory: 'creator_owned',
          licenceName: 'Creator Pre-Approved Bench Short',
          licenceUrl: 'local://bench/manifest.json',
          attributionRequired: false,
          attributionText: '',
          verificationDate: new Date().toISOString().slice(0, 10),
          verificationStatus: 'verified',
        },
      ],
    },
  };

  manifest.videos.push(entry);
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return { entry, destFullPath, manifestPath };
}

export function selectNextBenchVideo({ benchManifest = {}, uploadLog = [] }) {
  const items = Array.isArray(benchManifest?.videos) ? benchManifest.videos : [];
  for (const item of items) {
    if (!item || item.approved !== true || item.published === true) continue;
    const hash = String(item.videoHash || '').trim();
    if (hash && findExistingUploadByHash(uploadLog, hash, 'youtube')) continue;
    return item;
  }
  return null;
}

export function isBlockedPolicyTopic(text = '', extraKeywords = []) {
  const sample = String(text || '').trim();
  if (!sample) return { blocked: false, matchedRule: '' };
  for (const rx of BLOCKED_POLICY_TOPIC_PATTERNS) {
    const m = sample.match(rx);
    if (m) return { blocked: true, matchedRule: `policy_blocklist:${m[0].toLowerCase()}` };
  }
  for (const kw of Array.isArray(extraKeywords) ? extraKeywords : []) {
    const clean = String(kw || '').trim().toLowerCase();
    if (clean && sample.toLowerCase().includes(clean)) {
      return { blocked: true, matchedRule: `custom_blocklist:${clean}` };
    }
  }
  return { blocked: false, matchedRule: '' };
}

export function pickNextRotatingFormat({
  lastFormatId = '',
  excludedFormatIds = [],
  directorDna = {},
  formats = ROTATING_VIDEO_FORMATS,
  seedIndex = 0,
}) {
  const excluded = new Set(
    [String(lastFormatId || '').trim(), ...(Array.isArray(excludedFormatIds) ? excludedFormatIds : [])]
      .filter(Boolean)
      .map((s) => s.toLowerCase())
  );
  const candidates = formats.filter((f) => !excluded.has(String(f.id).toLowerCase()));
  const pool = candidates.length > 0 ? candidates : [...formats];
  const weights = directorDna?.formatWeights && typeof directorDna.formatWeights === 'object' ? directorDna.formatWeights : {};
  const sorted = [...pool].sort((a, b) => {
    const wa = Math.min(0.35, Number(weights[a.id]) || 1 / formats.length);
    const wb = Math.min(0.35, Number(weights[b.id]) || 1 / formats.length);
    return wb - wa;
  });
  return sorted[Math.abs(Number(seedIndex) || 0) % sorted.length];
}

export function extractOriginalAngleFromDirectorDna(directorDna = {}, formatId = 'explainer_30s', topic = '') {
  const angles = Array.isArray(directorDna?.editorialAngles) && directorDna.editorialAngles.length > 0
    ? directorDna.editorialAngles
    : [
        'Unpopular take: restraint and discipline make anime power reveals hit ten times harder than screaming power-ups.',
        'Most viewers miss that the quietest decision in the episode actually seals the final victory.',
        'Great anime rivalries are never about raw stats—they expose a clash of philosophies under pressure.',
        'Visual pacing and silence tell more of the story than ten minutes of exposition.',
      ];
  const idx = Math.abs(
    String(`${formatId}:${topic}`)
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
  ) % angles.length;
  return String(angles[idx]);
}

export function validateClipManifestEntryStrict(entry) {
  if (!entry || typeof entry !== 'object') {
    return { valid: false, reason: 'Missing clip manifest entry.' };
  }
  const source = String(entry.source || entry.originalUrl || entry.sourceUrl || '').trim();
  const creator = String(entry.creator || entry.sourceProvider || '').trim();
  const licence = String(entry.licence || entry.licenceName || '').trim();
  const verified = String(entry.verificationStatus || '').toLowerCase() === 'verified';
  const missing = [];
  if (!source) missing.push('source');
  if (!creator) missing.push('creator');
  if (!licence) missing.push('licence');
  if (!verified) missing.push('verificationStatus=verified');
  return {
    valid: missing.length === 0,
    reason: missing.length === 0 ? 'OK' : `Missing required clip manifest fields: ${missing.join(', ')}`,
  };
}

export async function discoverFreeGeminiModelChain({
  apiKey = String(process.env.GEMINI_API_KEY || '').trim(),
  fetchImpl = globalThis.fetch,
}) {
  if (!apiKey) return [];
  try {
    const res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`
    );
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const raw = Array.isArray(data?.models) ? data.models : [];
    const usable = raw
      .filter(
        (m) =>
          Array.isArray(m?.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent')
      )
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((name) => name && !/(tts|image|audio|embed|live|robotics|computer|vision-only|aqa)/i.test(name));

    const flash = usable.filter((n) => /gemini/i.test(n) && /flash/i.test(n) && !/lite/i.test(n));
    const flashLite = usable.filter((n) => /gemini/i.test(n) && /flash-lite|lite/i.test(n));
    const gemma = usable.filter((n) => /^gemma/i.test(n));
    return [...new Set([...flash, ...flashLite, ...gemma])];
  } catch {
    return [];
  }
}

export function validateCaptionLayoutBounds(captions = [], { maxCharsPerLine = 38, maxLines = 2, positionYRatio = 0.74, safeBottomRatio = 0.82 } = {}) {
  const issues = [];
  if (!Array.isArray(captions) || captions.length === 0) {
    return { valid: false, issues: ['No captions provided.'] };
  }
  if (positionYRatio > safeBottomRatio || positionYRatio < 0.14) {
    issues.push(`Caption Y ratio ${positionYRatio} outside safe Shorts zone [0.14, ${safeBottomRatio}].`);
  }
  for (let i = 0; i < captions.length; i++) {
    const text = String(captions[i] || '').trim();
    if (!text) continue;
    const lines = text.split(/\r?\n/);
    if (lines.length > maxLines) {
      issues.push(`Caption #${i + 1} exceeds ${maxLines} lines and risks overflow.`);
    }
    for (const line of lines) {
      if (line.length > maxCharsPerLine) {
        issues.push(`Caption #${i + 1} line length ${line.length} exceeds ${maxCharsPerLine} chars (cut-off risk).`);
      }
    }
  }
  return { valid: issues.length === 0, issues };
}

export function validateRenderProbeMetrics({
  width,
  height,
  durationSec,
  hasAudioStream,
  audioMeanDb,
  maxBlackDurationSec = 0,
  captions = [],
  captionPositionYRatio = 0.74,
}) {
  const blockers = [];
  if (Number(width) !== 1080 || Number(height) !== 1920) {
    blockers.push(`Expected 1080x1920 vertical Short, got ${width}x${height}.`);
  }
  if (!Number.isFinite(Number(durationSec)) || Number(durationSec) < 10 || Number(durationSec) > 59) {
    blockers.push(`Duration ${durationSec}s outside valid Shorts range (10s-59s).`);
  }
  if (!hasAudioStream) {
    blockers.push('Rendered MP4 is missing an audio stream.');
  }
  if (!Number.isFinite(Number(audioMeanDb)) || Number(audioMeanDb) <= -42) {
    blockers.push(`Audio track is silent or too quiet (${audioMeanDb} dB <= -42 dB).`);
  }
  if (Number(maxBlackDurationSec) >= 0.5) {
    blockers.push(`Black frame segment detected (${maxBlackDurationSec}s >= 0.5s).`);
  }
  const capCheck = validateCaptionLayoutBounds(captions, { positionYRatio: captionPositionYRatio });
  if (!capCheck.valid) {
    blockers.push(...capCheck.issues);
  }
  return { passed: blockers.length === 0, blockers };
}

export function updateDirectorDnaWithDiversityCap({
  directorDna = {},
  uploadLog = [],
  formats = ROTATING_VIDEO_FORMATS,
  maxFormatWeight = 0.35,
  minFormatWeight = 0.08,
}) {
  const stats = {};
  for (const f of formats) {
    stats[f.id] = { count: 0, totalScore: 0 };
  }
  for (const u of Array.isArray(uploadLog) ? uploadLog : []) {
    const fid = String(u?.formatId || '').trim();
    if (!fid || !stats[fid]) continue;
    const views = Number(u?.views || 0);
    const quality = Number(u?.qualityScore || u?.safetyScore || 80);
    stats[fid].count += 1;
    stats[fid].totalScore += views > 0 ? Math.log10(views + 10) * 25 + quality * 0.5 : quality;
  }

  const rawWeights = {};
  let sum = 0;
  for (const f of formats) {
    const s = stats[f.id];
    const avg = s.count > 0 ? s.totalScore / s.count : 80;
    rawWeights[f.id] = Math.max(10, avg);
    sum += rawWeights[f.id];
  }

  // Normalize and clamp iteratively so no single format exceeds maxFormatWeight
  const clamped = {};
  for (const f of formats) {
    clamped[f.id] = sum > 0 ? rawWeights[f.id] / sum : 1 / formats.length;
  }
  for (let iter = 0; iter < 6; iter++) {
    let excess = 0;
    let uncappedIds = [];
    for (const f of formats) {
      if (clamped[f.id] > maxFormatWeight) {
        excess += clamped[f.id] - maxFormatWeight;
        clamped[f.id] = maxFormatWeight;
      } else if (clamped[f.id] < minFormatWeight) {
        excess -= minFormatWeight - clamped[f.id];
        clamped[f.id] = minFormatWeight;
      } else {
        uncappedIds.push(f.id);
      }
    }
    if (Math.abs(excess) < 1e-6 || uncappedIds.length === 0) break;
    const delta = excess / uncappedIds.length;
    for (const id of uncappedIds) {
      clamped[id] = Math.max(minFormatWeight, Math.min(maxFormatWeight, clamped[id] + delta));
    }
  }

  // Final strict normalization while preserving ceiling
  const total = Object.values(clamped).reduce((a, b) => a + b, 0) || 1;
  const finalWeights = {};
  for (const f of formats) {
    finalWeights[f.id] = Number(Math.min(maxFormatWeight, clamped[f.id] / total).toFixed(4));
  }

  return {
    ...directorDna,
    formatWeights: finalWeights,
    diversityCap: {
      maxFormatWeight,
      minFormatWeight,
      enforcedAt: new Date().toISOString(),
    },
  };
}

