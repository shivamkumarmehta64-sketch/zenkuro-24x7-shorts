/**
 * ZENKURO Cutline v14 — Stage B Approved Publication Runner
 *
 * Strictly manual workflow_dispatch ONLY.
 * Validates:
 * 1. Explicit human approval confirmation ("APPROVE_PUBLISH")
 * 2. Downloaded Stage A artifact files (short-latest.mp4, thumbnail-latest.jpg, asset-rights-manifest.json, review-report.json)
 * 3. Canonical Asset Rights Manifest verification + automatic description attribution preservation
 * 4. Fail-closed multi-channel OAuth + live YouTube Channel ID match (zero token fallback!)
 * 5. Duplicate fingerprint & mandatory channel-specific 24h daily cap (NO FORCE_RUN bypass!)
 * 6. Uploads video + custom thumbnail + post-upload verification; EXITS NON-ZERO on failure!
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  PIPELINE_OUTCOMES,
  validateBotConfig,
  resolveChannelCredentialsStrict,
  exchangeRefreshTokenForAccessToken,
  verifyAuthenticatedChannelId,
  validateAssetRightsManifest,
  appendAttributionsToDescription,
  checkDuplicateAndDailyCap,
  evaluateStageBApproval,
} from './v14-core.mjs';

const CONFIG_FILE = path.resolve('bot', 'config.json');
const ANALYTICS_FILE = path.resolve('analytics', 'uploads.json');
const ARTIFACT_DIR = path.resolve(process.env.ARTIFACT_DIR || 'output');

function readJsonSafe(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function uploadResumableWithRetry({ accessToken, videoPath, title, description, tags, privacyStatus }) {
  const videoBuffer = fs.readFileSync(videoPath);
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
    },
  };

  let lastError = 'Unknown upload error';
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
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
        lastError = `YouTube resumable init failed (HTTP ${initRes.status}): ${body.slice(0, 180)}`;
        if (initRes.status >= 400 && initRes.status < 500 && initRes.status !== 429) break;
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        continue;
      }
      const uploadUrl = initRes.headers.get('location');
      if (!uploadUrl) {
        lastError = 'YouTube did not return a resumable upload Location header.';
        break;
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
        lastError = `YouTube media PUT failed (HTTP ${putRes.status}): ${JSON.stringify(uploaded).slice(0, 180)}`;
        if (putRes.status >= 400 && putRes.status < 500 && putRes.status !== 429) break;
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        continue;
      }
      return { ok: true, videoId: String(uploaded.id) };
    } catch (err) {
      lastError = `Upload attempt ${attempt} error: ${err?.message || err}`;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  return { ok: false, videoId: '', error: lastError };
}

async function verifyPostUploadStatus({ accessToken, videoId }) {
  try {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=status,snippet&id=${encodeURIComponent(videoId)}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!res.ok) return { verified: false, privacyStatus: null, channelId: null };
    const json = await res.json().catch(() => ({}));
    const item = Array.isArray(json?.items) ? json.items[0] : null;
    return {
      verified: Boolean(item?.id),
      privacyStatus: item?.status?.privacyStatus || null,
      channelId: item?.snippet?.channelId || null,
    };
  } catch {
    return { verified: false, privacyStatus: null, channelId: null };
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

async function main() {
  const cfg = readJsonSafe(CONFIG_FILE);
  const cfgCheck = validateBotConfig(cfg);
  if (!cfgCheck.valid) {
    throw new Error(`Invalid bot/config.json: ${cfgCheck.errors.join(' | ')}`);
  }

  const approvalConfirmation = String(process.env.APPROVAL_CONFIRMATION || '').trim();
  const targetVisibility = String(process.env.TARGET_VISIBILITY || 'unlisted').trim();
  const requestedChannel = String(process.env.TARGET_CHANNEL_HANDLE || cfg.channelHandle || '@ZenkuroAnime').trim();
  const requestedFormat = String(process.env.TARGET_FORMAT || 'auto').trim();

  const wantLongForm =
    requestedFormat === 'video_16x9' ||
    (requestedFormat === 'auto' &&
      !fs.existsSync(path.join(ARTIFACT_DIR, 'short-latest.mp4')) &&
      fs.existsSync(path.join(ARTIFACT_DIR, 'video-16x9-latest.mp4')));

  const videoPath = path.join(ARTIFACT_DIR, wantLongForm ? 'video-16x9-latest.mp4' : 'short-latest.mp4');
  const thumbPath = path.join(ARTIFACT_DIR, wantLongForm ? 'thumbnail-16x9-latest.jpg' : 'thumbnail-latest.jpg');
  const manifestPath = path.join(ARTIFACT_DIR, 'asset-rights-manifest.json');
  const reportPath = path.join(
    ARTIFACT_DIR,
    wantLongForm && fs.existsSync(path.join(ARTIFACT_DIR, 'review-report-16x9.json'))
      ? 'review-report-16x9.json'
      : 'review-report.json'
  );
  const resolvedFormat = wantLongForm ? 'video_16x9' : 'short_9x16';

  if (!fs.existsSync(videoPath)) {
    throw new Error(`Stage A video artifact not found at ${videoPath}`);
  }
  const manifest = readJsonSafe(manifestPath);
  const reviewReport = readJsonSafe(reportPath);
  if (!manifest || !reviewReport) {
    throw new Error('Stage A artifact is missing asset-rights-manifest.json or review-report.json.');
  }

  const fleet = Array.isArray(cfg?.geminiBrain?.channelFleet) ? cfg.geminiBrain.channelFleet : [];
  const channelProfile = fleet.find(
    (c) => String(c.handle || '').toLowerCase() === requestedChannel.toLowerCase()
  );
  if (!channelProfile) {
    throw new Error(`Target channel ${requestedChannel} not found in bot/config.json channelFleet.`);
  }

  const creds = resolveChannelCredentialsStrict(channelProfile, process.env);
  if (!creds.ok) {
    throw new Error(`[${PIPELINE_OUTCOMES.AUTH_BLOCKED}] Fail-closed OAuth check blocked Stage B: ${creds.reason}`);
  }
  const tokenRes = await exchangeRefreshTokenForAccessToken(creds);
  if (!tokenRes.ok || !tokenRes.accessToken) {
    throw new Error(`[${PIPELINE_OUTCOMES.AUTH_BLOCKED}] OAuth token exchange failed: ${tokenRes.reason}`);
  }

  const channelVerify = await verifyAuthenticatedChannelId({
    accessToken: tokenRes.accessToken,
    expectedChannelId: channelProfile.expectedChannelId || cfg.youtubeChannelId || '',
    expectedHandle: channelProfile.handle,
  });

  const rightsResult = validateAssetRightsManifest(manifest);
  const uploadLog = readJsonSafe(ANALYTICS_FILE, []) || [];
  const capCheck = checkDuplicateAndDailyCap({
    uploadLog,
    channelHandle: channelProfile.handle,
    contentFingerprint: reviewReport.contentFingerprint,
    dailyCap: channelProfile.dailyUploadCap || 2,
    videoFormat: resolvedFormat,
    perFormatDailyCap: 1,
  });

  const decision = evaluateStageBApproval({
    approvalConfirmation,
    targetVisibility,
    technicalQualityPassed: Boolean(reviewReport.technicalQualityPassed),
    rightsResult,
    channelVerify,
    capCheck,
    renderMode: reviewReport.renderMode || manifest.renderMode || 'original_motion_graphics_preview',
  });

  if (!decision.approved) {
    console.error(`Stage B publication BLOCKED [${decision.outcomeCode}]:`, decision.blockers);
    process.exit(1);
  }

  const descriptionWithAttributions = appendAttributionsToDescription(
    reviewReport.youtubeDescription || '',
    manifest
  );

  const uploadRes = await uploadResumableWithRetry({
    accessToken: tokenRes.accessToken,
    videoPath,
    title: reviewReport.youtubeTitle,
    description: descriptionWithAttributions,
    tags: reviewReport.youtubeTags,
    privacyStatus: targetVisibility,
  });

  const nowIso = new Date().toISOString();
  if (!uploadRes.ok || !uploadRes.videoId) {
    const failedRecord = {
      id: `stageb-${Date.now()}`,
      format: resolvedFormat,
      animeTitle: reviewReport.animeTitle || 'Unknown',
      episodeNumber: reviewReport.episodeNumber || 1,
      slotMode: reviewReport.slotMode || 'narrator_recap',
      youtubeTitle: reviewReport.youtubeTitle || '',
      targetChannelHandle: channelProfile.handle,
      targetChannelSecret: channelProfile.refreshTokenSecretName,
      authenticatedChannelId: channelVerify.authenticatedChannelId,
      rightsStatus: 'verified',
      contentFingerprint: reviewReport.contentFingerprint || '',
      outcomeCode: PIPELINE_OUTCOMES.UPLOAD_FAILED,
      privacy: targetVisibility,
      auditStatus: 'blocked',
      auditSummary: uploadRes.error,
      uploadedAt: nowIso,
    };
    uploadLog.unshift(failedRecord);
    fs.mkdirSync(path.dirname(ANALYTICS_FILE), { recursive: true });
    fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(uploadLog.slice(0, 200), null, 2), 'utf8');
    console.error(`Stage B [${PIPELINE_OUTCOMES.UPLOAD_FAILED}]: ${uploadRes.error}`);
    process.exit(1);
  }

  const thumbRes = await uploadThumbnailSafe({
    accessToken: tokenRes.accessToken,
    videoId: uploadRes.videoId,
    jpgPath: thumbPath,
  });
  const postCheck = await verifyPostUploadStatus({
    accessToken: tokenRes.accessToken,
    videoId: uploadRes.videoId,
  });

  const ytUrl =
    resolvedFormat === 'video_16x9'
      ? `https://youtube.com/watch?v=${uploadRes.videoId}`
      : `https://youtube.com/shorts/${uploadRes.videoId}`;

  const successRecord = {
    id: `stageb-${Date.now()}`,
    format: resolvedFormat,
    animeTitle: reviewReport.animeTitle || 'Unknown',
    episodeNumber: reviewReport.episodeNumber || 1,
    slotMode: reviewReport.slotMode || 'narrator_recap',
    youtubeVideoId: uploadRes.videoId,
    youtubeUrl: ytUrl,
    youtubeTitle: reviewReport.youtubeTitle || '',
    musicTrack: reviewReport.musicTrack || 'Original Procedural',
    safetyScore: reviewReport.technicalQualityScore || 5,
    targetChannelHandle: channelProfile.handle,
    targetChannelSecret: channelProfile.refreshTokenSecretName,
    authenticatedChannelId: channelVerify.authenticatedChannelId,
    rightsStatus: 'verified',
    contentFingerprint: reviewReport.contentFingerprint || '',
    outcomeCode: decision.outcomeCode,
    privacy: postCheck.privacyStatus || targetVisibility,
    thumbnailUploaded: thumbRes.uploaded,
    postUploadVerified: postCheck.verified,
    dataSource: 'bot_generated',
    auditStatus: 'passed',
    auditSummary: `Stage B approved publication (${decision.outcomeCode}) verified for channel ${channelVerify.authenticatedChannelId}.`,
    uploadedAt: nowIso,
  };
  uploadLog.unshift(successRecord);
  fs.mkdirSync(path.dirname(ANALYTICS_FILE), { recursive: true });
  fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(uploadLog.slice(0, 200), null, 2), 'utf8');

  console.log(`Stage B [${decision.outcomeCode}] succeeded: ${ytUrl} (post-check verified: ${postCheck.verified})`);
}

main().catch((err) => {
  console.error('Stage B publication fatal error:', err?.message || err);
  process.exit(1);
});
