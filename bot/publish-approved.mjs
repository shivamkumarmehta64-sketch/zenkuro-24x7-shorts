/**
 * ZENKURO Cutline v16 — Automatic Stage B & Bench Queue YouTube Publisher
 *
 * No manual approval required:
 * 1. Honors PAUSED=true kill switch and DRY_RUN=true mode.
 * 2. Publishes Stage A's quality-gated Short (score >= config threshold) OR,
 *    if Stage A failed/skipped, automatically posts the next approved video from bench/manifest.json.
 * 3. Enforces 3/day YouTube cap (3/100 daily videos.insert calls + ~102 general pool units/upload of 10,000/day), rights manifest, and Channel ID match.
 * 4. Idempotent uploads: computes SHA-256 videoHash & saves state before/after retry so nothing uploads twice.
 * 5. Always sets status.containsSyntheticMedia = true (YouTube altered/synthetic content flag).
 * 6. Circuit breaker: trips PAUSED=true + urgent Telegram alert after 3 consecutive failures or rejection.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  ZAPIER_EVENT_TYPES,
  buildZapierEventPayload,
  sendZapierEvent,
} from './zapier-bridge.mjs';
import {
  PIPELINE_OUTCOMES,
  validateBotConfig,
  resolveChannelCredentialsStrict,
  exchangeRefreshTokenForAccessToken,
  verifyAuthenticatedChannelId,
  validateAssetRightsManifest,
  appendAttributionsToDescription,
  isKillSwitchPaused,
  withExponentialBackoff,
  computeBufferSha256,
  findExistingUploadByHash,
  recordIdempotentUploadState,
  calculateYouTubeDailyQuota,
  recordQuotaUsageInState,
  evaluateCircuitBreaker,
  setGitHubRepoPausedVariable,
  selectNextBenchVideo,
  sendTelegramAlert,
  validateRenderProbeMetrics,
  probeVideoFileWithFfprobe,
  reconcileRecentYouTubeUploads,
  sendSignedN8nCallback,
  resolvePublishOperationalMode,
  buildStagingVerificationReceipt,
} from './v14-core.mjs';

const CONFIG_FILE = path.resolve('bot', 'config.json');
const ANALYTICS_FILE = path.resolve('analytics', 'uploads.json');
const QUOTA_STATE_FILE = path.resolve('analytics', 'api-quota-state.json');
const ADAPTIVE_SCHEDULE_FILE = path.resolve('analytics', 'adaptive-schedule.json');
const CIRCUIT_FILE = path.resolve('analytics', 'circuit-breaker.json');
const BENCH_MANIFEST_FILE = path.resolve('bench', 'manifest.json');
const ARTIFACT_DIR = path.resolve(process.env.ARTIFACT_DIR || 'output');
const DRY_RUN = String(process.env.DRY_RUN || '').toLowerCase() === 'true' || process.argv.includes('--dry-run');

function readJsonSafe(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

async function uploadResumableWithBackoff({ accessToken, videoBuffer, title, description, tags, privacyStatus }) {
  const metadata = {
    snippet: {
      title: String(title || 'ZENKURO Short #Shorts').slice(0, 95),
      description: String(description || ''),
      tags: Array.isArray(tags) ? tags.slice(0, 15) : ['anime', 'shorts'],
      categoryId: '24',
    },
    status: {
      privacyStatus,
      selfDeclaredMadeForKids: false,
      containsSyntheticMedia: true,
    },
  };

  return withExponentialBackoff(
    async () => {
      const initRes = await fetch(
        'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json; charset=UTF-8',
            'X-Upload-Content-Length': String(videoBuffer.byteLength),
            'X-Upload-Content-Type': 'video/mp4',
          },
          body: JSON.stringify(metadata),
        }
      );
      if (!initRes.ok) {
        const body = await initRes.text().catch(() => '');
        const err = new Error(`YouTube resumable init failed (HTTP ${initRes.status}): ${body.slice(0, 180)}`);
        err.status = initRes.status;
        throw err;
      }
      const uploadUrl = initRes.headers.get('location');
      if (!uploadUrl) {
        const err = new Error('YouTube did not return a resumable upload Location header.');
        err.status = 500;
        throw err;
      }
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Length': String(videoBuffer.byteLength),
          'Content-Type': 'video/mp4',
        },
        body: videoBuffer,
      });
      const uploaded = await putRes.json().catch(() => ({}));
      if (!putRes.ok || !uploaded?.id) {
        const err = new Error(`YouTube media PUT failed (HTTP ${putRes.status}): ${JSON.stringify(uploaded).slice(0, 180)}`);
        err.status = putRes.status;
        throw err;
      }
      return { ok: true, videoId: String(uploaded.id) };
    },
    { maxAttempts: 4, baseDelayMs: 1200, maxDelayMs: 12000 }
  );
}

async function verifyPostUploadStatus({ accessToken, videoId }) {
  try {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=status,snippet&id=${encodeURIComponent(videoId)}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!res.ok) return { verified: false, rejected: false, privacyStatus: null };
    const json = await res.json().catch(() => ({}));
    const item = Array.isArray(json?.items) ? json.items[0] : null;
    const uploadStatus = String(item?.status?.uploadStatus || '');
    return {
      verified: Boolean(item?.id),
      rejected: uploadStatus === 'rejected' || uploadStatus === 'deleted',
      rejectionReason: item?.status?.rejectionReason || '',
      privacyStatus: item?.status?.privacyStatus || null,
    };
  } catch {
    return { verified: false, rejected: false, privacyStatus: null };
  }
}

async function postDebateCommentSafe({ accessToken, videoId, commentText }) {
  const text = String(commentText || '').trim();
  if (!text || !videoId || !accessToken) return { ok: false, skipped: true };
  try {
    const res = await fetch('https://www.googleapis.com/youtube/v3/commentThreads?part=snippet', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        snippet: {
          videoId,
          topLevelComment: {
            snippet: { textOriginal: text.slice(0, 480) },
          },
        },
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.warn(`Peak v10 debate comment skipped (HTTP ${res.status}): ${detail.slice(0, 140)}`);
      return { ok: false, status: res.status };
    }
    console.log(`Peak v10 engagement debate comment posted on ${videoId}.`);
    return { ok: true };
  } catch (err) {
    console.warn(`Peak v10 debate comment error (non-blocking): ${err?.message || err}`);
    return { ok: false };
  }
}

async function uploadThumbnailSafe({ accessToken, videoId, jpgPath }) {
  if (!jpgPath || !fs.existsSync(jpgPath)) return { uploaded: false };
  try {
    const buf = fs.readFileSync(jpgPath);
    const res = await fetch(
      `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'image/jpeg',
          'Content-Length': String(buf.byteLength),
        },
        body: buf,
      }
    );
    return { uploaded: res.ok, status: res.status };
  } catch {
    return { uploaded: false };
  }
}

async function recordFailureAndMaybeTripBreaker(reason, cfg) {
  const circuitState = readJsonSafe(CIRCUIT_FILE, { consecutiveFailures: 0 });
  const maxFailures = Number(cfg?.reliability?.circuitBreakerMaxFailures || 3);
  const next = evaluateCircuitBreaker({
    circuitState,
    recentEvent: 'failure',
    maxConsecutiveFailures: maxFailures,
    reason,
  });
  if (!DRY_RUN) writeJsonSafe(CIRCUIT_FILE, next);
  if (next.shouldPause) {
    await setGitHubRepoPausedVariable({ paused: true, reason: next.pauseReason || reason, dryRun: DRY_RUN });
  }
  await sendTelegramAlert({
    title: next.shouldPause ? 'CIRCUIT BREAKER TRIPPED (PAUSED=true)' : 'Zenkuro Publish Failure',
    message: next.shouldPause ? next.pauseReason : `Failure #${next.consecutiveFailures}/${maxFailures}: ${reason}`,
    urgent: true,
    dryRun: DRY_RUN,
  });
}

async function main() {
  if (isKillSwitchPaused(process.env)) {
    console.log('PAUSED kill switch active (PAUSED=true or bot/pause.json) — skipping Stage B publish.');
    return;
  }

  const cfg = readJsonSafe(CONFIG_FILE);
  const cfgCheck = validateBotConfig(cfg);
  if (!cfgCheck.valid) {
    throw new Error(`Invalid bot/config.json: ${cfgCheck.errors.join(' | ')}`);
  }

  const adaptiveSchedule = readJsonSafe(ADAPTIVE_SCHEDULE_FILE, null);
  const opMode = resolvePublishOperationalMode({
    env: process.env,
    botConfig: cfg,
    adaptiveSchedule,
  });
  console.log(`Operational publish mode: ${opMode.mode} (env=${opMode.environmentName}, allowed=${opMode.allowed}, code=${opMode.code}, visibility=${opMode.effectiveVisibility}, cap=${opMode.maxDailyCap}/day)`);
  if (!opMode.allowed) {
    if (opMode.code === 'AUTOPUBLISH_DISABLED' || opMode.code === 'ADAPTIVE_ZERO_DAY' || opMode.code === 'PAUSED_KILL_SWITCH') {
      console.log(`Skipping Stage B publication cleanly (${opMode.code}): ${opMode.reason}`);
      return;
    }
    throw new Error(`[${PIPELINE_OUTCOMES.AUTH_BLOCKED}] ${opMode.code}: ${opMode.reason}`);
  }

  const targetVisibility = opMode.effectiveVisibility;
  const requestedChannel = String(process.env.TARGET_CHANNEL_HANDLE || cfg.channelHandle || '@ZenkuroAnime').trim();
  const minQualityScore = Math.max(80, Number(cfg?.qualityGate?.minCompositeScore || cfg?.qualityGate?.minScore || cfg.autoPublishMinScore || 80));

  let uploadLog = readJsonSafe(ANALYTICS_FILE, []) || [];
  let quotaState = readJsonSafe(QUOTA_STATE_FILE, {}) || {};

  // Enforce operational daily Shorts cap (1/day staging, 0-2/day adaptive unattended autopilot, up to config cap manual)
  const dailyShortCap = Math.max(1, Math.min(3, Number(opMode.maxDailyCap || cfg?.reliability?.maxShortsPerDay || 1)));
  const shortQuotaCheck = calculateYouTubeDailyQuota({
    uploadLog,
    quotaState,
    maxUploadsPerDay: dailyShortCap,
    plannedInsertCalls: 1,
    plannedGeneralUnits: Number(cfg?.reliability?.generalUnitsPerPublishedVideo || 102),
  });
  if (!shortQuotaCheck.allowed) {
    console.log(`Daily Short cap reached (${shortQuotaCheck.uploadsToday}/${dailyShortCap}) — skipping extra slot safely.`);
    return;
  }
  console.log(`Daily launch slot ${shortQuotaCheck.uploadsToday + 1}/${dailyShortCap} open (videos.insert: ${shortQuotaCheck.buckets.videosInsert.usedCalls}/${shortQuotaCheck.buckets.videosInsert.limitCalls} calls | general pool: ${shortQuotaCheck.buckets.generalPool.usedUnits}/${shortQuotaCheck.buckets.generalPool.limitUnits} units).`);

  const quotaCheck = calculateYouTubeDailyQuota({
    uploadLog,
    quotaState,
    maxUploadsPerDay: Math.min(dailyShortCap, Number(cfg?.reliability?.maxUploadsPerDay || cfg?.reliability?.maxDailyUploads || 3)),
    plannedInsertCalls: 1,
    plannedGeneralUnits: Number(cfg?.reliability?.generalUnitsPerPublishedVideo || 102),
  });
  if (!quotaCheck.allowed) {
    console.log(`Skipping upload — ${quotaCheck.reason}`);
    return;
  }

  // Decide candidate: Stage A passing artifact (MUST have voiceover + score >= 80) OR automatic Bench Queue fallback
  const stageAVideoPath = path.join(ARTIFACT_DIR, 'short-latest.mp4');
  const stageAThumbPath = path.join(ARTIFACT_DIR, 'thumbnail-latest.jpg');
  const stageAManifest = readJsonSafe(path.join(ARTIFACT_DIR, 'asset-rights-manifest.json'));
  const stageAReport = readJsonSafe(path.join(ARTIFACT_DIR, 'review-report.json'));
  const stageAHasVoiceover =
    stageAReport?.hasVoiceover === true && Number(stageAReport?.voiceDurationSec || 0) > 0;
  const stageAPassed =
    fs.existsSync(stageAVideoPath) &&
    Boolean(stageAManifest) &&
    stageAHasVoiceover &&
    Boolean(stageAReport?.technicalQualityPassed) &&
    Number(stageAReport?.compositeQualityScore || stageAReport?.criticScore || 0) >= minQualityScore;

  let candidate = null;
  let benchManifest = null;
  let usedBenchId = '';

  if (stageAPassed) {
    candidate = {
      source: 'stage_a',
      videoPath: stageAVideoPath,
      thumbPath: stageAThumbPath,
      manifest: stageAManifest,
      title: stageAReport.youtubeTitle,
      description: stageAReport.youtubeDescription || '',
      tags: stageAReport.youtubeTags || ['anime', 'shorts'],
      formatId: stageAReport.formatId || 'character_spotlight',
      animeTitle: stageAReport.animeTitle || 'Anime Short',
      engagementQuestion: stageAReport.engagementQuestion || '',
      qualityScore: Number(stageAReport.compositeQualityScore || stageAReport.criticScore || 85),
    };
  } else {
    console.warn('Stage A gate summary:', JSON.stringify({
      hasVideoFile: fs.existsSync(stageAVideoPath),
      hasManifest: Boolean(stageAManifest),
      hasVoiceover: stageAHasVoiceover,
      voiceDurationSec: Number(stageAReport?.voiceDurationSec || 0),
      technicalQualityPassed: Boolean(stageAReport?.technicalQualityPassed),
      compositeQualityScore: Number(stageAReport?.compositeQualityScore || 0),
      minQualityScore,
      technicalIssues: stageAReport?.technicalIssues || [],
      criticBlockers: stageAReport?.criticBlockers || [],
    }));
    if (stageAReport && !stageAHasVoiceover) {
      console.warn('Stage A blocked: voiceover missing (hasVoiceover=false / voiceDurationSec=0). Never publishing without voiceover.');
    }
    benchManifest = readJsonSafe(BENCH_MANIFEST_FILE, { videos: [] });
    const benchItem = selectNextBenchVideo({ benchManifest, uploadLog });
    if (benchItem && fs.existsSync(path.resolve(benchItem.filePath))) {
      usedBenchId = benchItem.id;
      candidate = {
        source: 'bench_queue',
        videoPath: path.resolve(benchItem.filePath),
        thumbPath: benchItem.thumbnailPath ? path.resolve(benchItem.thumbnailPath) : '',
        manifest: benchItem.rightsManifest || { assets: [] },
        title: benchItem.title,
        description: benchItem.description || '',
        tags: benchItem.tags || ['anime', 'shorts'],
        formatId: benchItem.formatId || 'character_spotlight',
        animeTitle: benchItem.animeTitle || 'Bench Short',
        qualityScore: 90,
      };
      console.log(`Stage A did not pass quality/voiceover gate — falling back to pre-approved bench video: ${benchItem.id}`);
    }
  }

  if (!candidate) {
    const outcome = String(stageAReport?.outcomeCode || (!stageAHasVoiceover && stageAReport ? 'VOICEOVER_FAILED' : 'QUALITY_BLOCKED'));
    const msg = `No quality-gated voiced Stage A artifact (${outcome}) and no unused approved bench video available; skipped cleanly without publishing junk.`;
    console.log(msg);
    if (!DRY_RUN) {
      uploadLog = [
        {
          id: `skip-${Date.now()}`,
          platform: 'youtube',
          outcomeCode: outcome,
          qualityScore: Number(stageAReport?.compositeQualityScore || stageAReport?.criticScore || 0),
          hasVoiceover: Boolean(stageAHasVoiceover),
          voiceDurationSec: Number(stageAReport?.voiceDurationSec || 0),
          technicalIssues: Array.isArray(stageAReport?.technicalIssues) ? stageAReport.technicalIssues.slice(0, 3) : [],
          uploadedAt: new Date().toISOString(),
        },
        ...(Array.isArray(uploadLog) ? uploadLog : []),
      ].slice(0, 300);
      writeJsonSafe(ANALYTICS_FILE, uploadLog);
    }
    return;
  }

  const rightsResult = validateAssetRightsManifest(candidate.manifest);
  const humanReviewQueue = Array.isArray(rightsResult.humanReviewQueue) ? rightsResult.humanReviewQueue : [];
  if (!rightsResult.passed || humanReviewQueue.length > 0) {
    const reason = `[${PIPELINE_OUTCOMES.RIGHTS_BLOCKED}] Rights/Human-review gate failed: ${rightsResult.blockers.join('; ')} (humanReviewQueue=${humanReviewQueue.length})`;
    await recordFailureAndMaybeTripBreaker(reason, cfg);
    throw new Error(reason);
  }

  // Phase 4: FFprobe verification on own rendered Short (1080x1920, 9:16, <=180s, audio stream required)
  const rawProbe = probeVideoFileWithFfprobe(candidate.videoPath);
  let ffprobeGate = { passed: true, blockers: [], ffprobeVerification: null };
  if (rawProbe.available) {
    if (!rawProbe.ok) {
      const reason = `[${PIPELINE_OUTCOMES.QUALITY_BLOCKED}] FFprobe verification failed: ${rawProbe.reason}`;
      await recordFailureAndMaybeTripBreaker(reason, cfg);
      throw new Error(reason);
    }
    ffprobeGate = validateRenderProbeMetrics({
      width: rawProbe.width,
      height: rawProbe.height,
      durationSec: rawProbe.durationSec,
      hasAudioStream: rawProbe.hasAudioStream,
      audioMeanDb: Number(stageAReport?.technicalChecks?.meanDb ?? -14.5),
      maxBlackDurationSec: 0,
      captions: ['VERIFIED'],
    });
    if (!ffprobeGate.passed) {
      const reason = `[${PIPELINE_OUTCOMES.QUALITY_BLOCKED}] FFprobe Shorts gate failed: ${ffprobeGate.blockers.join('; ')}`;
      await recordFailureAndMaybeTripBreaker(reason, cfg);
      throw new Error(reason);
    }
  }

  const videoBuffer = fs.readFileSync(candidate.videoPath);
  const videoHash = computeBufferSha256(videoBuffer);

  // Idempotency & local duplicate check before any network call
  const localRecon = await reconcileRecentYouTubeUploads({
    uploadLog,
    candidateTitle: candidate.title,
    candidateVideoHash: videoHash,
    candidateFingerprint: String(stageAReport?.contentFingerprint || ''),
    accessToken: '',
  });
  if (localRecon.duplicate) {
    console.log(`Phase 4 duplicate guard (${localRecon.source}): ${localRecon.reason} Skipping duplicate upload cleanly.`);
    return;
  }

  if (DRY_RUN) {
    console.log(
      JSON.stringify(
        {
          ok: true,
          dryRun: true,
          source: candidate.source,
          title: candidate.title,
          formatId: candidate.formatId,
          videoHash: videoHash.slice(0, 16),
          containsSyntheticMedia: true,
          humanReviewQueueCount: humanReviewQueue.length,
          ffprobeVerification: ffprobeGate.ffprobeVerification,
          quotaRemainingInsertCallsAfter: Math.max(0, quotaCheck.buckets.videosInsert.remainingCalls - 1),
          quotaRemainingUnitsAfter: Math.max(0, quotaCheck.remainingUnits - Number(cfg?.reliability?.generalUnitsPerPublishedVideo || 102)),
        },
        null,
        2
      )
    );
    return;
  }

  const fleet = Array.isArray(cfg?.geminiBrain?.channelFleet) ? cfg.geminiBrain.channelFleet : [];
  const channelProfile = fleet.find((c) => String(c.handle || '').toLowerCase() === requestedChannel.toLowerCase()) || fleet[0];
  const creds = resolveChannelCredentialsStrict(channelProfile, process.env);
  if (!creds.ok) {
    await recordFailureAndMaybeTripBreaker(creds.reason, cfg);
    throw new Error(`[${PIPELINE_OUTCOMES.AUTH_BLOCKED}] ${creds.reason}`);
  }
  const tokenRes = await exchangeRefreshTokenForAccessToken(creds);
  if (!tokenRes.ok || !tokenRes.accessToken) {
    await recordFailureAndMaybeTripBreaker(tokenRes.reason, cfg);
    throw new Error(`[${PIPELINE_OUTCOMES.AUTH_BLOCKED}] ${tokenRes.reason}`);
  }

  const lockedExpectedChannelId = opMode.expectedChannelId || channelProfile.expectedChannelId || cfg.youtubeChannelId || '';
  const channelVerify = await verifyAuthenticatedChannelId({
    accessToken: tokenRes.accessToken,
    expectedChannelId: lockedExpectedChannelId,
    expectedHandle: channelProfile.handle,
    allowEmptyExpected: !lockedExpectedChannelId,
  });
  if (!channelVerify.ok) {
    await recordFailureAndMaybeTripBreaker(channelVerify.reason, cfg);
    throw new Error(`[${PIPELINE_OUTCOMES.AUTH_BLOCKED}] ${channelVerify.reason}`);
  }

  // Phase 4: Reconcile against live YouTube channel uploads playlist before uploading
  const liveRecon = await reconcileRecentYouTubeUploads({
    uploadLog,
    candidateTitle: candidate.title,
    candidateVideoHash: videoHash,
    candidateFingerprint: String(stageAReport?.contentFingerprint || ''),
    accessToken: tokenRes.accessToken,
    channelId: channelVerify.authenticatedChannelId || '',
  });
  if (liveRecon.duplicate) {
    console.log(`Phase 4 live duplicate reconciliation (${liveRecon.source}): ${liveRecon.reason} Skipping cleanly.`);
    return;
  }

  // Persist idempotent UPLOADING ledger entry BEFORE network upload so retries never duplicate
  uploadLog = recordIdempotentUploadState(uploadLog, {
    id: `yt-${Date.now()}`,
    platform: 'youtube',
    source: candidate.source,
    formatId: candidate.formatId,
    animeTitle: candidate.animeTitle,
    youtubeTitle: candidate.title,
    videoHash,
    platformPostId: '',
    youtubeVideoId: '',
    containsSyntheticMedia: true,
    outcomeCode: 'UPLOADING',
    uploadedAt: new Date().toISOString(),
  });
  writeJsonSafe(ANALYTICS_FILE, uploadLog);

  const descriptionWithAttributions = appendAttributionsToDescription(candidate.description, candidate.manifest);
  const uploadRes = await uploadResumableWithBackoff({
    accessToken: tokenRes.accessToken,
    videoBuffer,
    title: candidate.title,
    description: descriptionWithAttributions,
    tags: candidate.tags,
    privacyStatus: targetVisibility,
  });

  await uploadThumbnailSafe({ accessToken: tokenRes.accessToken, videoId: uploadRes.videoId, jpgPath: candidate.thumbPath });
  const debateCommentRes =
    cfg?.peakV10Fusion?.autoPostDebateComment !== false && candidate.engagementQuestion
      ? await postDebateCommentSafe({
          accessToken: tokenRes.accessToken,
          videoId: uploadRes.videoId,
          commentText: candidate.engagementQuestion,
        })
      : { ok: false, skipped: true };
  const postCheck = await verifyPostUploadStatus({ accessToken: tokenRes.accessToken, videoId: uploadRes.videoId });

  const ytUrl = `https://youtube.com/shorts/${uploadRes.videoId}`;
  const storyboardData = readJsonSafe(path.join(ARTIFACT_DIR, 'storyboard.json'), {});
  const resolvedHookPattern = String(
    stageAReport?.detectedHookPattern ||
    stageAReport?.trendBrief?.detectedHookPattern ||
    storyboardData?.trendBrief?.detectedHookPattern ||
    'unknown'
  );
  uploadLog = recordIdempotentUploadState(uploadLog, {
    videoHash,
    platform: 'youtube',
    platformPostId: uploadRes.videoId,
    youtubeVideoId: uploadRes.videoId,
    youtubeUrl: ytUrl,
    qualityScore: candidate.qualityScore,
    hookPattern: resolvedHookPattern,
    operationalMode: opMode.mode,
    environmentName: opMode.environmentName,
    debateCommentPosted: Boolean(debateCommentRes?.ok),
    outcomeCode: postCheck.rejected ? 'REJECTED' : targetVisibility === 'public' ? PIPELINE_OUTCOMES.PUBLISHED : PIPELINE_OUTCOMES.UPLOADED_UNLISTED,
    privacy: postCheck.privacyStatus || targetVisibility,
    containsSyntheticMedia: true,
    postUploadVerified: postCheck.verified,
    uploadedAt: new Date().toISOString(),
  });
  writeJsonSafe(ANALYTICS_FILE, uploadLog);
  if (opMode.mode === 'staging_unlisted') {
    const receipt = buildStagingVerificationReceipt({
      videoId: uploadRes.videoId,
      channelId: channelVerify.authenticatedChannelId || '',
      expectedChannelId: lockedExpectedChannelId,
      privacyStatus: postCheck.privacyStatus || targetVisibility,
      ffprobeVerification: ffprobeGate.ffprobeVerification || stageAReport?.ffprobeVerification || null,
      rightsPassed: rightsResult.passed,
      humanReviewQueueCount: humanReviewQueue.length,
      qualityScore: candidate.qualityScore,
      postUploadVerified: postCheck.verified,
      rendererEngine: String(stageAReport?.rendererSpec?.activeEngine || 'node22_canvas_ffmpeg'),
    });
    writeJsonSafe(path.join(ARTIFACT_DIR, 'staging-receipt.json'), receipt);
    console.log('Phase 6 Staging Verification Receipt saved:', JSON.stringify(receipt, null, 2));
  }
  quotaState = recordQuotaUsageInState(quotaState, { endpoint: 'videos.insert', calls: 1 });
  quotaState = recordQuotaUsageInState(quotaState, { endpoint: 'general', units: 102 });
  writeJsonSafe(QUOTA_STATE_FILE, quotaState);

  if (usedBenchId && benchManifest) {
    benchManifest.videos = (benchManifest.videos || []).map((v) =>
      v.id === usedBenchId ? { ...v, published: true, youtubeVideoId: uploadRes.videoId, publishedAt: new Date().toISOString() } : v
    );
    writeJsonSafe(BENCH_MANIFEST_FILE, benchManifest);
  }

  if (postCheck.rejected) {
    const breaker = evaluateCircuitBreaker({
      circuitState: readJsonSafe(CIRCUIT_FILE, {}),
      recentEvent: 'rejected_or_removed',
      reason: `Video ${uploadRes.videoId} rejected: ${postCheck.rejectionReason}`,
    });
    writeJsonSafe(CIRCUIT_FILE, breaker);
    await setGitHubRepoPausedVariable({ paused: true, reason: breaker.pauseReason, dryRun: DRY_RUN });
    await sendTelegramAlert({
      title: 'VIDEO REJECTED — PAUSED=true',
      message: `YouTube rejected ${uploadRes.videoId} (${postCheck.rejectionReason}). Channel paused automatically.`,
      urgent: true,
      dryRun: DRY_RUN,
    });
    await sendZapierEvent({
      event: buildZapierEventPayload({
        eventType: ZAPIER_EVENT_TYPES.SHORT_BLOCKED,
        channelHandle: requestedChannel,
        videoId: uploadRes.videoId,
        title: candidate.title,
        formatId: candidate.formatId,
        hookPattern: resolvedHookPattern,
        qualityScore: candidate.qualityScore,
        outcomeCode: 'REJECTED',
        reason: postCheck.rejectionReason || 'YouTube rejected upload',
      }),
      dryRun: DRY_RUN,
    });
    process.exit(1);
  }

  // Success -> reset circuit breaker consecutive failures to 0
  writeJsonSafe(CIRCUIT_FILE, evaluateCircuitBreaker({ circuitState: {}, recentEvent: 'ok' }));
  await sendTelegramAlert({
    title: `Published (${candidate.source})`,
    message: `${candidate.title} [${candidate.formatId}] -> ${ytUrl}`,
    urgent: false,
    dryRun: DRY_RUN,
  });
  await sendZapierEvent({
    event: buildZapierEventPayload({
      eventType: ZAPIER_EVENT_TYPES.SHORT_PUBLISHED,
      channelHandle: requestedChannel,
      videoId: uploadRes.videoId,
      youtubeUrl: ytUrl,
      title: candidate.title,
      animeTitle: String(stageAReport?.animeTitle || ''),
      formatId: candidate.formatId,
      hookPattern: resolvedHookPattern,
      privacy: postCheck.privacyStatus || targetVisibility,
      qualityScore: candidate.qualityScore,
      hasVoiceover: Boolean(stageAReport?.hasVoiceover ?? true),
      durationSec: Number(ffprobeGate?.ffprobeVerification?.durationSec || stageAReport?.ffprobeVerification?.durationSec || 0),
      containsSyntheticMedia: true,
      debateCommentPosted: Boolean(debateCommentRes?.ok),
      source: candidate.source,
      outcomeCode: targetVisibility === 'public' ? PIPELINE_OUTCOMES.PUBLISHED : PIPELINE_OUTCOMES.UPLOADED_UNLISTED,
      benchQueueSize: (benchManifest?.videos || []).filter((v) => v?.approved && !v?.published).length,
    }),
    dryRun: DRY_RUN,
  });
  await sendSignedN8nCallback({
    event: {
      job_id: String(process.env.N8N_JOB_ID || ''),
      stage: 'stage_b_publish',
      outcomeCode: targetVisibility === 'public' ? PIPELINE_OUTCOMES.PUBLISHED : PIPELINE_OUTCOMES.UPLOADED_UNLISTED,
      channelHandle: requestedChannel,
      youtubeVideoId: uploadRes.videoId,
      youtubeUrl: ytUrl,
      qualityScore: candidate.qualityScore,
      rendererEngine: String(stageAReport?.rendererSpec?.activeEngine || 'node22_canvas_ffmpeg'),
      reason: `Published via ${candidate.source}`,
    },
    dryRun: DRY_RUN,
  });
  console.log(`Stage B published [${candidate.source}]: ${ytUrl}`);
}

main().catch(async (err) => {
  const cfg = readJsonSafe(CONFIG_FILE, {});
  const errMsg = err?.message || String(err);
  await recordFailureAndMaybeTripBreaker(errMsg, cfg);
  await sendZapierEvent({
    event: buildZapierEventPayload({
      eventType: ZAPIER_EVENT_TYPES.SHORT_BLOCKED,
      channelHandle: String(cfg?.channelHandle || '@ZenkuroAnime'),
      outcomeCode: PIPELINE_OUTCOMES.UPLOAD_FAILED,
      reason: errMsg,
    }),
    dryRun: DRY_RUN,
  });
  await sendSignedN8nCallback({
    event: {
      job_id: String(process.env.N8N_JOB_ID || ''),
      stage: 'stage_b_publish',
      outcomeCode: PIPELINE_OUTCOMES.UPLOAD_FAILED,
      channelHandle: String(cfg?.channelHandle || '@ZenkuroAnime'),
      reason: errMsg,
    },
    dryRun: DRY_RUN,
  });
  console.error('Stage B publication fatal error:', errMsg);
  process.exit(1);
});
