/**
 * ZENKURO Cutline v15 Core Engine (Zero-Dependency ES Module)
 * Shared by Stage A (generate-and-upload.mjs), Stage B (publish-approved.mjs),
 * OAuth diagnostics (check-oauth.mjs), State Migrator (migrate-analytics-state.mjs),
 * and the 18-scenario automated test suite (v14.test.mjs).
 */
import crypto from 'node:crypto';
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
  if (!allowedPrivacy.has(String(cfg.youtubePrivacy || 'queue_only'))) {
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
      : words >= 24 && words <= 95;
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
  targetVisibility = 'unlisted',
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
  if (!['unlisted', 'public'].includes(String(targetVisibility || ''))) {
    blockers.push(`Invalid targetVisibility "${targetVisibility}" (allowed: unlisted, public).`);
  }
  if (technicalQualityPassed !== true) {
    blockers.push('Technical quality audit did not pass (QUALITY_BLOCKED).');
  }
  if (!rightsResult?.passed) {
    blockers.push(`Asset rights verification failed: ${(rightsResult?.blockers || ['RIGHTS_BLOCKED']).join('; ')}`);
  }
  if (renderMode === 'original_motion_graphics_preview' && targetVisibility === 'public') {
    blockers.push('Original motion-graphics previews without verified clips/ footage are restricted from Public publishing; upload Unlisted or add verified creator footage in clips/.');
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
