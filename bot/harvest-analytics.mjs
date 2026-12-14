/**
 * ZENKURO Autopilot V2 (Phase 8) — 2h / 24h / 48h / 7d Analytics Harvester & Adaptive Scheduler
 *
 * Strictly isolates bot upload performance in analytics/bot-performance-memory.json
 * (never contaminates analytics/creator-editing-memory.json), updates analytics/adaptive-schedule.json
 * (0-2 Shorts/day evidence-driven cadence), and notifies n8n with a signed callback.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  isKillSwitchPaused,
  resolveChannelCredentialsStrict,
  exchangeRefreshTokenForAccessToken,
  recordQuotaUsageInState,
  identifyDueAnalyticsCheckpoints,
  recordIsolatedAnalyticsSnapshot,
  computeAdaptivePublishingCadence,
  sendSignedN8nCallback,
} from './v14-core.mjs';

const CONFIG_FILE = path.resolve('bot', 'config.json');
const UPLOADS_FILE = path.resolve('analytics', 'uploads.json');
const BOT_MEMORY_FILE = path.resolve('analytics', 'bot-performance-memory.json');
const CREATOR_MEMORY_FILE = path.resolve('analytics', 'creator-editing-memory.json');
const ADAPTIVE_SCHEDULE_FILE = path.resolve('analytics', 'adaptive-schedule.json');
const QUOTA_STATE_FILE = path.resolve('analytics', 'api-quota-state.json');
const CIRCUIT_FILE = path.resolve('analytics', 'circuit-breaker.json');
const DRY_RUN = String(process.env.DRY_RUN || '').toLowerCase() === 'true' || process.argv.includes('--dry-run');

function readJsonSafe(p, fallback) {
  try {
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonSafe(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

async function fetchVideoPublicStats({ videoId, accessToken, apiKey }) {
  const params = new URLSearchParams({ part: 'statistics', id: videoId });
  if (apiKey && !accessToken) params.set('key', apiKey);
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params.toString()}`, { headers });
  if (!res.ok) return null;
  const json = await res.json().catch(() => ({}));
  const st = json?.items?.[0]?.statistics;
  if (!st) return null;
  return {
    views: Number(st.viewCount || 0),
    likes: Number(st.likeCount || 0),
    comments: Number(st.commentCount || 0),
  };
}

async function main() {
  const paused = isKillSwitchPaused(process.env);
  const cfg = readJsonSafe(CONFIG_FILE, {});
  const uploadLog = readJsonSafe(UPLOADS_FILE, []);
  let botMemory = readJsonSafe(BOT_MEMORY_FILE, { storeType: 'bot_performance_memory', videos: {} });
  const creatorMemory = readJsonSafe(CREATOR_MEMORY_FILE, { storeType: 'creator_editing_memory', videos: {} });
  let quotaState = readJsonSafe(QUOTA_STATE_FILE, {});
  const circuit = readJsonSafe(CIRCUIT_FILE, {});

  const due = identifyDueAnalyticsCheckpoints({ uploadLog, botMemoryStore: botMemory });
  let harvestedCount = 0;

  if (!DRY_RUN && !paused && due.length > 0) {
    const primaryProfile = cfg?.geminiBrain?.channelFleet?.[0] || {
      handle: cfg?.channelHandle || '@ZenkuroAnime',
      refreshTokenSecretName: 'YT_REFRESH_TOKEN',
    };
    const creds = resolveChannelCredentialsStrict(primaryProfile, process.env);
    let accessToken = '';
    if (creds.ok) {
      const tok = await exchangeRefreshTokenForAccessToken(creds);
      if (tok.ok && tok.accessToken) accessToken = tok.accessToken;
    }
    const apiKey = String(process.env.YOUTUBE_API_KEY || '').trim();
    if (accessToken || apiKey) {
      for (const item of due.slice(0, 20)) {
        const stats = await fetchVideoPublicStats({ videoId: item.videoId, accessToken, apiKey }).catch(() => null);
        quotaState = recordQuotaUsageInState(quotaState, { endpoint: 'general', units: 1 });
        if (!stats) continue;
        const vph = item.ageHours > 0 ? stats.views / item.ageHours : stats.views;
        const rec = recordIsolatedAnalyticsSnapshot({
          botMemoryStore: botMemory,
          creatorMemoryStore: creatorMemory,
          uploadRecord: item,
          checkpointLabel: item.checkpointLabel,
          metrics: { ...stats, viewsPerHour: vph },
          dataSource: 'bot_autopilot',
        });
        botMemory = rec.botMemoryStore;
        harvestedCount += 1;
      }
    }
  }

  const adaptiveSchedule = computeAdaptivePublishingCadence({
    botMemoryStore: botMemory,
    uploadLog,
    currentSoftMix: cfg?.trendResearch?.softFranchiseMix,
    paused,
    circuitBreakerTripped: Boolean(circuit?.shouldPause),
    minDailyCap: 0,
    maxDailyCap: Math.min(2, Number(cfg?.reliability?.maxShortsPerDay || 2)),
    baseDailyCap: 1,
  });

  if (!DRY_RUN) {
    writeJsonSafe(BOT_MEMORY_FILE, botMemory);
    writeJsonSafe(ADAPTIVE_SCHEDULE_FILE, adaptiveSchedule);
    writeJsonSafe(QUOTA_STATE_FILE, quotaState);
  }

  await sendSignedN8nCallback({
    event: {
      job_id: `analytics-${Date.now()}`,
      stage: 'phase8_analytics_feedback',
      outcomeCode: 'ANALYTICS_UPDATED',
      channelHandle: String(cfg?.channelHandle || '@ZenkuroAnime'),
      reason: adaptiveSchedule.reason,
    },
    dryRun: DRY_RUN,
  }).catch(() => {});

  console.log(
    JSON.stringify(
      {
        ok: true,
        dryRun: DRY_RUN,
        dueCheckpoints: due.length,
        harvestedCount,
        recommendedDailyCap: adaptiveSchedule.recommendedDailyCap,
        tier: adaptiveSchedule.tier,
        updatedSoftFranchiseMix: adaptiveSchedule.updatedSoftFranchiseMix,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('Phase 8 analytics harvest failed:', err?.message || err);
  process.exit(1);
});
