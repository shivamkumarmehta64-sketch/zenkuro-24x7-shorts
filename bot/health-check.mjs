/**
 * ZENKURO Daily Health Check (Unattended 30+ Day Guard)
 * 1. Test-refreshes Google OAuth token (without printing secrets)
 * 2. Checks YouTube daily quota & 3-upload cap
 * 3. Confirms last successful upload was < 36 hours ago
 * 4. Checks GitHub workflows for disabled_inactivity and re-enables them via GitHub API
 * 5. Checks recent uploads for YouTube rejected/removed status -> trips PAUSED=true circuit breaker
 * 6. Sends daily one-line Telegram status (and urgent alert on any failure)
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  validateBotConfig,
  resolveChannelCredentialsStrict,
  exchangeRefreshTokenForAccessToken,
  calculateYouTubeDailyQuota,
  evaluateCircuitBreaker,
  evaluateNoUploadStreak,
  setGitHubRepoPausedVariable,
  clearPauseFile,
  sendTelegramAlert,
  isKillSwitchPaused,
  withExponentialBackoff,
} from './v14-core.mjs';

const CONFIG_FILE = path.resolve('bot', 'config.json');
const UPLOADS_FILE = path.resolve('analytics', 'uploads.json');
const CIRCUIT_FILE = path.resolve('analytics', 'circuit-breaker.json');
const DRY_RUN = String(process.env.DRY_RUN || '').toLowerCase() === 'true' || process.argv.includes('--dry-run');
const RESUME_REQUESTED = String(process.env.RESUME_BOT || '').toLowerCase() === 'true' || process.argv.includes('--resume');

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function checkAndReenableWorkflows({ repo, token, dryRun }) {
  if (dryRun || !repo || !token || !repo.includes('/')) {
    return { checked: false, reenabled: [], reason: dryRun ? 'DRY_RUN' : 'MISSING_GITHUB_TOKEN' };
  }
  const [owner, name] = repo.split('/');
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'zenkuro-health-check',
  };
  const listRes = await withExponentialBackoff(() =>
    fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/actions/workflows`, {
      headers,
    })
  );
  if (!listRes.ok) {
    return { checked: false, reenabled: [], error: `GitHub workflows API HTTP ${listRes.status}` };
  }
  const data = await listRes.json().catch(() => ({}));
  const workflows = Array.isArray(data?.workflows) ? data.workflows : [];
  const reenabled = [];
  for (const wf of workflows) {
    if (wf.state === 'disabled_inactivity') {
      const enableRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/actions/workflows/${wf.id}/enable`,
        { method: 'PUT', headers }
      );
      if (enableRes.ok || enableRes.status === 204) {
        reenabled.push(wf.path || wf.name);
      }
    }
  }
  return { checked: true, totalWorkflows: workflows.length, reenabled };
}

async function detectRejectedOrRemovedVideos({ accessToken, uploadLog }) {
  const recentIds = (Array.isArray(uploadLog) ? uploadLog : [])
    .slice(0, 5)
    .map((u) => String(u?.platformPostId || u?.youtubeVideoId || '').trim())
    .filter((id) => /^[a-zA-Z0-9_-]{8,20}$/.test(id));
  if (!accessToken || recentIds.length === 0) return { rejected: [] };
  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?part=status&id=${encodeURIComponent(recentIds.join(','))}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) return { rejected: [], apiStatus: res.status };
  const json = await res.json().catch(() => ({}));
  const byId = new Map((json?.items || []).map((i) => [String(i.id), i.status || {}]));
  const rejected = [];
  for (const id of recentIds) {
    const st = byId.get(id);
    if (!st) {
      rejected.push({ id, reason: 'removed_or_deleted' });
    } else if (st.uploadStatus === 'rejected' || st.uploadStatus === 'deleted') {
      rejected.push({ id, reason: st.rejectionReason || st.uploadStatus });
    }
  }
  return { rejected };
}

async function main() {
  const cfg = readJsonSafe(CONFIG_FILE, {});
  const cfgCheck = validateBotConfig(cfg);
  if (!cfgCheck.valid) {
    throw new Error(`Invalid bot/config.json: ${cfgCheck.errors.join(' | ')}`);
  }

  if (RESUME_REQUESTED) {
    if (!DRY_RUN) {
      clearPauseFile();
      fs.mkdirSync(path.dirname(CIRCUIT_FILE), { recursive: true });
      fs.writeFileSync(
        CIRCUIT_FILE,
        JSON.stringify(evaluateCircuitBreaker({ circuitState: {}, recentEvent: 'ok' }), null, 2) + '\n',
        'utf8'
      );
      await setGitHubRepoPausedVariable({ paused: false, dryRun: DRY_RUN });
    }
    const tgResume = await sendTelegramAlert({
      title: `Zenkuro Resumed (${cfg.channelHandle})`,
      message: 'Pause state (bot/pause.json) and circuit breaker cleared via resume workflow input.',
      urgent: false,
      dryRun: DRY_RUN,
    });
    console.log(JSON.stringify({ ok: true, resumed: true, dryRun: DRY_RUN, telegram: tgResume }, null, 2));
    return;
  }

  const paused = isKillSwitchPaused(process.env);
  const uploadLog = readJsonSafe(UPLOADS_FILE, []);
  const circuitState = readJsonSafe(CIRCUIT_FILE, { consecutiveFailures: 0 });
  const maxStaleHours = Number(cfg?.reliability?.maxHoursSinceLastUpload || 36);
  const maxConsecutiveFailures = Number(cfg?.reliability?.circuitBreakerMaxFailures || 3);

  const issues = [];
  const warnings = [];
  let oauthOk = false;
  let accessToken = '';

  const activeChannel =
    (cfg?.geminiBrain?.channelFleet || []).find((c) => c.active === true) ||
    cfg?.geminiBrain?.channelFleet?.[0];

  if (DRY_RUN) {
    oauthOk = true;
  } else {
    const creds = resolveChannelCredentialsStrict(activeChannel, process.env);
    if (!creds.ok) {
      issues.push(`OAuth credentials missing: ${creds.reason}`);
    } else {
      const tokenRes = await exchangeRefreshTokenForAccessToken(creds);
      if (!tokenRes.ok || !tokenRes.accessToken) {
        issues.push(`OAuth token refresh failed: ${tokenRes.reason}`);
      } else {
        oauthOk = true;
        accessToken = tokenRes.accessToken;
      }
    }
  }

  // Quota check
  const quota = calculateYouTubeDailyQuota({
    uploadLog,
    maxUploadsPerDay: Number(cfg?.reliability?.maxUploadsPerDay || cfg?.reliability?.maxDailyUploads || 3),
  });
  if (!quota.allowed) {
    warnings.push(`Quota/Cap notice: ${quota.reason}`);
  }

  // Consecutive no-upload runs check (warn >= 3, critical >= 7)
  const noUploadStreak = evaluateNoUploadStreak({
    uploadLog,
    warnThreshold: 3,
    criticalThreshold: 7,
  });
  if (noUploadStreak.severity === 'CRITICAL') {
    issues.push(noUploadStreak.message);
  } else if (noUploadStreak.severity === 'WARN') {
    warnings.push(noUploadStreak.message);
  }

  // Last successful upload < 36 hours check
  const lastSuccess = (Array.isArray(uploadLog) ? uploadLog : []).find((u) => {
    const id = String(u?.platformPostId || u?.youtubeVideoId || '').trim();
    return Boolean(id) || u?.outcomeCode === 'PUBLISHED' || u?.outcomeCode === 'UPLOADED_UNLISTED';
  });
  let hoursSinceLastUpload = null;
  if (lastSuccess?.uploadedAt) {
    hoursSinceLastUpload = Number(((Date.now() - Date.parse(lastSuccess.uploadedAt)) / 3600000).toFixed(1));
    if (hoursSinceLastUpload > maxStaleHours && !paused) {
      issues.push(`Last successful upload was ${hoursSinceLastUpload}h ago (> ${maxStaleHours}h threshold).`);
    }
  }

  // Re-enable disabled_inactivity workflows via GitHub API
  const wfCheck = await checkAndReenableWorkflows({
    repo: String(process.env.GITHUB_REPOSITORY || '').trim(),
    token: String(process.env.REPO_ADMIN_TOKEN || process.env.GITHUB_TOKEN || '').trim(),
    dryRun: DRY_RUN,
  });
  if (wfCheck.error) issues.push(wfCheck.error);

  // Check if any recent video was rejected/removed by YouTube -> trip circuit breaker
  let trippedPause = false;
  if (!DRY_RUN && accessToken) {
    const rejectCheck = await detectRejectedOrRemovedVideos({ accessToken, uploadLog });
    if (rejectCheck.rejected.length > 0) {
      const detail = rejectCheck.rejected.map((r) => `${r.id} (${r.reason})`).join(', ');
      issues.push(`YouTube rejected/removed video(s): ${detail}`);
      const nextCircuit = evaluateCircuitBreaker({
        circuitState,
        recentEvent: 'rejected_or_removed',
        maxConsecutiveFailures,
        reason: detail,
      });
      fs.mkdirSync(path.dirname(CIRCUIT_FILE), { recursive: true });
      fs.writeFileSync(CIRCUIT_FILE, JSON.stringify(nextCircuit, null, 2), 'utf8');
      await setGitHubRepoPausedVariable({ paused: true, reason: detail, dryRun: DRY_RUN });
      trippedPause = true;
    }
  }

  const summaryLine = [
    `PAUSED=${paused || trippedPause}`,
    `OAuth=${oauthOk ? 'OK' : 'FAIL'}`,
    `Uploads=${quota.uploadsToday}/${quota.maxUploadsPerDay} (insert=${quota.buckets.videosInsert.usedCalls}/${quota.buckets.videosInsert.limitCalls}, search=${quota.buckets.searchList.usedCalls}/${quota.buckets.searchList.limitCalls}, pool=${quota.estimatedUsedUnits}/${quota.dailyLimit})`,
    `LastUpload=${hoursSinceLastUpload === null ? 'none' : `${hoursSinceLastUpload}h ago`}`,
    `NoUploadStreak=${noUploadStreak.consecutiveNoUploadRuns} (${noUploadStreak.severity})`,
    `Reenabled=${wfCheck.reenabled?.length || 0}`,
    `Issues=${issues.length}`,
  ].join(' | ');

  const allNotes = [...issues, ...warnings];
  const tg = await sendTelegramAlert({
    title: `Zenkuro Daily Health (${cfg.channelHandle})`,
    message: allNotes.length > 0 ? `${summaryLine} — ${allNotes.join('; ')}` : summaryLine,
    urgent: issues.length > 0 || trippedPause,
    dryRun: DRY_RUN,
  });

  console.log(
    JSON.stringify({ ok: issues.length === 0, dryRun: DRY_RUN, summaryLine, noUploadStreak, warnings, issues, wfCheck, telegram: tg }, null, 2)
  );
  if (issues.length > 0 && !DRY_RUN) {
    process.exit(1);
  }
}

main().catch(async (err) => {
  await sendTelegramAlert({
    title: 'Zenkuro Health-Check CRASH',
    message: err?.message || String(err),
    urgent: true,
    dryRun: DRY_RUN,
  });
  console.error('Health check failed:', err?.message || err);
  process.exit(1);
});
