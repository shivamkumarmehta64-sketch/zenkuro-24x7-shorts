/**
 * ZENKURO Cutline v15 Core Engine (Zero-Dependency ES Module)
 * Shared by Stage A (generate-and-upload.mjs), Stage B (publish-approved.mjs),
 * OAuth diagnostics (check-oauth.mjs), State Migrator (migrate-analytics-state.mjs),
 * and the 30-scenario automated test suite (v14.test.mjs).
 */
import { spawnSync } from 'node:child_process';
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
  NO_ELIGIBLE_TREND: 'NO_ELIGIBLE_TREND',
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

export const VALID_HUMAN_REVIEW_STATUSES = new Set([
  'approved',
  'pending_human_review',
  'rejected',
]);

export const UNVERIFIED_SOURCE_PATTERNS = Object.freeze([
  /savefromins|savefrom\.net|ssyoutube|y2mate|snaptube|yt-?dlp|9xbuddy|keepvid/i,
  /^user[-_\s]?provided$/i,
  /^uploader$/i,
  /uploader\s+rights/i,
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
 * Sanitizes OAuth diagnostic strings so client secrets, refresh tokens, or bearer tokens are NEVER logged.
 */
export function sanitizeOAuthDiagnosticText(rawText, secretValues = []) {
  let clean = String(rawText || '').replace(/[\r\n\t]+/g, ' ').trim();
  if (!clean) return '';
  for (const val of Array.isArray(secretValues) ? secretValues : []) {
    const s = String(val || '').trim();
    if (s.length >= 4) {
      clean = clean.split(s).join('[REDACTED]');
    }
  }
  clean = clean
    .replace(/(ya29\.[a-zA-Z0-9._-]+|1\/\/[a-zA-Z0-9._-]+)/g, '[REDACTED_TOKEN]')
    .replace(/(Bearer\s+)[a-zA-Z0-9._-]+/gi, '$1[REDACTED]');
  return clean.slice(0, 260);
}

export function classifyOAuthTokenError({ httpStatus = 0, googleError = '', googleErrorDescription = '' }) {
  const errCode = String(googleError || '').trim().toLowerCase();
  const desc = String(googleErrorDescription || '').trim().toLowerCase();
  if (errCode === 'invalid_grant' || desc.includes('expired or revoked')) {
    return {
      probableCause: 'REFRESH_TOKEN_EXPIRED_OR_REVOKED',
      remediation:
        'Refresh token is expired, revoked, or expired after 7 days in OAuth Testing mode. Verify Consent Screen is In Production and mint a new YT_REFRESH_TOKEN privately in GitHub Secrets.',
    };
  }
  if (errCode === 'invalid_client' || desc.includes('client was not found') || desc.includes('unauthorized')) {
    return {
      probableCause: 'OAUTH_CLIENT_ID_OR_SECRET_MISMATCH',
      remediation:
        'YT_CLIENT_ID and YT_CLIENT_SECRET do not match an active Google Cloud OAuth Web/Desktop client or belong to a different project than YT_REFRESH_TOKEN.',
    };
  }
  if (errCode === 'unauthorized_client') {
    return {
      probableCause: 'OAUTH_CLIENT_NOT_AUTHORIZED',
      remediation:
        'OAuth client is not authorized for refresh_token exchange or YT_REFRESH_TOKEN was generated under a different OAuth client.',
    };
  }
  if (errCode === 'invalid_scope' || errCode === 'access_denied') {
    return {
      probableCause: 'OAUTH_SCOPE_OR_CONSENT_DENIED',
      remediation:
        'Re-authorize YT_REFRESH_TOKEN with youtube.upload, youtube.readonly, and yt-analytics.readonly scopes.',
    };
  }
  if (Number(httpStatus) === 400) {
    return {
      probableCause: 'OAUTH_BAD_REQUEST_UNCLASSIFIED',
      remediation:
        'Verify YT_CLIENT_ID, YT_CLIENT_SECRET, and YT_REFRESH_TOKEN contain no stray whitespace/quotes and match the same Google Cloud OAuth client.',
    };
  }
  return {
    probableCause: `OAUTH_HTTP_${Number(httpStatus) || 'ERROR'}`,
    remediation: 'Inspect sanitized Google OAuth error details and retry health check.',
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
  const clientIdVal = String(env?.YT_CLIENT_ID || '').trim();
  const clientSecretVal = String(env?.YT_CLIENT_SECRET || '').trim();
  const clientIdFormatLooksValid = clientIdVal
    ? /\.apps\.googleusercontent\.com$/i.test(clientIdVal)
    : false;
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
      expectedChannelId: expectedChannelIdValid ? expectedId : '',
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
    clientCredentialsShape: {
      clientIdPresent: clientIdVal.length > 0,
      clientSecretPresent: clientSecretVal.length > 0,
      clientIdFormatLooksValid,
    },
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
      httpStatus: 0,
      googleError: '',
      googleErrorDescription: '',
      probableCause: 'MISSING_CREDENTIALS',
      reason: creds?.reason || 'INVALID_CREDENTIALS',
    };
  }
  const secretPool = [creds.clientId, creds.clientSecret, creds.refreshToken];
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
      const googleError = sanitizeOAuthDiagnosticText(json?.error || '', secretPool);
      const googleErrorDescription = sanitizeOAuthDiagnosticText(
        json?.error_description || json?.error?.message || '',
        secretPool
      );
      const triage = classifyOAuthTokenError({
        httpStatus: res.status,
        googleError,
        googleErrorDescription,
      });
      const detailParts = [
        `HTTP ${res.status}`,
        googleError ? `error=${googleError}` : '',
        googleErrorDescription ? `desc="${googleErrorDescription}"` : '',
        `cause=${triage.probableCause}`,
      ].filter(Boolean);
      return {
        ok: false,
        outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
        accessToken: null,
        grantedScopes: [],
        httpStatus: Number(res.status) || 0,
        googleError,
        googleErrorDescription,
        probableCause: triage.probableCause,
        remediation: triage.remediation,
        reason: `OAUTH_TOKEN_EXCHANGE_FAILED: ${detailParts.join(' | ')}`,
      };
    }
    const grantedScopes = typeof json.scope === 'string' ? json.scope.split(/\s+/).filter(Boolean) : [];
    return {
      ok: true,
      outcomeCode: 'OK',
      accessToken: String(json.access_token),
      grantedScopes,
      httpStatus: Number(res.status) || 200,
      googleError: '',
      googleErrorDescription: '',
      probableCause: 'OK',
      reason: 'OK',
    };
  } catch (err) {
    return {
      ok: false,
      outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
      accessToken: null,
      grantedScopes: [],
      httpStatus: 0,
      googleError: '',
      googleErrorDescription: '',
      probableCause: 'OAUTH_NETWORK_ERROR',
      reason: `OAUTH_NETWORK_ERROR: ${sanitizeOAuthDiagnosticText(err?.message || 'unknown', secretPool)}`,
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
  const originalUrl = String(entry?.originalUrl || entry?.sourceUrl || entry?.source || '').trim();
  const ownershipCategory = String(entry?.ownershipCategory || entry?.rightsCategory || '').trim();
  const sourceProvider = String(
    entry?.sourceProvider || entry?.creator || (originalUrl.startsWith('local://') ? 'local_creator' : 'external')
  ).trim();
  const licenceName = String(entry?.licenceName || entry?.licence || '').trim();
  const humanReviewStatus = String(entry?.humanReviewStatus || '').trim().toLowerCase();
  return {
    assetId: String(entry?.assetId || `asset-${index + 1}-${crypto.createHash('sha256').update(filename || String(index)).digest('hex').slice(0, 8)}`),
    filename,
    originalUrl,
    sourceUrl: originalUrl,
    sourceProvider,
    assetType: String(entry?.assetType || '').trim(),
    ownershipCategory:
      ownershipCategory === 'ai_generated_documented'
        ? 'generated_with_documented_rights'
        : ownershipCategory,
    rightsCategory:
      ownershipCategory === 'ai_generated_documented'
        ? 'generated_with_documented_rights'
        : ownershipCategory,
    licenceName,
    licenceUrl: String(entry?.licenceUrl || '').trim(),
    attributionRequired: entry?.attributionRequired,
    attributionText: String(entry?.attributionText || '').trim(),
    verificationDate: String(entry?.verificationDate || new Date().toISOString().slice(0, 10)).trim(),
    verificationStatus: String(entry?.verificationStatus || '').trim(),
    humanReviewStatus,
    originalDesignConfirmed: entry?.originalDesignConfirmed === true,
    uncertainIpStatus: entry?.uncertainIpStatus === true,
    reviewNotes: String(entry?.reviewNotes || '').trim(),
  };
}

export function detectUnverifiedOriginSignals(entry = {}) {
  const fieldsToInspect = [
    entry.filename,
    entry.originalUrl,
    entry.sourceProvider,
    entry.licenceName,
    entry.licenceUrl,
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  const hits = [];
  for (const field of fieldsToInspect) {
    for (const rx of UNVERIFIED_SOURCE_PATTERNS) {
      if (rx.test(field)) {
        hits.push(field.slice(0, 80));
        break;
      }
    }
  }
  return [...new Set(hits)];
}

export function validateAssetRightsManifest(manifest) {
  const blockers = [];
  const humanReviewQueue = [];
  if (!manifest || typeof manifest !== 'object' || !Array.isArray(manifest.assets) || manifest.assets.length === 0) {
    return {
      passed: false,
      outcomeCode: PIPELINE_OUTCOMES.RIGHTS_BLOCKED,
      blockers: ['Asset Rights Manifest is empty or missing.'],
      humanReviewQueue: [],
      requiredAttributions: [],
    };
  }

  const requiredAttributions = [];

  for (let i = 0; i < manifest.assets.length; i++) {
    const raw = manifest.assets[i];
    const a = normalizeAssetEntry(raw, i);
    const label = a.filename || `asset[${i}]`;
    const entryBlockers = [];

    if (!a.filename) entryBlockers.push(`${label}: missing required field "filename".`);
    if (!a.originalUrl) entryBlockers.push(`${label}: missing required field "originalUrl" / "sourceUrl".`);
    if (!a.sourceProvider) entryBlockers.push(`${label}: missing required field "sourceProvider".`);
    if (!a.licenceName) entryBlockers.push(`${label}: missing required field "licenceName".`);
    if (!a.licenceUrl) entryBlockers.push(`${label}: missing required field "licenceUrl".`);
    if (!a.verificationDate || !/^\d{4}-\d{2}-\d{2}/.test(a.verificationDate)) {
      entryBlockers.push(`${label}: missing or invalid ISO "verificationDate".`);
    }

    if (!VALID_ASSET_TYPES.has(a.assetType)) {
      entryBlockers.push(`${label}: invalid assetType "${a.assetType}".`);
    }
    if (!VALID_RIGHTS_CATEGORIES.has(a.ownershipCategory)) {
      entryBlockers.push(`${label}: invalid ownershipCategory "${a.ownershipCategory}".`);
    }
    if (!VALID_VERIFICATION_STATUSES.has(a.verificationStatus)) {
      entryBlockers.push(`${label}: invalid verificationStatus "${a.verificationStatus}".`);
    }
    if (a.ownershipCategory === 'unverified') {
      entryBlockers.push(`${label}: asset is marked "unverified" and cannot proceed to publishing.`);
    }
    if (a.verificationStatus !== 'verified') {
      entryBlockers.push(`${label}: verificationStatus is "${a.verificationStatus}" (must be "verified").`);
    }
    if (a.humanReviewStatus && !VALID_HUMAN_REVIEW_STATUSES.has(a.humanReviewStatus)) {
      entryBlockers.push(`${label}: invalid humanReviewStatus "${a.humanReviewStatus}".`);
    }
    if (a.humanReviewStatus === 'pending_human_review' || a.humanReviewStatus === 'rejected') {
      entryBlockers.push(`${label}: flagged as "${a.humanReviewStatus}" and blocked until human IP approval.`);
    }
    if (a.uncertainIpStatus) {
      entryBlockers.push(`${label}: uncertain IP/likeness status requires human review (RIGHTS_BLOCKED).`);
    }

    // Reject unverified third-party downloader signatures & vague uploader claims
    const unverifiedOriginHits = detectUnverifiedOriginSignals(a);
    if (unverifiedOriginHits.length > 0) {
      entryBlockers.push(
        `${label}: unverified third-party downloader or generic provenance claim (${unverifiedOriginHits.join(', ')}) — quarantined pending human review.`
      );
    }

    // AI-generated visual artwork is NOT automatically licensed or non-infringing
    const isAiImageAsset =
      a.assetType === 'image' &&
      (a.ownershipCategory === 'generated_with_documented_rights' ||
        /(ai|flux|pollinations|huggingface|hf|imagen|sdxl|midjourney)/i.test(a.sourceProvider));
    if (isAiImageAsset && !a.originalDesignConfirmed && a.humanReviewStatus !== 'approved') {
      entryBlockers.push(
        `${label}: AI-generated image is not automatically licensed; requires originalDesignConfirmed=true or humanReviewStatus="approved" to clear character-likeness risk.`
      );
    }

    if (typeof a.attributionRequired !== 'boolean') {
      entryBlockers.push(`${label}: attributionRequired must be boolean.`);
    } else if (a.attributionRequired) {
      if (!a.attributionText) {
        entryBlockers.push(`${label}: attributionRequired is true but attributionText is empty.`);
      } else {
        requiredAttributions.push(a.attributionText);
      }
    }
    if (/anilist\.co/i.test(a.originalUrl) && a.assetType !== 'motion_graphics') {
      entryBlockers.push(`${label}: AniList promotional artwork is discovery metadata only and does not establish redistribution rights.`);
    }
    if (a.ownershipCategory === 'licensed' && !/^https?:\/\//i.test(a.licenceUrl)) {
      entryBlockers.push(`${label}: licensed assets require a concrete http(s) licenceUrl.`);
    }
    if (a.assetType === 'audio' && /unknown|tbd|none|unverified|placeholder/i.test(a.licenceName)) {
      entryBlockers.push(`${label}: audio track lacks specific licence evidence ("${a.licenceName}").`);
    }

    if (entryBlockers.length > 0) {
      blockers.push(...entryBlockers);
      if (
        a.humanReviewStatus === 'pending_human_review' ||
        a.uncertainIpStatus ||
        isAiImageAsset ||
        unverifiedOriginHits.length > 0
      ) {
        humanReviewQueue.push({
          assetId: a.assetId,
          filename: a.filename,
          assetType: a.assetType,
          humanReviewStatus: a.humanReviewStatus || 'pending_human_review',
          reasons: entryBlockers,
        });
      }
    }
  }

  return {
    passed: blockers.length === 0,
    outcomeCode: blockers.length === 0 ? PIPELINE_OUTCOMES.RENDERED : PIPELINE_OUTCOMES.RIGHTS_BLOCKED,
    blockers,
    humanReviewQueue,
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
 * SHA-256 duplicate prevention, third-party downloader rejection, and manifest verification status.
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
    const originHits = detectUnverifiedOriginSignals({ ...norm, filename });
    if (originHits.length > 0) {
      blockers.push(`Clip "${filename}" failed provenance audit (${originHits.join(', ')}) — requires human IP review.`);
    }
    if (norm.humanReviewStatus === 'pending_human_review' || norm.humanReviewStatus === 'rejected' || norm.uncertainIpStatus) {
      blockers.push(`Clip "${filename}" is awaiting or rejected in human IP review (${norm.humanReviewStatus || 'uncertain_ip'}).`);
    }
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
export const YOUTUBE_GENERAL_QUOTA_LIMIT = 10000;
export const YOUTUBE_SEARCH_DAILY_CALL_LIMIT = 100;
export const YOUTUBE_SEARCH_QUOTA_COST = 1;
export const YOUTUBE_INSERT_DAILY_CALL_LIMIT = 100;
export const YOUTUBE_INSERT_QUOTA_COST = 1;
export const YOUTUBE_UPLOAD_QUOTA_COST = 1;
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
  /\b(breaking\s*news|election|(?<!student\s+council\s+)(?<!council\s+)(?<!club\s+)(?<!class\s+)president|prime\s*minister|parliament|senate|geopolitics|war\s*update|ceasefire|inflation\s*report|stock\s*market\s*crash|headline\s*news|political\s*scandal)\b/i,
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

export function recordQuotaUsageInState(quotaState = {}, { endpoint = 'general', calls = 1, units = 1, nowMs = Date.now() } = {}) {
  const dayKey = new Date(nowMs).toISOString().slice(0, 10);
  const base = quotaState && quotaState.date === dayKey
    ? {
        date: dayKey,
        searchListCalls: Number(quotaState.searchListCalls) || 0,
        videosInsertCalls: Number(quotaState.videosInsertCalls) || 0,
        generalPoolUnits: Number(quotaState.generalPoolUnits) || 0,
      }
    : {
        date: dayKey,
        searchListCalls: 0,
        videosInsertCalls: 0,
        generalPoolUnits: 0,
      };
  const safeCalls = Math.max(0, Number(calls) || 0);
  const safeUnits = Math.max(0, Number(units) || 0);
  if (endpoint === 'search.list') {
    base.searchListCalls += safeCalls;
  } else if (endpoint === 'videos.insert') {
    base.videosInsertCalls += safeCalls;
  } else {
    base.generalPoolUnits += safeUnits;
  }
  return base;
}

export function calculateYouTubeDailyQuota({
  uploadLog = [],
  quotaState = null,
  plannedSearchCalls = 0,
  plannedGeneralUnits = 0,
  nowMs = Date.now(),
  dailyLimit = YOUTUBE_GENERAL_QUOTA_LIMIT,
  costPerUpload = YOUTUBE_INSERT_QUOTA_COST,
  maxUploadsPerDay = MAX_DAILY_YOUTUBE_UPLOADS,
}) {
  const dayAgo = nowMs - 24 * 60 * 60 * 1000;
  const dayKey = new Date(nowMs).toISOString().slice(0, 10);
  const successfulToday = (Array.isArray(uploadLog) ? uploadLog : []).filter((item) => {
    const ts = Date.parse(item?.uploadedAt || item?.createdAt || 0);
    if (!Number.isFinite(ts) || ts < dayAgo) return false;
    const postId = String(item?.platformPostId || item?.youtubeVideoId || '').trim();
    const outcome = String(item?.outcomeCode || '').toUpperCase();
    return Boolean(postId) || outcome === 'PUBLISHED' || outcome === 'UPLOADED_UNLISTED';
  });

  const activeState = quotaState && quotaState.date === dayKey ? quotaState : {};
  const uploadsToday = successfulToday.length;
  const insertCallsUsed = Math.max(uploadsToday, Number(activeState.videosInsertCalls) || 0);
  const searchCallsUsed = Math.max(0, Number(activeState.searchListCalls) || 0);
  // Each uploaded video typically uses ~102 general pool units (videos.list=1, thumbnails.set=50, commentThreads.insert=50, channels.list=1)
  const inferredGeneralUnits = uploadsToday * 102;
  const generalUnitsUsed = Math.max(inferredGeneralUnits, Number(activeState.generalPoolUnits) || 0);

  const searchRemainingCalls = Math.max(0, YOUTUBE_SEARCH_DAILY_CALL_LIMIT - searchCallsUsed);
  const insertRemainingCalls = Math.max(0, YOUTUBE_INSERT_DAILY_CALL_LIMIT - insertCallsUsed);
  const remainingUnits = Math.max(0, dailyLimit - generalUnitsUsed);

  const safeMax = Math.max(1, Math.min(MAX_DAILY_YOUTUBE_UPLOADS, Number(maxUploadsPerDay) || MAX_DAILY_YOUTUBE_UPLOADS));
  const searchAllowed = searchRemainingCalls >= Math.max(0, Number(plannedSearchCalls) || 0);
  const generalAllowed = remainingUnits >= Math.max(0, Number(plannedGeneralUnits) || 0);
  const insertAllowed = uploadsToday < safeMax && insertRemainingCalls >= Math.max(1, Number(costPerUpload) || 1);
  const allowed = insertAllowed && generalAllowed && searchAllowed;

  let reason = 'OK';
  if (uploadsToday >= safeMax) {
    reason = `DAILY_UPLOAD_CAP_REACHED (${uploadsToday}/${safeMax})`;
  } else if (insertRemainingCalls < 1) {
    reason = `YOUTUBE_VIDEOS_INSERT_LIMIT_REACHED (${insertCallsUsed}/${YOUTUBE_INSERT_DAILY_CALL_LIMIT})`;
  } else if (!searchAllowed) {
    reason = `YOUTUBE_SEARCH_LIMIT_LOW (${searchRemainingCalls} < ${plannedSearchCalls})`;
  } else if (!generalAllowed) {
    reason = `YOUTUBE_GENERAL_POOL_LOW (${remainingUnits} < ${plannedGeneralUnits})`;
  }

  return {
    allowed,
    uploadsToday,
    maxUploadsPerDay: safeMax,
    estimatedUsedUnits: generalUnitsUsed,
    quotaUnitsUsed: generalUnitsUsed,
    quotaLimit: dailyLimit,
    remainingUnits,
    dailyLimit,
    buckets: {
      searchList: {
        limitCalls: YOUTUBE_SEARCH_DAILY_CALL_LIMIT,
        usedCalls: searchCallsUsed,
        remainingCalls: searchRemainingCalls,
        unitCostPerCall: YOUTUBE_SEARCH_QUOTA_COST,
      },
      videosInsert: {
        limitCalls: YOUTUBE_INSERT_DAILY_CALL_LIMIT,
        usedCalls: insertCallsUsed,
        remainingCalls: insertRemainingCalls,
        unitCostPerCall: YOUTUBE_INSERT_QUOTA_COST,
      },
      generalPool: {
        limitUnits: dailyLimit,
        usedUnits: generalUnitsUsed,
        remainingUnits,
      },
    },
    reason,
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
  const reviewStatus = String(entry.humanReviewStatus || '').toLowerCase();
  const originHits = detectUnverifiedOriginSignals({
    filename: entry.filename,
    originalUrl: source,
    sourceProvider: creator,
    licenceName: licence,
    licenceUrl: entry.licenceUrl,
  });
  const missing = [];
  if (!source) missing.push('source');
  if (!creator) missing.push('creator');
  if (!licence) missing.push('licence');
  if (!verified) missing.push('verificationStatus=verified');
  if (originHits.length > 0) missing.push(`unverified_origin(${originHits.join(',')})`);
  if (reviewStatus === 'pending_human_review' || reviewStatus === 'rejected') {
    missing.push(`humanReviewStatus=${reviewStatus}`);
  }
  return {
    valid: missing.length === 0,
    reason: missing.length === 0 ? 'OK' : `Clip manifest blocked: ${missing.join(', ')}`,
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
  maxShortsDurationSec = 180,
  preferredMinDurationSec = 15,
  preferredMaxDurationSec = 45,
}) {
  const blockers = [];
  const warnings = [];
  const w = Number(width);
  const h = Number(height);
  const dur = Number(durationSec);
  const aspectRatio = Number.isFinite(w) && Number.isFinite(h) && h > 0 ? Number((w / h).toFixed(4)) : null;

  let aspectRatioStatus = 'unverified';
  if (aspectRatio !== null) {
    if (aspectRatio <= 0.85) aspectRatioStatus = 'verified_vertical';
    else if (aspectRatio <= 1.05) aspectRatioStatus = 'verified_square';
    else aspectRatioStatus = 'non_short';
  }

  if (w !== 1080 || h !== 1920) {
    blockers.push(`Expected 1080x1920 vertical Short (9:16), got ${width}x${height}.`);
  }
  if (!Number.isFinite(dur) || dur < 10 || dur > maxShortsDurationSec) {
    blockers.push(`Duration ${durationSec}s outside valid Shorts range (10s-${maxShortsDurationSec}s).`);
  } else if (dur < preferredMinDurationSec || dur > preferredMaxDurationSec) {
    warnings.push(`Duration ${dur.toFixed(1)}s is eligible for Shorts (<=${maxShortsDurationSec}s) but outside ZENKURO target (${preferredMinDurationSec}s-${preferredMaxDurationSec}s).`);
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

  const shortClassification =
    Number.isFinite(dur) && dur <= maxShortsDurationSec && (aspectRatioStatus === 'verified_vertical' || aspectRatioStatus === 'verified_square')
      ? 'confirmed_short'
      : 'long_form_or_ineligible';

  return {
    passed: blockers.length === 0,
    blockers,
    warnings,
    ffprobeVerification: {
      verifiedBy: 'ffprobe',
      width: Number.isFinite(w) ? w : null,
      height: Number.isFinite(h) ? h : null,
      durationSec: Number.isFinite(dur) ? Number(dur.toFixed(2)) : null,
      aspectRatio,
      aspectRatioStatus,
      shortClassification,
      hasAudioStream: Boolean(hasAudioStream),
      audioMeanDb: Number.isFinite(Number(audioMeanDb)) ? Number(audioMeanDb) : null,
      maxBlackDurationSec: Number(maxBlackDurationSec) || 0,
    },
  };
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

// ===========================================================================
// ZENKURO AUTOPILOT V2 (PHASE 2) — LIVE TREND RESEARCH & VELOCITY ENGINE
// ===========================================================================

export const CORE_ANIME_FRANCHISES = Object.freeze([
  'Black Clover',
  'Solo Leveling',
  'Jujutsu Kaisen',
  'One Piece',
  'Bleach',
]);

export const DEFAULT_SOFT_FRANCHISE_MIX = Object.freeze({
  coreBlackClover: 0.45,
  highVelocityShonen: 0.35,
  seasonalBreakout: 0.20,
});

export function parseIsoDurationSeconds(isoDuration = '') {
  const raw = String(isoDuration || '').trim().toUpperCase();
  if (!raw) return null;
  const m = raw.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  const hrs = Number(m[1] || 0);
  const mins = Number(m[2] || 0);
  const secs = Number(m[3] || 0);
  if (!m[1] && !m[2] && !m[3]) return null;
  return hrs * 3600 + mins * 60 + secs;
}

/**
 * Classifies public YouTube video candidates using the 180s vertical/square rule
 * while strictly respecting that public videos.list does NOT return owner-only fileDetails!
 */
export function classifyPublicYouTubeShortCandidate({
  videoId = '',
  durationSeconds = null,
  dimensions = null,
  verifiedShortsRoute = null,
} = {}) {
  const dur = Number.isFinite(Number(durationSeconds)) ? Number(durationSeconds) : null;
  const width = Number.isFinite(Number(dimensions?.width)) ? Number(dimensions.width) : null;
  const height = Number.isFinite(Number(dimensions?.height)) ? Number(dimensions.height) : null;

  let aspectRatioStatus = 'unverified';
  let classificationConfidence = 'low';

  if (width && height && width > 0 && height > 0) {
    const ratio = width / height;
    if (ratio <= 0.85) {
      aspectRatioStatus = 'verified_vertical';
    } else if (ratio <= 1.05) {
      aspectRatioStatus = 'verified_square';
    } else {
      aspectRatioStatus = 'non_short';
    }
    classificationConfidence = 'high';
  } else if (verifiedShortsRoute === true) {
    aspectRatioStatus = 'unverified_dimensions_youtube_shorts_route';
    classificationConfidence = 'medium';
  } else if (verifiedShortsRoute === false) {
    aspectRatioStatus = 'non_short';
    classificationConfidence = 'medium';
  }

  let shortClassification = 'unknown';
  if (dur === null) {
    shortClassification = 'unknown';
  } else if (dur > 180 || aspectRatioStatus === 'non_short') {
    shortClassification = 'long_form_or_ineligible';
  } else if (
    aspectRatioStatus === 'verified_vertical' ||
    aspectRatioStatus === 'verified_square' ||
    aspectRatioStatus === 'unverified_dimensions_youtube_shorts_route'
  ) {
    shortClassification = 'confirmed_short';
  } else {
    shortClassification = 'unverified_short_candidate';
  }

  return {
    videoId: String(videoId || ''),
    durationSeconds: dur,
    dimensions: { width, height },
    aspectRatioStatus,
    classificationConfidence,
    shortClassification,
  };
}

export async function verifyYouTubeShortEndpoint({ videoId, fetchImpl = fetch } = {}) {
  const cleanId = String(videoId || '').trim();
  if (!/^[a-zA-Z0-9_-]{11}$/.test(cleanId)) return null;
  try {
    const res = await fetchImpl(`https://www.youtube.com/shorts/${cleanId}`, {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
    });
    if (res.status === 200) return true;
    const loc = String(res.headers?.get?.('location') || '');
    if (res.status >= 300 && res.status < 400 && /\/watch\?v=/i.test(loc)) return false;
    return null;
  } catch {
    return null;
  }
}

export function buildTrendDiscoveryQueries({
  watchlist = CORE_ANIME_FRANCHISES,
  softMix = DEFAULT_SOFT_FRANCHISE_MIX,
  channelPerformance = {},
  maxQueries = 8,
} = {}) {
  const cleanWatchlist = Array.isArray(watchlist) && watchlist.length > 0
    ? watchlist.map((s) => String(s || '').trim()).filter(Boolean)
    : [...CORE_ANIME_FRANCHISES];

  const blackCloverShare = Number(softMix?.coreBlackClover ?? 0.45);
  const shonenShare = Number(softMix?.highVelocityShonen ?? 0.35);
  const breakoutShare = Number(softMix?.seasonalBreakout ?? 0.20);
  const totalShare = Math.max(0.01, blackCloverShare + shonenShare + breakoutShare);
  const safeMax = Math.max(3, Math.min(12, Number(maxQueries) || 8));

  const shonenThemes = [
    'anime transformation awakening shorts',
    'anime power awakening fight analysis',
    'shonen rivalry coldest moment',
  ];
  const breakoutQueries = [
    'new anime episode breakdown shorts',
    'trending seasonal anime character discussion',
    'anime upcoming episode hype moments',
  ];

  const queryPool = [];
  // Bucket A: Core focus (Black Clover weighted + other core franchises)
  const coreBoost = Number(channelPerformance?.franchiseWeights?.['black clover']) || 1;
  const bcWeight = (blackCloverShare / totalShare) * coreBoost;
  if (bcWeight >= 0.2) {
    queryPool.push({ query: 'Black Clover anime awakening shorts', category: 'core_black_clover', windowHours: 72 });
    queryPool.push({ query: 'Black Clover Yami Asta battle shorts', category: 'core_black_clover', windowHours: 168 });
  }
  for (const franchise of cleanWatchlist.filter((w) => !/black clover/i.test(w)).slice(0, 4)) {
    queryPool.push({ query: `${franchise} anime shorts`, category: 'core_franchise', windowHours: 72 });
  }

  // Bucket B: High-velocity shonen themes (open beyond fixed list)
  const shonenLimit = Math.max(1, Math.round((shonenShare / totalShare) * safeMax));
  for (const t of shonenThemes.slice(0, shonenLimit)) {
    queryPool.push({ query: t, category: 'high_velocity_shonen', windowHours: 72 });
  }

  // Bucket C: Breakout & seasonal discovery (discovers new franchises automatically)
  const breakoutLimit = Math.max(1, Math.round((breakoutShare / totalShare) * safeMax));
  for (const b of breakoutQueries.slice(0, breakoutLimit)) {
    queryPool.push({ query: b, category: 'seasonal_breakout', windowHours: 24 });
  }

  const seen = new Set();
  const finalQueries = [];
  for (const item of queryPool) {
    const key = item.query.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      finalQueries.push(item);
    }
    if (finalQueries.length >= safeMax) break;
  }
  return finalQueries;
}

export function deduplicateTrendCandidates(candidates = [], seenVideoIds = []) {
  const seenSet = new Set(
    (Array.isArray(seenVideoIds) ? seenVideoIds : [...(seenVideoIds || [])]).map((id) => String(id || '').trim())
  );
  const out = [];
  for (const c of Array.isArray(candidates) ? candidates : []) {
    const vid = String(c?.videoId || '').trim();
    if (!vid || seenSet.has(vid)) continue;
    seenSet.add(vid);
    out.push(c);
  }
  return out;
}

export async function collectYouTubeTrendCandidates({
  apiKey = String(process.env.YOUTUBE_API_KEY || '').trim(),
  accessToken = '',
  quotaState = null,
  watchlist = CORE_ANIME_FRANCHISES,
  softMix = DEFAULT_SOFT_FRANCHISE_MIX,
  channelPerformance = {},
  windowsHours = [24, 72, 168],
  maxQueries = 8,
  resultsPerQuery = 8,
  verifyShortRoute = false,
  seenVideoIds = [],
  fetchImpl = fetch,
  nowMs = Date.now(),
} = {}) {
  let currentQuota = quotaState ? { ...quotaState } : recordQuotaUsageInState({}, { calls: 0, units: 0, nowMs });
  const quotaStatus = calculateYouTubeDailyQuota({ quotaState: currentQuota, plannedSearchCalls: 1, plannedGeneralUnits: 1, nowMs });

  if (!apiKey && !accessToken) {
    return {
      ok: false,
      reason: 'MISSING_YOUTUBE_RESEARCH_CREDENTIALS',
      candidates: [],
      quotaState: currentQuota,
      searchCallsMade: 0,
      videoBatchCallsMade: 0,
    };
  }
  if (quotaStatus.buckets.searchList.remainingCalls < 1) {
    return {
      ok: false,
      reason: 'YOUTUBE_SEARCH_DAILY_LIMIT_REACHED',
      candidates: [],
      quotaState: currentQuota,
      searchCallsMade: 0,
      videoBatchCallsMade: 0,
    };
  }

  const allowedSearchBudget = Math.min(maxQueries, quotaStatus.buckets.searchList.remainingCalls, 12);
  const queries = buildTrendDiscoveryQueries({
    watchlist,
    softMix,
    channelPerformance,
    maxQueries: allowedSearchBudget,
  });

  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
  const seenIds = new Set(Array.isArray(seenVideoIds) ? seenVideoIds.map((x) => String(x || '').trim()) : []);
  const collectedIds = [];
  const idCategoryMap = new Map();
  let searchCallsMade = 0;

  for (let i = 0; i < queries.length; i++) {
    const q = queries[i];
    const windowHrs = Number(windowsHours[i % windowsHours.length]) || q.windowHours || 72;
    const publishedAfter = new Date(nowMs - windowHrs * 3600 * 1000).toISOString();

    const sUrl = new URL('https://www.googleapis.com/youtube/v3/search');
    sUrl.searchParams.set('part', 'snippet');
    sUrl.searchParams.set('type', 'video');
    sUrl.searchParams.set('videoDuration', 'short');
    sUrl.searchParams.set('order', i % 2 === 0 ? 'relevance' : 'viewCount');
    sUrl.searchParams.set('publishedAfter', publishedAfter);
    sUrl.searchParams.set('maxResults', String(Math.max(5, Math.min(15, Number(resultsPerQuery) || 8))));
    sUrl.searchParams.set('q', q.query);
    if (apiKey) sUrl.searchParams.set('key', apiKey);

    try {
      const sRes = await fetchImpl(sUrl.toString(), { headers, signal: AbortSignal.timeout(12000) });
      searchCallsMade += 1;
      currentQuota = recordQuotaUsageInState(currentQuota, { endpoint: 'search.list', calls: 1, nowMs });
      if (!sRes.ok) continue;
      const sJson = await sRes.json().catch(() => ({}));
      for (const item of Array.isArray(sJson?.items) ? sJson.items : []) {
        const vid = String(item?.id?.videoId || '').trim();
        if (!/^[a-zA-Z0-9_-]{11}$/.test(vid) || seenIds.has(vid)) continue;
        seenIds.add(vid);
        collectedIds.push(vid);
        idCategoryMap.set(vid, { category: q.category, query: q.query, windowHours: windowHrs });
        if (collectedIds.length >= 50) break;
      }
      if (collectedIds.length >= 50) break;
    } catch {
      // Skip failing search call safely
    }
  }

  const candidates = [];
  let videoBatchCallsMade = 0;
  const collectedAt = new Date(nowMs).toISOString();

  for (let offset = 0; offset < collectedIds.length; offset += 50) {
    const batch = collectedIds.slice(offset, offset + 50);
    const vUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    vUrl.searchParams.set('part', 'snippet,contentDetails,statistics');
    vUrl.searchParams.set('id', batch.join(','));
    if (apiKey) vUrl.searchParams.set('key', apiKey);

    try {
      const vRes = await fetchImpl(vUrl.toString(), { headers, signal: AbortSignal.timeout(12000) });
      videoBatchCallsMade += 1;
      currentQuota = recordQuotaUsageInState(currentQuota, { endpoint: 'general', units: 1, nowMs });
      if (!vRes.ok) continue;
      const vJson = await vRes.json().catch(() => ({}));
      for (const item of Array.isArray(vJson?.items) ? vJson.items : []) {
        const vid = String(item?.id || '').trim();
        if (!vid) continue;
        const snippet = item?.snippet || {};
        const stats = item?.statistics || {};
        const contentDetails = item?.contentDetails || {};
        const durationSeconds = parseIsoDurationSeconds(contentDetails.duration);
        const publishedAt = String(snippet.publishedAt || '');
        const pubMs = Date.parse(publishedAt);
        const ageHours = Number.isFinite(pubMs) ? Math.max(0.25, (nowMs - pubMs) / 3600000) : null;

        // Public API never invents missing metrics: disabled likes/comments stay null
        const views = Number.isFinite(Number(stats.viewCount)) ? Number(stats.viewCount) : null;
        const likes = Number.isFinite(Number(stats.likeCount)) ? Number(stats.likeCount) : null;
        const comments = Number.isFinite(Number(stats.commentCount)) ? Number(stats.commentCount) : null;

        let verifiedShortsRoute = null;
        if (verifyShortRoute && durationSeconds !== null && durationSeconds <= 180) {
          verifiedShortsRoute = await verifyYouTubeShortEndpoint({ videoId: vid, fetchImpl });
        }
        const classification = classifyPublicYouTubeShortCandidate({
          videoId: vid,
          durationSeconds,
          dimensions: null,
          verifiedShortsRoute,
        });
        const meta = idCategoryMap.get(vid) || {};

        candidates.push({
          videoId: vid,
          sourceUrl: `https://www.youtube.com/watch?v=${vid}`,
          title: String(snippet.title || '').slice(0, 160),
          descriptionSnippet: String(snippet.description || '').slice(0, 240),
          channelId: String(snippet.channelId || ''),
          channelTitle: String(snippet.channelTitle || ''),
          publishedAt,
          ageHours: ageHours !== null ? Number(ageHours.toFixed(2)) : null,
          views,
          likes,
          comments,
          baselineViewsPerHour: views !== null && ageHours !== null ? Number((views / ageHours).toFixed(2)) : null,
          baselineViewsPerDay: views !== null && ageHours !== null ? Number(((views / ageHours) * 24).toFixed(2)) : null,
          durationSeconds: classification.durationSeconds,
          dimensions: classification.dimensions,
          aspectRatioStatus: classification.aspectRatioStatus,
          classificationConfidence: classification.classificationConfidence,
          shortClassification: classification.shortClassification,
          discoveryCategory: meta.category || 'general',
          discoveryQuery: meta.query || '',
          collectedAt,
          dataProvenance: 'youtube_data_api_v3_public',
        });
      }
    } catch {
      // Skip failing batch safely
    }
  }

  return {
    ok: true,
    reason: 'OK',
    candidates,
    quotaState: currentQuota,
    searchCallsMade,
    videoBatchCallsMade,
  };
}

/**
 * Two-snapshot view velocity tracker (never fabricates velocity from a single snapshot).
 */
export function updateTrendVelocitySnapshots({
  snapshotStore = {},
  candidates = [],
  minDeltaHours = 0.25,
  nowMs = Date.now(),
} = {}) {
  const nextStore = snapshotStore && typeof snapshotStore === 'object' ? JSON.parse(JSON.stringify(snapshotStore)) : {};
  const capturedAt = new Date(nowMs).toISOString();
  const velocityByVideoId = {};

  for (const c of Array.isArray(candidates) ? candidates : []) {
    const vid = String(c?.videoId || '').trim();
    if (!vid || c?.views === null || !Number.isFinite(Number(c?.views))) continue;
    const history = Array.isArray(nextStore[vid]) ? [...nextStore[vid]] : [];
    const currentSnap = {
      capturedAt,
      views: Number(c.views),
      likes: c.likes !== null && Number.isFinite(Number(c.likes)) ? Number(c.likes) : null,
      comments: c.comments !== null && Number.isFinite(Number(c.comments)) ? Number(c.comments) : null,
    };

    let twoSnapRecord = null;
    for (let i = history.length - 1; i >= 0; i--) {
      const prev = history[i];
      const prevMs = Date.parse(prev?.capturedAt || 0);
      if (!Number.isFinite(prevMs)) continue;
      const deltaHours = (nowMs - prevMs) / 3600000;
      const deltaViews = currentSnap.views - Number(prev.views);
      if (deltaHours >= minDeltaHours && deltaViews >= 0) {
        const vph = deltaViews / deltaHours;
        twoSnapRecord = {
          velocityMethod: 'two_snapshot',
          deltaHours: Number(deltaHours.toFixed(2)),
          deltaViews,
          deltaViewsPerHour: Number(vph.toFixed(2)),
          deltaViewsPerDay: Number((vph * 24).toFixed(2)),
          baselineViewsPerHour: c.baselineViewsPerHour ?? null,
        };
        break;
      }
    }

    // Only append a new snapshot if history is empty or >= 15 minutes elapsed since last sample
    const lastMs = history.length ? Date.parse(history[history.length - 1]?.capturedAt || 0) : 0;
    if (history.length === 0 || !Number.isFinite(lastMs) || (nowMs - lastMs) / 3600000 >= minDeltaHours) {
      history.push(currentSnap);
    }
    nextStore[vid] = history.slice(-6);

    velocityByVideoId[vid] = twoSnapRecord || {
      velocityMethod: 'single_snapshot',
      deltaHours: null,
      deltaViews: null,
      deltaViewsPerHour: null,
      deltaViewsPerDay: null,
      baselineViewsPerHour: c.baselineViewsPerHour ?? null,
    };
  }

  return { snapshotStore: nextStore, velocityByVideoId };
}

export function detectCrossCreatorClustersAndHooks(candidates = []) {
  const stopWords = new Set(['anime', 'shorts', 'short', 'the', 'and', 'why', 'this', 'that', 'when', 'how', 'you', 'for', 'with', 'into', 'edit', 'viral']);
  const topicCreators = new Map();
  const hooksByVideo = new Map();

  for (const c of Array.isArray(candidates) ? candidates : []) {
    const title = String(c?.title || '');
    const lower = title.toLowerCase();
    const hookPattern = /nobody|never|secret|hidden|truth|why/i.test(lower)
      ? 'curiosity_gap'
      : /unpopular|wrong|misread|actually/i.test(lower)
      ? 'contrarian_take'
      : /awakening|awaken|power|domain|bankai|gear|devil/i.test(lower)
      ? 'power_awakening'
      : /vs|rival|fight|strongest/i.test(lower)
      ? 'rivalry_analysis'
      : 'story_moment';

    const tokens = lower
      .replace(/#[a-z0-9_]+/g, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !stopWords.has(w));
    const franchiseHit = CORE_ANIME_FRANCHISES.find((f) => lower.includes(f.toLowerCase()));
    const topicKey = franchiseHit ? franchiseHit.toLowerCase() : tokens.slice(0, 2).join(' ') || 'anime_general';

    hooksByVideo.set(c.videoId, { hookPattern, topicKey });
    if (!topicCreators.has(topicKey)) topicCreators.set(topicKey, new Set());
    if (c.channelId || c.channelTitle) {
      topicCreators.get(topicKey).add(String(c.channelId || c.channelTitle).toLowerCase());
    }
  }

  return { topicCreators, hooksByVideo };
}

/**
 * 0-100 Trend Scorer with age-bucket normalization, soft 45/35/20 franchise weighting,
 * rejection ledger, and clean 0-Short skip (NO_ELIGIBLE_TREND) when evidence is insufficient.
 */
export function scoreAndSelectTrendOpportunity({
  candidates = [],
  velocityByVideoId = {},
  watchlist = CORE_ANIME_FRANCHISES,
  channelPerformance = {},
  softPreference = DEFAULT_SOFT_FRANCHISE_MIX,
  minConfidenceScore = 55,
  recentUploadTitles = [],
  nowMs = Date.now(),
} = {}) {
  const { topicCreators, hooksByVideo } = detectCrossCreatorClustersAndHooks(candidates);
  const recentSet = (Array.isArray(recentUploadTitles) ? recentUploadTitles : []).map((t) => String(t || '').toLowerCase());
  const rejections = [];
  const eligiblePool = [];

  const ageBucketOf = (ageHours) => {
    if (!Number.isFinite(Number(ageHours))) return 'unknown';
    if (ageHours <= 24) return '0_24h';
    if (ageHours <= 72) return '24_72h';
    return '72h_7d';
  };

  for (const c of Array.isArray(candidates) ? candidates : []) {
    const title = String(c?.title || '');
    const policy = isBlockedPolicyTopic(`${title} ${c?.descriptionSnippet || ''}`);
    if (policy.blocked) {
      rejections.push({ videoId: c.videoId, title, reasonCode: 'POLICY_BLOCKED', detail: policy.matchedRule, recordedAt: new Date(nowMs).toISOString() });
      continue;
    }
    if (c.shortClassification === 'long_form_or_ineligible' || (c.durationSeconds !== null && c.durationSeconds > 180)) {
      rejections.push({
        videoId: c.videoId,
        title,
        reasonCode: 'NOT_ELIGIBLE_SHORT',
        detail: `duration=${c.durationSeconds}s aspectRatioStatus=${c.aspectRatioStatus}`,
        recordedAt: new Date(nowMs).toISOString(),
      });
      continue;
    }
    const alreadyCovered = recentSet.some((r) => r && title.toLowerCase().includes(r.slice(0, 24)));
    if (alreadyCovered) {
      rejections.push({ videoId: c.videoId, title, reasonCode: 'RECENTLY_COVERED', detail: 'Topic overlaps recent ZENKURO upload', recordedAt: new Date(nowMs).toISOString() });
      continue;
    }
    if (c.views === null || !Number.isFinite(Number(c.views))) {
      rejections.push({ videoId: c.videoId, title, reasonCode: 'MISSING_VIEW_METRICS', detail: 'Public views metric unavailable', recordedAt: new Date(nowMs).toISOString() });
      continue;
    }
    eligiblePool.push({ ...c, ageBucket: ageBucketOf(c.ageHours) });
  }

  // Compute peer velocity medians per age bucket so fresh rising Shorts beat stale mega-hits
  const peerMaxVphByBucket = {};
  for (const item of eligiblePool) {
    const vel = velocityByVideoId[item.videoId];
    const effectiveVph = vel?.velocityMethod === 'two_snapshot' && Number.isFinite(vel.deltaViewsPerHour)
      ? vel.deltaViewsPerHour
      : (item.baselineViewsPerHour || 0) * 0.65;
    peerMaxVphByBucket[item.ageBucket] = Math.max(peerMaxVphByBucket[item.ageBucket] || 1, effectiveVph);
  }

  const scored = [];
  for (const item of eligiblePool) {
    const vel = velocityByVideoId[item.videoId] || { velocityMethod: 'single_snapshot', deltaViewsPerHour: null, baselineViewsPerHour: item.baselineViewsPerHour };
    const isTwoSnap = vel.velocityMethod === 'two_snapshot' && Number.isFinite(vel.deltaViewsPerHour);
    const rawVph = isTwoSnap ? vel.deltaViewsPerHour : (item.baselineViewsPerHour || 0) * 0.65;
    const peerMax = peerMaxVphByBucket[item.ageBucket] || 1;
    const velocityNorm = Math.min(1, Math.log10(Math.max(1, rawVph) + 1) / Math.log10(Math.max(10, peerMax) + 1));
    const velocityPts = Math.round(velocityNorm * (isTwoSnap ? 25 : 19)); // Two-snapshot earns full 25 pts; single-snapshot capped at 19

    let engagementRate = 0.03; // neutral baseline when creator hides likes/comments
    if (item.likes !== null || item.comments !== null) {
      const l = item.likes !== null ? item.likes : 0;
      const cm = item.comments !== null ? item.comments : 0;
      engagementRate = (l + cm * 3) / Math.max(1, item.views);
    }
    const engagementPts = Math.round(Math.min(1, engagementRate / 0.08) * 20);

    const hookMeta = hooksByVideo.get(item.videoId) || { hookPattern: 'curiosity_gap', topicKey: 'anime_general' };
    const creatorCount = topicCreators.get(hookMeta.topicKey)?.size || 1;
    const momentumPts = Math.round(Math.min(1, creatorCount / 4) * 20);

    const ageH = Number(item.ageHours) || 120;
    const freshnessPts = ageH <= 24 ? 15 : ageH <= 72 ? 12 : ageH <= 168 ? 8 : 3;

    const animeTokens = /(anime|shonen|manga|episode|awakening|bankai|domain|grim|grimoire|hunters|pirate|shinigami|magic|curse|sword)/i;
    const animeRelevancePts = animeTokens.test(`${item.title} ${item.descriptionSnippet}`) ? 10 : 5;

    // Soft 45/35/20 franchise preference blended with historical channel performance (NEVER a hard quota!)
    const lowerTitle = item.title.toLowerCase();
    const prefRatio = lowerTitle.includes('black clover')
      ? Number(softPreference?.coreBlackClover ?? 0.45)
      : watchlist.some((w) => lowerTitle.includes(String(w).toLowerCase()))
      ? Number(softPreference?.highVelocityShonen ?? 0.35)
      : Number(softPreference?.seasonalBreakout ?? 0.20);
    const channelPerfBoost = Number(channelPerformance?.retentionScoreByTopic?.[hookMeta.topicKey]) || 1;
    const fitRaw = Math.min(1, 0.55 + prefRatio * 0.7 * channelPerfBoost);
    const zenkuroFitPts = Math.round(fitRaw * 10);

    const totalScore = Math.max(
      0,
      Math.min(100, velocityPts + engagementPts + momentumPts + freshnessPts + animeRelevancePts + zenkuroFitPts)
    );

    if (totalScore < minConfidenceScore) {
      rejections.push({
        videoId: item.videoId,
        title: item.title,
        reasonCode: 'BELOW_CONFIDENCE_THRESHOLD',
        detail: `score=${totalScore} < min=${minConfidenceScore}`,
        recordedAt: new Date(nowMs).toISOString(),
      });
      continue;
    }

    scored.push({
      ...item,
      trendScore: totalScore,
      scoreBreakdown: { velocityPts, engagementPts, momentumPts, freshnessPts, animeRelevancePts, zenkuroFitPts },
      velocityMethod: vel.velocityMethod,
      deltaViewsPerHour: vel.deltaViewsPerHour,
      detectedHookPattern: hookMeta.hookPattern,
      topicCluster: hookMeta.topicKey,
      independentCreatorCount: creatorCount,
    });
  }

  scored.sort((a, b) => b.trendScore - a.trendScore);

  if (scored.length === 0) {
    return {
      selected: null,
      decision: 'SKIP_NO_ELIGIBLE_TREND',
      outcomeCode: PIPELINE_OUTCOMES.NO_ELIGIBLE_TREND,
      shouldGenerate: false,
      rankedCandidates: [],
      rejections,
      reason: `No candidate cleared trend confidence floor (${minConfidenceScore}); skipping today cleanly (0 Shorts).`,
    };
  }

  return {
    selected: scored[0],
    decision: 'SELECTED',
    outcomeCode: 'OK',
    shouldGenerate: true,
    rankedCandidates: scored.slice(0, 10),
    rejections,
    reason: `Selected "${scored[0].title}" (score=${scored[0].trendScore}, method=${scored[0].velocityMethod}, classification=${scored[0].shortClassification})`,
  };
}

// ===========================================================================
// ZENKURO AUTOPILOT V2 (PHASE 3) — GEMINI CREATIVE DIRECTOR & NODE.JS 22 LTS
// ===========================================================================

export function buildTrendDirectorBrief({
  selectedTrend = null,
  animeTitle = 'Seasonal Anime',
  epNum = 1,
  directorDna = {},
  channelHandle = '@ZenkuroAnime',
} = {}) {
  const hasTrend = Boolean(selectedTrend && selectedTrend.title);
  const hookPattern = String(selectedTrend?.detectedHookPattern || 'curiosity_gap');
  const topicCluster = String(selectedTrend?.topicCluster || animeTitle || 'anime').trim();
  const trendScore = Number.isFinite(Number(selectedTrend?.trendScore)) ? Number(selectedTrend.trendScore) : null;
  const velocityMethod = String(selectedTrend?.velocityMethod || (hasTrend ? 'single_snapshot' : 'none'));
  const shortClassification = String(selectedTrend?.shortClassification || (hasTrend ? 'unverified_short_candidate' : 'none'));
  const identityPillars = Array.isArray(directorDna?.editorialAngles) && directorDna.editorialAngles.length > 0
    ? directorDna.editorialAngles.slice(0, 2)
    : [
        'Sharp analytical anime storytelling with zero filler greetings.',
        'Instant curiosity-gap hook (0-1.7s) resolving into an unmistakable payoff and syntax loop.',
      ];

  const promptBlock = hasTrend
    ? [
        `PHASE 3 LIVE TREND RESEARCH BRIEF (ADAPT TO ${channelHandle} — NEVER COPY SOURCE TITLE OR SCRIPT VERBATIM):`,
        `- Rising Topic Cluster: ${topicCluster} (Trend Score: ${trendScore}/100 | Velocity: ${velocityMethod} | Classification: ${shortClassification})`,
        `- Winning Hook Archetype Detected: ${hookPattern}`,
        `- Reference Competitor Pattern (structure inspiration ONLY — write 100% original wording): "${String(selectedTrend.title).slice(0, 110)}"`,
        `- Mandatory ZENKURO Originality Rule: Reframe around ${animeTitle} (Ep ${epNum}) with a distinct thesis, original title, original hookLine, and zero reused sentences.`,
      ].join('\n')
    : `PHASE 3 CREATIVE DIRECTOR BRIEF (${channelHandle}): Focus on ${animeTitle} (Ep ${epNum}) with an original high-curiosity hook, sharp escalation, unmistakable payoff, and seamless syntax loop.`;

  return {
    usedLiveTrend: hasTrend,
    channelHandle,
    animeTitle,
    episodeNumber: epNum,
    topicCluster,
    detectedHookPattern: hookPattern,
    trendScore,
    velocityMethod,
    shortClassification,
    sourceReferenceVideoId: hasTrend ? String(selectedTrend.videoId || '') : '',
    sourceReferenceTitle: hasTrend ? String(selectedTrend.title || '').slice(0, 120) : '',
    zenkuroIdentityPillars: identityPillars,
    promptBlock,
  };
}

export function checkDirectorScriptOriginality({
  sourceTitle = '',
  generatedTitle = '',
  generatedHook = '',
  maxOverlapRatio = 0.65,
} = {}) {
  const tokenize = (text) => {
    const stop = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'why', 'how', 'anime', 'shorts', 'short', 'episode']);
    return new Set(
      String(text || '')
        .toLowerCase()
        .replace(/#[a-z0-9_]+/g, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !stop.has(w))
    );
  };

  const srcTokens = tokenize(sourceTitle);
  if (srcTokens.size === 0) {
    return {
      passed: true,
      overlapRatio: 0,
      maxOverlapRatio,
      sharedTokens: [],
      reason: 'No external trend title to compare; original brief cleared.',
    };
  }

  const genTokens = tokenize(`${generatedTitle} ${generatedHook}`);
  const shared = [];
  for (const tok of srcTokens) {
    if (genTokens.has(tok)) shared.push(tok);
  }
  const overlapRatio = Number((shared.length / Math.max(1, Math.min(srcTokens.size, Math.max(1, genTokens.size)))).toFixed(3));
  const passed = overlapRatio <= maxOverlapRatio;

  return {
    passed,
    overlapRatio,
    maxOverlapRatio,
    sharedTokens: shared,
    reason: passed
      ? `Originality guard passed (token overlap ${overlapRatio} <= ${maxOverlapRatio}).`
      : `Title/hook too close to trending source (overlap ${overlapRatio} > ${maxOverlapRatio}); rewrite with a fresh ZENKURO angle.`,
  };
}

export function resolveRendererEngineSpec({
  botConfig = {},
  env = process.env,
  nodeVersion = process.version,
} = {}) {
  const versionMatch = String(nodeVersion || '').match(/^v?(\d+)/);
  const nodeMajor = versionMatch ? Number(versionMatch[1]) : 22;
  const flagRaw = String(env?.ZENKURO_RENDERER_ENGINE || botConfig?.rendererEngine?.primary || 'node22_canvas_ffmpeg')
    .trim()
    .toLowerCase();

  const legacyRetired = botConfig?.rendererEngine?.legacyRetired === true;
  const allowLegacyRollback = String(env?.ALLOW_LEGACY_RENDERER_ROLLBACK || '').trim().toLowerCase() === 'true';
  const requestedLegacy = flagRaw === 'legacy_compat';
  const isLegacyCompat = requestedLegacy && (!legacyRetired || allowLegacyRollback);
  const activeEngine = isLegacyCompat ? 'legacy_compat' : 'node22_canvas_ffmpeg';
  const runtimeCompliant = nodeMajor >= 20;

  return {
    activeEngine,
    featureFlagValue: flagRaw,
    runtimeTarget: 'node-22-lts',
    detectedNodeVersion: String(nodeVersion || ''),
    detectedNodeMajor: nodeMajor,
    runtimeCompliant,
    legacyFallbackRetained: !legacyRetired && botConfig?.rendererEngine?.legacyFallbackRetained !== false,
    legacyRetired,
    legacyOverrideRejected: requestedLegacy && legacyRetired && !allowLegacyRollback,
    allowLegacyPythonRenderer: isLegacyCompat,
    canvasEngine: isLegacyCompat ? 'legacy_compat_bridge' : 'peak_v10_fusion_canvas_ffmpeg',
    voiceFallbackChain: ['gemini_tts', 'kokoro_onnx_int8'],
    warning: !runtimeCompliant
      ? `Detected Node.js v${nodeMajor}; ZENKURO Autopilot V2 requires Node.js 20+ (Node.js 22 LTS recommended).`
      : requestedLegacy && legacyRetired && !allowLegacyRollback
        ? 'Legacy renderer is retired after Phase 7 cutover; staying on node22_canvas_ffmpeg (set ALLOW_LEGACY_RENDERER_ROLLBACK=true for emergency override).'
        : '',
  };
}

// ===========================================================================
// ZENKURO AUTOPILOT V2 (PHASE 4) — FFPROBE OWN-VIDEO VALIDATION & DUPLICATE RECONCILIATION
// ===========================================================================

export function probeVideoFileWithFfprobe(videoPath, { spawnSyncImpl = spawnSync } = {}) {
  const cleanPath = String(videoPath || '').trim();
  if (!cleanPath || !fs.existsSync(cleanPath)) {
    return { ok: false, available: true, reason: `Video file not found: ${cleanPath}` };
  }
  try {
    const res = spawnSyncImpl(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', cleanPath],
      { encoding: 'utf8', shell: false, timeout: 15000 }
    );
    if (res?.error?.code === 'ENOENT') {
      return { ok: false, available: false, reason: 'ffprobe binary not installed in current environment.' };
    }
    if (res?.status !== 0) {
      return { ok: false, available: true, reason: `ffprobe failed (exit ${res?.status}): ${String(res?.stderr || '').slice(0, 160)}` };
    }
    const parsed = JSON.parse(String(res.stdout || '{}'));
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const videoStream = streams.find((s) => s.codec_type === 'video');
    const audioStream = streams.find((s) => s.codec_type === 'audio');
    const width = Number(videoStream?.width || 0);
    const height = Number(videoStream?.height || 0);
    const durationSec = Number(parsed?.format?.duration || 0);
    return {
      ok: Boolean(videoStream && width > 0 && height > 0),
      available: true,
      width,
      height,
      durationSec,
      hasAudioStream: Boolean(audioStream),
      reason: videoStream ? 'OK' : 'No video stream found in MP4.',
    };
  } catch (err) {
    return { ok: false, available: true, reason: `ffprobe error: ${err?.message || err}` };
  }
}

export async function reconcileRecentYouTubeUploads({
  uploadLog = [],
  candidateTitle = '',
  candidateVideoHash = '',
  candidateFingerprint = '',
  accessToken = '',
  channelId = '',
  lookbackDays = 14,
  fetchImpl = globalThis.fetch,
  nowMs = Date.now(),
} = {}) {
  const normalize = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/#[a-z0-9_]+/g, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const titleSimilarity = (a, b) => {
    const ta = new Set(normalize(a).split(' ').filter((w) => w.length >= 3));
    const tb = new Set(normalize(b).split(' ').filter((w) => w.length >= 3));
    if (ta.size === 0 || tb.size === 0) return 0;
    let shared = 0;
    for (const w of ta) if (tb.has(w)) shared += 1;
    return shared / Math.max(ta.size, tb.size);
  };

  // 1. Check local SHA-256 hash & fingerprint first
  if (candidateVideoHash) {
    const hashHit = findExistingUploadByHash(uploadLog, candidateVideoHash, 'youtube');
    if (hashHit) {
      return {
        duplicate: true,
        source: 'local_hash',
        matchedVideoId: String(hashHit.platformPostId || hashHit.youtubeVideoId || ''),
        matchedTitle: String(hashHit.youtubeTitle || ''),
        liveChecked: false,
        recentLiveCount: 0,
        reason: `Local SHA-256 videoHash already recorded (${candidateVideoHash.slice(0, 12)}).`,
      };
    }
  }

  const cutoffMs = nowMs - Math.max(1, Number(lookbackDays) || 14) * 86400000;
  for (const item of Array.isArray(uploadLog) ? uploadLog : []) {
    const ts = Date.parse(item?.uploadedAt || item?.createdAt || 0);
    if (Number.isFinite(ts) && ts < cutoffMs) continue;
    const vid = String(item?.platformPostId || item?.youtubeVideoId || '').trim();
    if (!vid && item?.outcomeCode !== 'UPLOADING') continue;
    if (candidateFingerprint && item?.contentFingerprint && item.contentFingerprint === candidateFingerprint) {
      return {
        duplicate: true,
        source: 'local_fingerprint',
        matchedVideoId: vid,
        matchedTitle: String(item?.youtubeTitle || ''),
        liveChecked: false,
        recentLiveCount: 0,
        reason: `Content fingerprint already published within ${lookbackDays}d (${vid || 'in-flight'}).`,
      };
    }
    if (candidateTitle && item?.youtubeTitle && titleSimilarity(candidateTitle, item.youtubeTitle) >= 0.85) {
      return {
        duplicate: true,
        source: 'local_title',
        matchedVideoId: vid,
        matchedTitle: String(item.youtubeTitle),
        liveChecked: false,
        recentLiveCount: 0,
        reason: `Title closely matches recent local upload "${item.youtubeTitle}" (${vid || 'in-flight'}).`,
      };
    }
  }

  // 2. Reconcile against live YouTube channel uploads playlist when OAuth token is available
  if (!accessToken) {
    return {
      duplicate: false,
      source: 'none',
      matchedVideoId: '',
      matchedTitle: '',
      liveChecked: false,
      recentLiveCount: 0,
      reason: 'Local reconciliation clear (no OAuth token provided for live playlist check).',
    };
  }

  try {
    const headers = { Authorization: `Bearer ${accessToken}` };
    const chUrl = channelId
      ? `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${encodeURIComponent(channelId)}`
      : 'https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true';
    const chRes = await fetchImpl(chUrl, { headers, signal: AbortSignal.timeout(10000) });
    if (!chRes.ok) {
      return {
        duplicate: false,
        source: 'none',
        matchedVideoId: '',
        matchedTitle: '',
        liveChecked: false,
        recentLiveCount: 0,
        reason: `Live channel lookup returned HTTP ${chRes.status}; continuing with local ledger.`,
      };
    }
    const chJson = await chRes.json().catch(() => ({}));
    const uploadsPlaylistId = String(chJson?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads || '').trim();
    if (!uploadsPlaylistId) {
      return {
        duplicate: false,
        source: 'none',
        matchedVideoId: '',
        matchedTitle: '',
        liveChecked: true,
        recentLiveCount: 0,
        reason: 'Live channel has no uploads playlist items yet.',
      };
    }

    const plUrl = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(uploadsPlaylistId)}&maxResults=15`;
    const plRes = await fetchImpl(plUrl, { headers, signal: AbortSignal.timeout(10000) });
    if (!plRes.ok) {
      return {
        duplicate: false,
        source: 'none',
        matchedVideoId: '',
        matchedTitle: '',
        liveChecked: false,
        recentLiveCount: 0,
        reason: `Live playlistItems lookup returned HTTP ${plRes.status}.`,
      };
    }
    const plJson = await plRes.json().catch(() => ({}));
    const items = Array.isArray(plJson?.items) ? plJson.items : [];
    for (const it of items) {
      const liveTitle = String(it?.snippet?.title || '');
      const liveVid = String(it?.snippet?.resourceId?.videoId || '');
      const livePubMs = Date.parse(it?.snippet?.publishedAt || 0);
      if (Number.isFinite(livePubMs) && livePubMs < cutoffMs) continue;
      if (candidateTitle && liveTitle && titleSimilarity(candidateTitle, liveTitle) >= 0.85) {
        return {
          duplicate: true,
          source: 'live_youtube_playlist',
          matchedVideoId: liveVid,
          matchedTitle: liveTitle,
          liveChecked: true,
          recentLiveCount: items.length,
          reason: `Live YouTube channel already has matching upload "${liveTitle}" (${liveVid}).`,
        };
      }
    }
    return {
      duplicate: false,
      source: 'none',
      matchedVideoId: '',
      matchedTitle: '',
      liveChecked: true,
      recentLiveCount: items.length,
      reason: `Reconciled cleanly against local ledger and ${items.length} recent live channel uploads.`,
    };
  } catch (err) {
    return {
      duplicate: false,
      source: 'none',
      matchedVideoId: '',
      matchedTitle: '',
      liveChecked: false,
      recentLiveCount: 0,
      reason: `Live playlist reconciliation skipped on network error: ${err?.message || err}`,
    };
  }
}

// ===========================================================================
// ZENKURO AUTOPILOT V2 (PHASE 5) — HMAC-SHA256 N8N DISPATCH & SIGNED CALLBACKS
// ===========================================================================

export function signN8nPayload({ payload, secret }) {
  const cleanSecret = String(secret || '').trim();
  if (!cleanSecret) return '';
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload ?? {});
  return `sha256=${crypto.createHmac('sha256', cleanSecret).update(body, 'utf8').digest('hex')}`;
}

export function verifyN8nDispatchPayload({
  rawPayload = '',
  signatureHeader = '',
  secret = '',
  maxSkewSec = 300,
  nowMs = Date.now(),
} = {}) {
  const cleanSecret = String(secret || '').trim();
  if (!cleanSecret) {
    return { ok: false, code: 'MISSING_WEBHOOK_SECRET', reason: 'N8N_WEBHOOK_SECRET is not configured.' };
  }
  const body = typeof rawPayload === 'string' ? rawPayload : JSON.stringify(rawPayload ?? '');
  if (!body || !body.trim()) {
    return { ok: false, code: 'MISSING_PAYLOAD', reason: 'Empty n8n dispatch payload.' };
  }
  const providedSigRaw = String(signatureHeader || '').trim().replace(/^sha256=/i, '');
  if (!/^[a-f0-9]{64}$/i.test(providedSigRaw)) {
    return { ok: false, code: 'INVALID_HMAC_SIGNATURE', reason: 'Missing or malformed SHA-256 signature header.' };
  }
  const expectedHex = crypto.createHmac('sha256', cleanSecret).update(body, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(providedSigRaw.toLowerCase(), 'hex');
  if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return { ok: false, code: 'INVALID_HMAC_SIGNATURE', reason: 'HMAC-SHA256 signature verification failed.' };
  }

  let parsed = null;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { ok: false, code: 'INVALID_JSON_PAYLOAD', reason: 'Dispatch payload is not valid JSON.' };
  }

  const jobId = String(parsed?.job_id || parsed?.jobId || '').trim();
  if (!/^[a-zA-Z0-9._:-]{6,80}$/.test(jobId)) {
    return { ok: false, code: 'INVALID_JOB_ID', reason: 'Dispatch payload requires a valid job_id (6-80 safe chars).' };
  }

  const rawTs = parsed?.timestamp ?? parsed?.sent_at;
  let tsMs = NaN;
  if (typeof rawTs === 'number' && Number.isFinite(rawTs)) {
    tsMs = rawTs > 1e12 ? rawTs : rawTs * 1000;
  } else if (typeof rawTs === 'string' && rawTs.trim()) {
    const num = Number(rawTs);
    tsMs = Number.isFinite(num) ? (num > 1e12 ? num : num * 1000) : Date.parse(rawTs);
  }
  if (!Number.isFinite(tsMs)) {
    return { ok: false, code: 'MISSING_TIMESTAMP', reason: 'Dispatch payload requires a valid timestamp for replay protection.' };
  }
  const skewSec = Math.abs(nowMs - tsMs) / 1000;
  if (skewSec > Math.max(30, Number(maxSkewSec) || 300)) {
    return {
      ok: false,
      code: 'REPLAY_TIMESTAMP_EXPIRED',
      reason: `Dispatch timestamp skew ${Math.round(skewSec)}s exceeds replay window (${maxSkewSec}s).`,
    };
  }

  return {
    ok: true,
    code: 'OK',
    jobId,
    topicOverride: String(parsed?.topic_override || parsed?.topicOverride || 'auto').trim(),
    dryRun: parsed?.dry_run === true || String(parsed?.dry_run || '').toLowerCase() === 'true',
    timestampMs: tsMs,
    payload: parsed,
    reason: 'HMAC-SHA256 signature and replay window verified.',
  };
}

export function checkAndRecordDispatchJobId({
  jobStore = {},
  jobId = '',
  metadata = {},
  maxEntries = 200,
  nowMs = Date.now(),
} = {}) {
  const cleanId = String(jobId || '').trim();
  const nextStore = jobStore && typeof jobStore === 'object' ? { ...jobStore } : {};
  if (!cleanId) {
    return { duplicate: false, code: 'INVALID_JOB_ID', jobStore: nextStore, existing: null };
  }
  if (nextStore[cleanId]) {
    return {
      duplicate: true,
      code: 'DUPLICATE_JOB_ID',
      jobStore: nextStore,
      existing: nextStore[cleanId],
      reason: `job_id "${cleanId}" was already processed at ${nextStore[cleanId].recordedAt}.`,
    };
  }
  nextStore[cleanId] = {
    jobId: cleanId,
    status: 'accepted',
    recordedAt: new Date(nowMs).toISOString(),
    ...metadata,
  };
  const keys = Object.keys(nextStore);
  if (keys.length > maxEntries) {
    keys
      .sort((a, b) => Date.parse(nextStore[a]?.recordedAt || 0) - Date.parse(nextStore[b]?.recordedAt || 0))
      .slice(0, keys.length - maxEntries)
      .forEach((k) => delete nextStore[k]);
  }
  return { duplicate: false, code: 'OK', jobStore: nextStore, existing: null, reason: 'Job accepted.' };
}

export async function sendSignedN8nCallback({
  callbackUrl = String(process.env.N8N_CALLBACK_URL || '').trim(),
  webhookSecret = String(process.env.N8N_WEBHOOK_SECRET || '').trim(),
  event = {},
  dryRun = String(process.env.DRY_RUN || '').toLowerCase() === 'true',
  fetchImpl = globalThis.fetch,
} = {}) {
  const url = String(callbackUrl || '').trim();
  if (!url) {
    return { sent: false, skipped: true, code: 'CALLBACK_URL_NOT_CONFIGURED' };
  }
  if (!/^https:\/\//i.test(url)) {
    return { sent: false, skipped: false, code: 'INSECURE_CALLBACK_URL', reason: 'N8N_CALLBACK_URL must use https://.' };
  }
  if (!webhookSecret) {
    return { sent: false, skipped: false, code: 'MISSING_WEBHOOK_SECRET', reason: 'N8N_WEBHOOK_SECRET is required to sign callbacks.' };
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const bodyObj = {
    schemaVersion: 'zenkuro-autopilot-v2',
    timestamp,
    job_id: String(event?.job_id || event?.jobId || '').trim(),
    stage: String(event?.stage || 'stage_b').trim(),
    outcomeCode: String(event?.outcomeCode || 'UNKNOWN').trim(),
    channelHandle: String(event?.channelHandle || '@ZenkuroAnime').trim(),
    youtubeVideoId: String(event?.youtubeVideoId || '').trim(),
    youtubeUrl: String(event?.youtubeUrl || '').trim(),
    qualityScore: Number.isFinite(Number(event?.qualityScore)) ? Number(event.qualityScore) : null,
    rendererEngine: String(event?.rendererEngine || 'node22_canvas_ffmpeg'),
    reason: String(event?.reason || '').slice(0, 240),
  };
  const bodyStr = JSON.stringify(bodyObj);
  const signatureHeader = signN8nPayload({ payload: bodyStr, secret: webhookSecret });

  if (dryRun) {
    return {
      sent: false,
      skipped: true,
      code: 'DRY_RUN',
      signatureHeader,
      payload: bodyObj,
    };
  }

  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Zenkuro-Signature-256': signatureHeader,
        'X-Zenkuro-Job-Id': bodyObj.job_id || 'cron',
        'X-Zenkuro-Timestamp': String(timestamp),
      },
      body: bodyStr,
      signal: AbortSignal.timeout(10000),
    });
    return {
      sent: res.ok,
      skipped: false,
      status: res.status,
      code: res.ok ? 'OK' : `HTTP_${res.status}`,
      signatureHeader,
    };
  } catch (err) {
    return { sent: false, skipped: false, code: 'NETWORK_ERROR', reason: err?.message || String(err) };
  }
}

// ===========================================================================
// ZENKURO AUTOPILOT V2 (PHASES 6 & 7) — STAGING UNLISTED & UNATTENDED PUBLIC MODES
// ===========================================================================

export function resolvePublishOperationalMode({
  env = process.env,
  botConfig = {},
  adaptiveSchedule = null,
  pauseFilePath = DEFAULT_PAUSE_FILE,
} = {}) {
  const paused = isKillSwitchPaused(env, pauseFilePath);
  const stagingOnly = String(env?.STAGING_UNLISTED_ONLY || '').trim().toLowerCase() === 'true';
  const unattendedMode = String(env?.UNATTENDED_AUTOPILOT_MODE || '').trim().toLowerCase() === 'true';
  const autopublishEnabled = String(env?.AUTOPUBLISH_ENABLED || '').trim().toLowerCase() === 'true';
  const requestedVisibility = String(env?.TARGET_VISIBILITY || botConfig?.youtubePrivacy || 'unlisted')
    .trim()
    .toLowerCase();
  const expectedChannelId = String(
    env?.EXPECTED_CHANNEL_ID ||
      botConfig?.youtubeChannelId ||
      botConfig?.geminiBrain?.channelFleet?.[0]?.expectedChannelId ||
      ''
  ).trim();
  const hasLockedChannel = /^UC[a-zA-Z0-9_-]{18,30}$/.test(expectedChannelId);
  const configCap = Math.max(1, Math.min(3, Number(botConfig?.reliability?.maxShortsPerDay || 1)));

  const pausedResult = (mode, environmentName) => ({
    mode,
    allowed: false,
    code: 'PAUSED_KILL_SWITCH',
    effectiveVisibility: 'unlisted',
    maxDailyCap: 0,
    expectedChannelId,
    environmentName,
    reason: 'Global PAUSED kill switch is active.',
  });

  // Phase 6: Dedicated Unlisted Staging Mode (fail-closed against accidental public upload)
  if (stagingOnly) {
    if (requestedVisibility === 'public') {
      return {
        mode: 'staging_unlisted',
        allowed: false,
        code: 'STAGING_PUBLIC_FORBIDDEN',
        effectiveVisibility: 'unlisted',
        maxDailyCap: 1,
        expectedChannelId,
        environmentName: 'youtube-staging',
        reason: 'STAGING_UNLISTED_ONLY=true forbids TARGET_VISIBILITY=public.',
      };
    }
    if (!hasLockedChannel) {
      return {
        mode: 'staging_unlisted',
        allowed: false,
        code: 'CHANNEL_LOCK_MISSING',
        effectiveVisibility: 'unlisted',
        maxDailyCap: 1,
        expectedChannelId,
        environmentName: 'youtube-staging',
        reason: 'Staging upload requires a verified EXPECTED_CHANNEL_ID lock.',
      };
    }
    if (paused) return pausedResult('staging_unlisted', 'youtube-staging');
    return {
      mode: 'staging_unlisted',
      allowed: true,
      code: 'OK',
      effectiveVisibility: 'unlisted',
      maxDailyCap: 1,
      expectedChannelId,
      environmentName: 'youtube-staging',
      reason: 'Phase 6 Unlisted Staging mode verified (strictly unlisted, channel-locked).',
    };
  }

  // Phase 7: Dedicated Unattended Autopilot Public Mode (separate from manual youtube-public)
  if (unattendedMode) {
    if (!autopublishEnabled) {
      return {
        mode: 'unattended_public',
        allowed: false,
        code: 'AUTOPUBLISH_DISABLED',
        effectiveVisibility: 'unlisted',
        maxDailyCap: 0,
        expectedChannelId,
        environmentName: 'youtube-autopilot-public',
        reason: 'Unattended public publishing requires explicit AUTOPUBLISH_ENABLED=true in youtube-autopilot-public.',
      };
    }
    if (!hasLockedChannel) {
      return {
        mode: 'unattended_public',
        allowed: false,
        code: 'CHANNEL_LOCK_MISSING',
        effectiveVisibility: 'unlisted',
        maxDailyCap: 0,
        expectedChannelId,
        environmentName: 'youtube-autopilot-public',
        reason: 'Unattended public publishing requires a verified EXPECTED_CHANNEL_ID lock.',
      };
    }
    const envCapRaw = Number(env?.AUTOPILOT_DAILY_CAP);
    const startingCap = Number.isFinite(envCapRaw) && envCapRaw >= 0 ? Math.min(2, Math.floor(envCapRaw)) : 1;
    const adaptiveCap =
      adaptiveSchedule && Number.isFinite(Number(adaptiveSchedule?.recommendedDailyCap))
        ? Math.max(0, Math.min(2, Math.floor(Number(adaptiveSchedule.recommendedDailyCap))))
        : startingCap;
    const effectiveCap = Math.min(configCap, Math.min(2, adaptiveSchedule ? adaptiveCap : startingCap));
    if (effectiveCap <= 0) {
      return {
        mode: 'unattended_public',
        allowed: false,
        code: 'ADAPTIVE_ZERO_DAY',
        effectiveVisibility: 'public',
        maxDailyCap: 0,
        expectedChannelId,
        environmentName: 'youtube-autopilot-public',
        reason: String(adaptiveSchedule?.reason || 'Adaptive schedule set daily cap to 0 Shorts today.'),
      };
    }
    if (paused) return pausedResult('unattended_public', 'youtube-autopilot-public');
    return {
      mode: 'unattended_public',
      allowed: true,
      code: 'OK',
      effectiveVisibility: requestedVisibility === 'unlisted' ? 'unlisted' : 'public',
      maxDailyCap: effectiveCap,
      expectedChannelId,
      environmentName: 'youtube-autopilot-public',
      reason: `Phase 7 Unattended Public mode active (cap=${effectiveCap}/day, channel=${expectedChannelId}).`,
    };
  }

  // Preserved Manual Protected Environment (youtube-public)
  if (paused) return pausedResult('manual_protected', 'youtube-public');
  return {
    mode: 'manual_protected',
    allowed: true,
    code: 'OK',
    effectiveVisibility: requestedVisibility === 'public' ? 'public' : 'unlisted',
    maxDailyCap: configCap,
    expectedChannelId,
    environmentName: 'youtube-public',
    reason: 'Protected manual publishing mode (youtube-public environment preserved).',
  };
}

export function buildStagingVerificationReceipt({
  videoId = '',
  channelId = '',
  expectedChannelId = '',
  privacyStatus = 'unlisted',
  ffprobeVerification = null,
  rightsPassed = false,
  humanReviewQueueCount = 0,
  qualityScore = 0,
  postUploadVerified = false,
  rendererEngine = 'node22_canvas_ffmpeg',
  nowMs = Date.now(),
} = {}) {
  const channelMatches = Boolean(channelId && expectedChannelId && channelId === expectedChannelId);
  const isUnlisted = String(privacyStatus || '').toLowerCase() === 'unlisted';
  const ffprobeOk =
    Boolean(ffprobeVerification) &&
    ffprobeVerification.aspectRatioStatus === 'verified_vertical' &&
    ffprobeVerification.shortClassification === 'confirmed_short';
  const qualityOk = Number(qualityScore || 0) >= 80;
  const rightsOk = Boolean(rightsPassed) && Number(humanReviewQueueCount || 0) === 0;
  const readyForPhase7Cutover = Boolean(
    videoId && channelMatches && isUnlisted && ffprobeOk && qualityOk && rightsOk && postUploadVerified
  );

  return {
    schemaVersion: 'zenkuro-staging-receipt-v2',
    verifiedAt: new Date(nowMs).toISOString(),
    videoId: String(videoId || ''),
    youtubeUrl: videoId ? `https://youtube.com/shorts/${videoId}` : '',
    channelId: String(channelId || ''),
    expectedChannelId: String(expectedChannelId || ''),
    channelMatches,
    privacyStatus: String(privacyStatus || ''),
    isUnlisted,
    ffprobeOk,
    ffprobeVerification: ffprobeVerification || null,
    rightsOk,
    humanReviewQueueCount: Number(humanReviewQueueCount || 0),
    qualityScore: Number(qualityScore || 0),
    postUploadVerified: Boolean(postUploadVerified),
    rendererEngine: String(rendererEngine || 'node22_canvas_ffmpeg'),
    readyForPhase7Cutover,
  };
}

// ===========================================================================
// ZENKURO AUTOPILOT V2 (PHASE 8) — 2h/24h/48h/7d ANALYTICS HARVEST & ADAPTIVE CADENCE
// ===========================================================================

export const ANALYTICS_CHECKPOINT_HOURS = [
  { label: '2h', hours: 2 },
  { label: '24h', hours: 24 },
  { label: '48h', hours: 48 },
  { label: '7d', hours: 168 },
];

export function identifyDueAnalyticsCheckpoints({
  uploadLog = [],
  botMemoryStore = {},
  nowMs = Date.now(),
  maxLookbackDays = 14,
} = {}) {
  const entries = Array.isArray(uploadLog) ? uploadLog : [];
  const videosMap =
    botMemoryStore && typeof botMemoryStore === 'object' && botMemoryStore.videos && typeof botMemoryStore.videos === 'object'
      ? botMemoryStore.videos
      : {};
  const maxAgeHours = Math.max(7 * 24, Number(maxLookbackDays || 14) * 24);
  const due = [];

  for (const row of entries) {
    const videoId = String(row?.youtubeVideoId || row?.platformPostId || '').trim();
    if (!videoId) continue;
    const outcome = String(row?.outcomeCode || '').toUpperCase();
    if (outcome === 'REJECTED' || outcome === 'UPLOADING' || outcome === 'UPLOAD_FAILED') continue;
    const uploadedAtMs = Date.parse(row?.uploadedAt || row?.createdAt || 0);
    if (!Number.isFinite(uploadedAtMs)) continue;
    const ageHours = (nowMs - uploadedAtMs) / 3600000;
    if (ageHours < 2 || ageHours > maxAgeHours) continue;

    const existingCheckpoints = videosMap[videoId]?.checkpoints || {};
    for (const cp of ANALYTICS_CHECKPOINT_HOURS) {
      if (ageHours >= cp.hours && !existingCheckpoints[cp.label]) {
        due.push({
          videoId,
          checkpointLabel: cp.label,
          checkpointHours: cp.hours,
          ageHours: Number(ageHours.toFixed(2)),
          uploadedAt: new Date(uploadedAtMs).toISOString(),
          title: String(row?.youtubeTitle || row?.title || ''),
          animeTitle: String(row?.animeTitle || ''),
          formatId: String(row?.formatId || row?.format || 'character_spotlight'),
          hookPattern: String(row?.hookPattern || row?.detectedHookPattern || 'unknown'),
        });
      }
    }
  }
  return due;
}

export function recordIsolatedAnalyticsSnapshot({
  botMemoryStore = {},
  creatorMemoryStore = {},
  uploadRecord = {},
  checkpointLabel = '24h',
  metrics = {},
  dataSource = 'bot_autopilot',
  nowMs = Date.now(),
} = {}) {
  const videoId = String(uploadRecord?.videoId || uploadRecord?.youtubeVideoId || '').trim();
  const nextBot = {
    storeType: 'bot_performance_memory',
    updatedAt: new Date(nowMs).toISOString(),
    videos: { ...(botMemoryStore?.videos || {}) },
  };
  const nextCreator = {
    storeType: 'creator_editing_memory',
    updatedAt: creatorMemoryStore?.updatedAt || new Date(nowMs).toISOString(),
    videos: { ...(creatorMemoryStore?.videos || {}) },
  };
  if (!videoId) {
    return { recorded: false, targetStore: 'none', botMemoryStore: nextBot, creatorMemoryStore: nextCreator };
  }

  const snapshot = {
    checkpointLabel: String(checkpointLabel || '24h'),
    capturedAt: new Date(nowMs).toISOString(),
    views: Math.max(0, Number(metrics?.views || 0)),
    likes: Math.max(0, Number(metrics?.likes || 0)),
    comments: Math.max(0, Number(metrics?.comments || 0)),
    averageViewPercentage: Number.isFinite(Number(metrics?.averageViewPercentage))
      ? Number(metrics.averageViewPercentage)
      : null,
    viewsPerHour: Number.isFinite(Number(metrics?.viewsPerHour))
      ? Number(Number(metrics.viewsPerHour).toFixed(2))
      : null,
  };

  // Strict data isolation: bot uploads NEVER write to creator-editing-memory.json
  if (dataSource === 'human_creator') {
    const prev = nextCreator.videos[videoId] || {
      videoId,
      title: String(uploadRecord?.title || ''),
      animeTitle: String(uploadRecord?.animeTitle || ''),
      checkpoints: {},
    };
    nextCreator.videos[videoId] = {
      ...prev,
      checkpoints: { ...(prev.checkpoints || {}), [snapshot.checkpointLabel]: snapshot },
    };
    nextCreator.updatedAt = new Date(nowMs).toISOString();
    return { recorded: true, targetStore: 'creator_editing_memory', botMemoryStore: nextBot, creatorMemoryStore: nextCreator };
  }

  const prev = nextBot.videos[videoId] || {
    videoId,
    title: String(uploadRecord?.title || uploadRecord?.youtubeTitle || ''),
    animeTitle: String(uploadRecord?.animeTitle || ''),
    formatId: String(uploadRecord?.formatId || 'character_spotlight'),
    hookPattern: String(uploadRecord?.hookPattern || 'unknown'),
    uploadedAt: String(uploadRecord?.uploadedAt || ''),
    checkpoints: {},
  };
  nextBot.videos[videoId] = {
    ...prev,
    checkpoints: { ...(prev.checkpoints || {}), [snapshot.checkpointLabel]: snapshot },
  };
  return { recorded: true, targetStore: 'bot_performance_memory', botMemoryStore: nextBot, creatorMemoryStore: nextCreator };
}

export function computeAdaptivePublishingCadence({
  botMemoryStore = {},
  uploadLog = [],
  trendConfidenceHistory = [],
  currentSoftMix = { flagshipTrending: 0.45, evergreenCore: 0.35, emergingBreakout: 0.2 },
  paused = false,
  circuitBreakerTripped = false,
  minDailyCap = 0,
  maxDailyCap = 2,
  baseDailyCap = 1,
  nowMs = Date.now(),
} = {}) {
  const videos = Object.values(botMemoryStore?.videos || {});
  const cutoff14d = nowMs - 14 * 86400000;
  const recentLogs = (Array.isArray(uploadLog) ? uploadLog : []).filter(
    (u) => Date.parse(u?.uploadedAt || 0) >= cutoff14d
  );
  const recentRejections = recentLogs.filter(
    (u) => String(u?.outcomeCode || '').toUpperCase() === 'REJECTED'
  ).length;

  const confNums = (Array.isArray(trendConfidenceHistory) ? trendConfidenceHistory : [])
    .map((x) => Number(x))
    .filter((n) => Number.isFinite(n));
  const avgConfidence = confNums.length > 0 ? confNums.reduce((a, b) => a + b, 0) / confNums.length : 65;

  const cp24Views = [];
  const cp24Ret = [];
  const hookStats = {};
  const formatStats = {};

  for (const v of videos) {
    const cp24 = v?.checkpoints?.['24h'] || v?.checkpoints?.['48h'] || v?.checkpoints?.['7d'];
    if (!cp24) continue;
    const views = Number(cp24.views || 0);
    cp24Views.push(views);
    if (Number.isFinite(Number(cp24.averageViewPercentage))) {
      cp24Ret.push(Number(cp24.averageViewPercentage));
    }
    const hk = String(v?.hookPattern || 'unknown');
    hookStats[hk] = hookStats[hk] || { count: 0, totalViews: 0 };
    hookStats[hk].count += 1;
    hookStats[hk].totalViews += views;

    const fmt = String(v?.formatId || 'character_spotlight');
    formatStats[fmt] = formatStats[fmt] || { count: 0, totalViews: 0 };
    formatStats[fmt].count += 1;
    formatStats[fmt].totalViews += views;
  }

  const median = (arr) => {
    if (!arr.length) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  };

  const median24hViews = Math.round(median(cp24Views));
  const medianAvgViewPct = Number(median(cp24Ret).toFixed(1));
  const sampleCount = cp24Views.length;

  let recommendedDailyCap = Math.max(minDailyCap, Math.min(maxDailyCap, Number(baseDailyCap) || 1));
  let tier = 'baseline_1_per_day';
  let reason = `Baseline 1 Short/day (24h analytics sample=${sampleCount}/5, median24hViews=${median24hViews}).`;

  if (paused || circuitBreakerTripped || recentRejections > 0) {
    recommendedDailyCap = 0;
    tier = 'halted_safety';
    reason = paused
      ? 'Global PAUSED kill switch active -> 0 Shorts/day.'
      : circuitBreakerTripped
        ? 'Circuit breaker tripped -> 0 Shorts/day.'
        : `Detected ${recentRejections} rejected upload(s) in last 14d -> 0 Shorts/day pending review.`;
  } else if (confNums.length >= 2 && avgConfidence < 50) {
    recommendedDailyCap = 0;
    tier = 'zero_low_confidence';
    reason = `Recent trend confidence avg (${avgConfidence.toFixed(1)}) < 50 -> 0 Shorts/day (skip weak days).`;
  } else if (sampleCount >= 5 && (median24hViews >= 2500 || medianAvgViewPct >= 75) && avgConfidence >= 65) {
    recommendedDailyCap = Math.min(maxDailyCap, 2);
    tier = 'scale_up_2_per_day';
    reason = `Evidence-backed scale-up to 2 Shorts/day (sample=${sampleCount}, median24hViews=${median24hViews}, medianRet=${medianAvgViewPct}%, avgConf=${avgConfidence.toFixed(1)}).`;
  }

  // Bounded soft franchise discovery preference adjustment (never a rigid quota)
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const baseFlag = Number(currentSoftMix?.flagshipTrending ?? 0.45);
  const baseEver = Number(currentSoftMix?.evergreenCore ?? 0.35);
  const baseEmer = Number(currentSoftMix?.emergingBreakout ?? 0.2);
  let flag = baseFlag;
  let ever = baseEver;
  let emer = baseEmer;
  if (sampleCount >= 5 && median24hViews >= 2500) {
    emer = clamp(baseEmer + 0.05, 0.1, 0.35);
    flag = clamp(baseFlag, 0.3, 0.55);
    ever = clamp(1 - flag - emer, 0.15, 0.45);
  }
  const sum = flag + ever + emer || 1;
  const updatedSoftFranchiseMix = {
    flagshipTrending: Number((flag / sum).toFixed(2)),
    evergreenCore: Number((ever / sum).toFixed(2)),
    emergingBreakout: Number((1 - Number((flag / sum).toFixed(2)) - Number((ever / sum).toFixed(2))).toFixed(2)),
  };

  const topHookPatterns = Object.entries(hookStats)
    .map(([pattern, st]) => ({ pattern, count: st.count, avgViews: Math.round(st.totalViews / Math.max(1, st.count)) }))
    .sort((a, b) => b.avgViews - a.avgViews)
    .slice(0, 4);

  return {
    schemaVersion: 'zenkuro-adaptive-schedule-v2',
    updatedAt: new Date(nowMs).toISOString(),
    recommendedDailyCap,
    tier,
    reason,
    metricsSummary: {
      sampleCount24hPlus: sampleCount,
      median24hViews,
      medianAvgViewPct,
      recentRejections14d: recentRejections,
      recentTrendConfidenceAvg: Number(avgConfidence.toFixed(1)),
    },
    updatedSoftFranchiseMix,
    topHookPatterns,
    recommendedUtcHours: recommendedDailyCap >= 2 ? [10, 17] : recommendedDailyCap === 1 ? [14] : [],
  };
}
