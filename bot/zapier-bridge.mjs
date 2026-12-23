/**
 * ZENKURO Zapier Automation Bridge (@ZenkuroAnime)
 *
 * Connects Zapier (free tier: 100 tasks/month friendly — fires only on high-signal events)
 * to GitHub Actions and YouTube Shorts workflows:
 * - Outgoing HTTPS Catch Hook events with optional HMAC-SHA256 signature header
 *   (`X-Zenkuro-Zapier-Signature: sha256=...`)
 * - Incoming signed dispatch verification for `repository_dispatch: zenkuro_zapier_trigger`
 * - Zero secret logging; DRY_RUN safe; skips cleanly if ZAPIER_WEBHOOK_URL is unset
 */
import crypto from 'node:crypto';

export const ZAPIER_EVENT_TYPES = Object.freeze({
  SHORT_GENERATED: 'short_generated',
  SHORT_PUBLISHED: 'short_published',
  SHORT_CAP_SKIPPED: 'short_cap_skipped',
  SHORT_BLOCKED: 'short_blocked',
  COLAB_ASSET_INGESTED: 'colab_asset_ingested',
  HEALTH_ALERT: 'health_alert',
  ANALYTICS_CHECKPOINT: 'analytics_checkpoint',
});

export function signZapierPayload(rawJson, secret) {
  const cleanSecret = String(secret || '').trim();
  if (!cleanSecret) return '';
  const digest = crypto
    .createHmac('sha256', cleanSecret)
    .update(String(rawJson || ''), 'utf8')
    .digest('hex');
  return `sha256=${digest}`;
}

export function verifyZapierDispatchPayload({
  rawPayload = '',
  signatureHeader = '',
  secret = '',
  maxSkewSec = 300,
  nowSec = Math.floor(Date.now() / 1000),
} = {}) {
  const cleanSecret = String(secret || '').trim();
  if (!cleanSecret) {
    return { ok: false, code: 'MISSING_ZAPIER_SECRET', reason: 'ZAPIER_WEBHOOK_SECRET is not configured.' };
  }
  const raw = String(rawPayload || '');
  const sig = String(signatureHeader || '').trim();
  if (!raw || !sig.startsWith('sha256=')) {
    return { ok: false, code: 'MISSING_SIGNATURE', reason: 'Missing raw payload or sha256= signature.' };
  }

  const expected = signZapierPayload(raw, cleanSecret);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, code: 'INVALID_SIGNATURE', reason: 'Zapier HMAC-SHA256 signature mismatch.' };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, code: 'INVALID_JSON', reason: 'Zapier dispatch payload is not valid JSON.' };
  }

  const ts = Number(parsed?.timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > Math.max(30, Number(maxSkewSec) || 300)) {
    return { ok: false, code: 'STALE_TIMESTAMP', reason: 'Zapier dispatch timestamp outside allowed replay window.' };
  }

  const jobId = String(parsed?.job_id || '').trim();
  if (!jobId) {
    return { ok: false, code: 'MISSING_JOB_ID', reason: 'Zapier dispatch payload requires job_id.' };
  }

  return {
    ok: true,
    jobId,
    topicOverride: String(parsed?.topic_override || 'auto').trim() || 'auto',
    dryRun: String(parsed?.dry_run ?? 'false').toLowerCase() === 'true',
    payload: parsed,
  };
}

/**
 * Builds a Zapier-friendly flat JSON payload so every field maps cleanly in Zapier UI.
 */
export function buildZapierEventPayload({
  eventType = ZAPIER_EVENT_TYPES.SHORT_PUBLISHED,
  channelHandle = '@ZenkuroAnime',
  videoId = '',
  youtubeUrl = '',
  title = '',
  animeTitle = '',
  formatId = '',
  hookPattern = 'unknown',
  privacy = '',
  qualityScore = 0,
  hasVoiceover = false,
  durationSec = 0,
  containsSyntheticMedia = true,
  debateCommentPosted = false,
  source = 'github_actions',
  outcomeCode = '',
  reason = '',
  assetHash = '',
  benchQueueSize = null,
  extra = {},
} = {}) {
  const safeUrl = String(youtubeUrl || (videoId ? `https://youtube.com/shorts/${videoId}` : '')).trim();
  return {
    schemaVersion: 'zenkuro-zapier-v1',
    eventType: String(eventType || 'unknown'),
    timestamp: new Date().toISOString(),
    channelHandle: String(channelHandle || '@ZenkuroAnime'),
    source: String(source || 'github_actions'),
    outcomeCode: String(outcomeCode || ''),
    videoId: String(videoId || ''),
    youtubeUrl: safeUrl,
    title: String(title || '').slice(0, 100),
    titleLength: String(title || '').length,
    animeTitle: String(animeTitle || ''),
    formatId: String(formatId || ''),
    hookPattern: String(hookPattern || 'unknown'),
    privacy: String(privacy || ''),
    qualityScore: Number(qualityScore) || 0,
    hasVoiceover: Boolean(hasVoiceover),
    durationSec: Number(durationSec) || 0,
    containsSyntheticMedia: Boolean(containsSyntheticMedia),
    debateCommentPosted: Boolean(debateCommentPosted),
    assetHash: String(assetHash || ''),
    benchQueueSize: benchQueueSize === null || benchQueueSize === undefined ? null : Number(benchQueueSize),
    reason: String(reason || '').slice(0, 300),
    ...extra,
  };
}

/**
 * Validates that an outgoing Zapier webhook URL uses HTTPS.
 */
export function isValidZapierWebhookUrl(url = '') {
  const clean = String(url || '').trim();
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

/**
 * Sends a structured event to a Zapier Catch Hook URL (HTTPS-only, DRY_RUN-safe, never logs secrets).
 */
export async function sendZapierEvent({
  webhookUrl = process.env.ZAPIER_WEBHOOK_URL || '',
  secret = process.env.ZAPIER_WEBHOOK_SECRET || '',
  event = {},
  dryRun = String(process.env.DRY_RUN || 'false').toLowerCase() === 'true',
  timeoutMs = 10000,
  fetchImpl = globalThis.fetch,
} = {}) {
  const cleanUrl = String(webhookUrl || '').trim();
  if (!cleanUrl) {
    return { ok: true, skipped: true, reason: 'ZAPIER_WEBHOOK_URL_NOT_CONFIGURED' };
  }
  if (!isValidZapierWebhookUrl(cleanUrl)) {
    return { ok: false, skipped: true, reason: 'ZAPIER_WEBHOOK_URL_MUST_BE_HTTPS' };
  }

  const rawBody = JSON.stringify(event);
  const sig = signZapierPayload(rawBody, secret);

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      signed: Boolean(sig),
      eventType: event?.eventType || 'unknown',
    };
  }

  if (typeof fetchImpl !== 'function') {
    return { ok: false, reason: 'FETCH_UNAVAILABLE' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1000, Number(timeoutMs) || 10000));
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (sig) headers['X-Zenkuro-Zapier-Signature'] = sig;

    const res = await fetchImpl(cleanUrl, {
      method: 'POST',
      headers,
      body: rawBody,
      signal: controller.signal,
    });
    return {
      ok: Boolean(res?.ok),
      status: Number(res?.status) || 0,
      signed: Boolean(sig),
      eventType: event?.eventType || 'unknown',
    };
  } catch (err) {
    return {
      ok: false,
      reason: String(err?.message || err).slice(0, 180),
      eventType: event?.eventType || 'unknown',
    };
  } finally {
    clearTimeout(timer);
  }
}
