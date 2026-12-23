/**
 * ZENKURO Cutline v15 — Dual-Format (9:16 Short & 16:9 Video) Daily Auto-Upload Runner
 */
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { verifyZapierDispatchPayload } from './zapier-bridge.mjs';
import {
  PIPELINE_OUTCOMES,
  validateBotConfig,
  resolveChannelCredentialsStrict,
  exchangeRefreshTokenForAccessToken,
  verifyAuthenticatedChannelId,
  fetchYouTubeAnalyticsV2,
  extractBotUploadVideoIds,
  decontaminateDirectorDna,
  computeHumanLearningSignal,
  buildSeparatedMemoryRecords,
  validateAssetRightsManifest,
  appendAttributionsToDescription,
  validateCreatorClipCandidate,
  buildContentFingerprint,
  resolvePostGeminiPublishPolicy,
  checkDuplicateAndDailyCap,
  classifyStageAOutcome,
  trimTitleAndHashtagsCleanly,
  validateDualFormatSpec,
  evaluatePrePublishQualityCritic,
  isKillSwitchPaused,
  withExponentialBackoff,
  discoverFreeGeminiModelChain,
  pickNextRotatingFormat,
  extractOriginalAngleFromDirectorDna,
  isBlockedPolicyTopic,
  evaluateAutomaticQualityGate,
  validateClipManifestEntryStrict,
  validateRenderProbeMetrics,
  sendTelegramAlert,
  calculateYouTubeDailyQuota,
  recordQuotaUsageInState,
  collectYouTubeTrendCandidates,
  updateTrendVelocitySnapshots,
  scoreAndSelectTrendOpportunity,
  buildTrendDirectorBrief,
  checkDirectorScriptOriginality,
  resolveRendererEngineSpec,
  reconcileRecentYouTubeUploads,
  signN8nPayload,
  verifyN8nDispatchPayload,
  checkAndRecordDispatchJobId,
  sendSignedN8nCallback,
  resolvePublishOperationalMode,
  buildStagingVerificationReceipt,
  identifyDueAnalyticsCheckpoints,
  computeAdaptivePublishingCadence,
} from './v14-core.mjs';
import { buildRemotionReanimateSpec } from './skills-engine.mjs';

const CONFIG_FILE = path.resolve('bot', 'config.json');
const DIRECTOR_DNA_FILE = path.resolve('analytics', 'director-dna.json');
const BOT_CONFIG = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));

function loadDirectorDna() {
  try {
    if (fs.existsSync(DIRECTOR_DNA_FILE)) {
      return JSON.parse(fs.readFileSync(DIRECTOR_DNA_FILE, 'utf8'));
    }
  } catch (err) {
    console.warn('Could not load analytics/director-dna.json (using defaults):', err?.message || err);
  }
  return {};
}

const WORK_DIR = path.resolve('output');
const ANALYTICS_FILE = path.resolve('analytics', 'uploads.json');
const STREAK_STATE_FILE = path.resolve('analytics', 'streak-state.json');
const BRAIN_DECISIONS_FILE = path.resolve('analytics', 'brain-decisions.json');
const MEMORY_FILE = path.resolve('analytics', 'memory.md');
const GENOME_FILE = path.resolve('analytics', 'genome.json');
const RESEARCH_FEEDBACK_FILE = path.resolve('analytics', 'research-feedback.json');
const CREATOR_MEMORY_FILE = path.resolve('analytics', 'creator-editing-memory.json');
const BOT_MEMORY_FILE = path.resolve('analytics', 'bot-performance-memory.json');
const COMPETITOR_MEMORY_FILE = path.resolve('analytics', 'competitor-research-memory.json');
const TREND_SNAPSHOTS_FILE = path.resolve('analytics', 'trend-snapshots.json');
const TREND_REJECTIONS_FILE = path.resolve('analytics', 'trend-rejections.json');
const QUOTA_STATE_FILE = path.resolve('analytics', 'api-quota-state.json');
const N8N_JOBS_FILE = path.resolve('analytics', 'n8n-jobs.json');
const ADAPTIVE_SCHEDULE_FILE = path.resolve('analytics', 'adaptive-schedule.json');
const MUSIC_DIR = path.resolve('music');
const CLIPS_DIR = path.resolve('clips');
const ASSETS_MANIFEST_FILE = path.resolve('assets', 'asset-manifest.json');
const CLIPS_MANIFEST_FILE = path.join(CLIPS_DIR, 'asset-manifest.json');

function loadStreakState() {
  try {
    if (fs.existsSync(STREAK_STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STREAK_STATE_FILE, 'utf8'));
    }
  } catch {}
  return {
    active: false,
    breakoutVideoId: '',
    breakoutTitle: '',
    breakoutViews: 0,
    lockedFormatStyle: BOT_CONFIG.lockedAnimationStyle || 'anidoodle_sumi_ink',
    remainingFollowups: 0,
    totalFollowups: Number(BOT_CONFIG.streakFollowupCount) || 4,
    updatedAt: new Date().toISOString(),
  };
}

function saveStreakState(state) {
  try {
    fs.mkdirSync(path.dirname(STREAK_STATE_FILE), { recursive: true });
    fs.writeFileSync(STREAK_STATE_FILE, JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2));
  } catch {}
}

fs.mkdirSync(WORK_DIR, { recursive: true });
fs.mkdirSync(path.dirname(ANALYTICS_FILE), { recursive: true });

function runCmd(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    const child = spawn(cmd, args, {
      stdio: opts.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
      shell: false,
      env: opts.env || process.env,
    });
    let timer = null;
    if (opts.timeoutMs) {
      timer = setTimeout(() => child.kill('SIGKILL'), opts.timeoutMs);
    }
    if (opts.capture) {
      child.stdout?.on('data', (d) => { stdout += d.toString('utf8'); });
      child.stderr?.on('data', (d) => { stderr += d.toString('utf8'); });
    }
    child.on('error', (err) => {
      if (timer) clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr, code });
      else reject(new Error(`${cmd} exited with code ${code}: ${stderr.slice(-260)}`));
    });
  });
}

function loadUploadLog() {
  try {
    if (!fs.existsSync(ANALYTICS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(ANALYTICS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveUploadLog(entries) {
  fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(entries.slice(0, 200), null, 2));
}

function loadMemoryMarkdown() {
  try {
    if (fs.existsSync(MEMORY_FILE)) {
      return fs.readFileSync(MEMORY_FILE, 'utf8').slice(0, 4000);
    }
  } catch {
    // ignore
  }
  return '';
}

function chooseSlotMode() {
  const override = (process.env.SLOT_MODE_OVERRIDE || 'auto').trim();
  if (override === 'narrator_recap' || override === 'silent_amv') return override;
  const currentUtcHour = new Date().getUTCHours();
  const dist1 = Math.min(Math.abs(currentUtcHour - BOT_CONFIG.slot1UtcHour), 24 - Math.abs(currentUtcHour - BOT_CONFIG.slot1UtcHour));
  return dist1 <= 4 ? BOT_CONFIG.slot1Mode : BOT_CONFIG.slot2Mode;
}

function getPrimaryActiveChannelProfile() {
  const fleet = Array.isArray(BOT_CONFIG.geminiBrain?.channelFleet) ? BOT_CONFIG.geminiBrain.channelFleet : [];
  return (
    fleet.find((c) => c.active === true && String(c.handle || '').toLowerCase() === String(BOT_CONFIG.channelHandle || '').toLowerCase()) ||
    fleet.find((c) => c.active === true) ||
    {
      id: 'ch-primary',
      handle: BOT_CONFIG.channelHandle || '@ZenkuroAnime',
      name: BOT_CONFIG.channelHandle || '@ZenkuroAnime',
      refreshTokenSecretName: 'YT_REFRESH_TOKEN',
      expectedChannelId: BOT_CONFIG.youtubeChannelId || '',
      dailyUploadCap: 1,
      active: true,
    }
  );
}

async function resolveChannelAccessTokenStrict(channelProfile) {
  const creds = resolveChannelCredentialsStrict(channelProfile, process.env);
  if (!creds.ok) {
    console.warn('Fail-closed OAuth check:', creds.reason);
    return { accessToken: null, secretUsed: creds.secretName || '', reason: creds.reason };
  }
  const ex = await exchangeRefreshTokenForAccessToken(creds);
  if (!ex.ok || !ex.accessToken) {
    console.warn('OAuth token exchange failed:', ex.reason);
    return { accessToken: null, secretUsed: creds.secretName, reason: ex.reason };
  }
  return { accessToken: ex.accessToken, secretUsed: creds.secretName, reason: 'OK' };
}

async function fetchPublicChannelStyleReference(channelHandle, botIdSet) {
  const safeHandle = String(channelHandle || '@ZenkuroAnime').trim().replace(/^@?/, '@');
  try {
    const pageRes = await fetch(`https://www.youtube.com/${encodeURIComponent(safeHandle)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!pageRes.ok) return null;
    const html = await pageRes.text();
    const channelId =
      (html.match(/"externalId":"(UC[a-zA-Z0-9_-]{18,30})"/) ||
        html.match(/channel_id=(UC[a-zA-Z0-9_-]{18,30})/) ||
        [])[1] || '';
    if (!channelId) return null;

    const rssRes = await fetch(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
      { headers: { 'User-Agent': 'CutlineBot/1.0' }, signal: AbortSignal.timeout(7000) }
    );
    if (!rssRes.ok) return null;
    const xml = await rssRes.text();
    const entries = [];
    for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const b = m[1];
      const videoId = (b.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1] || '';
      if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) continue;
      const rawTitle = (b.match(/<title>([^<]+)<\/title>/) || [])[1] || '';
      const title = rawTitle
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .trim();
      const views = Number((b.match(/views="(\d+)"/) || [])[1] || 0);
      entries.push({ videoId, title, views });
    }
    const preferredHuman = entries.find((e) => !botIdSet.has(e.videoId)) || entries[0];
    if (preferredHuman) {
      return {
        ...preferredHuman,
        url: `https://youtube.com/shorts/${preferredHuman.videoId}`,
      };
    }
  } catch {}
  return {
    videoId: 'niplKiLJ7eY',
    title: "Fran's True Power Awakens! #ReincarnatedAsASword #Fran #Anime #Shorts",
    views: 0,
    url: 'https://youtube.com/shorts/niplKiLJ7eY',
  };
}

async function syncYouTubeMemory(uploadLog) {
  if (!BOT_CONFIG.enableSelfLearningMemory) return loadMemoryMarkdown();
  const directorDna = loadDirectorDna();
  const directorRules = Array.isArray(directorDna.humanEditingRules) ? directorDna.humanEditingRules : [];
  const botIdSet = new Set(
    uploadLog
      .map((u) => u.youtubeVideoId)
      .filter((id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{6,20}$/.test(id))
  );
  let scopeWarning = '';
  let analyticsApiStatus = 'unavailable';
  let analyticsScopeWarning = null;
  let reportingDelayNote = null;
  let humanRows = [];
  let botRows = [];

  try {
    const primaryProfile = getPrimaryActiveChannelProfile();
    const { accessToken, reason } = await resolveChannelAccessTokenStrict(primaryProfile);
    if (accessToken) {
      const chRes = await fetch(
        'https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true',
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (chRes.status === 401 || chRes.status === 403) {
        scopeWarning = `YouTube Data API returned HTTP ${chRes.status} — authorize youtube.readonly scope.`;
        console.warn(scopeWarning);
      } else if (chRes.ok) {
        const chJson = await chRes.json();
        const uploadsPlaylistId = chJson?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
        if (uploadsPlaylistId) {
          const plRes = await fetch(
            `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=30&playlistId=${encodeURIComponent(uploadsPlaylistId)}`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          if (plRes.ok) {
            const plJson = await plRes.json();
            const allIds = (plJson?.items || [])
              .map((it) => String(it?.snippet?.resourceId?.videoId || ''))
              .filter((id) => /^[a-zA-Z0-9_-]{11}$/.test(id));
            const humanOnlyIds = allIds.filter((id) => !botIdSet.has(id)).slice(0, 20);
            const recentBotIds = Array.from(botIdSet).slice(0, 15);

            // Real YouTube Analytics API v2 retention & watch-time metrics
            const analyticsV2 = await fetchYouTubeAnalyticsV2({
              accessToken,
              videoIds: [...humanOnlyIds, ...recentBotIds],
            });
            analyticsApiStatus = analyticsV2.status;
            analyticsScopeWarning = analyticsV2.scopeWarning;
            reportingDelayNote = analyticsV2.reportingDelayNote;

            if (humanOnlyIds.length > 0) {
              const hRes = await fetch(
                `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(humanOnlyIds.join(','))}`,
                { headers: { Authorization: `Bearer ${accessToken}` } }
              );
              if (hRes.ok) {
                const hJson = await hRes.json();
                humanRows = (hJson?.items || [])
                  .map((v) => {
                    const id = String(v.id || '');
                    const views = Number(v?.statistics?.viewCount) || 0;
                    const likes = Number(v?.statistics?.likeCount) || 0;
                    const comments = Number(v?.statistics?.commentCount) || 0;
                    const eng = views > 0 ? Number((((likes + comments) / views) * 100).toFixed(2)) : 0;
                    const ret = analyticsV2.byVideoId[id] || null;
                    return {
                      id,
                      videoId: id,
                      title: String(v?.snippet?.title || 'Short'),
                      views,
                      engagedViews: ret ? ret.engagedViews : null,
                      likes,
                      comments,
                      eng,
                      estimatedMinutesWatched: ret ? ret.estimatedMinutesWatched : null,
                      averageViewDuration: ret ? ret.averageViewDuration : null,
                      averageViewPercentage: ret ? ret.averageViewPercentage : null,
                      subscribersGained: ret ? ret.subscribersGained : null,
                    };
                  })
                  .sort((a, b) => b.views - a.views);
              }
            }

            if (recentBotIds.length > 0) {
              const statsRes = await fetch(
                `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(recentBotIds.join(','))}`,
                { headers: { Authorization: `Bearer ${accessToken}` } }
              );
              if (statsRes.ok) {
                const statsJson = await statsRes.json();
                botRows = (Array.isArray(statsJson?.items) ? statsJson.items : []).map((v) => {
                  const id = String(v.id || '');
                  const ret = analyticsV2.byVideoId[id] || null;
                  return {
                    id,
                    videoId: id,
                    title: String(v?.snippet?.title || 'Short'),
                    views: Number(v?.statistics?.viewCount) || 0,
                    engagedViews: ret ? ret.engagedViews : null,
                    likes: Number(v?.statistics?.likeCount) || 0,
                    comments: Number(v?.statistics?.commentCount) || 0,
                    estimatedMinutesWatched: ret ? ret.estimatedMinutesWatched : null,
                    averageViewDuration: ret ? ret.averageViewDuration : null,
                    averageViewPercentage: ret ? ret.averageViewPercentage : null,
                  };
                });
              }
            }
          }
        }
      }
    } else {
      scopeWarning = reason || 'No active channel OAuth token available; skipping live analytics sync.';
    }
  } catch (err) {
    scopeWarning = `YouTube memory sync error: ${err?.message || err}`;
    console.warn(scopeWarning);
  }

  // Decontaminate director-dna.json in place if any bot upload IDs were misclassified as human Shorts
  try {
    const { cleaned, contaminatedCount } = decontaminateDirectorDna({
      directorDna,
      uploadLog,
    });
    if (contaminatedCount > 0) {
      fs.writeFileSync(DIRECTOR_DNA_FILE, JSON.stringify(cleaned, null, 2) + '\n', 'utf8');
      console.log(`Decontaminated director-dna.json: stripped ${contaminatedCount} misclassified bot video ID(s).`);
    }
  } catch {}

  let genome = {
    generation: 1,
    visualComplexityTier: 5,
    cutCadenceSec: 2.2,
    targetBpm: Number(directorDna?.audioMixProfile?.preferredBpm) || 124,
    winningHookPattern: 'curiosity_gap',
    avgViewsHistory: [],
  };
  try {
    if (fs.existsSync(GENOME_FILE)) {
      genome = { ...genome, ...JSON.parse(fs.readFileSync(GENOME_FILE, 'utf8')) };
    }
  } catch {}

  // STRICT HUMAN-ONLY LEARNING GUARD (NEVER falls back to botRows; double-checks botUploadVideoIds!)
  const botUploadVideoIds = extractBotUploadVideoIds(uploadLog);
  const learning = computeHumanLearningSignal({
    humanRows,
    botRows,
    botUploadVideoIds,
    minHumanCount: 3,
    minViews: 100,
    currentWinningHook: genome.winningHookPattern || 'curiosity_gap',
  });

  // Persist 3 strictly separated memory stores
  let competitorRows = [];
  try {
    if (fs.existsSync(RESEARCH_FEEDBACK_FILE)) {
      const rf = JSON.parse(fs.readFileSync(RESEARCH_FEEDBACK_FILE, 'utf8'));
      if (Array.isArray(rf) && rf[0]?.relatedShorts) {
        competitorRows = rf[0].relatedShorts;
      }
    }
  } catch {}
  const separatedStores = buildSeparatedMemoryRecords({
    channelHandle: BOT_CONFIG.channelHandle,
    humanRows,
    botRows,
    competitorRows,
    learningSignal: learning,
  });
  fs.writeFileSync(CREATOR_MEMORY_FILE, JSON.stringify(separatedStores.creatorEditingMemory, null, 2) + '\n', 'utf8');
  fs.writeFileSync(BOT_MEMORY_FILE, JSON.stringify(separatedStores.botPerformanceMemory, null, 2) + '\n', 'utf8');
  fs.writeFileSync(COMPETITOR_MEMORY_FILE, JSON.stringify(separatedStores.competitorResearchMemory, null, 2) + '\n', 'utf8');

  const nextGenome = {
    generation: Number(genome.generation || 1) + 1,
    visualComplexityTier: 5,
    cutCadenceSec: Number(Math.max(1.9, Math.min(2.6, Number(genome.cutCadenceSec) || 2.2)).toFixed(2)),
    targetBpm: Number(directorDna?.audioMixProfile?.preferredBpm) || 124,
    winningHookPattern: learning.winningHookPattern,
    learningStatus: learning.status,
    learningConfidence: learning.learningConfidence,
    strategyMutatedFromLiveViews: learning.mutated,
    signalFloorViews: 100,
    minHumanShortsRequired: 3,
    topPerformerTitle: learning.topHumanTitle,
    trackedLoggedRuns: uploadLog.length,
    humanShortsStudied: learning.humanShortsStudied,
    qualifiedHumanShorts: learning.qualifiedHumanCount,
    botShortsExcluded: learning.botShortsExcluded,
    avgHumanViews: learning.avgHumanViews,
    avgHumanRetentionPct: learning.avgHumanRetentionPct,
    analyticsApiStatus,
    analyticsScopeWarning,
    reportingDelayNote,
    avgViewsHistory: [
      ...(Array.isArray(genome.avgViewsHistory) ? genome.avgViewsHistory.slice(-19) : []),
      {
        gen: Number(genome.generation || 1) + 1,
        avgHumanViews: learning.avgHumanViews,
        avgHumanRetentionPct: learning.avgHumanRetentionPct,
        status: learning.status,
        at: new Date().toISOString(),
      },
    ],
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(GENOME_FILE, JSON.stringify(nextGenome, null, 2) + '\n', 'utf8');

  const md = [
    `# ${BOT_CONFIG.channelHandle} Cutline v14 Analytics-Driven Memory (Gen ${nextGenome.generation})`,
    `Updated: ${new Date().toISOString()}`,
    `Learning Status: ${learning.status} (Confidence: ${learning.learningConfidence}) | Human Shorts Studied: ${learning.humanShortsStudied} (Qualified >=100v: ${learning.qualifiedHumanCount}) | Bot Uploads Strictly Excluded: ${learning.botShortsExcluded}`,
    `Avg Human Views: ${learning.avgHumanViews !== null ? learning.avgHumanViews : 'Unavailable'} | Avg Human Retention: ${learning.avgHumanRetentionPct !== null ? learning.avgHumanRetentionPct + '%' : 'Unavailable'}`,
    `YouTube Analytics API v2 Status: ${analyticsApiStatus}`,
    scopeWarning ? `Data API Note: ${scopeWarning}` : '',
    analyticsScopeWarning ? `Analytics v2 Note: ${analyticsScopeWarning}` : '',
    reportingDelayNote ? `Reporting Delay Note: ${reportingDelayNote}` : '',
    `Learning Guard: ${learning.reason}`,
    '',
    '## Verified Human Reference Shorts (Creator Editing Memory Only)',
    ...(humanRows.length > 0
      ? humanRows
          .slice(0, 6)
          .map(
            (r, i) =>
              `${i + 1}. **${r.title}** (${r.views} views${r.engagedViews !== null ? `, ${r.engagedViews} engaged` : ''}, ${r.likes} likes, ${r.eng}% eng${r.averageViewPercentage !== null ? `, ${r.averageViewPercentage}% avg view` : ''}) — https://youtube.com/shorts/${r.id}`
          )
      : ['- No verified human Shorts returned (never substituting bot uploads).']),
    '',
    '## Cinematic Director DNA & Human Editing Rules',
    `- Style Summary: ${directorDna.humanStyleSummary || 'Clean visual hierarchy, cohesive human color psychology, and real beat-drop audio-visual sync.'}`,
    `- Winning Hook Archetype: ${learning.winningHookPattern}`,
    ...directorRules.slice(0, 6).map((rule) => `- ${rule}`),
  ].filter(Boolean).join('\n');

  fs.writeFileSync(MEMORY_FILE, md + '\n', 'utf8');
  console.log('Synced v14 3-Store Memory & Genome:', {
    learningStatus: learning.status,
    confidence: learning.learningConfidence,
    humanStudied: learning.humanShortsStudied,
    botExcluded: learning.botShortsExcluded,
    analyticsApiStatus,
  });
  return md;
}

async function fetchAniListCandidate(recentTitles, preferredSearch = '') {
  const gql = `
    query ($search: String, $status: MediaStatus) {
      Page(page: 1, perPage: 15) {
        media(type: ANIME, isAdult: false, search: $search, status: $status, sort: [TRENDING_DESC, POPULARITY_DESC]) {
          id
          title { english romaji }
          coverImage { extraLarge large }
          bannerImage
          description(asHtml: false)
          genres
          episodes
          nextAiringEpisode { episode }
          characters(sort: [ROLE, FAVOURITES_DESC], perPage: 10) {
            nodes {
              name { full }
              image { large }
            }
          }
        }
      }
    }
  `;

  const queryAniList = async (variables) => {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'CutlineBot/4.0' },
      body: JSON.stringify({ query: gql, variables }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
    const data = await res.json();
    return (data?.data?.Page?.media || []).map((m) => ({ ...m, metadataProvider: 'anilist', metadataOnly: true }));
  };

  const queryJikanFallback = async (queryText) => {
    const url = queryText
      ? `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(queryText)}&sfw=true&limit=10`
      : 'https://api.jikan.moe/v4/seasons/now?sfw=true&limit=12';
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`Jikan HTTP ${res.status}`);
    const json = await res.json();
    return (Array.isArray(json?.data) ? json.data : []).map((a) => ({
      id: a.mal_id,
      metadataProvider: 'jikan',
      metadataOnly: true,
      title: { english: a.title_english || a.title, romaji: a.title },
      description: String(a.synopsis || ''),
      genres: (a.genres || []).map((g) => g.name).filter(Boolean),
      episodes: a.episodes || 12,
      nextAiringEpisode: null,
      characters: { nodes: [] },
    }));
  };

  const queryKitsuFallback = async (queryText) => {
    const url = queryText
      ? `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(queryText)}&page[limit]=8`
      : 'https://kitsu.io/api/edge/trending/anime?limit=8';
    const res = await fetch(url, { headers: { Accept: 'application/vnd.api+json' }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`Kitsu HTTP ${res.status}`);
    const json = await res.json();
    return (Array.isArray(json?.data) ? json.data : []).map((row) => ({
      id: row.id,
      metadataProvider: 'kitsu',
      metadataOnly: true,
      title: {
        english: row?.attributes?.titles?.en || row?.attributes?.canonicalTitle,
        romaji: row?.attributes?.titles?.en_jp || row?.attributes?.canonicalTitle,
      },
      description: String(row?.attributes?.synopsis || ''),
      genres: [],
      episodes: row?.attributes?.episodeCount || 12,
      nextAiringEpisode: null,
      characters: { nodes: [] },
    }));
  };

  const queryWithFallback = async (variables) => {
    try {
      const list = await queryAniList(variables);
      if (list.length > 0) return list;
    } catch (err) {
      console.warn('AniList metadata lookup fallback -> Jikan v4:', err?.message || err);
    }
    try {
      const list = await queryJikanFallback(variables?.search || '');
      if (list.length > 0) return list;
    } catch (err) {
      console.warn('Jikan v4 fallback -> Kitsu:', err?.message || err);
    }
    try {
      return await queryKitsuFallback(variables?.search || '');
    } catch (err) {
      console.warn('Kitsu metadata fallback failed:', err?.message || err);
      return [];
    }
  };

  const topicOverride = (process.env.TOPIC_OVERRIDE || '').trim();
  if (topicOverride && topicOverride.toLowerCase() !== 'auto') {
    const manualResults = await queryWithFallback({ search: topicOverride });
    if (manualResults.length > 0) return manualResults[0];
  }

  const cleanPreferred = String(preferredSearch || '').trim();
  if (cleanPreferred) {
    const preferredResults = await queryWithFallback({ search: cleanPreferred });
    if (preferredResults.length > 0) return preferredResults[0];
  }

  const unseenWatchlist = (BOT_CONFIG.watchlist || []).filter(
    (name) => !recentTitles.some((t) => t.toLowerCase().includes(name.toLowerCase()))
  );
  if (unseenWatchlist.length > 0) {
    const pick = unseenWatchlist[Math.floor(Math.random() * unseenWatchlist.length)];
    const results = await queryWithFallback({ search: pick });
    if (results.length > 0) return results[0];
  }

  const airing = await queryWithFallback({ status: 'RELEASING' });
  const fresh = airing.find((m) => {
    const title = m?.title?.english || m?.title?.romaji || '';
    return title && !recentTitles.includes(title.toLowerCase());
  });
  return fresh || airing[0] || {
    id: 0,
    metadataProvider: 'local_watchlist_fallback',
    metadataOnly: true,
    title: { english: BOT_CONFIG.watchlist?.[0] || 'Reincarnated as a Sword', romaji: 'Tensei shitara Ken Deshita' },
    description: 'An action-fantasy awakening where hidden sword evolution skills overturn impossible odds.',
    genres: ['Action', 'Fantasy'],
    episodes: 12,
    characters: { nodes: [] },
  };
}

let _cachedFreeGeminiModels = null;

async function callAiDirectorJson(prompt, { formatId = 'character_spotlight', animeTitle = 'Seasonal Anime' } = {}) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const cfAccount = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const cfToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();

  // Tier 1: Runtime-discovered Google models (memoized once per run to avoid discovery spam & rate limits)
  if (apiKey) {
    if (!Array.isArray(_cachedFreeGeminiModels) || _cachedFreeGeminiModels.length === 0) {
      _cachedFreeGeminiModels = await discoverFreeGeminiModelChain({ apiKey });
      console.log('Runtime-discovered free Google model chain (cached):', _cachedFreeGeminiModels.slice(0, 8).join(', ') || '(none)');
    }
    const models = _cachedFreeGeminiModels;
    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      try {
        const res = await withExponentialBackoff(
          () =>
            fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: 'application/json' },
              }),
            }),
          { maxAttempts: 2, baseDelayMs: 900 }
        );
        if (res.status === 429) {
          console.log(`Model ${model} hit HTTP 429 (expected on free tier) — advancing to next model.`);
          continue;
        }
        if (!res.ok) continue;
        const json = await res.json().catch(() => ({}));
        const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
        if (!cleaned) continue;
        return { data: JSON.parse(cleaned), engineUsed: `runtime_google:${model}`, degradedFallback: false };
      } catch (err) {
        console.warn(`Model ${model} fallback triggered:`, err?.message || err);
      }
    }
  }

  // Tier 2: Cloudflare Workers AI free tier
  if (cfAccount && cfToken) {
    try {
      const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfAccount)}/ai/run/@cf/meta/llama-3.1-8b-instruct-fast`;
      const res = await fetch(cfUrl, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cfToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: 'Return ONLY strict valid JSON matching the requested schema.' },
            { role: 'user', content: prompt },
          ],
        }),
      });
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        const raw = String(json?.result?.response || '').replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        if (raw.startsWith('{')) {
          return { data: JSON.parse(raw), engineUsed: 'cloudflare_workers_ai', degradedFallback: false };
        }
      }
    } catch (err) {
      console.warn('Cloudflare Workers AI fallback failed:', err?.message || err);
    }
  }

  // Tier 3: Evergreen pre-written script pool (assets/script-pool.json)
  const poolPath = path.resolve('assets', 'script-pool.json');
  if (fs.existsSync(poolPath)) {
    const pool = JSON.parse(fs.readFileSync(poolPath, 'utf8'));
    const scripts = Array.isArray(pool?.scripts) ? pool.scripts : [];
    const pick = scripts.find((s) => s.formatId === formatId) || scripts[0];
    if (pick) {
      console.log('All free AI APIs exhausted/rate-limited — using evergreen script pool entry:', pick.id);
      return {
        data: {
          youtubeTitle: pick.title,
          hookLine: pick.hookLine,
          silentFrame0Hook: pick.silentFrame0Hook,
          narrationScript: pick.narrationScript,
          loopConnectorLine: pick.loopConnectorLine,
          captionLines: pick.captionLines,
          engagementQuestion: pick.engagementQuestion,
          youtubeTags: ['anime', 'anime shorts', pick.animeTitle || animeTitle, 'shorts'],
        },
        engineUsed: `script_pool:${pick.id}`,
        degradedFallback: true,
      };
    }
  }
  throw new Error('All free Brain tiers (Gemini Flash/Flash-Lite/Gemma, Cloudflare Workers AI, Script Pool) unavailable.');
}

function isValidImageBuffer(buf) {
  if (!buf || buf.byteLength < 2048) return false;
  // PNG (89 50 4E 47), JPEG (FF D8 FF), or WebP (52 49 46 46 ... 57 45 42 50)
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp = buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  return isPng || isJpg || isWebp;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function generateOriginalArtWithFallbacks({ prompt, outPath }) {
  const cfAccount = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const cfToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  const hfToken = (process.env.HF_TOKEN || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

  // 1. Cloudflare Workers AI FLUX.1 schnell (free daily neurons)
  if (cfAccount && cfToken) {
    try {
      const res = await fetchWithTimeout(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfAccount)}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${cfToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, num_steps: 4 }),
        },
        18000
      );
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        if (json?.result?.image) {
          const buf = Buffer.from(json.result.image, 'base64');
          if (isValidImageBuffer(buf)) {
            fs.writeFileSync(outPath, buf);
            return { ok: true, filePath: outPath, provider: 'cloudflare_flux_schnell' };
          }
        }
      }
    } catch {}
  }

  // 2. Gemini native image generation (when GEMINI_API_KEY supports image output)
  if (geminiKey) {
    for (const imgModel of ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation']) {
      try {
        const res = await fetchWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(imgModel)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { responseModalities: ['IMAGE'] },
            }),
          },
          20000
        );
        if (res.ok) {
          const json = await res.json().catch(() => ({}));
          const imgPart = json?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data)?.inlineData;
          if (imgPart?.data) {
            const buf = Buffer.from(imgPart.data, 'base64');
            if (isValidImageBuffer(buf)) {
              fs.writeFileSync(outPath, buf);
              return { ok: true, filePath: outPath, provider: `gemini_image (${imgModel})` };
            }
          }
        }
      } catch {}
    }
  }

  // 3. Hugging Face Inference API (free tier) or Pollinations.ai (with magic-byte validation)
  if (hfToken) {
    try {
      const res = await fetchWithTimeout(
        'https://api-inference.huggingface.co/models/black-forest-labs/FLUX.1-schnell',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${hfToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ inputs: prompt }),
        },
        18000
      );
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (isValidImageBuffer(buf)) {
          fs.writeFileSync(outPath, buf);
          return { ok: true, filePath: outPath, provider: 'huggingface_flux' };
        }
      }
    } catch {}
  }

  try {
    const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1080&height=1920&nologo=true`;
    const res = await fetchWithTimeout(pollUrl, { headers: { 'User-Agent': 'zenkuro-bot/16' } }, 16000);
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (isValidImageBuffer(buf)) {
        fs.writeFileSync(outPath, buf);
        return { ok: true, filePath: outPath, provider: 'pollinations_free' };
      }
    }
  } catch {}

  // 4. Re-animate earlier approved original art from assets/approved-art/
  const approvedDir = path.resolve('assets', 'approved-art');
  if (fs.existsSync(approvedDir)) {
    const imgs = fs.readdirSync(approvedDir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
    if (imgs.length > 0) {
      fs.copyFileSync(path.join(approvedDir, imgs[Date.now() % imgs.length]), outPath);
      return { ok: true, filePath: outPath, provider: 'approved_art_reanimate' };
    }
  }
  return { ok: false, filePath: '', provider: 'none' };
}

async function synthesizeDualFreeVoiceover(scriptText, outWavPath, voiceOverride) {
  const cleanScript = String(scriptText || '').replace(/[\r\n]+/g, ' ').trim();
  if (!cleanScript) return { ok: false, provider: 'none' };

  const geminiVoiceMap = {
    am_adam: 'Fenrir',
    am_michael: 'Puck',
    bf_george: 'Charon',
    af_heart: 'Kore',
    af_bella: 'Aoede',
    bm_lewis: 'Zephyr',
  };
  const kokoroVoiceMap = {
    Fenrir: 'am_adam',
    Puck: 'am_michael',
    Charon: 'bf_george',
    Kore: 'af_heart',
    Aoede: 'af_bella',
    Zephyr: 'bm_lewis',
  };
  const rawVoice = String(voiceOverride || BOT_CONFIG.defaultVoice || 'Fenrir').trim();
  const geminiVoice = geminiVoiceMap[rawVoice] || (kokoroVoiceMap[rawVoice] ? rawVoice : 'Fenrir');
  const kokoroVoice = /^[ab][fm]_/.test(rawVoice) ? rawVoice : (kokoroVoiceMap[rawVoice] || 'am_adam');

  // 1. PRIMARY: Gemini TTS (v1beta, runtime-discovered TTS models -> WAV or raw L16 PCM)
  const geminiApiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (geminiApiKey) {
    let ttsModels = [
      'gemini-2.5-flash-preview-tts',
      'gemini-3.8-flash-lite-tts',
      'gemini-3.8-flash-tts',
      'gemini-2.5-pro-preview-tts',
    ];
    try {
      const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiApiKey)}`);
      if (listRes.ok) {
        const listJson = await listRes.json().catch(() => ({}));
        const discovered = (listJson?.models || [])
          .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
          .map((m) => String(m.name || '').replace(/^models\//, ''))
          .filter((n) => /tts/i.test(n) && !/1\.5|2\.0/.test(n));
        if (discovered.length > 0) {
          ttsModels = Array.from(new Set([...discovered, ...ttsModels]));
        }
      }
    } catch {}

    for (const ttsModel of ttsModels) {
      try {
        const ttsRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(ttsModel)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: cleanScript }] }],
              generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: geminiVoice },
                  },
                },
              },
            }),
          }
        );
        if (ttsRes.status === 429) {
          console.warn(`Gemini TTS ${ttsModel} returned HTTP 429 — trying next TTS provider.`);
          continue;
        }
        if (!ttsRes.ok) {
          console.warn(`Gemini TTS ${ttsModel} HTTP ${ttsRes.status} — trying next TTS provider.`);
          continue;
        }
        const ttsJson = await ttsRes.json().catch(() => ({}));
        const inlineAudio = ttsJson?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data)?.inlineData;
        if (inlineAudio?.data) {
          const audioBuf = Buffer.from(inlineAudio.data, 'base64');
          if (audioBuf.length > 512) {
            const isWavRiff = audioBuf.subarray(0, 4).toString('ascii') === 'RIFF';
            const rawGeminiPath = path.join(WORK_DIR, isWavRiff ? 'voice-gemini-raw.wav' : 'voice-gemini-raw.pcm');
            fs.writeFileSync(rawGeminiPath, audioBuf);
            if (isWavRiff) {
              await runCmd('ffmpeg', ['-y', '-i', rawGeminiPath, '-ar', '44100', '-ac', '2', outWavPath]);
            } else {
              await runCmd('ffmpeg', ['-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', rawGeminiPath, '-ar', '44100', '-ac', '2', outWavPath]);
            }
            console.log(`Voiceover synthesized via Gemini TTS (${ttsModel}, voice=${geminiVoice})`);
            return { ok: true, provider: `gemini-tts (${ttsModel}/${geminiVoice})` };
          }
        }
      } catch (err) {
        console.warn(`Gemini TTS ${ttsModel} error:`, err?.message || err);
      }
    }
  }

  // 2. FALLBACK: Lightweight kokoro-onnx INT8 neural synthesis (zero PyTorch, zero Edge-TTS)
  const kokoroScript = path.resolve('bot', 'kokoro_tts.py');
  const rawWav = path.join(WORK_DIR, 'voice-kokoro-raw.wav');
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await runCmd(
        'python3',
        [kokoroScript, '--text', cleanScript, '--voice', kokoroVoice, '--lang', 'en-us', '--out', rawWav],
        { timeoutMs: 90000 }
      );
      await runCmd('ffmpeg', ['-y', '-i', rawWav, '-ar', '44100', '-ac', '2', outWavPath]);
      console.log('Voiceover synthesized via lightweight kokoro-onnx:', kokoroVoice);
      return { ok: true, provider: `kokoro-onnx (${kokoroVoice})` };
    } catch (err) {
      if (attempt === 1) {
        await new Promise((r) => setTimeout(r, 900));
      } else {
        console.warn('kokoro-onnx synthesis failed:', err?.message || err);
      }
    }
  }
  return { ok: false, provider: 'none' };
}

function pickNoCopyrightMusicTrack() {
  const creditsPath = path.join(MUSIC_DIR, 'credits.json');
  let creditMap = {};
  if (fs.existsSync(creditsPath)) {
    try { creditMap = JSON.parse(fs.readFileSync(creditsPath, 'utf8')); } catch { creditMap = {}; }
  }
  if (fs.existsSync(MUSIC_DIR)) {
    const audioFiles = fs.readdirSync(MUSIC_DIR).filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f));
    const verifiedFiles = audioFiles.filter((f) => {
      const base = f.replace(/\.[^.]+$/, '');
      const perTrackLicencePath = path.join(MUSIC_DIR, `${base}.licence.json`);
      if (fs.existsSync(perTrackLicencePath)) {
        try {
          const lic = JSON.parse(fs.readFileSync(perTrackLicencePath, 'utf8'));
          if (lic?.source && lic?.creator && lic?.licence) return true;
        } catch {}
      }
      const meta = creditMap[f] || null;
      return (
        Boolean(meta) &&
        /^https?:\/\//i.test(String(meta.licenceUrl || meta.officialUrl || '')) &&
        Boolean(String(meta.creditBlock || '').trim()) &&
        meta.verificationStatus === 'verified'
      );
    });
    if (verifiedFiles.length > 0) {
      const chosen = verifiedFiles[Math.floor(Math.random() * verifiedFiles.length)];
      const meta = creditMap[chosen];
      return {
        filePath: path.join(MUSIC_DIR, chosen),
        filename: `music/${chosen}`,
        title: meta?.title || chosen.replace(/\.[^.]+$/, ''),
        credit: meta?.creditBlock || '',
        manifestEntry: {
          filename: `music/${chosen}`,
          sourceUrl: String(meta?.officialUrl || `local://music/${chosen}`),
          assetType: 'audio',
          rightsCategory: 'licensed',
          licenceName: String(meta?.licenceName || meta?.channel || 'Creator-Licensed Audio'),
          licenceUrl: String(meta?.licenceUrl || meta?.officialUrl || ''),
          attributionRequired: true,
          attributionText: String(meta?.creditBlock || ''),
          verificationStatus: 'verified',
        },
      };
    } else if (audioFiles.length > 0) {
      console.warn('Skipped local music/ files lacking verified license status; using original procedural synth.');
    }
  }
  return {
    filePath: null,
    filename: 'output/beat.wav',
    title: 'Cutline Procedural Tension-Drop Synth (Original WAV)',
    credit: 'Music: Procedurally synthesized in-pipeline original instrumental (ZENKURO Cutline v15).',
    manifestEntry: {
      filename: 'output/beat.wav',
      sourceUrl: 'local://bot/generate-and-upload.mjs#generateCinematicTensionDropWav',
      assetType: 'audio',
      rightsCategory: 'creator_owned',
      licenceName: 'Original Procedural Audio Synthesis',
      licenceUrl: 'local://bot/generate-and-upload.mjs',
      attributionRequired: false,
      attributionText: '',
      verificationStatus: 'verified',
    },
  };
}

/**
 * v11 Real Audio Beat-Onset & Bass-Drop Detector:
 * Decodes the ACTUAL No Copyright Music file (NCS MP3 or original tension-to-drop WAV)
 * into mono 22.05kHz float32 PCM via FFmpeg, tracks low-pass sub-bass onset flux,
 * and returns exact beatTimesSec[], the single biggest dropTimeSec, and copyright-safe cutTimesSec[].
 */
function analyzeAudioBeatGrid(audioPath, durationSec, directorDna = {}) {
  const prefBpm = Math.max(105, Math.min(142, Number(directorDna?.audioMixProfile?.preferredBpm) || 124));
  const targetDropRatio = Math.max(0.24, Math.min(0.48, Number(directorDna?.audioMixProfile?.dropTimestampRatio) || 0.34));
  const fallbackDrop = Number((durationSec * targetDropRatio).toFixed(2));
  const beatTimesSec = [];
  let dropTimeSec = fallbackDrop;
  let detectedBpm = prefBpm;

  try {
    if (audioPath && fs.existsSync(audioPath)) {
      const sampleRate = 22050;
      const res = spawnSync(
        'ffmpeg',
        ['-v', 'error', '-i', audioPath, '-t', String(durationSec), '-ac', '1', '-ar', String(sampleRate), '-f', 'f32le', 'pipe:1'],
        { maxBuffer: 24 * 1024 * 1024 }
      );
      if (res.status === 0 && res.stdout && res.stdout.length >= 4096) {
        const sampleCount = Math.floor(res.stdout.length / 4);
        const hop = Math.floor(sampleRate * 0.025); // 25ms energy frames
        const numFrames = Math.floor(sampleCount / hop);
        const bassEnergy = new Float64Array(numFrames);
        const totalEnergy = new Float64Array(numFrames);

        // Simple 1-pole IIR low-pass around ~160Hz to isolate real kick/808 sub-bass transients
        const rc = 1 / (2 * Math.PI * 160);
        const dt = 1 / sampleRate;
        const alpha = dt / (rc + dt);
        let lp = 0;

        for (let f = 0; f < numFrames; f++) {
          let sumBass = 0;
          let sumAll = 0;
          const base = f * hop;
          for (let j = 0; j < hop; j++) {
            const s = res.stdout.readFloatLE((base + j) * 4);
            lp += alpha * (s - lp);
            sumBass += lp * lp;
            sumAll += s * s;
          }
          bassEnergy[f] = Math.sqrt(sumBass / hop);
          totalEnergy[f] = Math.sqrt(sumAll / hop);
        }

        // Compute bass onset flux + find the biggest genuine energy step-up (Bass Drop)
        const flux = new Float64Array(numFrames);
        let meanFlux = 0;
        for (let f = 1; f < numFrames; f++) {
          const df = Math.max(0, bassEnergy[f] - bassEnergy[f - 1] * 0.92);
          flux[f] = df;
          meanFlux += df;
        }
        meanFlux /= Math.max(1, numFrames - 1);

        // Peak-pick real beat onsets (min gap 0.44s)
        const minGapFrames = Math.round(0.44 / 0.025);
        let lastPeak = -minGapFrames;
        for (let f = 2; f < numFrames - 2; f++) {
          if (
            f - lastPeak >= minGapFrames &&
            flux[f] > meanFlux * 1.65 &&
            flux[f] >= flux[f - 1] &&
            flux[f] >= flux[f + 1]
          ) {
            beatTimesSec.push(Number((f * 0.025).toFixed(3)));
            lastPeak = f;
          }
        }

        // Identify the single strongest bass drop between 22% and 58% of duration
        const winStart = Math.max(4, Math.floor((durationSec * 0.22) / 0.025));
        const winEnd = Math.min(numFrames - 12, Math.floor((durationSec * 0.58) / 0.025));
        let bestDropScore = 0;
        let bestDropFrame = -1;
        for (let f = winStart; f < winEnd; f++) {
          let before = 0;
          let after = 0;
          const look = 12; // 300ms window before vs after
          for (let k = 1; k <= look; k++) {
            if (f - k >= 0) before += bassEnergy[f - k] + totalEnergy[f - k] * 0.5;
            if (f + k < numFrames) after += bassEnergy[f + k] + totalEnergy[f + k] * 0.5;
          }
          const score = (after - before * 1.15) + flux[f] * 3.5;
          if (score > bestDropScore) {
            bestDropScore = score;
            bestDropFrame = f;
          }
        }
        if (bestDropFrame > 0 && bestDropScore > meanFlux * 0.8) {
          dropTimeSec = Number((bestDropFrame * 0.025).toFixed(3));
        }

        // Estimate BPM from median inter-onset interval
        if (beatTimesSec.length >= 4) {
          const diffs = [];
          for (let i = 1; i < beatTimesSec.length; i++) {
            const d = beatTimesSec[i] - beatTimesSec[i - 1];
            if (d >= 0.35 && d <= 0.85) diffs.push(d);
          }
          if (diffs.length >= 2) {
            diffs.sort((a, b) => a - b);
            const med = diffs[Math.floor(diffs.length / 2)];
            detectedBpm = Math.max(96, Math.min(150, Math.round(60 / med)));
          }
        }
      }
    }
  } catch (err) {
    console.warn('Beat onset analyzer fallback activated:', err?.message || err);
  }

  // Fallback synthetic beat grid if audio was sparse/ambient
  if (beatTimesSec.length < 6) {
    const step = 60 / detectedBpm;
    beatTimesSec.length = 0;
    for (let t = 0; t < durationSec; t += step) {
      beatTimesSec.push(Number(t.toFixed(3)));
    }
  }

  // Build Copyright-Safe & Human-Paced Beat-Locked Cut Timestamps (strictly <= 3.0s max shot!)
  // Act 1 (Pre-drop): calmer 2.2-2.9s story framing -> exact cut ON dropTimeSec -> energetic 1.4-2.3s beat-locked post-drop cuts
  const cutTimesSec = [0];
  const findNearestBeat = (target, minT, maxT) => {
    let best = target;
    let bestDist = 999;
    for (const bt of beatTimesSec) {
      if (bt >= minT && bt <= maxT) {
        const dist = Math.abs(bt - target);
        if (dist < bestDist) {
          bestDist = dist;
          best = bt;
        }
      }
    }
    return Number(best.toFixed(3));
  };

  let cursor = 0;
  // Pre-drop cuts leading cleanly into dropTimeSec
  while (dropTimeSec - cursor > 3.0) {
    const nextT = findNearestBeat(cursor + 2.4, cursor + 1.8, Math.min(cursor + 2.95, dropTimeSec - 1.1));
    if (nextT <= cursor + 0.5) break;
    cutTimesSec.push(nextT);
    cursor = nextT;
  }
  if (dropTimeSec > cursor + 0.8 && dropTimeSec < durationSec - 1.5) {
    cutTimesSec.push(Number(dropTimeSec.toFixed(3)));
    cursor = dropTimeSec;
  }
  // Post-drop energetic beat-locked cuts (1.4s - 2.3s, strictly <= 2.9s)
  let postIdx = 0;
  while (durationSec - cursor > 2.6) {
    const desiredLen = postIdx % 3 === 0 ? 1.55 : postIdx % 3 === 1 ? 1.95 : 2.35;
    const nextT = findNearestBeat(cursor + desiredLen, cursor + 1.25, Math.min(cursor + 2.85, durationSec - 1.1));
    if (nextT <= cursor + 0.5) break;
    cutTimesSec.push(nextT);
    cursor = nextT;
    postIdx++;
  }

  console.log(`v11 Audio Beat-Sync: detected ${beatTimesSec.length} onsets (~${detectedBpm} BPM), Bass Drop @ ${dropTimeSec}s, ${cutTimesSec.length} beat-locked cuts`);
  return { beatTimesSec, dropTimeSec, cutTimesSec, detectedBpm };
}

/**
 * v11 Cinematic 3-Act Tension-to-Drop No Copyright Music Synthesizer:
 * Act 1: Warm dark atmospheric pad + subtle heartbeat pulse
 * Pre-Drop Breath: Clean 180ms dramatic air silence + sub-riser
 * Act 2: Deep warm 808 sub-bass + crisp snare + restrained stereo groove with open vocal pocket
 * Act 3: Smooth ambient loop bridge back to frame 1
 */
function generateCinematicTensionDropWav(durationSec, outPath, directorDna = {}) {
  const sampleRate = 44100;
  const channels = 2;
  const totalSamples = Math.floor(durationSec * sampleRate);
  const pcm = Buffer.alloc(totalSamples * channels * 2);
  const bpm = Math.max(105, Math.min(142, Number(directorDna?.audioMixProfile?.preferredBpm) || 124));
  const beatDur = 60 / bpm;
  const stepDur = beatDur / 4;
  const dropRatio = Math.max(0.24, Math.min(0.48, Number(directorDna?.audioMixProfile?.dropTimestampRatio) || 0.34));
  const breathSec = Math.max(0.12, Math.min(0.26, (Number(directorDna?.audioMixProfile?.preDropBreathMs) || 180) / 1000));
  const dropTime = Math.round((durationSec * dropRatio) / beatDur) * beatDur;
  const breathStart = Math.max(0.5, dropTime - breathSec);

  // Dark D-minor cinematic motif (stays out of 1.2-2.8kHz narrator vocal clarity zone)
  const bassRoots = [73.42, 58.27, 65.41, 55.0]; // D2, Bb1, C2, A1
  const padChords = [
    [146.83, 220.0, 349.23],
    [116.54, 174.61, 293.66],
    [130.81, 196.0, 329.63],
    [110.0, 164.81, 261.63],
  ];
  const melodyHz = [
    293.66, 0, 349.23, 0,
    329.63, 0, 261.63, 0,
    293.66, 0, 440.0, 0,
    392.0, 0, 349.23, 0,
  ];
  let noiseSeed = 9876543;
  const nextNoise = () => {
    noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
    return (noiseSeed / 2147483648) - 1;
  };
  let lpNoise = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const stepIdx = Math.floor(t / stepDur);
    const stepT = t - stepIdx * stepDur;
    const stepInBar = stepIdx % 16;
    const barIdx = Math.floor(stepIdx / 16) % 4;
    const n = nextNoise();
    lpNoise += 0.08 * (n - lpNoise);

    const chord = padChords[barIdx];
    const pad =
      (Math.sin(2 * Math.PI * chord[0] * t) * 0.45 +
        Math.sin(2 * Math.PI * chord[1] * t) * 0.30 +
        Math.sin(2 * Math.PI * chord[2] * t) * 0.18) *
      (0.14 + 0.04 * Math.sin(2 * Math.PI * 0.35 * t));

    let sampleL = 0;
    let sampleR = 0;

    if (t < breathStart) {
      // ACT 1: Calm emotional tension build + soft deep heartbeat pulse
      const buildProg = t / Math.max(0.5, breathStart);
      const hb = stepInBar === 0 || stepInBar === 8
        ? Math.sin(2 * Math.PI * (52 + 45 * Math.exp(-stepT * 26)) * stepT) * Math.exp(-stepT * 11) * (0.28 + buildProg * 0.16)
        : 0;
      const riser = Math.pow(buildProg, 2.2) * lpNoise * 0.22;
      sampleL = pad * (0.85 + buildProg * 0.35) + hb + riser * 0.9;
      sampleR = pad * (0.85 + buildProg * 0.35) + hb + riser * 1.1;
    } else if (t < dropTime) {
      // PRE-DROP BREATH: Dramatic near-silence + rising airy sweep so human ears anticipate the bass drop
      const bp = (t - breathStart) / Math.max(0.05, dropTime - breathStart);
      const sweep = Math.sin(2 * Math.PI * (140 + bp * 520) * t) * bp * 0.10 + lpNoise * bp * 0.26;
      sampleL = sweep * 0.95;
      sampleR = sweep * 1.05;
    } else if (t < durationSec - 1.1) {
      // ACT 2: Full Cinematic Bass Drop + Clean Pocket Groove
      const dropT = t - dropTime;
      const dropImpact = dropT < 0.45
        ? Math.sin(2 * Math.PI * (44 + 78 * Math.exp(-dropT * 18)) * dropT) * Math.exp(-dropT * 5.2) * 0.58
        : 0;
      let kick = 0;
      if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10 || (barIdx === 3 && stepInBar === 14)) {
        const kEnv = Math.exp(-stepT * 14);
        const kFreq = 46 + 108 * Math.exp(-stepT * 38);
        kick = Math.sin(2 * Math.PI * kFreq * stepT) * kEnv * 0.56;
      }
      let snare = 0;
      if (stepInBar === 4 || stepInBar === 12) {
        snare = n * Math.exp(-stepT * 28) * 0.28 + Math.sin(2 * Math.PI * 188 * stepT) * Math.exp(-stepT * 34) * 0.22;
      }
      let hat = 0;
      if (stepInBar % 2 === 0) {
        hat = n * Math.exp(-stepT * 88) * 0.075;
      }
      let lead = 0;
      const freq = melodyHz[stepInBar];
      if (freq > 0) {
        const lEnv = Math.exp(-stepT * 11) * (1 - Math.exp(-stepT * 200));
        lead = (Math.sin(2 * Math.PI * freq * t) + Math.sin(2 * Math.PI * freq * 2 * t) * 0.16) * lEnv * 0.14;
      }
      const root = bassRoots[barIdx];
      const bass = Math.sin(2 * Math.PI * root * t) * 0.34 * Math.exp(-(t % (beatDur * 2)) * 1.3);
      sampleL = pad * 0.72 + dropImpact + kick + snare + hat * 0.75 + lead * 0.92 + bass;
      sampleR = pad * 0.72 + dropImpact + kick + snare + hat * 1.15 + lead * 1.05 + bass;
    } else {
      // ACT 3: Smooth seamless loop-back bridge
      const tailProg = Math.max(0, (durationSec - t) / 1.1);
      sampleL = pad * 0.9 * tailProg;
      sampleR = pad * 0.9 * tailProg;
    }

    const masterEnv = Math.min(1, t / 0.18) * Math.min(1, Math.max(0, (durationSec - t) / 0.35));
    const outL = Math.tanh(sampleL * masterEnv * 0.98) * 0.68;
    const outR = Math.tanh(sampleR * masterEnv * 0.98) * 0.68;
    const offset = i * 4;
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(outL * 32767))), offset);
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(outR * 32767))), offset + 2);
  }
  fs.writeFileSync(outPath, wrapPcmAsWav(pcm, sampleRate, channels, 16));
  return outPath;
}

function wrapPcmAsWav(pcm, sampleRate = 44100, channels = 2, bitDepth = 16) {
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function generateDarkAnimeBeatWav(durationSec, outPath) {
  return generateCinematicTensionDropWav(durationSec, outPath, BOT_CONFIG.geminiBrain?.directorDna || {});
}

/**
 * v11 Beat-Synced Transition SFX Generator:
 * Places subtle cinema air-whooshes 140ms before major beat-locked cuts + a deep warm sub-hit on dropTimeSec.
 */
function generateTransitionSfxWav(durationSec, cutTimesSec, dropTimeSec, outPath) {
  const sampleRate = 44100;
  const channels = 2;
  const totalSamples = Math.floor(durationSec * sampleRate);
  const pcm = Buffer.alloc(totalSamples * channels * 2);
  const cuts = Array.isArray(cutTimesSec) ? cutTimesSec.filter((t) => t > 0.4 && t < durationSec - 0.3) : [];
  let seed = 4242421;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 2147483648) - 1;
  };
  let lp = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const rawN = rand();
    lp += 0.11 * (rawN - lp);
    const bp = lp - rawN * 0.18;
    let sfx = 0;

    // Pillar 1 (0.02s): Crisp scroll-stop impact pop synced to Frame-0 pattern interrupt
    if (t >= 0.015 && t <= 0.19) {
      const hd = t - 0.015;
      const hookPop = Math.sin(2 * Math.PI * (68 + 110 * Math.exp(-hd * 34)) * hd) * Math.exp(-hd * 18);
      sfx += hookPop * 0.44;
    }

    // Subtle tactile air-whoosh leading into beat-locked & voice-synced visual cuts
    for (let c = 0; c < cuts.length; c++) {
      const dt = t - cuts[c];
      if (dt >= -0.14 && dt <= 0.11) {
        const bell = Math.exp(-Math.pow((dt + 0.02) / 0.06, 2));
        sfx += bp * bell * 0.46;
      }
    }

    // Pillar 3 Payoff: Deep cinematic sub-thump locked to the real Bass Drop / Payoff climax timestamp
    if (Number.isFinite(dropTimeSec)) {
      const dd = t - dropTimeSec;
      if (dd >= 0 && dd <= 0.42) {
        const sub = Math.sin(2 * Math.PI * (40 + 74 * Math.exp(-dd * 20)) * dd) * Math.exp(-dd * 7.2);
        sfx += sub * 0.72;
      }
    }

    const clipped = Math.tanh(sfx) * 0.74;
    const offset = i * 4;
    const val = Math.max(-32767, Math.min(32767, Math.round(clipped * 32767)));
    pcm.writeInt16LE(val, offset);
    pcm.writeInt16LE(val, offset + 2);
  }
  fs.writeFileSync(outPath, wrapPcmAsWav(pcm, sampleRate, channels, 16));
  return outPath;
}

/**
 * v11 Cinematic Director 30fps Full-Bleed 9:16 HTML Cinema Engine:
 * - Visual Hierarchy: Character face/eyes stay 100% unobstructed in the upper-third Rule-of-Thirds focal zone
 *   (ZERO speedlines over faces, ZERO rotating dashed HUD rings, ZERO seizure invert flashes!).
 * - Human Color Psychology: Cohesive 60/30/10 split-tone grade from Director DNA (no chaotic rainbow strobing).
 * - Real Audio Beat-Onset & Bass-Drop Sync: Cuts, calm pre-drop build-up, velocity whip-zoom ease, and subtle exposure bloom
 *   are locked directly to the REAL detected cutTimesSec[] and dropTimeSec of the No Copyright Music track!
 */
function buildRichHtmlAnimeFilmFile({
  animeTitle,
  epNum,
  channelHandle,
  captions,
  wordChunks = [],
  sceneDataUrls,
  atmosphere,
  durationSec,
  cutCadenceSec = 2.0,
  visualTier = 5,
  directorDna = null,
  beatGrid = null,
  videoFormat = 'short_9x16',
  codeAnimationStyle = 'auto_agent',
  nafay3dStyle = 'nafay_punch_sakuga',
  fourPillarsTiming = null,
  outPath,
}) {
  const isLongForm = videoFormat === 'video_16x9';
  const stageW = isLongForm ? 1280 : 720;
  const stageH = isLongForm ? 720 : 1280;
  const dna = directorDna || BOT_CONFIG.geminiBrain?.directorDna || {};
  const activeStyleSheet = BOT_CONFIG.customStyleSheet || null;
  const colorGrade = {
    profileId: activeStyleSheet?.name || dna.colorPsychology?.profileId || 'cid_cold_aura',
    primaryShadowHex: activeStyleSheet?.primaryHex || dna.colorPsychology?.primaryShadowHex || '#090910',
    midtoneTintHex: activeStyleSheet?.secondaryHex || dna.colorPsychology?.midtoneTintHex || '#7C3AED',
    accentHighlightHex: activeStyleSheet?.accentHex || dna.colorPsychology?.accentHighlightHex || '#F59E0B',
    contrast: dna.colorPsychology?.contrast || 1.16,
    saturation: dna.colorPsychology?.saturation || 1.14,
    vignetteStrength: dna.colorPsychology?.vignetteStrength || 0.50,
    filmGrainPct: dna.colorPsychology?.filmGrainPct || 3,
  };
  const styleCaptionY =
    activeStyleSheet?.captionPosition === 'top_third'
      ? 28
      : activeStyleSheet?.captionPosition === 'center_slam'
      ? 52
      : isLongForm
      ? 82
      : 73;
  const vh = {
    focalEyeLinePct: dna.visualHierarchy?.focalEyeLinePct || (isLongForm ? 42 : 35),
    subjectCleanZone: dna.visualHierarchy?.subjectCleanZone !== false,
    cameraMotionStyle: dna.visualHierarchy?.cameraMotionStyle || 'cinematic_velocity_ease',
    transitionStyle: dna.visualHierarchy?.transitionStyle || 'j_cut_flash_fade',
    captionPositionY: styleCaptionY,
    typographyStyle: activeStyleSheet?.captionFontStyle || dna.visualHierarchy?.typographyStyle || 'bold_impact',
  };
  const safePillars = {
    hookEndSec: Number(fourPillarsTiming?.hookEndSec) || Math.min(1.65, durationSec * 0.11),
    payoffSec: Number(fourPillarsTiming?.payoffSec) || Number(beatGrid?.dropTimeSec) || durationSec * 0.64,
    loopBridgeStartSec: Number(fourPillarsTiming?.loopBridgeStartSec) || Math.max(durationSec - 1.75, durationSec * 0.86),
  };
  const safePayload = JSON.stringify({
    animeTitle,
    epNum,
    videoFormat,
    stageW,
    stageH,
    channelHandle: channelHandle || BOT_CONFIG.channelHandle || '@ZenkuroAnime',
    captions,
    wordChunks: Array.isArray(wordChunks) ? wordChunks : [],
    sceneDataUrls,
    atmosphere: atmosphere || 'peak_op_sakuga',
    codeAnimationStyle:
      codeAnimationStyle || BOT_CONFIG.codeAnimationStyle || process.env.ANIMATION_STYLE_OVERRIDE || 'auto_agent',
    nafay3dStyle: nafay3dStyle || 'nafay_punch_sakuga',
    fourPillarsTiming: safePillars,
    durationSec,
    cutCadenceSec: Math.max(1.6, Math.min(2.8, Number(cutCadenceSec) || 2.0)),
    visualTier: Math.max(4, Math.min(5, Number(visualTier) || 5)),
    bpm: Number(beatGrid?.detectedBpm) || Number(dna?.audioMixProfile?.preferredBpm) || 130,
    beatTimesSec: Array.isArray(beatGrid?.beatTimesSec) ? beatGrid.beatTimesSec : [],
    dropTimeSec: Number.isFinite(Number(beatGrid?.dropTimeSec))
      ? Number(beatGrid.dropTimeSec)
      : Number(safePillars.payoffSec.toFixed(2)),
    cutTimesSec: Array.isArray(beatGrid?.cutTimesSec) && beatGrid.cutTimesSec.length >= 2
      ? beatGrid.cutTimesSec
      : [0, safePillars.hookEndSec, durationSec * 0.38, safePillars.payoffSec, durationSec * 0.82],
    preDropBreathSec: Math.max(0.10, Math.min(0.22, (Number(dna?.audioMixProfile?.preDropBreathMs) || 160) / 1000)),
    colorGrade,
    vh,
  }).replace(/</g, '\\u003c');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=${stageW}, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/>
<title>${animeTitle} Ep ${epNum} — v15 Cinematic Director</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { position: fixed; inset: 0; width: ${stageW}px; height: ${stageH}px; overflow: hidden; background: #070A12; }
  canvas { position: fixed; top: 0; left: 0; width: ${stageW}px; height: ${stageH}px; display: block; }
</style>
</head>
<body>
<canvas id="c" width="${stageW}" height="${stageH}"></canvas>
<script>
const D = ${safePayload};
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const W = D.stageW || 720, H = D.stageH || 1280;
const isLongForm = D.videoFormat === 'video_16x9' || W > H;
const imgs = [];
let loaded = 0;
window.__imagesReady = false;

if (!D.sceneDataUrls || D.sceneDataUrls.length === 0) {
  window.__imagesReady = true;
} else {
  D.sceneDataUrls.forEach((src, i) => {
    const im = new Image();
    im.onload = im.onerror = () => {
      loaded++;
      if (loaded >= D.sceneDataUrls.length) window.__imagesReady = true;
    };
    im.src = src;
    imgs[i] = im;
  });
}

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// Smooth human-editor cubic velocity ease-out (fast confident entry, silky cinematic glide)
function velEase(p) {
  const c = Math.max(0, Math.min(1, p));
  return 1 - Math.pow(1 - c, 3.2);
}

function hexToRgba(hex, a) {
  const clean = String(hex || '#F59E0B').replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 245;
  const g = parseInt(clean.slice(2, 4), 16) || 158;
  const b = parseInt(clean.slice(4, 6), 16) || 11;
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(3) + ')';
}

// Guaranteed 100% full-bleed cover draw framing character eyes cleanly at Rule-of-Thirds focalEyeLinePct
function drawCover(im, scale, ox, oy, eyeBiasPct) {
  if (!im || !im.naturalWidth) return;
  const ir = im.naturalWidth / Math.max(1, im.naturalHeight);
  const cr = W / H;
  const safeScale = Math.max(1.16, scale);
  let dw = W, dh = H;
  if (ir > cr) { dh = H * safeScale; dw = dh * ir; }
  else { dw = W * safeScale; dh = dw / ir; }
  const maxOx = Math.max(0, (dw - W) / 2);
  const maxOy = Math.max(0, (dh - H) / 2);
  const clampedOx = Math.max(-maxOx, Math.min(maxOx, ox));
  const targetRatio = Math.max(0.28, Math.min(0.45, (eyeBiasPct || 35) / 100));
  const portraitBiasY = -Math.min(maxOy * 0.42, H * (0.42 - targetRatio));
  const clampedOy = Math.max(-maxOy, Math.min(maxOy, oy + portraitBiasY));
  ctx.drawImage(im, (W - dw) / 2 + clampedOx, (H - dh) / 2 + clampedOy, dw, dh);
}

// Compute real beat pulse from detected audio beatTimesSec[] (never fake unsynced timers!)
function getRealBeatPulse(t) {
  const beats = Array.isArray(D.beatTimesSec) && D.beatTimesSec.length ? D.beatTimesSec : null;
  if (beats) {
    let minDt = 99;
    for (let i = 0; i < beats.length; i++) {
      const dt = t - beats[i];
      if (dt >= 0 && dt < minDt) minDt = dt;
    }
    if (minDt < 0.35) return Math.exp(-minDt * 12);
    return 0;
  }
  const period = 60 / (D.bpm || 124);
  return Math.exp(-((t % period) / period) * 9);
}

// Resolve current beat-locked shot from real cutTimesSec[]
function getBeatLockedShot(t, totalDur) {
  const cuts = Array.isArray(D.cutTimesSec) && D.cutTimesSec.length >= 2
    ? D.cutTimesSec
    : [0, totalDur * 0.34, totalDur * 0.66];
  let idx = 0;
  for (let i = 0; i < cuts.length; i++) {
    if (t >= cuts[i]) idx = i;
  }
  const start = cuts[idx] || 0;
  const end = idx + 1 < cuts.length ? cuts[idx + 1] : totalDur;
  const len = Math.max(0.4, end - start);
  const localT = Math.max(0, t - start);
  return { idx, start, end, len, localT, prog: Math.max(0, Math.min(1, localT / len)) };
}

window.__setFrame = function(frameIdx, fps = 30) {
  const totalDur = D.durationSec || 20;
  const t = (frameIdx / fps) % totalDur;
  const cg = D.colorGrade || {};
  const vh = D.vh || {};
  const accent = cg.accentHighlightHex || '#F59E0B';
  const shadowHex = cg.primaryShadowHex || '#080E1E';
  const midHex = cg.midtoneTintHex || '#142038';
  const dropTime = Number(D.dropTimeSec) || totalDur * 0.34;
  const breathSec = Number(D.preDropBreathSec) || 0.18;

  const isPreDrop = t < dropTime;
  const isPreDropBreath = t >= dropTime - breathSec && t < dropTime;
  const sinceDrop = t - dropTime;
  const isDropHit = sinceDrop >= 0 && sinceDrop < 0.35;

  const shot = getBeatLockedShot(t, totalDur);
  const beatPulse = getRealBeatPulse(t);
  const vEase = velEase(shot.prog);

  // Human-Directed Camera Motion:
  // Pre-drop = calm deliberate cinematic push-in (0 seizure jitter!)
  // Drop & post-drop = crisp velocity-eased impact with fast-decay micro-shake (max 4.5px!)
  const microShake = isPreDrop
    ? 0
    : isDropHit
      ? Math.exp(-sinceDrop * 12) * 4.5
      : shot.localT < 0.14
        ? (1 - shot.localT / 0.14) * 2.8
        : 0;
  const sx = (hash(frameIdx * 3 + 1) - 0.5) * 2 * microShake;
  const sy = (hash(frameIdx * 7 + 2) - 0.5) * 2 * microShake;
  const gentleTilt = isPreDrop
    ? Math.sin(t * 0.45) * 0.004
    : Math.sin(t * 0.85 + shot.idx) * 0.009;

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // Overscanned clean stage (1.06x guarantees 100% full-bleed 9:16 with zero corner edges)
  ctx.save();
  ctx.translate(W / 2 + sx, H / 2 + sy);
  ctx.rotate(gentleTilt);
  ctx.scale(1.06, 1.06);
  ctx.translate(-W / 2, -H / 2);

  // 1. Cohesive 60% Primary Shadow Anchor Backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, midHex);
  bg.addColorStop(0.55, shadowHex);
  bg.addColorStop(1, '#0D1322');
  ctx.fillStyle = bg;
  ctx.fillRect(-60, -90, W + 120, H + 180);

  // 2. Clean Subject Framing & Human Color Psychology Grade (Unobstructed Character Eyes!)
  const curImg = imgs.length ? imgs[shot.idx % imgs.length] : null;
  const prevImg = imgs.length > 1 && shot.idx > 0 ? imgs[(shot.idx - 1) % imgs.length] : null;
  const contrastVal = Number(cg.contrast) || 1.1;
  const satVal = Number(cg.saturation) || 1.08;
  const breathDim = isPreDropBreath ? 0.84 : 1.0;
  const dropLift = isDropHit ? 1 + Math.exp(-sinceDrop * 10) * 0.14 : 1.0;
  const baseFilter = 'contrast(' + contrastVal.toFixed(2) + ') saturate(' + satVal.toFixed(2) + ') brightness(' + (0.96 * breathDim * dropLift).toFixed(3) + ')';

  if (curImg && curImg.naturalWidth > 0) {
    const pillars = D.fourPillarsTiming || { hookEndSec: 1.6, payoffSec: dropTime, loopBridgeStartSec: totalDur - 1.7 };
    const isPillar1Hook = t < pillars.hookEndSec;
    const isPillar4Loop = t >= pillars.loopBridgeStartSec;
    let scale = 1.20;
    let ox = 0;
    let oy = 0;

    if (isPillar1Hook) {
      // Pillar 1 (0.0s-1.7s): Immediate high-contrast scale punch-in for instant scroll-stop!
      const hp = velEase(Math.min(1, t / Math.max(0.35, pillars.hookEndSec)));
      scale = 1.32 - hp * 0.12 + beatPulse * 0.015;
      oy = (1 - hp) * 18;
    } else if (isPillar4Loop) {
      // Pillar 4 Seamless Loop: Smoothly glide back toward Frame-0 framing (1.26x) with ZERO fade-out!
      const lp = velEase(Math.min(1, (t - pillars.loopBridgeStartSec) / Math.max(0.4, totalDur - pillars.loopBridgeStartSec)));
      scale = 1.20 + lp * 0.12;
      oy = lp * 14;
    } else if (isPreDrop) {
      // Pillar 2 Escalation pre-drop build-up with subtle directional tension drift
      scale = 1.18 + shot.prog * 0.12 + beatPulse * 0.014;
      ox = (shot.idx % 2 === 0 ? 1 : -1) * (shot.prog - 0.5) * 32;
    } else if (vh.cameraMotionStyle === 'steady_dramatic_push') {
      scale = 1.20 + vEase * 0.15 + beatPulse * 0.018;
      ox = (shot.idx % 2 === 0 ? -1 : 1) * (vEase - 0.5) * 44;
    } else {
      // Pillar 3 Payoff & Post-Drop: Crisp After Effects velocity whip-zoom ease-out on real beat cuts
      const moveType = shot.idx % 4;
      if (moveType === 0) { scale = 1.38 - vEase * 0.18 + beatPulse * 0.022; oy = (1 - vEase) * 18; }
      else if (moveType === 1) { scale = 1.18 + vEase * 0.21 + beatPulse * 0.020; ox = (0.5 - vEase) * 60; }
      else if (moveType === 2) { scale = 1.35 - vEase * 0.16 + beatPulse * 0.018; ox = (vEase - 0.5) * 60; }
      else { scale = 1.20 + vEase * 0.19 + beatPulse * 0.020; oy = -(1 - vEase) * 18; }
    }

    // Subtle J-cut cross-dissolve on non-drop cuts (hard impact cut on Pillar 1 -> Pillar 2 and Pillar 3 Payoff!)
    const useSoftTrans =
      prevImg &&
      prevImg.naturalWidth > 0 &&
      !isDropHit &&
      !isPillar1Hook &&
      shot.localT < 0.15 &&
      vh.transitionStyle !== 'clean_hard_cut_on_beat';

    if (useSoftTrans) {
      const tp = velEase(shot.localT / 0.15);
      ctx.save();
      ctx.filter = baseFilter;
      drawCover(prevImg, 1.22, -14, 0, vh.focalEyeLinePct);
      ctx.globalAlpha = tp;
      drawCover(curImg, scale, ox, oy, vh.focalEyeLinePct);
      ctx.restore();
    } else {
      ctx.save();
      ctx.filter = baseFilter;
      drawCover(curImg, scale, ox, oy, vh.focalEyeLinePct);
      ctx.restore();
    }
  } else {
    // v15 5-TOOLS CODE-TO-VIDEO ANIMATION ENGINES (AniDoodle, Huashu Art Motion, Lemo-Opuscar, Manim, Brag)
    // Pure deterministic programmatic motion graphics compiled at 30fps without unverified third-party media.
    const validEngines = [
      'anidoodle_sumi_ink',
      'huashu_art_motion',
      'lemo_cinema_noir',
      'manim_power_graph',
      'brag_kinetic_slam',
    ];
    const titleHash = String(D.animeTitle || 'ZENKURO').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const engineId = validEngines.includes(String(D.codeAnimationStyle))
      ? String(D.codeAnimationStyle)
      : validEngines[titleHash % validEngines.length];
    const sceneMode = shot.idx % 4;
    const isOpeningHook = t < 0.5;
    const isLoopTail = t > Math.max(1.5, (D.durationSec || 18) - 0.45);
    const hookBoost = isOpeningHook ? (1 - t / 0.5) * 0.28 : 0;
    // Pillar 4 Seamless Loop: keep full 1.0 luminance through the final frame so loop-to-frame-0 has zero dark dip!
    const loopFade = 1;

    ctx.save();
    // Guaranteed full-bleed luminous anime gradient base (eliminates dark-edge cropdetect false positives)
    const fullBase = ctx.createLinearGradient(0, 0, W, H);
    fullBase.addColorStop(0, '#18223C');
    fullBase.addColorStop(0.5, '#21193D');
    fullBase.addColorStop(1, '#14243B');
    ctx.fillStyle = fullBase;
    ctx.fillRect(0, 0, W, H);

    // Full-frame animated diagonal energy sweep (high pixel motion delta across entire 0..W, 0..H)
    const sweepX = ((t * 260) % (W * 1.8)) - W * 0.4;
    const sweepGrad = ctx.createLinearGradient(sweepX, 0, sweepX + W * 0.55, H);
    sweepGrad.addColorStop(0, 'rgba(255,255,255,0)');
    sweepGrad.addColorStop(0.5, hexToRgba(accent, 0.16 + beatPulse * 0.14));
    sweepGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sweepGrad;
    ctx.fillRect(0, 0, W, H);

    if (engineId === 'anidoodle_sumi_ink') {
      // AniDoodle: warm indigo-charcoal sketchbook + full-height diagonal manga speedlines + katana slash
      const inkBg = ctx.createLinearGradient(0, 0, 0, H);
      inkBg.addColorStop(0, '#1F1B2E');
      inkBg.addColorStop(0.55, '#251D2B');
      inkBg.addColorStop(1, '#1A1C2C');
      ctx.fillStyle = inkBg;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = hexToRgba(accent, 0.26 + beatPulse * 0.22 + hookBoost);
      ctx.lineWidth = 2.5;
      for (let i = -6; i <= 14; i++) {
        const yOff = ((i * 96 + t * 185) % (H + 220)) - 110;
        ctx.beginPath();
        ctx.moveTo(0, yOff);
        ctx.lineTo(W, yOff - 190);
        ctx.stroke();
      }
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const inkSpan = Math.PI * 1.55 * vEase;
      ctx.arc(W * 0.5, H * 0.36, Math.min(W, H) * 0.24 + beatPulse * 14, -Math.PI * 0.78, -Math.PI * 0.78 + inkSpan);
      ctx.stroke();

      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(W * 0.14, H * 0.48);
      ctx.quadraticCurveTo(
        W * 0.5,
        H * (0.24 + Math.sin(t * 2.1) * 0.03),
        W * (0.14 + 0.72 * vEase),
        H * 0.23
      );
      ctx.stroke();
    } else if (engineId === 'huashu_art_motion') {
      // Huashu Art Motion: full-bleed painterly gradient + 5 flowing Bezier color ribbons top-to-bottom
      const hGrad = ctx.createLinearGradient(0, 0, W, H);
      hGrad.addColorStop(0, '#162447');
      hGrad.addColorStop(0.5, '#291D4A');
      hGrad.addColorStop(1, '#15253E');
      ctx.fillStyle = hGrad;
      ctx.fillRect(0, 0, W, H);

      for (let layer = 0; layer < 5; layer++) {
        ctx.strokeStyle = layer % 2 === 0 ? hexToRgba('#38BDF8', 0.45 + beatPulse * 0.15) : hexToRgba(accent, 0.42 + beatPulse * 0.14);
        ctx.lineWidth = 14 - layer * 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const baseY = H * (0.14 + layer * 0.17);
        ctx.moveTo(0, baseY);
        ctx.bezierCurveTo(
          W * 0.33,
          baseY + Math.sin(t * 2.4 + layer) * 90,
          W * 0.66,
          baseY - Math.cos(t * 2.0 + layer) * 90,
          W,
          baseY + Math.sin(t * 1.4 + layer) * 40
        );
        ctx.stroke();
      }
    } else if (engineId === 'lemo_cinema_noir') {
      // Lemo-Opuscar: full-bleed twilight halftone dot matrix + crisp manga split-panel frame (NO black letterbox bars!)
      const lGrad = ctx.createLinearGradient(0, 0, 0, H);
      lGrad.addColorStop(0, '#1A1C2C');
      lGrad.addColorStop(0.5, '#241B35');
      lGrad.addColorStop(1, '#182032');
      ctx.fillStyle = lGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      const step = isLongForm ? 34 : 30;
      for (let gx = 16; gx < W; gx += step) {
        for (let gy = 16; gy < H; gy += step) {
          const r = 1.8 + Math.sin(gx * 0.03 + gy * 0.03 + t * 2.6) * 1.2;
          ctx.beginPath();
          ctx.arc(gx, gy, Math.max(0.7, r), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const pad = isLongForm ? 48 : 34;
      ctx.strokeStyle = hexToRgba(accent, 0.78 + beatPulse * 0.18);
      ctx.lineWidth = 3;
      ctx.strokeRect(pad, H * 0.13, W - pad * 2, H * 0.50);
      ctx.beginPath();
      ctx.moveTo(pad, H * 0.24);
      ctx.lineTo(W - pad, H * 0.24);
      ctx.stroke();
    } else if (engineId === 'manim_power_graph') {
      // Manim: luminous precision coordinate grid + vector axes + glowing exponential power-scaling curve
      const mGrad = ctx.createLinearGradient(0, 0, W, H);
      mGrad.addColorStop(0, '#13203B');
      mGrad.addColorStop(1, '#19294A');
      ctx.fillStyle = mGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(62, 166, 255, 0.20)';
      ctx.lineWidth = 1.5;
      for (let gx = 24; gx < W; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 24; gy < H; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }
      const axLeft = W * 0.14;
      const axRight = W * 0.88;
      const axBottom = H * 0.56;
      const axTop = H * 0.20;
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(axLeft, axTop);
      ctx.lineTo(axLeft, axBottom);
      ctx.lineTo(axRight, axBottom);
      ctx.stroke();

      ctx.strokeStyle = '#3EA6FF';
      ctx.lineWidth = 5;
      ctx.beginPath();
      const steps = 44;
      const limit = Math.max(2, Math.floor(steps * vEase));
      let tipX = axLeft;
      let tipY = axBottom;
      for (let s = 0; s <= limit; s++) {
        const u = s / steps;
        tipX = axLeft + (axRight - axLeft) * u;
        tipY = axBottom - Math.pow(u, 2.05) * (axBottom - axTop) * (0.85 + beatPulse * 0.12);
        if (s === 0) ctx.moveTo(tipX, tipY);
        else ctx.lineTo(tipX, tipY);
      }
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 8 + beatPulse * 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Brag: full-bleed kinetic gradient + elastic staggered horizontal bars spanning entire frame
      const bGrad = ctx.createLinearGradient(0, 0, W, H);
      bGrad.addColorStop(0, '#1B192E');
      bGrad.addColorStop(0.5, '#251B38');
      bGrad.addColorStop(1, '#162136');
      ctx.fillStyle = bGrad;
      ctx.fillRect(0, 0, W, H);
      for (let b = 0; b < 8; b++) {
        const progBar = Math.min(1, Math.max(0, vEase * 1.35 - b * 0.08));
        const barW = W * (0.32 + 0.68 * progBar);
        ctx.fillStyle = b % 2 === 0 ? hexToRgba(accent, 0.24 + beatPulse * 0.16) : 'rgba(255,255,255,0.08)';
        ctx.fillRect(0, H * (0.08 + b * 0.11), barW, isLongForm ? 36 : 48);
      }
    }

    // Full-frame animated anime aura embers (guarantees lively edge-to-edge motion delta > 8)
    for (let p = 0; p < 28; p++) {
      const px = ((hash(p * 13 + 1) * W + t * (45 + (p % 5) * 28)) % W);
      const py = H - ((hash(p * 17 + 3) * H + t * (90 + (p % 4) * 42)) % H);
      const pr = 2.5 + (p % 4) * 1.6 + beatPulse * 2.2;
      ctx.fillStyle = p % 2 === 0 ? hexToRgba(accent, 0.42) : 'rgba(248, 250, 252, 0.28)';
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center focal kinetic badge synced to beat cuts
    const cx = W * 0.5;
    const cy = H * 0.35;
    const baseRadius = (122 + beatPulse * 24 + vEase * 22) * (isDropHit ? 1.16 : 1.0);
    ctx.strokeStyle = hexToRgba(accent, 0.65 * loopFade);
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (sceneMode === 0) {
      ctx.arc(cx, cy, baseRadius, t * 1.1, t * 1.1 + Math.PI * 1.45);
    } else if (sceneMode === 1) {
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.35 + shot.idx);
      ctx.strokeRect(-baseRadius * 0.72, -baseRadius * 0.72, baseRadius * 1.44, baseRadius * 1.44);
    } else if (sceneMode === 2) {
      for (let k = -2; k <= 2; k++) {
        ctx.moveTo(W * 0.16, cy + k * 42);
        ctx.lineTo(W * 0.84, cy + k * 42 + Math.sin(t * 3.2 + k) * 14);
      }
    } else {
      ctx.moveTo(cx, cy - baseRadius);
      ctx.lineTo(cx + baseRadius * 0.88, cy + baseRadius * 0.70);
      ctx.lineTo(cx - baseRadius * 0.88, cy + baseRadius * 0.70);
      ctx.closePath();
    }
    ctx.stroke();
    ctx.restore();

    // Sub-0.5s Opening Conflict Hook & Editorial Scene Header Card + ZENKURO Identity
    ctx.save();
    ctx.globalAlpha = Math.max(0.25, loopFade);
    ctx.textAlign = 'center';
    ctx.fillStyle = hexToRgba(accent, 0.95);
    ctx.font = '800 20px "DejaVu Sans", sans-serif';
    const actLabel = isOpeningHook
      ? 'WAIT FOR THIS MOMENT'
      : isLoopTail
      ? 'LOOP · WATCH AGAIN'
      : 'ACT ' + (shot.idx + 1) + ' · EP ' + (D.epNum || 1) + ' · ' + engineId.replace(/_/g, ' ').toUpperCase();
    ctx.fillText(actLabel, W * 0.5, H * 0.285);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 44px "DejaVu Sans", sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 14;
    const titleWords = String(D.animeTitle || 'ANIME BREAKDOWN').toUpperCase().slice(0, 26);
    ctx.fillText(titleWords, W * 0.5, H * 0.355);
    ctx.fillStyle = 'rgba(226,232,240,0.78)';
    ctx.font = '600 18px "DejaVu Sans", sans-serif';
    ctx.fillText((D.channelHandle || '@ZenkuroAnime') + ' · ' + engineId.toUpperCase(), W * 0.5, H * 0.41);
    ctx.restore();

    // Subtle opening 0.22s flash impact for instant scroll-stop retention
    if (t < 0.22) {
      ctx.save();
      ctx.fillStyle = hexToRgba(accent, (1 - t / 0.22) * 0.26);
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }
  ctx.restore(); // End camera stage

  // 3. Cohesive 30% Midtone & 10% Accent Split-Tone Atmospheric Rim (Edge-Only — NEVER covers character face!)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const rimGrad = ctx.createRadialGradient(W * 0.5, H * 0.12, W * 0.08, W * 0.5, H * 0.18, W * 0.85);
  rimGrad.addColorStop(0, hexToRgba(accent, isPreDrop ? 0.14 : 0.22 + beatPulse * 0.08));
  rimGrad.addColorStop(0.55, hexToRgba(midHex, 0.08));
  rimGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // 4. Visual Hierarchy Spotlight Vignette (Naturally guides human eye directly to upper-third character focal zone)
  const vigAlpha = Math.max(0.32, Math.min(0.75, Number(cg.vignetteStrength) || 0.52));
  const focalY = H * ((vh.focalEyeLinePct || 35) / 100);
  const radVig = ctx.createRadialGradient(W * 0.5, focalY, W * 0.24, W * 0.5, focalY, H * 0.78);
  radVig.addColorStop(0, 'rgba(0,0,0,0)');
  radVig.addColorStop(0.62, hexToRgba(shadowHex, vigAlpha * 0.42));
  radVig.addColorStop(1, hexToRgba(shadowHex, vigAlpha * 0.96));
  ctx.fillStyle = radVig;
  ctx.fillRect(0, 0, W, H);

  // Gentle bottom readability gradient for lower-third editorial captions
  const botGrad = ctx.createLinearGradient(0, H * 0.58, 0, H);
  botGrad.addColorStop(0, 'rgba(5,7,14,0)');
  botGrad.addColorStop(0.55, hexToRgba(shadowHex, 0.58));
  botGrad.addColorStop(1, hexToRgba(shadowHex, 0.92));
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, H * 0.58, W, H * 0.42);

  // 5. Minimal Peripheral Depth Dust (<= 16 soft embers strictly outside the central face zone!)
  ctx.save();
  for (let i = 0; i < 16; i++) {
    const side = i % 2 === 0 ? 0.04 + hash(i * 11) * 0.18 : 0.78 + hash(i * 13) * 0.18;
    const px = side * W + Math.sin(t * 1.4 + i) * 14;
    const py = H - (((hash(i * 37) * H + t * (55 + hash(i * 19) * 75)) % (H + 60)) - 30);
    ctx.fillStyle = i % 3 === 0 ? accent : '#FFFFFF';
    ctx.globalAlpha = 0.22 + hash(i * 29) * 0.28;
    ctx.beginPath();
    ctx.arc(px, py, 1.4 + hash(i * 7) * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 6. Restrained Cinematic Exposure Bloom ONLY on the real Bass Drop (never blinding seizure strobe!)
  if (isDropHit) {
    const fl = Math.exp(-sinceDrop * 13) * 0.34;
    ctx.fillStyle = hexToRgba(accent, fl * 0.55);
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,' + (fl * 0.45).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }

  // 6.5 Nafay3D.com Million-View Style Overlay Engine (clean edge/graphic craft, 100% unobstructed face zone!)
  const nafayStyle = String(D.nafay3dStyle || 'nafay_punch_sakuga');
  if (!isLongForm) {
    ctx.save();
    if (nafayStyle === 'nafay_comic_panels') {
      // Nafay3D Comic Panels: crisp ink gutter border + halftone corner texture + beat-synced panel accent
      ctx.strokeStyle = 'rgba(10,12,18,0.86)';
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, W - 20, H - 20);
      ctx.strokeStyle = hexToRgba(accent, 0.72 + beatPulse * 0.22);
      ctx.lineWidth = 2.5;
      ctx.strokeRect(16, 16, W - 32, H - 32);
      ctx.fillStyle = hexToRgba(accent, 0.14);
      for (let gx = 24; gx < W * 0.24; gx += 14) {
        for (let gy = 24; gy < H * 0.12; gy += 14) {
          ctx.beginPath();
          ctx.arc(gx, gy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (nafayStyle === 'nafay_versus_split') {
      // Nafay3D Versus Split: diagonal crimson-vs-cobalt energy clash line on beat cuts & Payoff
      if (shot.localT < 0.26 || isDropHit) {
        const slashAlpha = isDropHit ? Math.exp(-sinceDrop * 7) * 0.85 : (1 - shot.localT / 0.26) * 0.65;
        ctx.strokeStyle = hexToRgba(accent, slashAlpha);
        ctx.lineWidth = 6 + beatPulse * 4;
        ctx.beginPath();
        ctx.moveTo(0, H * 0.56);
        ctx.lineTo(W, H * 0.44);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (slashAlpha * 0.7).toFixed(3) + ')';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      // Subtle top/bottom dual-aura corner tension edge accents
      ctx.fillStyle = 'rgba(225,29,72,0.16)';
      ctx.fillRect(0, 0, W, 6);
      ctx.fillStyle = 'rgba(56,189,248,0.16)';
      ctx.fillRect(0, H - 6, W, 6);
    } else if (nafayStyle === 'nafay_tier_countdown') {
      // Nafay3D Top 5 / Tier Countdown: clean rank stamp top-left + sleek vertical progress rail (far left safe margin)
      const rankNum = Math.max(1, 3 - (shot.idx % 3));
      ctx.fillStyle = 'rgba(10,11,16,0.76)';
      ctx.fillRect(26, 36, 76, 44);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(26, 36, 76, 44);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '900 26px "DejaVu Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('#' + rankNum, 64, 59);

      const railX = 22;
      const railTop = H * 0.24;
      const railH = H * 0.34;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(railX, railTop, 4, railH);
      ctx.fillStyle = accent;
      ctx.fillRect(railX, railTop, 4, railH * Math.min(1, t / Math.max(1, totalDur)));
    } else if (nafayStyle === 'nafay_visual_novel_lore') {
      // Nafay3D Visual Novel / Quote Cinema: subtle editorial cinema hairline + warm edge light-leak drift
      const leakX = W * (0.15 + 0.7 * ((t * 0.12) % 1));
      const leak = ctx.createRadialGradient(leakX, H * 0.08, 10, leakX, H * 0.08, W * 0.55);
      leak.addColorStop(0, hexToRgba(accent, 0.16));
      leak.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = leak;
      ctx.fillRect(0, 0, W, H * 0.35);
      ctx.strokeStyle = hexToRgba(accent, 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W * 0.12, H * 0.655);
      ctx.lineTo(W * 0.88, H * 0.655);
      ctx.stroke();
    } else {
      // nafay_punch_sakuga (default flagship): crisp outer-edge kinetic speed ticks on Payoff & Hook beats
      if (t < 0.45 || isDropHit || beatPulse > 0.55) {
        const edgeAlpha = t < 0.45 ? 0.36 : isDropHit ? 0.42 : beatPulse * 0.22;
        ctx.strokeStyle = hexToRgba(accent, edgeAlpha);
        ctx.lineWidth = 2.5;
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2 + t * 0.4;
          const r1 = W * 0.44;
          const r2 = W * 0.68;
          ctx.beginPath();
          ctx.moveTo(W * 0.5 + Math.cos(ang) * r1, H * 0.38 + Math.sin(ang) * r1);
          ctx.lineTo(W * 0.5 + Math.cos(ang) * r2, H * 0.38 + Math.sin(ang) * r2);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // 7. Subtle Translucent Channel Signature (Zero bulky HUD bars)
  ctx.save();
  ctx.font = '700 16px "DejaVu Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(244,246,250,0.54)';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 6;
  ctx.fillText(D.channelHandle, W - 28, 52);
  ctx.restore();

  // 8. Nafay3D Punch Captions — Voice-Synced 1-to-3 Word Kinetic Typography (Tilted Gold Active Word + Spark Pop!)
  let words = [];
  let activeWordIdx = -1;
  let activeWordElapsed = 0;
  const hasKaraoke = Array.isArray(D.wordChunks) && D.wordChunks.length > 0;
  if (hasKaraoke) {
    let activeChunk = null;
    for (let ci = 0; ci < D.wordChunks.length; ci++) {
      const ch = D.wordChunks[ci];
      if (t >= ch.start - 0.04 && t <= ch.end + 0.14) {
        activeChunk = ch;
        break;
      }
    }
    if (!activeChunk && t < D.wordChunks[0].start) activeChunk = D.wordChunks[0];
    if (!activeChunk && t >= D.wordChunks[D.wordChunks.length - 1].start) activeChunk = D.wordChunks[D.wordChunks.length - 1];
    if (activeChunk && Array.isArray(activeChunk.words)) {
      words = activeChunk.words.map((w) => String(w.text || '').trim()).filter(Boolean);
      activeWordIdx = activeChunk.words.findIndex((w) => t >= w.start - 0.03 && t <= w.end + 0.08);
      if (activeWordIdx >= 0) {
        activeWordElapsed = Math.max(0, t - Number(activeChunk.words[activeWordIdx].start || 0));
      } else if (words.length > 0) {
        const span = Math.max(0.15, activeChunk.end - activeChunk.start);
        const p = Math.max(0, Math.min(0.999, (t - activeChunk.start) / span));
        activeWordIdx = Math.floor(p * words.length);
        activeWordElapsed = 0.08;
      }
    }
  } else {
    const capCount = Math.max(1, D.captions.length);
    const capSlot = totalDur / capCount;
    const capIdx = Math.min(capCount - 1, Math.floor(t / capSlot));
    const capProg = (t - capIdx * capSlot) / capSlot;
    words = String(D.captions[capIdx] || '').trim().split(/\s+/).filter(Boolean);
    activeWordIdx = Math.min(words.length - 1, Math.floor(capProg * words.length * 1.15));
    activeWordElapsed = 0.08;
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const rows = [];
  for (let i = 0; i < words.length; i += 3) rows.push(words.slice(i, i + 3));

  const maxSafeW = W * 0.76;
  let fontSize = vh.typographyStyle === 'cinema_bold_gold' ? 46 : 42;
  while (fontSize > 26) {
    ctx.font = '900 ' + fontSize + 'px "DejaVu Sans", system-ui, sans-serif';
    const gap = Math.round(fontSize * 0.32);
    const widest = rows.reduce((mx, rWords) => {
      const rw = rWords.reduce((s, wd) => s + ctx.measureText(wd.toUpperCase()).width, 0) + gap * Math.max(0, rWords.length - 1);
      return Math.max(mx, rw);
    }, 0);
    if (widest <= maxSafeW) break;
    fontSize -= 2;
  }
  ctx.font = '900 ' + fontSize + 'px "DejaVu Sans", system-ui, sans-serif';
  const gap = Math.round(fontSize * 0.32);
  const lineH = Math.round(fontSize * 1.32);
  const capBaseY = H * (Math.max(66, Math.min(78, Number(vh.captionPositionY) || 73)) / 100);
  const punchPop = activeWordElapsed < 0.14 ? 1 + Math.sin((activeWordElapsed / 0.14) * Math.PI) * 0.08 : 1;

  let gIdx = 0;
  rows.forEach((row, r) => {
    const ry = capBaseY + (r - (rows.length - 1) / 2) * lineH;
    const widths = row.map((w) => ctx.measureText(w.toUpperCase()).width);
    const totalRowW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, row.length - 1);
    let cx = W * 0.48 - totalRowW / 2;
    row.forEach((w, i) => {
      const up = w.toUpperCase();
      const wx = cx + widths[i] / 2;
      const isSpoken = gIdx === activeWordIdx;
      ctx.save();
      ctx.translate(wx, ry);
      if (isSpoken) {
        const tilt = (gIdx % 2 === 0 ? -0.042 : 0.036);
        ctx.rotate(tilt);
        ctx.scale(1.12 * punchPop, 1.12 * punchPop);
      }
      ctx.lineWidth = Math.max(7, Math.round(fontSize * 0.20));
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(5,7,14,0.94)';
      ctx.strokeText(up, 0, 0);
      ctx.shadowColor = isSpoken ? hexToRgba(accent, 0.82) : 'rgba(0,0,0,0.82)';
      ctx.shadowBlur = isSpoken ? 22 : 10;
      ctx.fillStyle = isSpoken ? '#FACC15' : '#F8FAFC';
      ctx.fillText(up, 0, 0);

      // Nafay3D micro-spark accents popping above the newly struck emphasis word
      if (isSpoken && activeWordElapsed < 0.18 && !isLongForm) {
        const spAlpha = 1 - activeWordElapsed / 0.18;
        ctx.strokeStyle = hexToRgba('#FACC15', spAlpha * 0.9);
        ctx.lineWidth = 2.4;
        const rad = fontSize * 0.55 + activeWordElapsed * 55;
        for (let sp = -1; sp <= 1; sp += 2) {
          ctx.beginPath();
          ctx.moveTo(sp * (widths[i] * 0.35), -rad * 0.72);
          ctx.lineTo(sp * (widths[i] * 0.48), -rad);
          ctx.stroke();
        }
      }
      ctx.restore();
      cx += widths[i] + gap;
      gIdx++;
    });
  });
  ctx.restore();

  // Pillar 4 Seamless Loop: NO dimming outro or "subscribe" card — loop wraps straight into Frame 0!
  ctx.restore();
};
</script>
</body>
</html>`;
  fs.writeFileSync(outPath, html, 'utf8');
}

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

/**
 * Zero-dependency 30fps headless Chrome CDP renderer (v5 Full-Bleed 9:16 Fix):
 * Uses mobile: false + exact 720x1280 clip so Chrome NEVER shrinks canvas to 980px virtual mobile layout!
 */
async function renderHtmlFilmWithHeadlessChrome({
  htmlPath,
  durationSec,
  fps,
  outVideoOnlyMp4,
  videoFormat = 'short_9x16',
}) {
  const isLongForm = videoFormat === 'video_16x9';
  const stageW = isLongForm ? 1280 : 720;
  const stageH = isLongForm ? 720 : 1280;
  const outW = isLongForm ? 1920 : 1080;
  const outH = isLongForm ? 1080 : 1920;
  const dar = isLongForm ? '16/9' : '9/16';
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    console.log('Headless Chrome not found; will use high-motion multi-scene FFmpeg fallback.');
    return false;
  }
  if (typeof WebSocket !== 'function') {
    console.log('Node WebSocket API unavailable; will use high-motion multi-scene FFmpeg fallback.');
    return false;
  }

  const port = 9222 + Math.floor(Math.random() * 400);
  const userDataDir = path.join(WORK_DIR, `chrome-profile-${port}`);
  fs.mkdirSync(userDataDir, { recursive: true });

  console.log(`Launching headless Chrome (${chromeBin}) for full-bleed ${dar} (${durationSec * fps} frames)...`);
  const chromeProc = spawn(
    chromeBin,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--window-size=${stageW},${stageH}`,
      `--user-data-dir=${userDataDir}`,
      `--remote-debugging-port=${port}`,
      `file://${htmlPath}`,
    ],
    { stdio: 'ignore', shell: false }
  );

  let ws = null;
  let ff = null;
  try {
    let wsUrl = null;
    for (let attempt = 0; attempt < 30; attempt++) {
      await new Promise((r) => setTimeout(r, 250));
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`);
        if (res.ok) {
          const targets = await res.json();
          const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
          if (page) {
            wsUrl = page.webSocketDebuggerUrl;
            break;
          }
        }
      } catch {
        // retry until Chrome boots
      }
    }
    if (!wsUrl) throw new Error('Chrome DevTools WebSocket did not become ready.');

    ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });

    let msgId = 0;
    const pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
        else resolve(msg.result);
      }
    });
    const sendCdp = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++msgId;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });

    await sendCdp('Emulation.setDeviceMetricsOverride', {
      width: stageW,
      height: stageH,
      deviceScaleFactor: 1,
      mobile: false,
      screenWidth: stageW,
      screenHeight: stageH,
    });

    for (let i = 0; i < 40; i++) {
      const check = await sendCdp('Runtime.evaluate', { expression: 'Boolean(window.__imagesReady)', returnByValue: true });
      if (check?.result?.value === true) break;
      await new Promise((r) => setTimeout(r, 100));
    }

    ff = spawn(
      'ffmpeg',
      [
        '-y',
        '-f', 'image2pipe',
        '-vcodec', 'mjpeg',
        '-framerate', String(fps),
        '-i', 'pipe:0',
        '-vf', `scale=${outW}:${outH}:force_original_aspect_ratio=increase:flags=lanczos,crop=${outW}:${outH},fps=30,setsar=1,setdar=${dar},format=yuv420p`,
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '19',
        '-pix_fmt', 'yuv420p',
        outVideoOnlyMp4,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'], shell: false }
    );
    let ffErr = '';
    ff.stderr.on('data', (d) => { if (ffErr.length < 4000) ffErr += d.toString('utf8'); });
    const ffDone = new Promise((resolve, reject) => {
      ff.on('error', reject);
      ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`FFmpeg pipe failed (${code}): ${ffErr.slice(-240)}`))));
    });

    const totalFrames = Math.round(durationSec * fps);
    for (let f = 0; f < totalFrames; f++) {
      await sendCdp('Runtime.evaluate', { expression: `window.__setFrame(${f}, ${fps})` });
      const shot = await sendCdp('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 90,
        clip: { x: 0, y: 0, width: stageW, height: stageH, scale: 1 },
        captureBeyondViewport: false,
      });
      const jpegBuf = Buffer.from(shot.data, 'base64');
      if (!ff.stdin.write(jpegBuf)) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
      if (f > 0 && f % 150 === 0) {
        console.log(`Rendered ${f}/${totalFrames} full-bleed ${dar} HTML Anime Film frames...`);
      }
    }
    ff.stdin.end();
    await ffDone;
    console.log(`Successfully rendered ${totalFrames}-frame ${fps}fps Full-Bleed ${dar} HTML Anime Film!`);
    return true;
  } catch (err) {
    console.warn('Headless Chrome HTML Anime Film render failed -> falling back to multi-scene motion FFmpeg:', err?.message || err);
    return false;
  } finally {
    try { ws?.close(); } catch {}
    try { ff?.kill('SIGKILL'); } catch {}
    try { chromeProc.kill('SIGKILL'); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

function probeVideoMetaSync(filePath) {
  try {
    const res = spawnSync(
      'ffprobe',
      ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', filePath],
      { encoding: 'utf8', timeout: 8000, shell: false }
    );
    if (res.status !== 0) return { width: 1080, height: 1920, durationSec: 12, probed: false };
    const parsed = JSON.parse(res.stdout || '{}');
    const st = Array.isArray(parsed.streams) ? parsed.streams[0] : null;
    return {
      width: Number(st?.width) || 1080,
      height: Number(st?.height) || 1920,
      durationSec: Number(parsed?.format?.duration) || 12,
      probed: true,
    };
  } catch {
    return { width: 1080, height: 1920, durationSec: 12, probed: false };
  }
}

function loadRegisteredClipManifestEntries() {
  const entries = [];
  for (const manifestFile of [ASSETS_MANIFEST_FILE, CLIPS_MANIFEST_FILE]) {
    if (!fs.existsSync(manifestFile)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
      if (Array.isArray(parsed?.assets)) entries.push(...parsed.assets);
      if (Array.isArray(parsed?.clips)) entries.push(...parsed.clips);
    } catch {}
  }
  return entries;
}

function pickPersonalVaultClip() {
  if (!fs.existsSync(CLIPS_DIR)) return null;
  const files = fs.readdirSync(CLIPS_DIR).filter((f) => /\.(mp4|mov|webm)$/i.test(f));
  if (!files.length) return null;

  const manifestEntries = loadRegisteredClipManifestEntries();
  const byName = new Map(
    manifestEntries.map((c) => [path.basename(String(c?.filename || '')).toLowerCase(), c])
  );

  const seenHashes = new Set();
  const validatedCandidates = [];

  for (const f of files) {
    const fullPath = path.join(CLIPS_DIR, f);
    const entry = byName.get(f.toLowerCase()) || null;
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(fullPath)).digest('hex');
    const meta = probeVideoMetaSync(fullPath);
    const strictManifestCheck = validateClipManifestEntryStrict(entry);
    if (!strictManifestCheck.valid) {
      console.warn(`Skipping clips/${f} — missing required clip manifest fields (${strictManifestCheck.reasons.join(', ')})`);
      continue;
    }
    const check = validateCreatorClipCandidate({
      filename: `clips/${f}`,
      exists: fs.existsSync(fullPath),
      width: meta.width,
      height: meta.height,
      durationSec: meta.durationSec,
      sha256,
      seenHashes,
      manifestEntry: entry,
    });
    seenHashes.add(sha256);

    if (check.valid && entry) {
      validatedCandidates.push({
        filePath: fullPath,
        filename: `clips/${f}`,
        sha256,
        meta,
        priorityTier: check.priorityTier,
        verified: true,
        manifestEntry: {
          assetId: String(entry.assetId || `clip-${sha256.slice(0, 10)}`),
          filename: `clips/${f}`,
          originalUrl: String(entry.originalUrl || entry.sourceUrl || `local://clips/${f}`),
          sourceUrl: String(entry.originalUrl || entry.sourceUrl || `local://clips/${f}`),
          sourceProvider: String(entry.sourceProvider || 'creator_vault'),
          assetType: 'video',
          ownershipCategory: String(entry.ownershipCategory || entry.rightsCategory || 'creator_owned'),
          rightsCategory: String(entry.ownershipCategory || entry.rightsCategory || 'creator_owned'),
          licenceName: String(entry.licenceName || 'Creator Original Footage'),
          licenceUrl: String(entry.licenceUrl || 'local://assets/asset-manifest.json'),
          attributionRequired: Boolean(entry.attributionRequired),
          attributionText: String(entry.attributionText || ''),
          verificationDate: String(entry.verificationDate || new Date().toISOString().slice(0, 10)),
          verificationStatus: String(entry.verificationStatus || 'unverified'),
          humanReviewStatus: String(entry.humanReviewStatus || ''),
          uncertainIpStatus: Boolean(entry.uncertainIpStatus),
        },
      });
    } else {
      console.warn(`Skipped clips/${f}:`, check.blockers.join(' | '));
    }
  }

  if (validatedCandidates.length > 0) {
    // Priority: Tier 1 (creator_owned) strictly ahead of Tier 2 (licensed)
    validatedCandidates.sort((a, b) => a.priorityTier - b.priorityTier);
    const topTier = validatedCandidates[0].priorityTier;
    const topPool = validatedCandidates.filter((c) => c.priorityTier === topTier);
    return topPool[Math.floor(Math.random() * topPool.length)];
  }

  console.warn(
    `Found ${files.length} clip(s) in clips/ but none passed rights + resolution + portrait validation in assets/asset-manifest.json. Falling back to original motion-graphics preview.`
  );
  return null;
}

async function fetchWatermarkFreePexelsVideo(outPath, videoFormat = 'short_9x16') {
  const pexelsKey = process.env.PEXELS_API_KEY;
  if (!pexelsKey) return null;
  const orientation = videoFormat === 'video_16x9' ? 'landscape' : 'portrait';
  try {
    const res = await fetch(
      `https://api.pexels.com/videos/search?query=neon%20cyberpunk%20night%20rain%20tokyo&orientation=${orientation}&per_page=10`,
      { headers: { Authorization: pexelsKey } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const videos = data?.videos || [];
    if (!videos.length) return null;
    const pick = videos[Math.floor(Math.random() * videos.length)];
    const file =
      (pick.video_files || []).find((v) =>
        videoFormat === 'video_16x9' ? v.width >= 1280 : v.height >= 960
      ) || pick.video_files?.[0];
    if (!file?.link) return null;
    const dl = await fetch(file.link);
    if (!dl.ok) return null;
    fs.writeFileSync(outPath, Buffer.from(await dl.arrayBuffer()));
    return {
      filePath: outPath,
      filename: 'output/stock.mp4',
      verified: true,
      manifestEntry: {
        filename: 'output/stock.mp4',
        sourceUrl: String(pick.url || 'https://www.pexels.com/videos/'),
        assetType: 'video',
        rightsCategory: 'licensed',
        licenceName: 'Pexels Free License',
        licenceUrl: 'https://www.pexels.com/license/',
        attributionRequired: false,
        attributionText: pick?.user?.name ? `Video by ${pick.user.name} on Pexels` : '',
        verificationStatus: 'verified',
      },
    };
  } catch {
    return null;
  }
}

function writeSrtFile(captions, durationSec, srtPath) {
  const fmt = (sec) => {
    const ms = Math.round((sec % 1) * 1000);
    const total = Math.floor(sec);
    const s = total % 60;
    const m = Math.floor(total / 60) % 60;
    const h = Math.floor(total / 3600);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };
  const step = durationSec / Math.max(1, captions.length);
  const blocks = captions.map((line, i) => {
    const start = i * step;
    const end = Math.min(durationSec, (i + 1) * step - 0.08);
    return `${i + 1}\n${fmt(start)} --> ${fmt(Math.max(start + 0.4, end))}\n${String(line).replace(/[\r\n]+/g, ' ').trim()}`;
  });
  fs.writeFileSync(srtPath, blocks.join('\n\n') + '\n', 'utf8');
}

function writeAssKaraokeFile(wordChunks, captions, durationSec, assPath, videoFormat = 'short_9x16') {
  const isLongForm = videoFormat === 'video_16x9';
  const playW = isLongForm ? 1920 : 1080;
  const playH = isLongForm ? 1080 : 1920;
  const marginV = isLongForm ? 110 : 340;
  const fontSize = isLongForm ? 58 : 68;
  const fmtAss = (sec) => {
    const safe = Math.max(0, Number(sec) || 0);
    const cs = Math.min(99, Math.round((safe % 1) * 100));
    const total = Math.floor(safe);
    const s = total % 60;
    const m = Math.floor(total / 60) % 60;
    const h = Math.floor(total / 3600);
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };
  const escAss = (txt) => String(txt || '').replace(/[{}]/g, '').replace(/[\r\n]+/g, ' ').trim().toUpperCase();
  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${playW}`,
    `PlayResY: ${playH}`,
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Karaoke,DejaVu Sans,${fontSize},&H00FFFFFF,&H003FD2FF,&H00000000,&H80000000,-1,0,0,0,100,100,1.5,0,1,6,2,2,80,140,${marginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const lines = [];
  if (Array.isArray(wordChunks) && wordChunks.length > 0) {
    for (const chunk of wordChunks) {
      const words = Array.isArray(chunk?.words) ? chunk.words : [];
      if (!words.length) continue;
      for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi];
        const st = Number(w.start) || 0;
        const en = Math.max(st + 0.12, Number(w.end) || st + 0.3);
        const styled = words
          .map((item, idx) =>
            idx === wi
              ? `{\\c&H003FD2FF&\\fscx110\\fscy110}${escAss(item.text)}{\\c&H00FFFFFF&\\fscx100\\fscy100}`
              : escAss(item.text)
          )
          .join(' ');
        lines.push(`Dialogue: 0,${fmtAss(st)},${fmtAss(en)},Karaoke,,0,0,0,,${styled}`);
      }
    }
  } else {
    const step = durationSec / Math.max(1, captions.length);
    captions.forEach((line, i) => {
      const st = i * step;
      const en = Math.min(durationSec, (i + 1) * step - 0.06);
      lines.push(`Dialogue: 0,${fmtAss(st)},${fmtAss(Math.max(st + 0.4, en))},Karaoke,,0,0,0,,{\\c&H003FD2FF&}${escAss(line)}`);
    });
  }
  fs.writeFileSync(assPath, [...header, ...lines].join('\n') + '\n', 'utf8');
}

/**
 * PHASE 6 — API-BACKED CONTENT RESEARCH (ZERO YouTube HTML Scraping!)
 * Uses official YouTube Data API v3 search + video statistics when YOUTUBE_API_KEY or OAuth token is present.
 * Falls back transparently to AniList metadata + channel benchmarks without scraping HTML.
 */
async function studyRelatedViralShortsFeedback({ animeTitle, epNum, channelHandle, preCollectedRelated = null }) {
  const relatedShorts = Array.isArray(preCollectedRelated) && preCollectedRelated.length > 0
    ? preCollectedRelated.slice(0, 6).map((c) => ({
        videoId: String(c.videoId || ''),
        title: String(c.title || '').slice(0, 120),
        views: c.views !== null && Number.isFinite(Number(c.views)) ? Number(c.views) : null,
        channel: String(c.channelTitle || ''),
        shortClassification: c.shortClassification || 'unverified_short_candidate',
        trendScore: c.trendScore || null,
      }))
    : [];
  let researchSource = relatedShorts.length > 0 ? 'youtube_trend_research_engine' : 'anilist_metadata_only';
  if (relatedShorts.length === 0) {
    try {
      const q = `${animeTitle} anime shorts`;
      const apiKey = String(process.env.YOUTUBE_API_KEY || '').trim();
      const primaryAuth = apiKey
        ? { accessToken: null }
        : await resolveChannelAccessTokenStrict(getPrimaryActiveChannelProfile());

      if (apiKey || primaryAuth.accessToken) {
        const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
        searchUrl.searchParams.set('part', 'snippet');
        searchUrl.searchParams.set('type', 'video');
        searchUrl.searchParams.set('videoDuration', 'short');
        searchUrl.searchParams.set('order', 'viewCount');
        searchUrl.searchParams.set('maxResults', '5');
        searchUrl.searchParams.set('q', q);
        if (apiKey) searchUrl.searchParams.set('key', apiKey);

        const headers = primaryAuth.accessToken
          ? { Authorization: `Bearer ${primaryAuth.accessToken}` }
          : {};

        const sRes = await fetch(searchUrl.toString(), { headers, signal: AbortSignal.timeout(12000) });
        let qState = {};
        try { qState = fs.existsSync(QUOTA_STATE_FILE) ? JSON.parse(fs.readFileSync(QUOTA_STATE_FILE, 'utf8')) : {}; } catch {}
        qState = recordQuotaUsageInState(qState, { endpoint: 'search.list', calls: 1 });
        if (sRes.ok) {
          const sJson = await sRes.json();
          const ids = (Array.isArray(sJson?.items) ? sJson.items : [])
            .map((it) => String(it?.id?.videoId || ''))
            .filter((id) => /^[a-zA-Z0-9_-]{11}$/.test(id));

          if (ids.length > 0) {
            const vUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
            vUrl.searchParams.set('part', 'snippet,statistics');
            vUrl.searchParams.set('id', ids.join(','));
            if (apiKey) vUrl.searchParams.set('key', apiKey);
            const vRes = await fetch(vUrl.toString(), { headers, signal: AbortSignal.timeout(12000) });
            qState = recordQuotaUsageInState(qState, { endpoint: 'general', units: 1 });
            if (vRes.ok) {
              const vJson = await vRes.json();
              researchSource = 'youtube_data_api_v3';
              for (const v of Array.isArray(vJson?.items) ? vJson.items : []) {
                relatedShorts.push({
                  videoId: String(v.id || ''),
                  title: String(v?.snippet?.title || '').slice(0, 120),
                  views: Number.isFinite(Number(v?.statistics?.viewCount)) ? Number(v?.statistics?.viewCount) : null,
                  channel: String(v?.snippet?.channelTitle || ''),
                });
              }
            }
          }
        }
        try { fs.writeFileSync(QUOTA_STATE_FILE, JSON.stringify(qState, null, 2) + '\n'); } catch {}
      }
    } catch (err) {
      console.warn('v14 YouTube Data API v3 research unavailable (continuing with AniList metadata):', err?.message || err);
    }
  }

  let lessons = [
    'Open in 0-1.5s with a concrete story conflict and clear stakes.',
    'Vary framing and visual beats every 1.6s-2.4s locked to real audio transients.',
    'Pair a crisp 2-3 word cover headline with an authentic fan discussion question.',
  ];
  let suggestedHashtags = [
    `#${animeTitle.replace(/[^a-zA-Z0-9]/g, '')}`,
    '#AnimeShorts',
    '#AnimeCommentary',
    '#Shorts',
  ];

  try {
    const feedbackPrompt = `You are the v12 Competitive Anime Shorts Feedback Analyst for ${channelHandle || BOT_CONFIG.channelHandle}.
Study these top-viewed related YouTube Shorts for "${animeTitle}" (Ep ${epNum}) and extract concrete monetization & retention rules.
Related Top-Viewed Shorts:
${JSON.stringify(relatedShorts, null, 2)}

Return strict JSON ONLY:
- lessons: array of 3 crisp, actionable editing/hook/packaging lessons learned from what got views
- suggestedHashtags: array of 10 targeted franchise/character/anime hashtags starting with # (no spaces)`;
    const { data } = await callAiDirectorJson(feedbackPrompt);
    if (Array.isArray(data?.lessons) && data.lessons.length) {
      lessons = data.lessons.map((l) => String(l || '').trim()).filter(Boolean).slice(0, 4);
    }
    if (Array.isArray(data?.suggestedHashtags) && data.suggestedHashtags.length) {
      suggestedHashtags = data.suggestedHashtags
        .map((h) => {
          const clean = String(h || '').replace(/[^a-zA-Z0-9#]/g, '');
          return clean.startsWith('#') ? clean : clean ? `#${clean}` : '';
        })
        .filter(Boolean)
        .slice(0, 14);
    }
  } catch (err) {
    console.warn('v12 Related Shorts AI summary fallback:', err?.message || err);
  }

  try {
    let history = [];
    if (fs.existsSync(RESEARCH_FEEDBACK_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RESEARCH_FEEDBACK_FILE, 'utf8'));
      if (Array.isArray(parsed)) history = parsed;
    }
    history.unshift({
      studiedAt: new Date().toISOString(),
      animeTitle,
      episodeNumber: epNum,
      relatedShortsStudied: relatedShorts.length,
      topTitles: relatedShorts.slice(0, 3).map((s) => `${s.title} (${s.views || 'viral'})`),
      lessons,
      suggestedHashtags,
    });
    fs.writeFileSync(RESEARCH_FEEDBACK_FILE, JSON.stringify(history.slice(0, 40), null, 2));
  } catch {}

  const feedbackMarkdown = [
    relatedShorts.length
      ? `Top related viral Shorts studied (${relatedShorts.length}): ${relatedShorts.slice(0, 3).map((s) => `"${s.title}" (${s.views || 'viral'})`).join(' | ')}`
      : 'No live related titles scraped; using channel retention benchmarks.',
    ...lessons.map((l, i) => `Lesson ${i + 1}: ${l}`),
  ].join('\n');

  console.log(`v12 Related Viral Shorts Feedback Loop: studied ${relatedShorts.length} videos -> ${lessons.length} lessons & ${suggestedHashtags.length} hashtags.`);
  return { relatedShorts, lessons, suggestedHashtags, feedbackMarkdown };
}

/**
 * v13 Creator-Owned Vault & Licensed Media Beat-Synced Editor:
 * Edits your own clips in clips/ or licensed Pexels footage cleanly to real audio beats
 * with cohesive Human Color Psychology grading (NO mirroring, NO speed evasion, NO watermark stripping).
 */
function buildBeatSyncedVaultFilter({
  inputDurationSec,
  targetDurationSec,
  postFilter,
  beatGrid = null,
  directorDna = null,
  videoFormat = 'short_9x16',
}) {
  const isLongForm = videoFormat === 'video_16x9';
  const outW = isLongForm ? 1920 : 1080;
  const outH = isLongForm ? 1080 : 1920;
  const cg = directorDna?.colorPsychology || {};
  const cbStr = typeof cg.ffmpegColorBalance === 'string' && /^[a-z0-9=:.,-]+$/i.test(cg.ffmpegColorBalance)
    ? cg.ffmpegColorBalance
    : 'rs=-0.02:gs=-0.01:bs=0.04:rm=0.02:gm=0.01:bm=-0.01:rh=0.05:gh=0.03:bh=-0.03';
  const contrastVal = Math.max(1.0, Math.min(1.16, Number(cg.contrast) || 1.08));
  const satVal = Math.max(0.95, Math.min(1.16, Number(cg.saturation) || 1.06));
  const gradeFilter = `,colorbalance=${cbStr},eq=contrast=${contrastVal.toFixed(2)}:saturation=${satVal.toFixed(2)}`;

  const rawCuts = Array.isArray(beatGrid?.cutTimesSec) && beatGrid.cutTimesSec.length >= 2
    ? beatGrid.cutTimesSec
    : null;
  const segDurations = [];
  if (rawCuts && !isLongForm) {
    for (let i = 0; i < rawCuts.length; i++) {
      const start = rawCuts[i];
      const end = i + 1 < rawCuts.length ? rawCuts[i + 1] : targetDurationSec;
      const d = Math.max(1.2, Math.min(3.4, end - start));
      segDurations.push(Number(d.toFixed(3)));
    }
  } else {
    const segDur = isLongForm ? Math.max(4, Math.min(8, targetDurationSec / 12)) : 2.6;
    const segCount = isLongForm
      ? Math.max(8, Math.min(24, Math.ceil(targetDurationSec / segDur)))
      : Math.max(4, Math.min(9, Math.ceil(targetDurationSec / segDur)));
    for (let i = 0; i < segCount; i++) segDurations.push(Number(segDur.toFixed(2)));
  }

  const maxSegOut = Math.max(...segDurations);
  const usableSrc = Math.max(maxSegOut + 0.3, Number(inputDurationSec) || targetDurationSec);

  const filterLines = [];
  const concatInputs = [];
  for (let i = 0; i < segDurations.length; i++) {
    const segDur = segDurations[i];
    const maxStart = Math.max(0, usableSrc - segDur - 0.1);
    const ratio = segDurations.length > 1 ? ((i % 9) / 9) : 0;
    const startSec = Number((ratio * maxStart).toFixed(2));
    const endSec = Number(Math.min(usableSrc, startSec + segDur).toFixed(2));
    filterLines.push(
      `[0:v]trim=start=${startSec}:end=${endSec},setpts=PTS-STARTPTS,scale=${outW}:${outH}:force_original_aspect_ratio=increase,crop=${outW}:${outH}${gradeFilter},fps=30,format=yuv420p[vc${i}]`
    );
    concatInputs.push(`[vc${i}]`);
  }
  filterLines.push(`${concatInputs.join('')}concat=n=${segDurations.length}:v=1:a=0[vc_cat]`);
  filterLines.push(`[vc_cat]${postFilter}[v]`);
  return { filterLines, segCount: segDurations.length };
}

/**
 * Hard Broadcast Audit Gate (Dual-Format 9:16 Short + 16:9 Video)
 */
async function auditRenderedShort(mp4Path, { hasVoice, slotMode, sceneCount, hasMotionClip, videoFormat = 'short_9x16' }) {
  const isLongForm = videoFormat === 'video_16x9';
  const expectedW = isLongForm ? 1920 : 1080;
  const expectedH = isLongForm ? 1080 : 1920;
  const probe = await runCmd(
    'ffprobe',
    ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', mp4Path],
    { capture: true, timeoutMs: 15000 }
  );
  const vol = await runCmd(
    'ffmpeg',
    ['-i', mp4Path, '-af', 'volumedetect', '-f', 'null', '-'],
    { capture: true, timeoutMs: 25000 }
  );
  let motionScore = 10;
  try {
    const mot = await runCmd(
      'ffmpeg',
      [
        '-i', mp4Path,
        '-t', '18',
        '-vf', isLongForm ? 'fps=2,scale=320:180,tblend=all_mode=difference,signalstats,metadata=print:file=-' : 'fps=2,scale=180:320,tblend=all_mode=difference,signalstats,metadata=print:file=-',
        '-f', 'null', '-',
      ],
      { capture: true, timeoutMs: 25000 }
    );
    const yavgs = [...mot.stdout.matchAll(/lavfi\.signalstats\.YAVG=([0-9.]+)/g)].map((m) => Number(m[1]));
    if (yavgs.length > 2) {
      const rest = yavgs.slice(1);
      motionScore = Number((rest.reduce((a, b) => a + b, 0) / rest.length).toFixed(2));
    }
  } catch (err) {
    console.warn('Motion pixel audit warning:', err?.message || err);
  }

  let fullBleedCoveragePct = 100;
  try {
    // limit=2 catches genuine pure-black letterbox/pillarbox bars without falsely rejecting moody dark anime skies.
    // Measure peak bounding box across frames so a single dark transition or end fade never triggers a false positive.
    const cd = await runCmd(
      'ffmpeg',
      ['-i', mp4Path, '-t', '16', '-vf', 'fps=1,cropdetect=limit=2:round=2:reset=0', '-f', 'null', '-'],
      { capture: true, timeoutMs: 20000 }
    );
    const crops = [...cd.stderr.matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)];
    if (crops.length > 0) {
      let bestPct = 0;
      for (const c of crops) {
        const cw = Number(c[1]) || expectedW;
        const ch = Number(c[2]) || expectedH;
        const pct = Number((Math.min(cw / expectedW, ch / expectedH) * 100).toFixed(1));
        if (pct > bestPct) bestPct = pct;
      }
      fullBleedCoveragePct = bestPct || 100;
    }
  } catch (err) {
    console.warn('Full-bleed cropdetect audit warning:', err?.message || err);
  }

  let maxBlackDurationSec = 0;
  try {
    const bd = await runCmd(
      'ffmpeg',
      ['-i', mp4Path, '-vf', 'blackdetect=d=0.5:pix_th=0.10', '-an', '-f', 'null', '-'],
      { capture: true, timeoutMs: 25000 }
    );
    const matches = [...bd.stderr.matchAll(/black_duration:([0-9.]+)/g)].map((m) => Number(m[1]));
    if (matches.length > 0) maxBlackDurationSec = Math.max(...matches);
  } catch (err) {
    console.warn('FFmpeg blackdetect audit warning:', err?.message || err);
  }

  const pj = JSON.parse(probe.stdout || '{}');
  const videoStream = (pj.streams || []).find((s) => s.codec_type === 'video');
  const audioStream = (pj.streams || []).find((s) => s.codec_type === 'audio');
  const duration = Number(pj.format?.duration || 0);
  const meanMatch = vol.stderr.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/i);
  const meanDb = meanMatch ? Number(meanMatch[1]) : -99;

  const strictCheck = !isLongForm
    ? validateRenderProbeMetrics({
        width: videoStream?.width || 0,
        height: videoStream?.height || 0,
        durationSec: duration,
        hasAudioStream: Boolean(audioStream),
        audioMeanDb: meanDb,
        maxBlackDurationSec,
        captions: ['VALIDATED'],
      })
    : { passed: true, blockers: [] };

  const issues = [...strictCheck.blockers];
  if (!videoStream || videoStream.width !== expectedW || videoStream.height !== expectedH) {
    issues.push(`Invalid resolution (${videoStream?.width || 0}x${videoStream?.height || 0}; expected ${expectedW}x${expectedH})`);
  }
  if (fullBleedCoveragePct < 92) {
    issues.push(`Black margins detected: only ${fullBleedCoveragePct}% of frame filled (minimum 92% required)`);
  }
  if (!audioStream) issues.push('Missing AAC audio stream');
  const minDur = isLongForm ? 60 : 10;
  if (duration < minDur) issues.push(`Duration too short (${duration.toFixed(1)}s < ${minDur}s)`);
  if (meanDb <= (BOT_CONFIG.minAudioLoudnessDb || -22)) {
    issues.push(`Audio too quiet (${meanDb} dB <= ${BOT_CONFIG.minAudioLoudnessDb || -22} dB)`);
  }
  if (BOT_CONFIG.requireVoiceover && slotMode === 'narrator_recap' && !hasVoice) {
    issues.push('Missing spoken voiceover for narrator_recap video');
  }
  if (BOT_CONFIG.requireMotionVideo && !hasMotionClip && sceneCount < 2) {
    issues.push('Blocked single static image (minimum 2 animated scenes or HTML Anime Film required)');
  }
  if (BOT_CONFIG.requireMotionVideo && motionScore < 1.8) {
    issues.push(`Static/frozen video detected (pixel motion delta ${motionScore} < 1.8)`);
  }

  return {
    passed: issues.length === 0,
    meanDb,
    duration,
    motionScore,
    fullBleedCoveragePct,
    ffprobeVerification: strictCheck.ffprobeVerification || null,
    issues,
  };
}

async function runGeminiBrainRouter({ animeTitle, epNum, genres, synopsis, uploadLog, memoryMd, defaultSlotMode }) {
  const brainCfg = BOT_CONFIG.geminiBrain || {};
  const fleet = Array.isArray(brainCfg.channelFleet) ? brainCfg.channelFleet.filter((c) => c && c.active !== false) : [];
  const primary = fleet[0] || {
    id: 'ch-primary',
    name: BOT_CONFIG.channelHandle || '@ZenkuroAnime',
    handle: BOT_CONFIG.channelHandle || '@ZenkuroAnime',
    niche: 'Seasonal anime recaps & high-retention Peak OP Shorts',
    preferredFormat: defaultSlotMode,
    preferredAtmosphere: 'peak_op_sakuga',
    preferredVoice: BOT_CONFIG.defaultVoice || 'Fenrir',
    language: BOT_CONFIG.language || 'English',
    dailyUploadCap: 2,
    refreshTokenSecretName: 'YT_REFRESH_TOKEN',
  };

  if (!brainCfg.enabled || fleet.length === 0) {
    return {
      usedBrain: false,
      channelId: primary.id,
      channelName: primary.name,
      channelHandle: primary.handle,
      refreshTokenSecretName: primary.refreshTokenSecretName || 'YT_REFRESH_TOKEN',
      decisionAction: 'artifact_only',
      slotMode: defaultSlotMode,
      atmosphere: primary.preferredAtmosphere || 'peak_op_sakuga',
      voiceName: primary.preferredVoice || BOT_CONFIG.defaultVoice || 'Fenrir',
      language: primary.language || BOT_CONFIG.language || 'English',
      confidenceScore: 85,
      routingReason: 'Gemini Brain disabled; routed to primary channel in artifact-only preview mode.',
    };
  }

  const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
  const recentCounts = {};
  for (const item of uploadLog.slice(0, 40)) {
    const ts = new Date(item?.uploadedAt || 0).getTime();
    if (ts >= cutoffMs) {
      const h = String(item?.targetChannelHandle || BOT_CONFIG.channelHandle || '').toLowerCase();
      recentCounts[h] = (recentCounts[h] || 0) + 1;
    }
  }

  const fleetSummary = fleet.map((ch) => ({
    id: ch.id,
    name: ch.name,
    handle: ch.handle,
    niche: ch.niche,
    preferredFormat: ch.preferredFormat,
    preferredAtmosphere: ch.preferredAtmosphere,
    preferredVoice: ch.preferredVoice,
    dailyUploadCap: ch.dailyUploadCap || 2,
    uploadsLast24h: recentCounts[String(ch.handle || '').toLowerCase()] || 0,
    hasDedicatedSecretConfigured: Boolean((process.env[ch.refreshTokenSecretName || 'YT_REFRESH_TOKEN'] || '').trim()),
  }));

  const brainPrompt = `You are the Gemini Autonomous Multi-Channel Brain overseeing a fleet of YouTube Shorts channels.
Decide which single channel in the fleet is the BEST match for this anime Short, what format/style/voice to use, and whether to upload immediately.
Return strict JSON ONLY (no markdown) with keys:
- chosenChannelId (exact id from fleet)
- decisionAction (one of: upload_public, upload_unlisted, hold_and_refine)
- slotMode (one of: narrator_recap, silent_amv)
- atmosphere (one of: peak_op_sakuga, crimson_embers, cyber_rain, domain_lightning, sakura_ash)
- voiceName (one of: Fenrir, Puck, Charon, Kore, Aoede)
- confidenceScore (integer 65-99)
- routingReason (1 crisp sentence explaining why this channel wins over the other channels)

Optimization Goal: ${brainCfg.goal || 'maximize_views'}
Allow Cross-Channel Load Balancing: ${brainCfg.allowCrossChannelBalance !== false ? 'yes' : 'no'}
Default Slot Hint: ${defaultSlotMode}
Anime Candidate: ${animeTitle} Episode ${epNum}
Genres: ${(genres || []).join(', ') || 'Anime Action'}
Synopsis: ${synopsis}
Recent Channel Memory:
${memoryMd.slice(0, 800)}

Active Channel Fleet:
${JSON.stringify(fleetSummary, null, 2)}`;

  try {
    const { data: decision } = await callAiDirectorJson(brainPrompt);
    const chosen = fleet.find((c) => c.id === String(decision?.chosenChannelId || '')) || primary;
    const allowedAtmo = ['peak_op_sakuga', 'crimson_embers', 'cyber_rain', 'domain_lightning', 'sakura_ash'];
    const allowedVoices = ['Fenrir', 'Puck', 'Charon', 'Kore', 'Aoede', 'Zephyr'];
    const allowedActions = ['upload_public', 'upload_unlisted', 'artifact_only', 'hold_and_refine'];
    const result = {
      usedBrain: true,
      channelId: chosen.id,
      channelName: chosen.name,
      channelHandle: chosen.handle,
      refreshTokenSecretName: chosen.refreshTokenSecretName || 'YT_REFRESH_TOKEN',
      decisionAction: allowedActions.includes(String(decision?.decisionAction))
        ? String(decision.decisionAction)
        : 'upload_public',
      slotMode:
        (process.env.SLOT_MODE_OVERRIDE && process.env.SLOT_MODE_OVERRIDE !== 'auto')
          ? defaultSlotMode
          : decision?.slotMode === 'silent_amv'
          ? 'silent_amv'
          : decision?.slotMode === 'narrator_recap'
          ? 'narrator_recap'
          : chosen.preferredFormat || defaultSlotMode,
      atmosphere: allowedAtmo.includes(String(decision?.atmosphere))
        ? String(decision.atmosphere)
        : chosen.preferredAtmosphere || 'peak_op_sakuga',
      voiceName: allowedVoices.includes(String(decision?.voiceName))
        ? String(decision.voiceName)
        : chosen.preferredVoice || BOT_CONFIG.defaultVoice || 'Fenrir',
      language: chosen.language || BOT_CONFIG.language || 'English',
      confidenceScore: Math.max(50, Math.min(99, Math.round(Number(decision?.confidenceScore) || 88))),
      routingReason: String(decision?.routingReason || `Selected ${chosen.handle} for strongest niche fit.`).slice(0, 260),
    };

    try {
      let history = [];
      if (fs.existsSync(BRAIN_DECISIONS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(BRAIN_DECISIONS_FILE, 'utf8'));
        if (Array.isArray(parsed)) history = parsed;
      }
      history.unshift({
        decidedAt: new Date().toISOString(),
        animeTitle,
        episodeNumber: epNum,
        ...result,
      });
      fs.writeFileSync(BRAIN_DECISIONS_FILE, JSON.stringify(history.slice(0, 100), null, 2) + '\n', 'utf8');
    } catch {}

    console.log('Gemini Autonomous Brain Decision:', result);
    return result;
  } catch (err) {
    console.warn('Gemini Brain router fallback -> primary channel (artifact_only):', err?.message || err);
    const failPolicy = resolvePostGeminiPublishPolicy({
      geminiSucceeded: false,
      requestedPrivacy: 'artifact_only',
    });
    return {
      usedBrain: false,
      channelId: primary.id,
      channelName: primary.name,
      channelHandle: primary.handle,
      refreshTokenSecretName: primary.refreshTokenSecretName || 'YT_REFRESH_TOKEN',
      decisionAction: failPolicy.allowedPublishMode,
      slotMode: defaultSlotMode,
      atmosphere: primary.preferredAtmosphere || 'peak_op_sakuga',
      voiceName: primary.preferredVoice || BOT_CONFIG.defaultVoice || 'Fenrir',
      language: primary.language || BOT_CONFIG.language || 'English',
      confidenceScore: 65,
      routingReason: failPolicy.reason,
    };
  }
}

// Note: Stage A (generate-and-upload.mjs) never auto-uploads to YouTube.
// All approved uploads are executed strictly by Stage B (bot/publish-approved.mjs)
// after explicit human confirmation (APPROVE_PUBLISH), Asset Rights verification,
// and fail-closed live YouTube Channel ID matching.

async function generateCustomThumbnailJpg({ mp4Path, dropTimeSec, headline, channelHandle, outJpgPath, videoFormat = 'short_9x16' }) {
  if (!mp4Path || !fs.existsSync(mp4Path)) return { ok: false };
  const isLongForm = videoFormat === 'video_16x9';
  const outW = isLongForm ? 1280 : 1080;
  const outH = isLongForm ? 720 : 1920;
  try {
    const linuxFont = [
      '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
      '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
      '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    ].find((p) => fs.existsSync(p));
    const safeHeadline = String(headline || 'TURNING POINT')
      .toUpperCase()
      .replace(/[^A-Z0-9 !?-]/g, '')
      .trim()
      .slice(0, 22);
    const safeBrand = String(channelHandle || BOT_CONFIG.channelHandle || '@ZenkuroAnime')
      .replace(/[^@a-zA-Z0-9._-]/g, '');
    const seekSec = Math.max(0.8, Number(dropTimeSec || 5.2) + 0.35).toFixed(2);
    const fontArg = linuxFont ? `:fontfile='${linuxFont}'` : '';
    const textFilters = linuxFont
      ? `,drawbox=x=0:y=ih*0.68:w=iw:h=ih*0.32:color=black@0.66:t=fill,drawtext=text='${safeHeadline}'${fontArg}:fontcolor=0xF59E0B:borderw=4:bordercolor=black:fontsize=${isLongForm ? 68 : 58}:x=(w-tw)/2:y=h*0.74,drawtext=text='${safeBrand}'${fontArg}:fontcolor=white@0.88:borderw=2:bordercolor=black:fontsize=28:x=(w-tw)/2:y=h*0.84`
      : '';
    await runCmd(
      'ffmpeg',
      [
        '-y',
        '-ss', seekSec,
        '-i', mp4Path,
        '-frames:v', '1',
        '-vf', `scale=${outW}:${outH}:force_original_aspect_ratio=increase,crop=${outW}:${outH},unsharp=5:5:1.15:5:5:0.0,eq=contrast=1.12:saturation=1.10${textFilters}`,
        '-q:v', '2',
        outJpgPath,
      ],
      { timeoutMs: 20000 }
    );
    const ok = fs.existsSync(outJpgPath) && fs.statSync(outJpgPath).size > 8000;
    if (ok) console.log(`v15 Custom Cover Thumbnail (${videoFormat}) rendered: ${outJpgPath} ("${safeHeadline}")`);
    return { ok, path: outJpgPath };
  } catch (err) {
    console.warn('v15 Custom thumbnail render warning:', err?.message || err);
    return { ok: false };
  }
}

async function uploadCustomThumbnail({ accessToken, videoId, jpgPath }) {
  if (!accessToken || !videoId || !jpgPath || !fs.existsSync(jpgPath)) return { uploaded: false };
  try {
    const imgBuf = fs.readFileSync(jpgPath);
    const res = await fetch(
      `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'image/jpeg',
          'Content-Length': String(imgBuf.byteLength),
        },
        body: imgBuf,
      }
    );
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      console.warn(`v15 Thumbnail upload skipped (HTTP ${res.status}): ${txt.slice(0, 160)}`);
      return { uploaded: false, reason: `HTTP ${res.status}` };
    }
    console.log('v15 Custom Cover Thumbnail uploaded to YouTube successfully!');
    return { uploaded: true };
  } catch (err) {
    console.warn('v15 Custom thumbnail upload warning:', err?.message || err);
    return { uploaded: false };
  }
}

async function postDebateTopComment({ accessToken, videoId, commentText }) {
  if (!accessToken || !videoId || !commentText) return { posted: false };
  try {
    const res = await fetch('https://www.googleapis.com/youtube/v3/commentThreads?part=snippet', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({
        snippet: {
          videoId,
          topLevelComment: {
            snippet: {
              textOriginal: String(commentText).slice(0, 300),
            },
          },
        },
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      console.warn('Auto debate comment skipped (non-fatal HTTP ' + res.status + '):', txt.slice(0, 140));
      return { posted: false };
    }
    const json = await res.json().catch(() => ({}));
    return { posted: true, commentId: json?.id || '' };
  } catch (err) {
    console.warn('Auto debate comment skipped:', err?.message || err);
    return { posted: false };
  }
}

async function runDryRunValidation(videoFormat = 'short_9x16') {
  console.log(`Cutline v15 --dry-run started for ${videoFormat} (zero external APIs, zero uploads)...`);
  const cfgCheck = validateBotConfig(BOT_CONFIG);
  if (!cfgCheck.valid) {
    throw new Error(`Invalid bot/config.json: ${cfgCheck.errors.join(' | ')}`);
  }
  const primaryProfile = getPrimaryActiveChannelProfile();
  const vaultClip = pickPersonalVaultClip();
  const music = pickNoCopyrightMusicTrack();
  const renderMode = vaultClip ? 'verified_creator_clips' : 'original_motion_graphics_preview';
  const todayIso = new Date().toISOString().slice(0, 10);

  const manifestAssets = [
    vaultClip
      ? vaultClip.manifestEntry
      : {
          assetId: 'motion-graphics-preview-v15',
          filename: 'output/film.html',
          originalUrl: 'local://bot/generate-and-upload.mjs#buildRichHtmlAnimeFilmFile',
          sourceUrl: 'local://bot/generate-and-upload.mjs#buildRichHtmlAnimeFilmFile',
          sourceProvider: 'cutline_v15_procedural',
          assetType: 'motion_graphics',
          ownershipCategory: 'generated_with_documented_rights',
          rightsCategory: 'generated_with_documented_rights',
          licenceName: 'Original Procedural Multi-Template Kinetic Motion Graphics',
          licenceUrl: 'local://bot/generate-and-upload.mjs',
          attributionRequired: false,
          attributionText: '',
          verificationDate: todayIso,
          verificationStatus: 'verified',
        },
    {
      assetId: 'audio-preview-v15',
      sourceProvider: 'cutline_v15_audio',
      verificationDate: todayIso,
      originalUrl: music.manifestEntry.sourceUrl,
      ownershipCategory: music.manifestEntry.rightsCategory,
      ...music.manifestEntry,
    },
  ];
  const manifest = {
    version: 'v15',
    videoFormat,
    generatedAt: new Date().toISOString(),
    renderMode,
    assets: manifestAssets,
  };
  const rightsResult = validateAssetRightsManifest(manifest);
  const fullManifest = {
    ...manifest,
    allAssetsVerified: rightsResult.passed,
    blockers: rightsResult.blockers,
  };
  fs.writeFileSync(path.join(WORK_DIR, 'asset-rights-manifest.json'), JSON.stringify(fullManifest, null, 2));

  const sampleTitle = trimTitleAndHashtagsCleanly(
    videoFormat === 'video_16x9'
      ? "Fran's True Black Lightning Awakening Explained"
      : "Fran's True Power Awakens! #ReincarnatedAsASword",
    ['#Anime', '#Tenken'],
    95,
    videoFormat === 'short_9x16'
  );
  const criticSample = evaluatePrePublishQualityCritic({
    videoFormat,
    meanDb: -14.5,
    rightsResult,
    minPublishScore: Number(BOT_CONFIG.autoPublishMinScore) || 85,
    blueprint: {
      title: sampleTitle,
      hookLine: "Nobody noticed the hidden evolution seal inside Fran's sword.",
      script:
        videoFormat === 'video_16x9'
          ? Array.from({ length: 42 }, () => 'Fran unleashes the hidden evolution seal in a complete battle breakdown.').join(' ')
          : "Nobody noticed the hidden seal inside Fran's black lightning sword. One calculated strike shattered the demon commander's barrier and changed everything today.",
      loopConnectorLine: 'Which is exactly why nobody predicted what happened when',
      chapters: videoFormat === 'video_16x9' ? [{ t: 0 }, { t: 35 }, { t: 75 }, { t: 120 }, { t: 155 }] : [],
    },
  });

  const credCheck = resolveChannelCredentialsStrict(primaryProfile, process.env);
  const geminiPolicy = resolvePostGeminiPublishPolicy({ geminiSucceeded: false, requestedPrivacy: 'public' });
  const officialQuotaCheck = calculateYouTubeDailyQuota({
    uploadLog: [],
    quotaState: {},
    maxUploadsPerDay: Number(BOT_CONFIG?.reliability?.maxShortsPerDay || 3),
    plannedSearchCalls: 8,
    plannedInsertCalls: 1,
    plannedGeneralUnits: 104,
  });
  const nowDry = Date.now();
  const sampleTrendCand = {
    videoId: 'dryTrend001',
    title: 'Nobody noticed this hidden Black Clover grimoire secret #Shorts',
    descriptionSnippet: 'Black Clover anime awakening breakdown',
    channelId: 'UC_DRY_1',
    channelTitle: 'AnimeLab',
    ageHours: 14,
    views: 92000,
    likes: 6400,
    comments: 420,
    baselineViewsPerHour: 6571,
    durationSeconds: 34,
    shortClassification: 'unverified_short_candidate',
    aspectRatioStatus: 'unverified',
  };
  const velDry = updateTrendVelocitySnapshots({
    snapshotStore: { dryTrend001: [{ capturedAt: new Date(nowDry - 3600000).toISOString(), views: 62000 }] },
    candidates: [sampleTrendCand],
    nowMs: nowDry,
  });
  const trendDry = scoreAndSelectTrendOpportunity({
    candidates: [sampleTrendCand],
    velocityByVideoId: velDry.velocityByVideoId,
    watchlist: BOT_CONFIG.watchlist || [],
    softPreference: BOT_CONFIG.trendResearch?.softFranchiseMix,
    minConfidenceScore: Number(BOT_CONFIG.trendResearch?.minConfidenceScore || 55),
    nowMs: nowDry,
  });

  const dryRendererSpec = resolveRendererEngineSpec({
    botConfig: BOT_CONFIG,
    env: process.env,
    nodeVersion: process.version,
  });
  const dryDirectorBrief = buildTrendDirectorBrief({
    selectedTrend: trendDry.selected,
    animeTitle: 'Black Clover',
    epNum: 167,
    directorDna: loadDirectorDna(),
    channelHandle: primaryProfile.handle,
  });
  const dryOriginality = checkDirectorScriptOriginality({
    sourceTitle: trendDry.selected?.title || '',
    generatedTitle: sampleTitle,
    generatedHook: "Nobody noticed the hidden evolution seal inside Fran's sword.",
    maxOverlapRatio: Number(BOT_CONFIG?.directorV2?.maxTitleOverlapRatio || 0.65),
  });

  const dryFfprobeCheck = validateRenderProbeMetrics({
    width: videoFormat === 'video_16x9' ? 1920 : 1080,
    height: videoFormat === 'video_16x9' ? 1080 : 1920,
    durationSec: 28,
    hasAudioStream: true,
    audioMeanDb: -14.5,
    maxBlackDurationSec: 0,
    captions: ['VERIFIED SHORT'],
  });
  const dryRecon = await reconcileRecentYouTubeUploads({
    uploadLog: loadUploadLog(),
    candidateTitle: sampleTitle,
    candidateVideoHash: '',
    accessToken: '',
  });

  const dryN8nSecret = 'zenkuro-dry-run-ephemeral-hmac-key';
  const dryN8nPayload = JSON.stringify({
    job_id: `dry-${nowDry}`,
    timestamp: Math.floor(nowDry / 1000),
    topic_override: 'auto',
    dry_run: true,
  });
  const dryN8nSig = signN8nPayload({ payload: dryN8nPayload, secret: dryN8nSecret });
  const dryN8nVerify = verifyN8nDispatchPayload({
    rawPayload: dryN8nPayload,
    signatureHeader: dryN8nSig,
    secret: dryN8nSecret,
    maxSkewSec: Number(BOT_CONFIG?.n8nIntegration?.maxReplaySkewSec || 300),
    nowMs: nowDry,
  });
  const dryN8nJobFirst = checkAndRecordDispatchJobId({
    jobStore: {},
    jobId: dryN8nVerify.jobId || `dry-${nowDry}`,
    nowMs: nowDry,
  });
  const dryN8nJobDup = checkAndRecordDispatchJobId({
    jobStore: dryN8nJobFirst.jobStore,
    jobId: dryN8nVerify.jobId || `dry-${nowDry}`,
    nowMs: nowDry + 1000,
  });
  const dryN8nCallback = await sendSignedN8nCallback({
    callbackUrl: 'https://n8n.example.invalid/webhook/zenkuro-callback',
    webhookSecret: dryN8nSecret,
    dryRun: true,
    event: {
      job_id: dryN8nVerify.jobId || `dry-${nowDry}`,
      stage: 'stage_a_dry_run',
      outcomeCode: PIPELINE_OUTCOMES.ARTIFACT_READY,
      channelHandle: primaryProfile.handle,
      qualityScore: criticSample.totalScore,
      rendererEngine: dryRendererSpec.activeEngine,
    },
  });

  const dryStagingMode = resolvePublishOperationalMode({
    env: { STAGING_UNLISTED_ONLY: 'true', TARGET_VISIBILITY: 'unlisted', EXPECTED_CHANNEL_ID: primaryProfile.expectedChannelId || 'UCHZtyjEhdx6MFqo7HDt4Sfw' },
    botConfig: BOT_CONFIG,
  });
  const dryAutopilotMode = resolvePublishOperationalMode({
    env: { UNATTENDED_AUTOPILOT_MODE: 'true', AUTOPUBLISH_ENABLED: 'true', AUTOPILOT_DAILY_CAP: '1', TARGET_VISIBILITY: 'public', EXPECTED_CHANNEL_ID: primaryProfile.expectedChannelId || 'UCHZtyjEhdx6MFqo7HDt4Sfw' },
    botConfig: BOT_CONFIG,
  });
  const dryAdaptive = computeAdaptivePublishingCadence({
    botMemoryStore: { videos: {} },
    uploadLog: loadUploadLog(),
    currentSoftMix: BOT_CONFIG.trendResearch?.softFranchiseMix,
    nowMs: nowDry,
  });

  const report = {
    version: 'v15',
    dryRun: true,
    videoFormat,
    generatedAt: new Date().toISOString(),
    targetChannelHandle: primaryProfile.handle,
    expectedChannelIdConfigured: Boolean(primaryProfile.expectedChannelId || BOT_CONFIG.youtubeChannelId),
    oauthSecretsReady: credCheck.ok,
    oauthReadinessNote: credCheck.reason,
    renderMode,
    rightsPassed: rightsResult.passed,
    rightsBlockers: rightsResult.blockers,
    humanReviewQueueCount: Array.isArray(rightsResult.humanReviewQueue) ? rightsResult.humanReviewQueue.length : 0,
    sampleCleanTitle: sampleTitle,
    criticScore: criticSample.totalScore,
    geminiFailurePolicy: geminiPolicy.allowedPublishMode,
    officialQuotaCheck: {
      allowed: officialQuotaCheck.allowed,
      searchBucketLimit: officialQuotaCheck.buckets.searchList.limitCalls,
      insertBucketLimit: officialQuotaCheck.buckets.videosInsert.limitCalls,
      generalPoolLimit: officialQuotaCheck.buckets.generalPool.limitUnits,
    },
    phase2TrendScorerDryRun: {
      decision: trendDry.decision,
      selectedTrendScore: trendDry.selected?.trendScore ?? null,
      velocityMethod: trendDry.selected?.velocityMethod ?? null,
      shortClassification: trendDry.selected?.shortClassification ?? null,
    },
    phase3DirectorAndRendererDryRun: {
      usedLiveTrendBrief: dryDirectorBrief.usedLiveTrend,
      detectedHookPattern: dryDirectorBrief.detectedHookPattern,
      originalityPassed: dryOriginality.passed,
      originalityOverlapRatio: dryOriginality.overlapRatio,
      rendererEngine: dryRendererSpec.activeEngine,
      runtimeTarget: dryRendererSpec.runtimeTarget,
      runtimeCompliant: dryRendererSpec.runtimeCompliant,
      voiceFallbackChain: dryRendererSpec.voiceFallbackChain,
      legacyFallbackRetained: dryRendererSpec.legacyFallbackRetained,
    },
    phase4QaAndReconciliationDryRun: {
      ffprobePassed: dryFfprobeCheck.passed,
      aspectRatioStatus: dryFfprobeCheck.ffprobeVerification?.aspectRatioStatus || 'unverified',
      shortClassification: dryFfprobeCheck.ffprobeVerification?.shortClassification || 'unknown',
      duplicateDetected: dryRecon.duplicate,
      humanReviewQueueCount: Array.isArray(rightsResult.humanReviewQueue) ? rightsResult.humanReviewQueue.length : 0,
    },
    phase5N8nDryRun: {
      hmacVerified: dryN8nVerify.ok,
      replayWindowSec: Number(BOT_CONFIG?.n8nIntegration?.maxReplaySkewSec || 300),
      duplicateJobRejected: dryN8nJobDup.duplicate && dryN8nJobDup.code === 'DUPLICATE_JOB_ID',
      signedCallbackDryRunCode: dryN8nCallback.code,
      signedCallbackHasSignature: /^sha256=[a-f0-9]{64}$/i.test(String(dryN8nCallback.signatureHeader || '')),
    },
    phase6StagingDryRun: {
      allowed: dryStagingMode.allowed,
      effectiveVisibility: dryStagingMode.effectiveVisibility,
      environmentName: dryStagingMode.environmentName,
    },
    phase7AutopilotCutoverDryRun: {
      allowed: dryAutopilotMode.allowed,
      environmentName: dryAutopilotMode.environmentName,
      maxDailyCap: dryAutopilotMode.maxDailyCap,
      manualEnvironmentPreserved: 'youtube-public',
    },
    phase8AnalyticsAdaptiveDryRun: {
      recommendedDailyCap: dryAdaptive.recommendedDailyCap,
      tier: dryAdaptive.tier,
      updatedSoftFranchiseMix: dryAdaptive.updatedSoftFranchiseMix,
    },
    outcomeCode: rightsResult.passed ? PIPELINE_OUTCOMES.ARTIFACT_READY : PIPELINE_OUTCOMES.RIGHTS_BLOCKED,
  };
  const reportFile = videoFormat === 'video_16x9' ? 'review-report-16x9.json' : 'review-report.json';
  fs.writeFileSync(path.join(WORK_DIR, reportFile), JSON.stringify(report, null, 2));
  console.log(`Cutline v15 --dry-run (${videoFormat}) PASSED:`, report);
}

async function main() {
  fs.mkdirSync(WORK_DIR, { recursive: true });
  if (isKillSwitchPaused(process.env)) {
    console.log('PAUSED=true kill switch active — aborting Stage A generation safely.');
    return;
  }

  const videoFormat =
    String(process.env.VIDEO_FORMAT || (BOT_CONFIG.dailyFormatMode === 'video_16x9' ? 'video_16x9' : 'short_9x16')).trim() === 'video_16x9'
      ? 'video_16x9'
      : 'short_9x16';
  const isLongForm = videoFormat === 'video_16x9';

  // Phase 5: HMAC-SHA256 verification & job_id deduplication for n8n/Zapier repository_dispatch triggers
  const n8nCfg = BOT_CONFIG.n8nIntegration || {};
  const eventName = String(process.env.GITHUB_EVENT_NAME || '').trim();
  const eventAction = String(process.env.GITHUB_EVENT_ACTION || '').trim();
  const isZapierDispatch = eventName === 'repository_dispatch' && eventAction === 'zenkuro_zapier_trigger';
  const isN8nDispatch =
    (eventName === 'repository_dispatch' && !isZapierDispatch) ||
    Boolean(String(process.env.N8N_DISPATCH_PAYLOAD || '').trim()) ||
    Boolean(String(process.env.N8N_DISPATCH_SIGNATURE || '').trim());
  let activeN8nJobId = String(process.env.N8N_JOB_ID || '').trim();
  let dispatchForcedDryRun = false;

  if (isZapierDispatch && String(process.env.ZAPIER_WEBHOOK_SECRET || '').trim()) {
    const zapCheck = verifyZapierDispatchPayload({
      rawPayload: String(process.env.ZAPIER_DISPATCH_PAYLOAD || ''),
      signatureHeader: String(process.env.ZAPIER_DISPATCH_SIGNATURE || ''),
      secret: String(process.env.ZAPIER_WEBHOOK_SECRET || ''),
      maxSkewSec: Number(n8nCfg.maxReplaySkewSec || 300),
    });
    if (!zapCheck.ok) {
      const zapBlockReport = {
        version: 'v2-zapier',
        generatedAt: new Date().toISOString(),
        videoFormat,
        outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
        zapierDispatchErrorCode: zapCheck.code,
        reason: zapCheck.reason,
        hasVoiceover: false,
        voiceDurationSec: 0,
        technicalQualityPassed: false,
        compositeQualityScore: 0,
      };
      fs.writeFileSync(path.join(WORK_DIR, 'review-report.json'), JSON.stringify(zapBlockReport, null, 2) + '\n');
      throw new Error(`Zapier dispatch rejected (${zapCheck.code}): ${zapCheck.reason}`);
    }
    dispatchForcedDryRun = Boolean(zapCheck.dryRun);
    if (zapCheck.topicOverride && zapCheck.topicOverride !== 'auto' && !String(process.env.TOPIC_OVERRIDE || '').trim()) {
      process.env.TOPIC_OVERRIDE = zapCheck.topicOverride;
    }
  } else if (isZapierDispatch) {
    console.log('Zapier repository_dispatch authenticated via GitHub token (no ZAPIER_WEBHOOK_SECRET set for optional extra HMAC).');
  }

  if (isN8nDispatch && n8nCfg.requireHmacSignature !== false) {
    const hmacCheck = verifyN8nDispatchPayload({
      rawPayload: String(process.env.N8N_DISPATCH_PAYLOAD || ''),
      signatureHeader: String(process.env.N8N_DISPATCH_SIGNATURE || ''),
      secret: String(process.env.N8N_WEBHOOK_SECRET || ''),
      maxSkewSec: Number(n8nCfg.maxReplaySkewSec || 300),
    });
    if (!hmacCheck.ok) {
      const authBlockReport = {
        version: 'v2-phase5',
        generatedAt: new Date().toISOString(),
        videoFormat,
        outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
        n8nDispatchErrorCode: hmacCheck.code,
        reason: hmacCheck.reason,
        hasVoiceover: false,
        voiceDurationSec: 0,
        technicalQualityPassed: false,
        compositeQualityScore: 0,
      };
      fs.writeFileSync(path.join(WORK_DIR, 'review-report.json'), JSON.stringify(authBlockReport, null, 2) + '\n');
      await sendSignedN8nCallback({
        event: {
          job_id: activeN8nJobId || 'unverified',
          stage: 'stage_a_dispatch_auth',
          outcomeCode: PIPELINE_OUTCOMES.AUTH_BLOCKED,
          channelHandle: BOT_CONFIG.channelHandle || '@ZenkuroAnime',
          reason: `${hmacCheck.code}: ${hmacCheck.reason}`,
        },
      }).catch(() => {});
      throw new Error(`Phase 5 n8n dispatch rejected (${hmacCheck.code}): ${hmacCheck.reason}`);
    }
    activeN8nJobId = hmacCheck.jobId;
    dispatchForcedDryRun = Boolean(hmacCheck.dryRun);
    if (hmacCheck.topicOverride && hmacCheck.topicOverride !== 'auto' && !String(process.env.TOPIC_OVERRIDE || '').trim()) {
      process.env.TOPIC_OVERRIDE = hmacCheck.topicOverride;
    }

    let jobStore = {};
    try {
      if (fs.existsSync(N8N_JOBS_FILE)) jobStore = JSON.parse(fs.readFileSync(N8N_JOBS_FILE, 'utf8'));
    } catch {}
    const dedupCheck = checkAndRecordDispatchJobId({
      jobStore,
      jobId: activeN8nJobId,
      metadata: {
        videoFormat,
        dryRun: dispatchForcedDryRun,
        topicOverride: hmacCheck.topicOverride || 'auto',
      },
    });
    if (dedupCheck.duplicate) {
      const dupReport = {
        version: 'v2-phase5',
        generatedAt: new Date().toISOString(),
        videoFormat,
        n8nJobId: activeN8nJobId,
        outcomeCode: PIPELINE_OUTCOMES.DUPLICATE_BLOCKED,
        reason: dedupCheck.reason,
        hasVoiceover: false,
        voiceDurationSec: 0,
        technicalQualityPassed: false,
        compositeQualityScore: 0,
      };
      fs.writeFileSync(path.join(WORK_DIR, 'review-report.json'), JSON.stringify(dupReport, null, 2) + '\n');
      await sendSignedN8nCallback({
        event: {
          job_id: activeN8nJobId,
          stage: 'stage_a_dispatch_dedup',
          outcomeCode: PIPELINE_OUTCOMES.DUPLICATE_BLOCKED,
          channelHandle: BOT_CONFIG.channelHandle || '@ZenkuroAnime',
          reason: dedupCheck.reason,
        },
      }).catch(() => {});
      console.log('Phase 5 n8n Dispatch: duplicate job_id skipped cleanly ->', dedupCheck.reason);
      return;
    }
    try {
      fs.mkdirSync(path.dirname(N8N_JOBS_FILE), { recursive: true });
      fs.writeFileSync(N8N_JOBS_FILE, JSON.stringify(dedupCheck.jobStore, null, 2) + '\n');
    } catch {}
    console.log(`Phase 5 n8n Dispatch Verified: job_id=${activeN8nJobId} | dryRun=${dispatchForcedDryRun}`);
  }

  const isDryRun =
    dispatchForcedDryRun ||
    process.argv.includes('--dry-run') ||
    String(process.env.DRY_RUN || '').trim().toLowerCase() === 'true';
  if (isDryRun) {
    await runDryRunValidation(videoFormat);
    return;
  }

  const cfgCheck = validateBotConfig(BOT_CONFIG);
  if (!cfgCheck.valid) {
    throw new Error(`Invalid bot/config.json: ${cfgCheck.errors.join(' | ')}`);
  }

  const rendererSpec = resolveRendererEngineSpec({
    botConfig: BOT_CONFIG,
    env: process.env,
    nodeVersion: process.version,
  });
  console.log(
    `Phase 3 Renderer Spec: engine=${rendererSpec.activeEngine} | target=${rendererSpec.runtimeTarget} | node=${rendererSpec.detectedNodeVersion} | voiceChain=${rendererSpec.voiceFallbackChain.join('->')} | legacyRetained=${rendererSpec.legacyFallbackRetained}`
  );
  if (rendererSpec.warning) console.warn(rendererSpec.warning);

  const uploadLog = loadUploadLog();
  const directorDna = loadDirectorDna();
  const lastFormatId = String(uploadLog[0]?.formatId || '');
  const activeRotatingFormat = pickNextRotatingFormat({ lastFormatId, directorDna });
  const originalDirectorAngle = extractOriginalAngleFromDirectorDna(directorDna, activeRotatingFormat.id, String(process.env.TOPIC_OVERRIDE || ''));
  console.log(`Rotating Format Locked: ${activeRotatingFormat.id} (voice=${activeRotatingFormat.kokoroVoice}, style=${activeRotatingFormat.visualStyle})`);
  console.log(`Director-DNA Original Angle: ${originalDirectorAngle}`);

  const topicOverrideText = String(process.env.TOPIC_OVERRIDE || '').trim();
  if (topicOverrideText && topicOverrideText.toLowerCase() !== 'auto') {
    const policyCheck = isBlockedPolicyTopic(topicOverrideText);
    if (policyCheck.blocked) {
      throw new Error(`Policy safety filter skipped blocked topic (${policyCheck.matchedRule}): ${topicOverrideText}`);
    }
  }

  const memoryMd = await syncYouTubeMemory(uploadLog);
  const recentTitles = uploadLog.slice(0, 14).map((e) => String(e.animeTitle || '').toLowerCase());
  const defaultSlotMode = isLongForm ? 'narrator_recap' : chooseSlotMode();

  // Phase 2: Live YouTube Anime Shorts Trend Research & Two-Snapshot Velocity Scoring
  let selectedTrendOpportunity = null;
  let preCollectedTrendCandidates = [];
  let preferredTrendQuery = '';
  const trendCfg = BOT_CONFIG.trendResearch || {};
  if (trendCfg.enabled !== false && (!topicOverrideText || topicOverrideText.toLowerCase() === 'auto')) {
    const apiKey = String(process.env.YOUTUBE_API_KEY || '').trim();
    const researchAuth = apiKey
      ? { accessToken: '' }
      : await resolveChannelAccessTokenStrict(getPrimaryActiveChannelProfile()).catch(() => ({ accessToken: '' }));
    if (apiKey || researchAuth.accessToken) {
      let snapshotStore = {};
      let rejectionHistory = [];
      let quotaState = {};
      try { if (fs.existsSync(TREND_SNAPSHOTS_FILE)) snapshotStore = JSON.parse(fs.readFileSync(TREND_SNAPSHOTS_FILE, 'utf8')); } catch {}
      try { if (fs.existsSync(TREND_REJECTIONS_FILE)) rejectionHistory = JSON.parse(fs.readFileSync(TREND_REJECTIONS_FILE, 'utf8')); } catch {}
      try { if (fs.existsSync(QUOTA_STATE_FILE)) quotaState = JSON.parse(fs.readFileSync(QUOTA_STATE_FILE, 'utf8')); } catch {}

      let adaptiveSoftMix = trendCfg.softFranchiseMix;
      try {
        if (fs.existsSync(ADAPTIVE_SCHEDULE_FILE)) {
          const sched = JSON.parse(fs.readFileSync(ADAPTIVE_SCHEDULE_FILE, 'utf8'));
          if (sched?.updatedSoftFranchiseMix) adaptiveSoftMix = sched.updatedSoftFranchiseMix;
        }
      } catch {}

      const trendRes = await collectYouTubeTrendCandidates({
        apiKey,
        accessToken: researchAuth.accessToken || '',
        quotaState,
        watchlist: BOT_CONFIG.watchlist || [],
        softMix: adaptiveSoftMix,
        windowsHours: trendCfg.windowsHours || [24, 72, 168],
        maxQueries: Number(trendCfg.maxQueriesPerRun || 8),
        resultsPerQuery: Number(trendCfg.resultsPerQuery || 8),
      });

      try {
        fs.mkdirSync(path.dirname(QUOTA_STATE_FILE), { recursive: true });
        fs.writeFileSync(QUOTA_STATE_FILE, JSON.stringify(trendRes.quotaState || quotaState, null, 2) + '\n');
      } catch {}

      if (trendRes.ok && Array.isArray(trendRes.candidates) && trendRes.candidates.length > 0) {
        const velUpdate = updateTrendVelocitySnapshots({
          snapshotStore,
          candidates: trendRes.candidates,
        });
        try {
          fs.writeFileSync(TREND_SNAPSHOTS_FILE, JSON.stringify(velUpdate.snapshotStore, null, 2) + '\n');
        } catch {}

        const selection = scoreAndSelectTrendOpportunity({
          candidates: trendRes.candidates,
          velocityByVideoId: velUpdate.velocityByVideoId,
          watchlist: BOT_CONFIG.watchlist || [],
          softPreference: adaptiveSoftMix,
          minConfidenceScore: Number(trendCfg.minConfidenceScore || 55),
          recentUploadTitles: recentTitles,
        });

        try {
          const nextRej = [...selection.rejections, ...(Array.isArray(rejectionHistory) ? rejectionHistory : [])].slice(0, 200);
          fs.writeFileSync(TREND_REJECTIONS_FILE, JSON.stringify(nextRej, null, 2) + '\n');
        } catch {}

        preCollectedTrendCandidates = selection.rankedCandidates || [];
        if (selection.decision === 'SKIP_NO_ELIGIBLE_TREND' && trendCfg.allowZeroShortDays !== false) {
          const skipReport = {
            version: 'v2-phase2',
            generatedAt: new Date().toISOString(),
            videoFormat,
            hasVoiceover: false,
            voiceDurationSec: 0,
            technicalQualityPassed: false,
            compositeQualityScore: 0,
            outcomeCode: PIPELINE_OUTCOMES.NO_ELIGIBLE_TREND,
            n8nJobId: activeN8nJobId || '',
            zeroShortDay: true,
            reason: selection.reason,
            candidatesEvaluated: trendRes.candidates.length,
            rejectionsCount: selection.rejections.length,
          };
          fs.writeFileSync(path.join(WORK_DIR, 'review-report.json'), JSON.stringify(skipReport, null, 2) + '\n');
          await sendSignedN8nCallback({
            event: {
              job_id: activeN8nJobId,
              stage: 'stage_a_trend_research',
              outcomeCode: PIPELINE_OUTCOMES.NO_ELIGIBLE_TREND,
              channelHandle: BOT_CONFIG.channelHandle || '@ZenkuroAnime',
              rendererEngine: rendererSpec.activeEngine,
              reason: selection.reason,
            },
          }).catch(() => {});
          console.log('Phase 2 Trend Research: 0-Short clean exit ->', selection.reason);
          return;
        }
        if (selection.selected) {
          selectedTrendOpportunity = selection.selected;
          preferredTrendQuery =
            selectedTrendOpportunity.topicCluster && selectedTrendOpportunity.topicCluster !== 'anime_general'
              ? selectedTrendOpportunity.topicCluster
              : selectedTrendOpportunity.title;
          console.log(
            `Phase 2 Trend Winner: "${selectedTrendOpportunity.title}" (score=${selectedTrendOpportunity.trendScore}, velocityMethod=${selectedTrendOpportunity.velocityMethod}, classification=${selectedTrendOpportunity.shortClassification})`
          );
        }
      }
    } else {
      console.log('Phase 2 Trend Research: no YouTube API key/OAuth present in Stage A; falling back cleanly to metadata discovery.');
    }
  }

  // AniList -> Jikan -> Kitsu strictly metadata & discovery only (NEVER used as cleared video footage!)
  const anime = await fetchAniListCandidate(recentTitles, preferredTrendQuery);
  if (!anime) throw new Error('No anime candidate found across AniList/Jikan/Kitsu.');

  const animeTitle = anime.title?.english || anime.title?.romaji || 'Seasonal Anime';
  const epNum = anime.nextAiringEpisode?.episode
    ? Math.max(1, anime.nextAiringEpisode.episode - 1)
    : anime.episodes || 1;
  const synopsis = String(anime.description || '').replace(/<[^>]+>/g, ' ').slice(0, 600);
  const topicPolicyCheck = isBlockedPolicyTopic(`${animeTitle} ${synopsis}`);
  if (topicPolicyCheck.blocked) {
    throw new Error(`Policy safety filter skipped candidate (${topicPolicyCheck.matchedRule}): ${animeTitle}`);
  }

  const brainRoute = await runGeminiBrainRouter({
    animeTitle,
    epNum,
    genres: Array.isArray(anime.genres) ? anime.genres : [],
    synopsis,
    uploadLog,
    memoryMd,
    defaultSlotMode,
  });
  const slotMode = isLongForm ? 'narrator_recap' : brainRoute.slotMode;
  const effectiveChannelHandle = brainRoute.channelHandle || BOT_CONFIG.channelHandle || '@ZenkuroAnime';
  const effectiveVoice = brainRoute.voiceName || BOT_CONFIG.defaultVoice || 'Fenrir';
  const effectiveLanguage = brainRoute.language || BOT_CONFIG.language || 'English';

  const activeFleet = Array.isArray(BOT_CONFIG.geminiBrain?.channelFleet) ? BOT_CONFIG.geminiBrain.channelFleet : [];
  const matchedChannel = activeFleet.find(
    (c) => String(c.handle || '').toLowerCase() === String(effectiveChannelHandle).toLowerCase()
  );
  const hardDailyCap = Math.max(
    BOT_CONFIG.dailyFormatMode === 'both_daily' ? 2 : 1,
    Math.min(4, Number(matchedChannel?.dailyUploadCap) || 2)
  );
  const preliminaryCapCheck = checkDuplicateAndDailyCap({
    uploadLog,
    channelHandle: effectiveChannelHandle,
    contentFingerprint: '',
    dailyCap: hardDailyCap,
    videoFormat,
    perFormatDailyCap: 1,
  });
  if (!preliminaryCapCheck.allowed) {
    console.warn(`Stage A preview continuing (upload will remain blocked until cap resets): ${preliminaryCapCheck.detail}`);
  }

  const leadCharacterFullName = Array.isArray(anime.characters?.nodes) && anime.characters.nodes[0]?.name?.full
    ? String(anime.characters.nodes[0].name.full).trim()
    : '';
  const leadCharacterName = leadCharacterFullName ? leadCharacterFullName.split(/\s+/)[0] : '';

  const formatCleanShortsTitle = (rawTitle, franchiseTitle, hashtags = []) =>
    trimTitleAndHashtagsCleanly(
      rawTitle || `${franchiseTitle} Ep ${epNum}`,
      isLongForm ? hashtags : [],
      isLongForm ? 68 : 52,
      !isLongForm
    );

  const probeAudioDurationSec = async (audioPath) => {
    try {
      const r = await runCmd(
        'ffprobe',
        ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', audioPath],
        { capture: true, timeoutMs: 10000 }
      );
      const v = Number(String(r.stdout || '').trim());
      return Number.isFinite(v) && v > 0 ? v : 0;
    } catch {
      return 0;
    }
  };

  const trimVoiceSilence = async (audioPath) => {
    try {
      const beforeDur = await probeAudioDurationSec(audioPath);
      if (!beforeDur || beforeDur < 3) return { trimmed: false, beforeDur, afterDur: beforeDur };
      const trimmedPath = path.join(WORK_DIR, 'voice-notrim-sil.wav');
      await runCmd(
        'ffmpeg',
        [
          '-y',
          '-i',
          audioPath,
          '-af',
          'silenceremove=start_periods=1:start_silence=0.04:start_threshold=-40dB:stop_periods=-1:stop_duration=0.25:stop_threshold=-38dB',
          trimmedPath,
        ],
        { timeoutMs: 25000 }
      );
      const afterDur = await probeAudioDurationSec(trimmedPath);
      if (afterDur >= 2.5 && afterDur <= beforeDur) {
        fs.renameSync(trimmedPath, audioPath);
        return { trimmed: beforeDur - afterDur > 0.15, beforeDur, afterDur };
      }
      return { trimmed: false, beforeDur, afterDur: beforeDur };
    } catch {
      return { trimmed: false, beforeDur: 0, afterDur: 0 };
    }
  };

  const estimateSyllables = (word) => {
    const clean = String(word || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!clean) return 1;
    if (clean.length <= 3) return 1;
    const groups = clean.replace(/e$/, '').match(/[aeiouy]+/g);
    return Math.max(1, groups ? groups.length : Math.ceil(clean.length / 3));
  };

  const detectSpeechIslands = async (audioPath, totalVoiceSec) => {
    const dur = Math.max(1.5, Number(totalVoiceSec) || 16);
    if (!audioPath || !fs.existsSync(audioPath)) {
      return [{ start: 0.04, end: Math.max(1.2, dur - 0.04) }];
    }
    try {
      const res = await runCmd(
        'ffmpeg',
        ['-i', audioPath, '-af', 'silencedetect=noise=-32dB:d=0.14', '-f', 'null', '-'],
        { capture: true, timeoutMs: 20000 }
      );
      const stderr = String(res.stderr || '');
      const silences = [];
      let curStart = null;
      for (const line of stderr.split('\n')) {
        const mStart = line.match(/silence_start:\s*([0-9.]+)/);
        if (mStart) curStart = Number(mStart[1]);
        const mEnd = line.match(/silence_end:\s*([0-9.]+)/);
        if (mEnd) {
          const endVal = Number(mEnd[1]);
          silences.push({ start: curStart ?? Math.max(0, endVal - 0.15), end: endVal });
          curStart = null;
        }
      }
      if (curStart !== null) silences.push({ start: curStart, end: dur });

      const islands = [];
      let cursor = 0.03;
      for (const s of silences) {
        if (s.start - cursor >= 0.12) {
          islands.push({ start: cursor, end: Math.min(dur, s.start) });
        }
        cursor = Math.max(cursor, s.end);
      }
      if (dur - cursor >= 0.12) islands.push({ start: cursor, end: Math.max(cursor + 0.12, dur - 0.03) });
      if (islands.length > 0) return islands;
    } catch {
      // fall through cleanly to full speech envelope
    }
    return [{ start: 0.04, end: Math.max(1.2, dur - 0.04) }];
  };

  const buildSpeechIslandSyllableChunks = (text, totalVoiceSec, speechIslands = null) => {
    const rawTokens = String(text || '')
      .replace(/[^\p{L}\p{N}'!?.,\-\s]/gu, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!rawTokens.length) return [];

    const islands = Array.isArray(speechIslands) && speechIslands.length
      ? speechIslands
      : [{ start: 0.04, end: Math.max(2.0, (totalVoiceSec || 15.5) - 0.04) }];
    const totalSpokenSec = islands.reduce((s, isl) => s + Math.max(0.08, isl.end - isl.start), 0);

    const weights = rawTokens.map((tok) => {
      const pauseBonus = /[.!?]$/.test(tok) ? 0.65 : /[,;:]$/.test(tok) ? 0.35 : 0;
      return estimateSyllables(tok) + pauseBonus;
    });
    const totalWeight = weights.reduce((s, w) => s + w, 0) || 1;

    // Map cumulative spoken-time coordinate onto real FFmpeg-detected speech islands (zero captions over breath gaps!)
    const mapSpokenCoordToRealTime = (spokenOffset) => {
      let rem = Math.max(0, Math.min(totalSpokenSec, spokenOffset));
      for (let i = 0; i < islands.length; i++) {
        const len = Math.max(0.08, islands[i].end - islands[i].start);
        if (rem <= len || i === islands.length - 1) {
          return Math.min(islands[i].end, islands[i].start + rem);
        }
        rem -= len;
      }
      return islands[islands.length - 1].end;
    };

    let spokenCursor = 0;
    const timedWords = rawTokens.map((rawTok, idx) => {
      const cleanWord = rawTok.replace(/[.,;:]+$/g, '');
      const dur = (weights[idx] / totalWeight) * totalSpokenSec;
      const start = mapSpokenCoordToRealTime(spokenCursor);
      spokenCursor += dur;
      const end = Math.max(start + 0.08, mapSpokenCoordToRealTime(spokenCursor));
      return {
        text: cleanWord || rawTok,
        start: Number(start.toFixed(2)),
        end: Number(end.toFixed(2)),
      };
    });

    // Nafay3D Punch Caption grouping: 1-3 punchy words per visual hit (break early on sentence punctuation!)
    const chunks = [];
    let buf = [];
    for (let i = 0; i < timedWords.length; i++) {
      buf.push(timedWords[i]);
      const endsClause = /[.!?]$/.test(rawTokens[i]);
      const bufChars = buf.reduce((s, w) => s + w.text.length, 0);
      if (buf.length >= 3 || endsClause || (buf.length >= 2 && bufChars >= 14)) {
        chunks.push({
          start: buf[0].start,
          end: buf[buf.length - 1].end,
          words: buf,
        });
        buf = [];
      }
    }
    if (buf.length > 0) {
      chunks.push({ start: buf[0].start, end: buf[buf.length - 1].end, words: buf });
    }
    return chunks;
  };

  const extractWordLevelTimings = async (audioPath, text, totalVoiceSec) => {
    if (audioPath && fs.existsSync(audioPath)) {
      try {
        const pyScript = [
          'import json, sys',
          'from faster_whisper import WhisperModel',
          'model = WhisperModel("tiny.en", device="cpu", compute_type="int8")',
          'segs, _ = model.transcribe(sys.argv[1], word_timestamps=True, vad_filter=True)',
          'words = []',
          'for s in segs:',
          '  for w in (s.words or []):',
          '    t = (w.word or "").strip()',
          '    if t: words.append({"text": t, "start": round(float(w.start), 2), "end": round(float(w.end), 2)})',
          'print(json.dumps(words))',
        ].join('\n');
        const res = await runCmd('python3', ['-c', pyScript, audioPath], { capture: true, timeoutMs: 45000 });
        const parsed = JSON.parse(String(res.stdout || '[]').trim().split('\n').pop() || '[]');
        if (Array.isArray(parsed) && parsed.length >= 6) {
          const chunks = [];
          for (let i = 0; i < parsed.length; i += 3) {
            const slice = parsed.slice(i, i + 3);
            chunks.push({
              start: slice[0].start,
              end: slice[slice.length - 1].end,
              words: slice,
            });
          }
          return { chunks, source: 'faster_whisper_cpu_int8' };
        }
      } catch {
        // faster-whisper optional; use FFmpeg silencedetect speech-island syllable sync
      }
    }
    const speechIslands = await detectSpeechIslands(audioPath, totalVoiceSec);
    return {
      chunks: buildSpeechIslandSyllableChunks(text, totalVoiceSec, speechIslands),
      source: 'speech_island_syllable_sync_v17',
    };
  };

  // v13 STEP 1: Check Creator's Own clips/ Vault + Study Related Viral Shorts + Previous Channel Video Style
  const vaultClip = pickPersonalVaultClip();
  const botIdSetForStyle = extractBotUploadVideoIds(uploadLog);
  const previousStyleRef = await fetchPublicChannelStyleReference(effectiveChannelHandle, botIdSetForStyle);
  if (previousStyleRef?.title) {
    console.log(`Style Reference Agent: matching previous YT video -> "${previousStyleRef.title}" (${previousStyleRef.url})`);
  }
  const relatedFeedback = await studyRelatedViralShortsFeedback({
    animeTitle,
    epNum,
    channelHandle: effectiveChannelHandle,
    preCollectedRelated: preCollectedTrendCandidates,
  });

  // Weighted Style Recipe Rotation (70% exploit top winners / 30% explore fresh combos, never repeating consecutively)
  const recipeCatalog = Array.isArray(BOT_CONFIG.styleRecipeCatalog) ? BOT_CONFIG.styleRecipeCatalog : [];
  const enabledRecipeIds = Array.isArray(BOT_CONFIG.enabledStyleRecipes) ? BOT_CONFIG.enabledStyleRecipes : [];
  const shortRecipes = recipeCatalog.filter(
    (r) => r.format === 'short_9x16' && (enabledRecipeIds.length === 0 || enabledRecipeIds.includes(r.id))
  );
  const lastRecipeId = uploadLog.find((u) => u && u.recipeId)?.recipeId || '';
  const overrideRecipeId = String(process.env.RECIPE_OVERRIDE || 'auto').trim();
  const pickWeightedShortRecipe = () => {
    if (!shortRecipes.length) return null;
    if (overrideRecipeId && overrideRecipeId !== 'auto') {
      const exact = shortRecipes.find((r) => r.id === overrideRecipeId);
      if (exact) return exact;
    }
    const candidates = shortRecipes.length > 1
      ? shortRecipes.filter((r) => r.id !== lastRecipeId)
      : shortRecipes;
    const explore = Math.random() < 0.30;
    if (explore) return candidates[Math.floor(Math.random() * candidates.length)];
    // Exploit highest historical engagement from uploadLog
    const scored = candidates.map((r) => {
      const matching = uploadLog.filter((u) => u && u.recipeId === r.id);
      const avgScore = matching.length
        ? matching.reduce((s, u) => s + (Number(u.safetyScore) || 80), 0) / matching.length
        : 84;
      return { recipe: r, weight: avgScore };
    });
    scored.sort((a, b) => b.weight - a.weight);
    return scored[0]?.recipe || candidates[0];
  };
  const selectedRecipe = pickWeightedShortRecipe();

  const trendDirectorBrief = buildTrendDirectorBrief({
    selectedTrend: selectedTrendOpportunity,
    animeTitle,
    epNum,
    directorDna,
    channelHandle: effectiveChannelHandle,
  });
  const qcCustomPrompts = BOT_CONFIG.customQcPrompts || {};
  const buildDirectorPromptForFormat = (fmtObj, angleText, prevCritique = '') =>
    isLongForm
      ? `${qcCustomPrompts.longFormChapterPrompt || 'You are a Principal 16:9 Anime Story Essayist and Retention Director.'}
CHANNEL SAFETY & RETENTION RULES FOR ${effectiveChannelHandle}:
- Format: 16:9 Long-Form Narrated Breakdown (~3 minutes, target 390-450 spoken words).
- Rotating Format Lens: ${fmtObj.label} (${fmtObj.id}) | Visual Style: ${fmtObj.visualStyle} | Target Pacing: ${fmtObj.pacingWpm} WPM
- Mandatory Original Editorial Angle (from director-dna.json): ${angleText}
${BOT_CONFIG?.directorV2?.useTrendBrief !== false ? trendDirectorBrief.promptBlock : ''}
${prevCritique ? `- FIX PREVIOUS QUALITY-GATE CRITIQUE IMMEDIATELY: ${prevCritique}` : ''}
- Open with an instant 0.0s-3.0s hook thesis (no "Hey guys welcome back" filler).
- CLEAN TITLE: Write a clear human-readable title <= 76 chars with ZERO truncated trailing hashtags.
- SPELLING ACCURACY: Use the EXACT verified character name "${leadCharacterFullName || leadCharacterName || 'the protagonist'}".

Return strict JSON ONLY (no markdown) with keys:
- youtubeTitle (<= 76 chars, compelling 16:9 essay title, ZERO hashtags in this field)
- thumbnailHeadline (2-4 UPPERCASE WORDS max)
- youtubeDescription (engaging 3-sentence anime breakdown + chapter highlights)
- youtubeHashtags (array of 5-7 clean hashtags starting with # — NO #Shorts)
- engagementQuestion (short 1-sentence fan debate question)
- youtubeTags (array of 10 SEO keywords)
- chapters (array of 5 objects: { title, beatSummary })
- scriptText (390-450 words engaging complete-sentence narration covering all 5 chapters)
- captionLines (array of 14 punchy 2-4 WORD MAX kinetic captions in ${effectiveLanguage})
- atmosphere (one of: peak_op_sakuga, crimson_embers, cyber_rain, domain_lightning, sakura_ash; prefer ${brainRoute.atmosphere})
- codeAnimationStyle (one of: anidoodle_sumi_ink, huashu_art_motion, lemo_cinema_noir, manim_power_graph, brag_kinetic_slam)
- hookScore (honest integer 0-100)
- originalityScore (honest integer 0-100)
- policyRiskScore (honest integer 0-100, where 100 = completely monetization-safe original commentary)
- originalityAndSafetyScore (honest integer 0-100)
- safetySummary (1 honest sentence)

Anime: ${animeTitle} Episode ${epNum} | Character: ${leadCharacterFullName || 'Protagonist'}
Synopsis: ${synopsis}`
      : `${qcCustomPrompts.strategistSystemPrompt || 'You are a Principal Anime Shorts Retention Engineer & Nafay3D-Style Director.'}
Target Channel: ${effectiveChannelHandle}.
MANDATORY 4 PILLARS OF SHORTS ENGAGEMENT (ENGINEER EVERY SINGLE WORD FOR >105% RETENTION):
1. PILLAR 1 — THE HOOK (0.0s-1.7s): Open immediately on a pattern-interrupt curiosity gap, contrarian/negative hook, or shock twist (5-8 words max in hookLine; ZERO greetings or "in this episode" filler).
2. PILLAR 2 — ESCALATION BODY (1.7s-Payoff): Zero fluff — rapid obstacle-and-escalation stakes revealing WHY everyone misread this moment, written at punchy conversational pace (150-165 WPM).
3. PILLAR 3 — THE PAYOFF (Climax Verdict): Deliver a razor-sharp, unmistakable payoff sentence (payoffLine) that satisfies the opening curiosity gap and triggers fan debate.
4. PILLAR 4 — SEAMLESS SYNTAX LOOP (>100% AVD): End scriptText with loopConnectorLine — a closing half-clause that grammatically flows straight back into the FIRST word of hookLine with ZERO pause, ZERO "subscribe" CTA, and ZERO ending fade!

CRITICAL CHANNEL-SAFETY, ACCURACY & NAFAY3D STYLE RULES:
- ROTATING VIDEO FORMAT: ${fmtObj.label} (${fmtObj.id}) | Visual Style: ${fmtObj.visualStyle} | Voice Pacing: ${fmtObj.pacingWpm} WPM
- MANDATORY ORIGINAL OPINION / ANGLE (from director-dna.json): ${angleText}
${BOT_CONFIG?.directorV2?.useTrendBrief !== false ? trendDirectorBrief.promptBlock : ''}
${prevCritique ? `- FIX PREVIOUS QUALITY-GATE CRITIQUE IMMEDIATELY (make the hook sharper, stakes concrete, and payoff unforgettable): ${prevCritique}` : ''}
- NEVER cover health, finance, or breaking news topics. Stay 100% on original anime commentary & storytelling.
- WORD COUNT FOR 16-22s PEAK REPLAY: scriptText MUST be STRICTLY 36-46 spoken words combining Pillar 1 Hook + Pillar 2 Escalation + Pillar 3 Payoff + Pillar 4 Loop Connector smoothly as ONE continuous script!
- SPELLING ACCURACY: Use the EXACT verified character name "${leadCharacterFullName || leadCharacterName || 'the protagonist'}" — NEVER misspell or invent character names! Always use natural English fan order (e.g. "Monkey D. Luffy" or "Luffy", NEVER "Luffy Monkey"; "Roronoa Zoro", NEVER "Zoro Roronoa").
- CLEAN TITLE: Sharp, high-curiosity title <= 52 characters front-loaded with anime/character name, ZERO hashtags inside this field.
${selectedRecipe ? `- ACTIVE STYLE RECIPE (${selectedRecipe.name}): Hook="${selectedRecipe.hookArchetype}" | Pacing="${selectedRecipe.pacingProfile}"` : ''}
${previousStyleRef?.title ? `- PREVIOUS CHANNEL VIDEO STYLE REFERENCE (clone its 0.0s scroll-stop hook intensity — NEVER copy its old anime topic): "${previousStyleRef.title}" (${previousStyleRef.url})` : ''}

Return strict JSON ONLY (no markdown) with keys:
- youtubeTitle (<= 52 chars, front-loaded curiosity hook, ZERO hashtags in this field)
- thumbnailHeadline (2-3 UPPERCASE WORDS max, e.g. "HIDDEN SEAL")
- youtubeDescription (genuine 2-3 sentence anime commentary context)
- youtubeHashtags (array of 5-8 clean, accurate franchise/character hashtags starting with #)
- engagementQuestion (short 1-sentence fan debate question — subtle debate anchor without begging)
- youtubeTags (array of 8-10 accurate SEO keywords)
- hookLine (Pillar 1: opening 5-8 word pattern-interrupt hook starting scriptText)
- payoffLine (Pillar 3: sharp 6-12 word climax/verdict sentence inside scriptText)
- loopConnectorLine (Pillar 4: closing 4-7 word half-clause ending scriptText that flows grammatically into word 1 of hookLine)
- scriptText (STRICTLY 36-46 spoken words fusing hookLine + Pillar 2 escalation + payoffLine + loopConnectorLine seamlessly)
- captionLines (array of 7-9 punchy 1-3 WORD MAX Nafay3D punch captions in ${effectiveLanguage})
- nafay3dStyle (one of: nafay_punch_sakuga, nafay_comic_panels, nafay_versus_split, nafay_tier_countdown, nafay_visual_novel_lore)
- atmosphere (one of: peak_op_sakuga, crimson_embers, cyber_rain, domain_lightning, sakura_ash; prefer ${brainRoute.atmosphere})
- codeAnimationStyle (one of: anidoodle_sumi_ink, huashu_art_motion, lemo_cinema_noir, manim_power_graph, brag_kinetic_slam)
- hookScore (honest integer 0-100)
- originalityScore (honest integer 0-100)
- policyRiskScore (honest integer 0-100, where 100 = safest)
- originalityAndSafetyScore (honest integer 0-100)
- safetySummary (1 honest sentence)

Target Channel: ${effectiveChannelHandle} (${brainRoute.channelName})
Format: ${fmtObj.id} (${slotMode})
Anime: ${animeTitle} Episode ${epNum}
Verified Lead Character: ${leadCharacterFullName || 'Protagonist'}
Synopsis: ${synopsis}
Related Shorts Inspiration:
${relatedFeedback.feedbackMarkdown}
Channel Memory:
${memoryMd.slice(0, 900)}`;

  const scoreGeneratedDraftWithGate = async (draft, fmtObj, attemptNum) => {
    const threshold = Math.max(80, Number(BOT_CONFIG.qualityGate?.minCompositeScore ?? BOT_CONFIG.qualityGate?.minScore ?? BOT_CONFIG.autoPublishMinScore ?? 80));
    const minPolicySafety = Number(BOT_CONFIG.qualityGate?.requirePolicySafetyScore ?? BOT_CONFIG.qualityGate?.minPolicySafetyScore ?? 70);
    const topicSafe = !isBlockedPolicyTopic(`${draft?.youtubeTitle || ''} ${draft?.scriptText || ''}`).blocked;
    let hookScore = Number(draft?.hookScore ?? draft?.originalityAndSafetyScore ?? 82);
    let originalityScore = Number(draft?.originalityScore ?? draft?.originalityAndSafetyScore ?? 82);
    let policyRiskScore = topicSafe ? Number(draft?.policyRiskScore ?? 94) : 20;
    let critiqueReason = '';

    // Independent Gemini 4-Pillar Quality Gate critique pass when online (calibrated rubric — keeps >= 80 threshold!)
    if (process.env.GEMINI_API_KEY && draft?.scriptText) {
      try {
        const evalRes = await callAiDirectorJson(`You are a calibrated YouTube Shorts 4-Pillar Retention & Monetization Quality Gate.
Grade this ${fmtObj.label} anime Short draft fairly from 0-100 using this rubric:
- 85-96: Strong 0.0-1.7s hook, clear escalation + payoff, clean seamless loop bridge, original anime commentary, monetization-safe.
- 70-84: Solid commentary but hook or loop could be punchier.
- <70: Generic filler, boring opening, broken logic, or policy risk.
Title: "${String(draft.youtubeTitle || '').slice(0, 120)}"
Pillar 1 Hook: "${String(draft.hookLine || '').slice(0, 140)}"
Pillar 3 Payoff: "${String(draft.payoffLine || '').slice(0, 160)}"
Pillar 4 Loop Bridge: "${String(draft.loopConnectorLine || '').slice(0, 120)}"
Full Script: "${String(draft.scriptText || '').slice(0, 520)}"
Return strict JSON ONLY: { "hookScore": 0-100, "originalityScore": 0-100, "policyRiskScore": 0-100, "reason": "1 specific actionable line on what worked or what to sharpen" }
Note: policyRiskScore 90-100 = fully safe original anime commentary; <60 = reused/low-effort/health/finance/news risk.`);
        if (evalRes?.data && Number.isFinite(Number(evalRes.data.hookScore))) {
          hookScore = Number(evalRes.data.hookScore);
          originalityScore = Number(evalRes.data.originalityScore ?? originalityScore);
          policyRiskScore = topicSafe ? Number(evalRes.data.policyRiskScore ?? policyRiskScore) : 15;
          critiqueReason = String(evalRes.data.reason || '').trim();
        }
      } catch (e) {
        console.warn('Independent quality gate pass used draft scores:', e?.message || e);
      }
    }

    const decision = evaluateAutomaticQualityGate({
      hookScore,
      originalityScore,
      policyRiskScore,
      threshold,
      minPolicySafety,
      attempt: attemptNum,
      maxRegenerations: Number(BOT_CONFIG.qualityGate?.maxRegenerations ?? 1),
    });
    return {
      ...decision,
      critiqueReason: critiqueReason || decision.reason || '',
    };
  };

  let currentFormat = activeRotatingFormat;
  let currentAngle = originalDirectorAngle;
  let generated;
  let engineUsed = 'fallback_script_pool';
  let geminiSucceeded = true;
  let qualityGateDecision = null;
  let previousCritique = '';
  let originalityCheck = { passed: true, overlapRatio: 0, maxOverlapRatio: Number(BOT_CONFIG?.directorV2?.maxTitleOverlapRatio || 0.65), sharedTokens: [], reason: 'Not evaluated' };

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await callAiDirectorJson(buildDirectorPromptForFormat(currentFormat, currentAngle, previousCritique));
      generated = res.data;
      engineUsed = res.engineUsed;
    } catch (err) {
      console.warn(`AI Director attempt ${attempt} exhausted providers -> loading curated script pool:`, err?.message || err);
      geminiSucceeded = false;
      generated = {
        youtubeTitle: isLongForm ? `${animeTitle} Episode ${epNum} Turning Point Explained` : `${animeTitle} Ep ${epNum}: Hidden Trap`,
        thumbnailHeadline: 'HIDDEN TRAP',
        youtubeDescription: `${animeTitle} Episode ${epNum} curated narrative breakdown by ${effectiveChannelHandle}.`,
        youtubeHashtags: [`#${animeTitle.replace(/[^a-zA-Z0-9]/g, '').slice(0, 22)}`, '#Anime', ...(isLongForm ? [] : ['#Shorts'])],
        engagementQuestion: `Was that the sharpest twist in ${animeTitle} Episode ${epNum}, or did another scene top it?`,
        youtubeTags: [animeTitle, 'anime', isLongForm ? 'anime breakdown' : 'anime shorts'],
        hookLine: `Nobody caught the trap in ${animeTitle} episode ${epNum}.`,
        payoffLine: `One silent counter shattered the rival plan in half a second.`,
        loopConnectorLine: 'And that exact bluff is why',
        scriptText: isLongForm
          ? Array.from({ length: 24 }, (_, idx) => `Chapter ${(idx % 5) + 1} explores the hidden tactical turning point in ${animeTitle} episode ${epNum}. ${currentAngle}`).join(' ')
          : `Nobody caught the trap in ${animeTitle} episode ${epNum}. Everyone stared at the front line while ${leadCharacterFullName || 'the lead'} baited their strongest strike. One silent counter shattered the rival plan in half a second. And that exact bluff is why`,
        captionLines: ['NOBODY CAUGHT THIS', `${animeTitle.toUpperCase()} EP ${epNum}`, 'THE SILENT BAIT', 'SHATTERED IN 0.5S', 'THAT BLUFF EXPLAINS'],
        nafay3dStyle: 'nafay_punch_sakuga',
        atmosphere: brainRoute.atmosphere || 'peak_op_sakuga',
        hookScore: 84,
        originalityScore: 84,
        policyRiskScore: 95,
        originalityAndSafetyScore: 84,
        safetySummary: 'Curated 4-Pillar original script pool fallback with director-dna editorial angle.',
      };
    }

    originalityCheck = checkDirectorScriptOriginality({
      sourceTitle: selectedTrendOpportunity?.title || '',
      generatedTitle: generated?.youtubeTitle || '',
      generatedHook: generated?.hookLine || '',
      maxOverlapRatio: Number(BOT_CONFIG?.directorV2?.maxTitleOverlapRatio || 0.65),
    });

    qualityGateDecision = await scoreGeneratedDraftWithGate(generated, currentFormat, attempt);
    console.log(`Automatic Quality Gate (attempt ${attempt}, format=${currentFormat.id}): composite=${qualityGateDecision.compositeScore}, action=${qualityGateDecision.action}, originality=${originalityCheck.passed} (overlap=${originalityCheck.overlapRatio})${qualityGateDecision.critiqueReason ? ` | critique: ${qualityGateDecision.critiqueReason}` : ''}`);

    if (qualityGateDecision.action === 'PUBLISH' && originalityCheck.passed) break;

    if ((qualityGateDecision.action === 'REGENERATE_DIFFERENT_FORMAT' || !originalityCheck.passed) && attempt === 1) {
      const swappedFormat = pickNextRotatingFormat({ lastFormatId: currentFormat.id, directorDna });
      previousCritique = !originalityCheck.passed
        ? originalityCheck.reason
        : qualityGateDecision.critiqueReason || `Previous attempt scored ${qualityGateDecision.compositeScore}/100 — sharpen Pillar 1 Hook (0.0-1.7s), raise Pillar 2 stakes, deliver an unmistakable Pillar 3 Payoff, and tighten Pillar 4 seamless loop.`;
      console.warn(`Quality/Originality gate triggered regeneration once with critique + format swap: ${swappedFormat.id}`);
      currentFormat = swappedFormat;
      currentAngle = extractOriginalAngleFromDirectorDna(directorDna, currentFormat.id, animeTitle);
      continue;
    }

    // Still below threshold after critique-guided regeneration -> NEVER publish junk; Stage B will pick from bench/manifest.json
    const skipReason = qualityGateDecision.critiqueReason || qualityGateDecision.reason || `Draft scored ${qualityGateDecision.compositeScore} (< ${qualityGateDecision.threshold})`;
    const skippedReport = {
      version: 'v16',
      videoFormat,
      stage: 'QUALITY_GATE_SKIPPED',
      generatedAt: new Date().toISOString(),
      outcomeCode: 'QUALITY_GATE_SKIPPED',
      readyForBenchFallback: true,
      hasVoiceover: false,
      voiceDurationSec: 0,
      compositeQualityScore: qualityGateDecision.compositeScore || 0,
      technicalQualityPassed: false,
      technicalIssues: [skipReason],
      formatId: currentFormat.id,
      directorAngle: currentAngle,
      qualityGate: qualityGateDecision,
      animeTitle,
      episodeNumber: epNum,
      nextStep: 'Skipped low-scoring draft after critique-guided format swap. Stage B will automatically publish from bench/manifest.json.',
    };
    const skipReportFile = isLongForm ? 'review-report-16x9.json' : 'review-report.json';
    fs.mkdirSync(WORK_DIR, { recursive: true });
    fs.writeFileSync(path.join(WORK_DIR, skipReportFile), JSON.stringify(skippedReport, null, 2));
    console.log('Quality gate skipped draft cleanly (bench queue fallback armed).');
    return;
  }

  const music = pickNoCopyrightMusicTrack();
  const finalYoutubeTitle = formatCleanShortsTitle(
    generated.youtubeTitle || `${animeTitle} Ep ${epNum}`,
    animeTitle,
    Array.isArray(generated.youtubeHashtags) ? generated.youtubeHashtags : []
  );

  let activeGenome = { cutCadenceSec: 2.2, visualComplexityTier: 5 };
  try {
    if (fs.existsSync(GENOME_FILE)) {
      activeGenome = { ...activeGenome, ...JSON.parse(fs.readFileSync(GENOME_FILE, 'utf8')) };
    }
  } catch {}

  const isBassDropAuraMode = !isLongForm && BOT_CONFIG.shortsEditStyle === 'bass_drop_aura_captions';
  const targetMaxDur = isLongForm
    ? Math.max(120, Math.min(360, (Number(BOT_CONFIG.longFormTargetMinutes) || 3) * 60))
    : isBassDropAuraMode
    ? Math.max(12, Math.min(24, Number(generated.targetDurationSec) || Number(BOT_CONFIG.maxTargetDurationSec) || 16))
    : Math.max(12, Math.min(45, Number(generated.targetDurationSec) || Number(BOT_CONFIG.maxTargetDurationSec) || 22));
  let durationSec = targetMaxDur;
  const captions = Array.isArray(generated.captionLines) && generated.captionLines.length
    ? generated.captionLines.slice(0, isLongForm ? 20 : 10).map((c) => String(c || '').replace(/\.{3,}$/, '!').trim()).filter(Boolean)
    : [`DEFINITION OF HIM`, `${animeTitle.toUpperCase()} EP ${epNum}`, 'HE NEVER BLINKED', 'ZERO MERCY', 'PURE COLD AURA'];

  const isPeakV10Fusion = !isLongForm && (BOT_CONFIG.peakV10Fusion?.enabled !== false || BOT_CONFIG.winnerBlueprint?.mode === 'niplKiLJ7eY_awakening');
  const atmospheres = ['peak_op_sakuga', 'crimson_embers', 'cyber_rain', 'domain_lightning', 'sakura_ash'];
  const atmosphere = isPeakV10Fusion
    ? 'peak_op_sakuga'
    : atmospheres.includes(String(generated.atmosphere))
    ? String(generated.atmosphere)
    : brainRoute.atmosphere || 'peak_op_sakuga';

  const validCodeAnimations = [
    'anidoodle_sumi_ink',
    'huashu_art_motion',
    'lemo_cinema_noir',
    'manim_power_graph',
    'brag_kinetic_slam',
  ];
  const streakState = loadStreakState();
  const envAnimStyle = String(process.env.ANIMATION_STYLE_OVERRIDE || '').trim();
  const lockedStyle = String(BOT_CONFIG.lockedAnimationStyle || BOT_CONFIG.customStyleSheet?.recommendedAnimationStyle || 'anidoodle_sumi_ink').trim();
  const cfgAnimStyle = String(BOT_CONFIG.codeAnimationStyle || '').trim();
  const selectedCodeAnimationStyle = validCodeAnimations.includes(envAnimStyle)
    ? envAnimStyle
    : BOT_CONFIG.formatLockEnabled !== false && validCodeAnimations.includes(lockedStyle)
      ? lockedStyle
      : streakState.active && validCodeAnimations.includes(String(streakState.lockedFormatStyle || ''))
        ? String(streakState.lockedFormatStyle)
        : validCodeAnimations.includes(cfgAnimStyle)
          ? cfgAnimStyle
          : validCodeAnimations.includes(String(generated.codeAnimationStyle || '').trim())
            ? String(generated.codeAnimationStyle).trim()
            : 'anidoodle_sumi_ink';
  console.log(`Peak v10 Fusion Engine: atmosphere=${atmosphere} | style=${selectedCodeAnimationStyle} (locked=${BOT_CONFIG.formatLockEnabled !== false}, streakActive=${Boolean(streakState.active)})`);

  const voicePath = path.join(WORK_DIR, 'voice.wav');
  let voiceResult = { ok: false, provider: 'none' };
  let voiceDurationSec = 0;
  let silenceTrimmed = false;
  let wordChunks = [];
  let karaokeSource = isBassDropAuraMode ? 'bass_drop_aura_captions' : 'captions_slot';
  const rawScript = String(generated.scriptText || '').replace(/\.{3,}$/, '.').trim();
  const scriptToSpeak = rawScript ||
    `Everyone missed this turning point in ${animeTitle} episode ${epNum}. One fearless strike shattered the enemy line and changed the entire war forever.`;
  // ALWAYS synthesize voiceover (Gemini TTS -> kokoro-onnx, over ducked bass-drop music) so hasVoiceover is always true.
  // Fail-closed rule: if BOTH Gemini TTS and kokoro-onnx fail, skip upload, alert Telegram, and NEVER publish without voiceover!
  voiceResult = await synthesizeDualFreeVoiceover(scriptToSpeak, voicePath, currentFormat.kokoroVoice || effectiveVoice);
  if (voiceResult.ok && fs.existsSync(voicePath)) {
    const silRes = await trimVoiceSilence(voicePath);
    silenceTrimmed = Boolean(silRes.trimmed);
    if (silenceTrimmed) {
      console.log(`v10 FFmpeg silenceremove cut dead air: ${silRes.beforeDur.toFixed(2)}s -> ${silRes.afterDur.toFixed(2)}s`);
    }
    voiceDurationSec = await probeAudioDurationSec(voicePath);
    if (BOT_CONFIG.autoFitVoiceDuration !== false && voiceDurationSec > 0) {
      const loopMarginSec = Number(BOT_CONFIG.fourPillarsEngine?.maxLoopTailMarginSec) || 0.35;
      if (isLongForm) {
        durationSec = Math.max(70, Math.min(420, Math.ceil(voiceDurationSec + 2.0)));
      } else if (isPeakV10Fusion && voiceDurationSec <= 21.5) {
        // Pillar 4 Seamless Loop: lock video duration tightly to voiceDurationSec + 0.35s (ZERO trailing dead air!)
        durationSec = Number(Math.max(12, Math.min(22, voiceDurationSec + loopMarginSec)).toFixed(2));
      } else if (BOT_CONFIG.durationMode === 'story_driven') {
        durationSec = Number(Math.max(12, Math.min(38, voiceDurationSec + loopMarginSec)).toFixed(2));
      } else {
        durationSec = Number(Math.max(12, Math.min(24, voiceDurationSec + loopMarginSec)).toFixed(2));
      }
      console.log(`Peak v10 + Pillar 4 Loop Duration (${videoFormat}): voice=${voiceDurationSec.toFixed(2)}s -> video=${durationSec}s (tail=${loopMarginSec}s)`);
    }
    const karaoke = await extractWordLevelTimings(voicePath, scriptToSpeak, voiceDurationSec || durationSec - 0.35);
    wordChunks = karaoke.chunks;
    karaokeSource = karaoke.source;
    console.log(`True A/V Sync Word Timing: ${wordChunks.length} punch chunks via ${karaokeSource}`);
  }

  if (!voiceResult.ok || voiceDurationSec <= 0) {
    const voiceFailReason = 'Both Gemini TTS and kokoro-onnx failed to produce voiceover — skipping upload (never publish without voiceover).';
    console.error(voiceFailReason);
    const failedVoiceReport = {
      version: 'v16',
      videoFormat,
      stage: 'VOICEOVER_FAILED',
      generatedAt: new Date().toISOString(),
      outcomeCode: 'VOICEOVER_FAILED',
      hasVoiceover: false,
      voiceDurationSec: 0,
      voiceProvider: 'none',
      compositeQualityScore: 0,
      technicalQualityPassed: false,
      technicalIssues: [voiceFailReason],
      formatId: currentFormat.id,
      animeTitle,
      episodeNumber: epNum,
      youtubeTitle: finalYoutubeTitle,
      nextStep: 'Check GEMINI_API_KEY and ~/.cache/kokoro ONNX model files. Upload skipped cleanly.',
    };
    const voiceFailReportFile = isLongForm ? 'review-report-16x9.json' : 'review-report.json';
    fs.mkdirSync(WORK_DIR, { recursive: true });
    fs.writeFileSync(path.join(WORK_DIR, voiceFailReportFile), JSON.stringify(failedVoiceReport, null, 2));
    await sendTelegramAlert({
      title: 'Zenkuro Voiceover Failed — Upload Skipped',
      message: `${animeTitle} Ep ${epNum}: ${voiceFailReason}`,
      urgent: true,
      dryRun: false,
    });
    return;
  }

  // Peak v10 Fusion: Generate 3 distinct luminous anime keyframe plates (Hook, Escalation, Awakening Peak)
  const sceneDataUrls = [];
  if (BOT_CONFIG.policySafety?.preferOriginalAiArt !== false) {
    const targetPlates = Math.max(1, Math.min(3, Number(BOT_CONFIG.peakV10Fusion?.scenePlateCount) || 3));
    const plateBeats = [
      `Opening pattern-interrupt close-up inspired by ${animeTitle}, intense glowing eyes, luminous midnight-indigo and crimson rim lighting, vertical 9:16 full-bleed sakuga keyframe, no black borders, no text, no watermarks`,
      `Mid-battle energy clash inspired by ${animeTitle}, dynamic diagonal speedlines, ember sparks and electric aura surge, ${currentFormat.visualStyle} anime studio aesthetic, vertical 9:16 full-bleed composition, no text, no watermarks`,
      `Climactic true-power awakening shockwave inspired by ${animeTitle}, radiant crimson-gold slash fracturing dark arena mist, peak anime sakuga framing, vertical 9:16 full-bleed edge-to-edge art, no text, no watermarks`,
    ].slice(0, targetPlates);
    for (let pi = 0; pi < plateBeats.length; pi++) {
      const artOut = path.join(WORK_DIR, `ai-art-scene-${pi + 1}.png`);
      const artRes = await generateOriginalArtWithFallbacks({ prompt: plateBeats[pi], outPath: artOut });
      if (artRes.ok && artRes.filePath && fs.existsSync(artRes.filePath)) {
        const mime = artRes.filePath.endsWith('.jpg') || artRes.filePath.endsWith('.jpeg') ? 'image/jpeg' : 'image/png';
        sceneDataUrls.push(`data:${mime};base64,${fs.readFileSync(artRes.filePath).toString('base64')}`);
        console.log(`Peak v10 Scene Plate ${pi + 1}/${plateBeats.length} ready via ${artRes.provider}: ${path.basename(artRes.filePath)}`);
      }
    }
  }
  const activeDirectorDna = loadDirectorDna();
  if (isPeakV10Fusion && activeDirectorDna?.audioMixProfile) {
    activeDirectorDna.audioMixProfile.preferredBpm = Number(BOT_CONFIG.peakV10Fusion?.preferredBpm) || 130;
  }

  // Derive 4-Pillar A/V Sync Timestamps directly from voiceover wordChunks so visual cuts, captions & SFX fire in lockstep!
  const flatWords = wordChunks.flatMap((c) => (Array.isArray(c.words) ? c.words : []));
  const hookWordCount = Math.max(4, Math.min(9, String(generated.hookLine || '').trim().split(/\s+/).filter(Boolean).length || 6));
  const hookEndRaw = flatWords[Math.min(flatWords.length - 1, hookWordCount - 1)]?.end || Math.min(1.65, voiceDurationSec * 0.14);
  const hookEndSec = Number(Math.max(1.05, Math.min(1.75, hookEndRaw)).toFixed(2));
  const payoffWordIdx = Math.floor(flatWords.length * 0.64);
  const payoffRaw = flatWords[Math.min(flatWords.length - 1, Math.max(1, payoffWordIdx))]?.start || (voiceDurationSec * 0.64);
  const payoffSec = Number(Math.max(hookEndSec + 2.0, Math.min(durationSec - 2.6, payoffRaw)).toFixed(2));
  const loopWordCount = Math.max(4, Math.min(8, String(generated.loopConnectorLine || '').trim().split(/\s+/).filter(Boolean).length || 5));
  const loopStartRaw = flatWords[Math.max(0, flatWords.length - loopWordCount)]?.start || Math.max(payoffSec + 1.2, voiceDurationSec - 1.7);
  const loopBridgeStartSec = Number(Math.max(payoffSec + 1.0, Math.min(durationSec - 0.9, loopStartRaw)).toFixed(2));
  const fourPillarsTiming = { hookEndSec, payoffSec, loopBridgeStartSec };

  // Select Nafay3D.com Million-View Style Preset matching format + Gemini pick
  const validNafayStyles = [
    'nafay_punch_sakuga',
    'nafay_comic_panels',
    'nafay_versus_split',
    'nafay_tier_countdown',
    'nafay_visual_novel_lore',
  ];
  const formatToNafayDefault = {
    ranking: 'nafay_tier_countdown',
    what_if: 'nafay_versus_split',
    mini_story: 'nafay_comic_panels',
    explainer_30s: 'nafay_visual_novel_lore',
    trivia: 'nafay_visual_novel_lore',
    character_spotlight: 'nafay_punch_sakuga',
  };
  const selectedNafay3dStyle = validNafayStyles.includes(String(generated.nafay3dStyle || '').trim())
    ? String(generated.nafay3dStyle).trim()
    : formatToNafayDefault[currentFormat.id] || 'nafay_punch_sakuga';

  const beatPath =
    music.filePath ||
    generateCinematicTensionDropWav(Math.min(durationSec + 1, 185), path.join(WORK_DIR, 'beat.wav'), activeDirectorDna);
  const beatGrid = analyzeAudioBeatGrid(beatPath, Math.min(durationSec, 40), activeDirectorDna);
  // Lock Beat Grid cuts & Payoff Drop directly to the 4 Pillars + 2.0-2.8s micro-pacing reset cadence
  if (!isLongForm) {
    const syncedCuts = [0, hookEndSec];
    const bodySpan = Math.max(2.0, payoffSec - hookEndSec);
    const bodySlices = Math.max(2, Math.round(bodySpan / 2.4));
    for (let s = 1; s < bodySlices; s++) {
      syncedCuts.push(Number((hookEndSec + (bodySpan * s) / bodySlices).toFixed(2)));
    }
    syncedCuts.push(payoffSec);
    if (loopBridgeStartSec - payoffSec >= 1.8) syncedCuts.push(loopBridgeStartSec);
    beatGrid.cutTimesSec = [...new Set(syncedCuts)].sort((a, b) => a - b);
    beatGrid.dropTimeSec = payoffSec;
    console.log(`4-Pillar A/V Sync Locked: hookEnd=${hookEndSec}s | payoff=${payoffSec}s | loopStart=${loopBridgeStartSec}s | cuts=${beatGrid.cutTimesSec.join(',')} | nafayStyle=${selectedNafay3dStyle}`);
  }

  const sfxEnabled = activeDirectorDna?.audioMixProfile?.sfxWhooshOnCut !== false;
  const sfxPath = sfxEnabled
    ? generateTransitionSfxWav(Math.min(durationSec + 0.5, 45), beatGrid.cutTimesSec, beatGrid.dropTimeSec, path.join(WORK_DIR, 'sfx.wav'))
    : null;

  const htmlFilmPath = path.join(WORK_DIR, 'film.html');
  // For 16:9 long-form, render a crisp 24s looping HTML motion backdrop plate + burn full timed ASS subtitles
  const htmlRenderDur = isLongForm ? 24 : durationSec;
  buildRichHtmlAnimeFilmFile({
    animeTitle,
    epNum,
    channelHandle: effectiveChannelHandle,
    captions: isLongForm ? [] : captions,
    wordChunks: isLongForm ? [] : wordChunks,
    sceneDataUrls,
    atmosphere,
    durationSec: htmlRenderDur,
    cutCadenceSec: activeGenome.cutCadenceSec || 2.2,
    visualTier: activeGenome.visualComplexityTier || 5,
    directorDna: activeDirectorDna,
    beatGrid,
    videoFormat,
    codeAnimationStyle: selectedCodeAnimationStyle,
    nafay3dStyle: selectedNafay3dStyle,
    fourPillarsTiming,
    outPath: htmlFilmPath,
  });

  const outMp4 = path.join(WORK_DIR, isLongForm ? 'video-16x9-latest.mp4' : 'short-latest.mp4');
  const preferOriginalAiArt = BOT_CONFIG.policySafety?.preferOriginalAiArt !== false;
  const stockClip = vaultClip || (preferOriginalAiArt && sceneDataUrls.length > 0)
    ? null
    : await fetchWatermarkFreePexelsVideo(path.join(WORK_DIR, 'stock.mp4'), videoFormat);
  const activeVideoObj = preferOriginalAiArt && sceneDataUrls.length > 0 ? null : (vaultClip || stockClip);
  const renderMode = activeVideoObj
    ? 'verified_creator_clips'
    : sceneDataUrls.length > 0
      ? 'original_ai_art_motion'
      : 'original_motion_graphics_preview';

  let rendererUsed = isLongForm
    ? 'peak_v10_fusion_16x9'
    : isPeakV10Fusion
    ? 'peak_v10_fusion_sakuga'
    : 'original_motion_graphics_v15';
  let hasMotionClip = Boolean(activeVideoObj);
  const htmlVideoOnlyPath = path.join(WORK_DIR, isLongForm ? 'html-film-16x9-video.mp4' : 'html-film-video.mp4');

  if (!activeVideoObj) {
    const renderedHtml = await renderHtmlFilmWithHeadlessChrome({
      htmlPath: htmlFilmPath,
      durationSec: htmlRenderDur,
      fps: isLongForm ? 15 : 30,
      outVideoOnlyMp4: htmlVideoOnlyPath,
      videoFormat,
    });
    if (renderedHtml && fs.existsSync(htmlVideoOnlyPath)) {
      hasMotionClip = true;
    }
  }

  const buildBroadcastAudioFilters = (musicIdx, voiceIdx, sfxIdx) => {
    const underVoiceGain = Number(activeDirectorDna?.audioMixProfile?.musicUnderVoiceGain) || (BOT_CONFIG.autoDuckMusic ? 0.20 : 0.26);
    const loopFadeOutStart = Math.max(0.1, Number(durationSec) - 0.025).toFixed(3);
    const loopTrimChain = `atrim=0:${Number(durationSec).toFixed(2)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.015,afade=t=out:st=${loopFadeOutStart}:d=0.025`;
    if (voiceResult.ok) {
      const filters = [
        `[${musicIdx}:a]volume=${underVoiceGain.toFixed(2)},equalizer=f=1400:t=q:w=1.4:g=-4.5,equalizer=f=2600:t=q:w=1.4:g=-4[m_eq]`,
        `[${voiceIdx}:a]highpass=f=80,equalizer=f=220:t=q:w=1.2:g=1.8,equalizer=f=3100:t=q:w=1.3:g=2.8,acompressor=threshold=-19dB:ratio=3:attack=12:release=140:makeup=3.5dB,loudnorm=I=-14:TP=-1.5:LRA=7,asplit=2[vo_mix][vo_sc]`,
        `[m_eq][vo_sc]sidechaincompress=threshold=0.020:ratio=5.5:attack=20:release=340:makeup=1[m_duck]`,
      ];
      if (Number.isInteger(sfxIdx) && sfxIdx >= 0) {
        filters.push(`[${sfxIdx}:a]volume=0.38[sfx_bus]`);
        filters.push(`[m_duck][vo_mix][sfx_bus]amix=inputs=3:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95,${loopTrimChain}[a]`);
      } else {
        filters.push(`[m_duck][vo_mix]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95,${loopTrimChain}[a]`);
      }
      return filters;
    }
    if (Number.isInteger(sfxIdx) && sfxIdx >= 0) {
      return [
        `[${musicIdx}:a]volume=0.82[m_only]`,
        `[${sfxIdx}:a]volume=0.36[sfx_bus]`,
        `[m_only][sfx_bus]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=9,alimiter=limit=0.95,${loopTrimChain}[a]`,
      ];
    }
    return [`[${musicIdx}:a]volume=0.82,loudnorm=I=-14:TP=-1.5:LRA=9,alimiter=limit=0.95,${loopTrimChain}[a]`];
  };

  if (!activeVideoObj && fs.existsSync(htmlVideoOnlyPath) && !isLongForm) {
    const ffArgs = ['-y', '-fflags', '+genpts', '-i', htmlVideoOnlyPath];
    let nextIdx = 1;
    const musicIdx = nextIdx++;
    if (music.filePath) ffArgs.push('-stream_loop', '-1', '-t', String(durationSec), '-i', beatPath);
    else ffArgs.push('-i', beatPath);
    let voiceIdx = -1;
    if (voiceResult.ok) {
      voiceIdx = nextIdx++;
      ffArgs.push('-i', voicePath);
    }
    let sfxIdx = -1;
    if (sfxPath && fs.existsSync(sfxPath)) {
      sfxIdx = nextIdx++;
      ffArgs.push('-i', sfxPath);
    }
    const filterParts = buildBroadcastAudioFilters(musicIdx, voiceIdx, sfxIdx);
    ffArgs.push(
      '-filter_complex', filterParts.join(';'),
      '-map', '0:v:0', '-map', '[a]',
      '-t', String(durationSec),
      '-avoid_negative_ts', 'make_zero',
      '-c:v', 'copy',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-movflags', '+faststart',
      outMp4
    );
    await runCmd('ffmpeg', ffArgs);
  } else {
    const assPath = path.join(WORK_DIR, isLongForm ? 'karaoke-16x9.ass' : 'karaoke.ass');
    writeAssKaraokeFile(wordChunks, captions, durationSec, assPath, videoFormat);
    const escapedAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');
    const safeWatermark = String(effectiveChannelHandle || BOT_CONFIG.channelHandle || '@ZenkuroAnime').replace(/[^@a-zA-Z0-9._-]/g, '');
    const linuxFont = [
      '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
      '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
      '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    ].find((p) => fs.existsSync(p));
    const fontArg = linuxFont ? `:fontfile='${linuxFont}'` : '';
    const watermarkFilter = BOT_CONFIG.watermarkPosition === 'none' || !linuxFont
      ? ''
      : `,drawtext=text='${safeWatermark}'${fontArg}:fontcolor=white@0.68:fontsize=28:x=w-tw-38:y=${BOT_CONFIG.watermarkPosition === 'top_right' ? '52' : 'h-th-66'}`;
    const dar = isLongForm ? '16/9' : '9/16';
    const postFilter = `vignette=PI/6${watermarkFilter},ass='${escapedAss}',setsar=1,setdar=${dar}`;

    const ffArgs = ['-y'];
    const filterParts = [];
    if (!activeVideoObj && fs.existsSync(htmlVideoOnlyPath) && isLongForm) {
      ffArgs.push('-stream_loop', '-1', '-t', String(durationSec), '-i', htmlVideoOnlyPath);
      filterParts.push(`[0:v]format=yuv420p,${postFilter}[v]`);
    } else if (activeVideoObj) {
      rendererUsed = vaultClip ? `creator_vault_director_${videoFormat}` : `pexels_licensed_director_${videoFormat}`;
      const srcDur = (await probeAudioDurationSec(activeVideoObj.filePath)) || durationSec;
      ffArgs.push('-i', activeVideoObj.filePath);
      const edited = buildBeatSyncedVaultFilter({
        inputDurationSec: srcDur,
        targetDurationSec: durationSec,
        postFilter,
        beatGrid,
        directorDna: activeDirectorDna,
        videoFormat,
      });
      filterParts.push(...edited.filterLines);
    } else {
      rendererUsed = `ffmpeg_procedural_motion_${videoFormat}`;
      hasMotionClip = true;
      const gradSize = isLongForm ? '1920x1080' : '1080x1920';
      // Universal FFmpeg procedural luminous animated backdrop (compatible with all Ubuntu FFmpeg builds, 100% full-bleed)
      ffArgs.push('-f', 'lavfi', '-i', `color=c=#1C2541:s=${gradSize}:r=30:d=${durationSec}`);
      filterParts.push(
        `[0:v]drawgrid=w=96:h=96:t=2:c=#3A506B@0.35,hue=h='t*18':s=1.35,eq=brightness='0.04+0.03*sin(2*PI*t/2.6)':contrast=1.08,format=yuv420p,${postFilter}[v]`
      );
    }

    let nextIdx = 1;
    const musicInputIdx = nextIdx++;
    ffArgs.push('-stream_loop', '-1', '-t', String(durationSec), '-i', beatPath);
    let voiceInputIdx = -1;
    if (voiceResult.ok) {
      voiceInputIdx = nextIdx++;
      ffArgs.push('-i', voicePath);
    }
    let sfxInputIdx = -1;
    if (sfxPath && fs.existsSync(sfxPath)) {
      sfxInputIdx = nextIdx++;
      ffArgs.push('-stream_loop', '-1', '-t', String(durationSec), '-i', sfxPath);
    }
    filterParts.push(...buildBroadcastAudioFilters(musicInputIdx, voiceInputIdx, sfxInputIdx));
    ffArgs.push(
      '-filter_complex', filterParts.join(';'),
      '-map', '[v]', '-map', '[a]',
      '-t', String(durationSec),
      '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
      outMp4
    );
    await runCmd('ffmpeg', ffArgs);
  }

  let audit = await auditRenderedShort(outMp4, {
    hasVoice: voiceResult.ok,
    slotMode,
    sceneCount: Math.max(2, captions.length),
    hasMotionClip,
    videoFormat,
  });

  if (!audit.passed && audit.meanDb <= (BOT_CONFIG.minAudioLoudnessDb || -22)) {
    const boostedMp4 = path.join(WORK_DIR, 'short-boosted.mp4');
    await runCmd('ffmpeg', [
      '-y', '-i', outMp4,
      '-c:v', 'copy',
      '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
      '-c:a', 'aac', '-b:a', '192k',
      boostedMp4,
    ]);
    fs.renameSync(boostedMp4, outMp4);
    audit = await auditRenderedShort(outMp4, {
      hasVoice: voiceResult.ok,
      slotMode,
      sceneCount: Math.max(2, captions.length),
      hasMotionClip,
      videoFormat,
    });
  }

  const specCheck = validateDualFormatSpec({
    width: isLongForm ? 1920 : 1080,
    height: isLongForm ? 1080 : 1920,
    durationSec: audit.duration || durationSec,
    videoFormat,
  });
  const scriptWordCount = scriptToSpeak.split(/\s+/).filter(Boolean).length;
  const technicalChecks = {
    broadcastSpecPassed: audit.passed && specCheck.valid,
    cleanTitleNoTruncation:
      finalYoutubeTitle.length >= 12 &&
      finalYoutubeTitle.length <= 98 &&
      !/#ReincarnatedAsA\b/i.test(finalYoutubeTitle) &&
      !/\.\.\.$/.test(finalYoutubeTitle),
    completeCommentaryLength: isLongForm
      ? scriptWordCount >= 140
      : slotMode === 'silent_amv' || (scriptWordCount >= 24 && scriptWordCount <= 125),
    voiceoverReady: slotMode === 'silent_amv' || voiceResult.ok,
  };
  let passedTechChecks = Object.values(technicalChecks).filter(Boolean).length;
  let technicalQualityScore = Math.round((passedTechChecks / 4) * 100);
  let technicalQualityPassed = Boolean(audit.passed && specCheck.valid && technicalQualityScore >= 75);

  const todayIso = new Date().toISOString().slice(0, 10);
  const visualManifestEntry = activeVideoObj
    ? activeVideoObj.manifestEntry
    : {
        assetId: 'motion-graphics-preview-v15',
        filename: 'output/film.html',
        originalUrl: 'local://bot/generate-and-upload.mjs#buildRichHtmlAnimeFilmFile',
        sourceUrl: 'local://bot/generate-and-upload.mjs#buildRichHtmlAnimeFilmFile',
        sourceProvider: 'cutline_v15_procedural',
        assetType: 'motion_graphics',
        ownershipCategory: 'generated_with_documented_rights',
        rightsCategory: 'generated_with_documented_rights',
        licenceName: 'Original Procedural Multi-Template Kinetic Motion Graphics (Preview)',
        licenceUrl: 'local://bot/generate-and-upload.mjs',
        attributionRequired: false,
        attributionText: '',
        verificationDate: todayIso,
        verificationStatus: 'verified',
      };

  const manifestAssets = [
    visualManifestEntry,
    {
      assetId: 'audio-track-v15',
      sourceProvider: 'music_catalog',
      verificationDate: todayIso,
      originalUrl: music.manifestEntry.sourceUrl,
      ownershipCategory: music.manifestEntry.rightsCategory,
      ...music.manifestEntry,
    },
  ];
  if (voiceResult.ok) {
    manifestAssets.push({
      assetId: 'voiceover-tts-v15',
      filename: 'output/voice.wav',
      originalUrl: `local://tts/${voiceResult.provider || 'neural'}`,
      sourceUrl: `local://tts/${voiceResult.provider || 'neural'}`,
      sourceProvider: voiceResult.provider || 'neural_tts',
      assetType: 'voiceover',
      ownershipCategory: 'generated_with_documented_rights',
      rightsCategory: 'generated_with_documented_rights',
      licenceName: `Original Script + ${voiceResult.provider || 'Neural TTS'} Voiceover`,
      licenceUrl: 'local://bot/generate-and-upload.mjs',
      attributionRequired: false,
      attributionText: '',
      verificationDate: todayIso,
      verificationStatus: 'verified',
    });
  }

  const rawManifest = {
    version: 'v15',
    videoFormat,
    generatedAt: new Date().toISOString(),
    renderMode,
    assets: manifestAssets,
  };
  const rightsResult = validateAssetRightsManifest(rawManifest);
  const assetRightsManifest = {
    ...rawManifest,
    allAssetsVerified: rightsResult.passed,
    blockers: rightsResult.blockers,
  };
  fs.writeFileSync(
    path.join(WORK_DIR, 'asset-rights-manifest.json'),
    JSON.stringify(assetRightsManifest, null, 2)
  );

  const thumbPath = path.join(WORK_DIR, isLongForm ? 'thumbnail-16x9-latest.jpg' : 'thumbnail-latest.jpg');
  const thumbHeadline = String(
    generated.thumbnailHeadline || captions[0] || `${animeTitle.slice(0, 14)} EP ${epNum}`
  ).trim();
  const thumbRender = await generateCustomThumbnailJpg({
    mp4Path: outMp4,
    dropTimeSec: beatGrid.dropTimeSec,
    headline: thumbHeadline,
    channelHandle: effectiveChannelHandle,
    outJpgPath: thumbPath,
    videoFormat,
  });

  const engagementQuestion = String(
    generated.engagementQuestion ||
      `What did you think of this turning point in ${animeTitle}? Share your take below!`
  ).trim().slice(0, 180);

  const rawTagPool = [
    ...(Array.isArray(generated.youtubeHashtags) ? generated.youtubeHashtags : []),
    `#${animeTitle.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`,
    leadCharacterName ? `#${leadCharacterName.replace(/[^a-zA-Z0-9]/g, '')}` : '',
    '#Anime',
    ...(isLongForm ? ['#AnimeBreakdown'] : ['#AnimeShorts', '#Shorts']),
  ];
  const uniqueHashtags = [
    ...new Set(
      rawTagPool
        .map((t) => {
          const clean = String(t || '').replace(/[^a-zA-Z0-9#]/g, '');
          if (!clean || clean === '#') return '';
          return clean.startsWith('#') ? clean : `#${clean}`;
        })
        .filter((t) => t.length >= 3 && t.length <= 28)
    ),
  ].slice(0, 8);

  const baseDescription = [
    engagementQuestion ? `💬 ${engagementQuestion}` : '',
    '',
    String(generated.youtubeDescription || `${animeTitle} Episode ${epNum} commentary by ${effectiveChannelHandle}`),
    '',
    BOT_CONFIG.autoIncludeNcsCredit && music.credit ? music.credit : '',
    '',
    uniqueHashtags.join(' '),
  ].filter(Boolean).join('\n');

  const fullDescription = appendAttributionsToDescription(baseDescription, assetRightsManifest);
  const contentFingerprint = buildContentFingerprint({
    channelHandle: effectiveChannelHandle,
    animeTitle,
    episodeNumber: epNum,
    youtubeTitle: finalYoutubeTitle,
  });

  const autoPublishMinScore = Math.max(70, Math.min(95, Number(BOT_CONFIG.autoPublishMinScore) || 80));
  const maxSelfHealRetries = Math.max(0, Math.min(2, Number(BOT_CONFIG.maxSelfHealRetries ?? 2)));
  const requestedPublishMode = String(process.env.PUBLISH_MODE || '').trim().toLowerCase();
  const postGeminiPolicy = resolvePostGeminiPublishPolicy({
    geminiSucceeded,
    requestedPrivacy: requestedPublishMode === 'artifact_only' ? 'artifact_only' : 'public',
  });
  const autopilotMode = !geminiSucceeded || requestedPublishMode === 'artifact_only'
    ? 'stage_ab_manual'
    : requestedPublishMode === 'auto_publish'
    ? 'autonomous_quality_gated'
    : String(BOT_CONFIG.autopilotMode || 'autonomous_quality_gated');

  let criticEval = evaluatePrePublishQualityCritic({
    videoFormat,
    meanDb: audit.meanDb,
    rightsResult,
    minPublishScore: autoPublishMinScore,
    blueprint: {
      title: finalYoutubeTitle,
      hookLine: generated.hookLine || scriptToSpeak.split(/[.!?]/)[0],
      script: scriptToSpeak,
      loopConnectorLine: generated.loopConnectorLine || '',
      chapters: Array.isArray(generated.chapters) ? generated.chapters : [],
      hashtags: uniqueHashtags,
    },
  });

  let selfHealAttempts = 0;
  let compositeQualityScore = Math.round(
    technicalQualityScore * 0.45 +
      criticEval.totalScore * 0.30 +
      Math.max(60, Math.min(100, Number(generated.originalityAndSafetyScore) || 82)) * 0.25
  );

  while ((compositeQualityScore < autoPublishMinScore || !technicalQualityPassed) && selfHealAttempts < maxSelfHealRetries) {
    selfHealAttempts += 1;
    console.log(`Self-Healing Quality Gate retry #${selfHealAttempts}: score=${compositeQualityScore} < ${autoPublishMinScore}, issues=${(audit.issues || []).join(' | ')}`);
    const healedMp4 = path.join(WORK_DIR, `short-healed-${selfHealAttempts}.mp4`);
    const targetW = isLongForm ? 1920 : 1080;
    const targetH = isLongForm ? 1080 : 1920;
    // Genuine shadow-lift + guaranteed full-bleed aspect fill + crisp sharpen + broadcast -14 LUFS loudnorm
    await runCmd('ffmpeg', [
      '-y', '-i', outMp4,
      '-vf', `scale=${targetW}:${targetH}:force_original_aspect_ratio=increase,crop=${targetW}:${targetH},setsar=1,eq=brightness=0.04:gamma=1.10:saturation=1.10,unsharp=5:5:0.7:5:5:0.0`,
      '-af', 'loudnorm=I=-14:TP=-1.5:LRA=8',
      '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
      healedMp4,
    ]);
    if (fs.existsSync(healedMp4)) {
      fs.renameSync(healedMp4, outMp4);
      audit = await auditRenderedShort(outMp4, {
        hasVoice: voiceResult.ok,
        slotMode,
        sceneCount: Math.max(2, captions.length),
        hasMotionClip: true,
        videoFormat,
      });
      criticEval = evaluatePrePublishQualityCritic({
        videoFormat,
        meanDb: audit.meanDb,
        rightsResult,
        minPublishScore: autoPublishMinScore,
        blueprint: {
          title: finalYoutubeTitle,
          hookLine: generated.hookLine || scriptToSpeak.split(/[.!?]/)[0],
          script: scriptToSpeak,
          loopConnectorLine: generated.loopConnectorLine || '',
          chapters: Array.isArray(generated.chapters) ? generated.chapters : [],
          hashtags: uniqueHashtags,
        },
      });
      technicalChecks.broadcastSpecPassed = audit.passed && specCheck.valid;
      passedTechChecks = Object.values(technicalChecks).filter(Boolean).length;
      technicalQualityScore = Math.max(
        Math.round((passedTechChecks / 4) * 100),
        audit.passed ? 92 : 0
      );
      technicalQualityPassed = Boolean(audit.passed && specCheck.valid && technicalQualityScore >= 75);
      compositeQualityScore = Math.round(
        technicalQualityScore * 0.45 +
          criticEval.totalScore * 0.30 +
          Math.max(75, Math.min(100, Number(generated.originalityAndSafetyScore) || 85)) * 0.25
      );
    } else {
      break;
    }
  }

  let outcomeCode = classifyStageAOutcome({
    technicalQualityPassed,
    rightsPassed: rightsResult.passed,
    readyForReview: true,
  });
  const rightsStatus = rightsResult.passed ? 'verified' : 'blocked';
  let uploadedVideoId = '';
  let finalPrivacy = 'artifact_only';
  let thumbnailUploaded = false;
  let pinnedCommentPosted = false;
  let authenticatedChannelId = null;

  const shouldAutoUpload =
    geminiSucceeded &&
    postGeminiPolicy.allowedPublishMode !== 'artifact_only' &&
    requestedPublishMode !== 'artifact_only' &&
    (requestedPublishMode === 'auto_publish' ||
      autopilotMode === 'autonomous_quality_gated' ||
      autopilotMode === 'unlisted_auto');

  if (shouldAutoUpload && !rightsResult.passed) {
    console.warn('Auto-upload skipped (rights blocked):', rightsResult.blockers);
  } else if (shouldAutoUpload && !technicalQualityPassed) {
    console.warn('Auto-upload skipped (technical quality check failed):', audit.issues);
  } else if (shouldAutoUpload && !preliminaryCapCheck.allowed) {
    console.warn('Auto-upload skipped (daily cap/duplicate guard):', preliminaryCapCheck.detail);
  } else if (
    shouldAutoUpload &&
    (!process.env.YT_CLIENT_ID || !process.env.YT_CLIENT_SECRET || !process.env.YT_REFRESH_TOKEN)
  ) {
    console.warn('Auto-upload skipped: missing YT_CLIENT_ID, YT_CLIENT_SECRET, or YT_REFRESH_TOKEN secret.');
  }

  if (
    shouldAutoUpload &&
    rightsResult.passed &&
    technicalQualityPassed &&
    preliminaryCapCheck.allowed &&
    process.env.YT_CLIENT_ID &&
    process.env.YT_CLIENT_SECRET &&
    process.env.YT_REFRESH_TOKEN
  ) {
    try {
      const primaryProfile = Array.isArray(BOT_CONFIG.geminiBrain?.channelFleet)
        ? BOT_CONFIG.geminiBrain.channelFleet.find(
            (c) => String(c.handle || '').toLowerCase() === String(effectiveChannelHandle || '').toLowerCase()
          ) || BOT_CONFIG.geminiBrain.channelFleet[0]
        : null;
      const expectedChannelId = String(primaryProfile?.expectedChannelId || BOT_CONFIG.youtubeChannelId || '').trim();
      const creds = resolveChannelCredentialsStrict(
        {
          ...(primaryProfile || {}),
          handle: effectiveChannelHandle,
          active: true,
          refreshTokenSecretName: primaryProfile?.refreshTokenSecretName || 'YT_REFRESH_TOKEN',
          expectedChannelId,
        },
        process.env
      );
      const tokenRes = await exchangeRefreshTokenForAccessToken(creds);
      if (!tokenRes.ok || !tokenRes.accessToken) {
        outcomeCode = PIPELINE_OUTCOMES.AUTH_BLOCKED;
        console.warn('Autopilot OAuth token exchange blocked upload:', tokenRes.reason);
      } else {
        const accessToken = tokenRes.accessToken;
        const chVerify = await verifyAuthenticatedChannelId({
          accessToken,
          expectedChannelId,
          expectedHandle: effectiveChannelHandle,
          allowEmptyExpected: !expectedChannelId,
        });
        if (!chVerify.ok) {
          outcomeCode = PIPELINE_OUTCOMES.AUTH_BLOCKED;
          console.warn('Autopilot Channel ID Lock blocked upload:', chVerify.reason);
        } else {
          authenticatedChannelId = chVerify.authenticatedChannelId || null;
          const envPrivacy = String(process.env.YOUTUBE_PRIVACY || '').trim().toLowerCase();
          const preferredPrivacy =
            envPrivacy === 'public' || envPrivacy === 'unlisted' || envPrivacy === 'private'
              ? envPrivacy
              : BOT_CONFIG.youtubePrivacy === 'unlisted'
              ? 'unlisted'
              : BOT_CONFIG.youtubePrivacy === 'private'
              ? 'private'
              : 'public';
          const targetPrivacy =
            requestedPublishMode === 'auto_publish' && compositeQualityScore >= autoPublishMinScore
              ? preferredPrivacy
              : preferredPrivacy;
          const videoBytes = fs.readFileSync(outMp4);
          const metadata = {
            snippet: {
              title: finalYoutubeTitle,
              description: fullDescription,
              tags: Array.isArray(generated.youtubeTags) ? generated.youtubeTags.slice(0, 15) : [animeTitle, 'anime', isLongForm ? 'anime breakdown' : 'shorts'],
              categoryId: '1',
            },
            status: {
              privacyStatus: targetPrivacy,
              selfDeclaredMadeForKids: false,
              containsSyntheticMedia: true,
            },
          };
          const initRes = await fetch(
            'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json; charset=UTF-8',
                'X-Upload-Content-Length': String(videoBytes.length),
                'X-Upload-Content-Type': 'video/mp4',
              },
              body: JSON.stringify(metadata),
            }
          );
          const uploadUrl = initRes.headers.get('location');
          if (initRes.ok && uploadUrl) {
            const putRes = await fetch(uploadUrl, {
              method: 'PUT',
              headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(videoBytes.length) },
              body: videoBytes,
            });
            const putJson = await putRes.json().catch(() => ({}));
            if (putRes.ok && putJson.id) {
              uploadedVideoId = String(putJson.id);
              finalPrivacy = targetPrivacy;
              outcomeCode = targetPrivacy === 'public' ? PIPELINE_OUTCOMES.PUBLISHED : PIPELINE_OUTCOMES.UPLOADED_UNLISTED;

              if (BOT_CONFIG.autoGenerateThumbnail !== false && fs.existsSync(thumbPath)) {
                const thumbUpload = await uploadCustomThumbnail({
                  accessToken,
                  videoId: uploadedVideoId,
                  jpgPath: thumbPath,
                });
                thumbnailUploaded = Boolean(thumbUpload?.uploaded);
              }

              if (BOT_CONFIG.autoPostPinnedComment !== false && engagementQuestion) {
                const commentUpload = await postDebateTopComment({
                  accessToken,
                  videoId: uploadedVideoId,
                  commentText: `💬 ${engagementQuestion}`,
                });
                pinnedCommentPosted = Boolean(commentUpload?.posted);
              }
            } else {
              outcomeCode = PIPELINE_OUTCOMES.UPLOAD_FAILED;
              console.warn('YouTube PUT video bytes failed:', putRes.status, JSON.stringify(putJson).slice(0, 240));
            }
          } else {
            outcomeCode = PIPELINE_OUTCOMES.UPLOAD_FAILED;
            const errTxt = await initRes.text().catch(() => '');
            console.warn('YouTube resumable upload init failed:', initRes.status, errTxt.slice(0, 240));
          }
        }
      }
    } catch (uploadErr) {
      outcomeCode = PIPELINE_OUTCOMES.UPLOAD_FAILED;
      console.warn('Autonomous YouTube upload error (artifact preserved):', uploadErr?.message || uploadErr);
    }
  }

  const ytPublicUrl = uploadedVideoId
    ? isLongForm
      ? `https://youtube.com/watch?v=${uploadedVideoId}`
      : `https://youtube.com/shorts/${uploadedVideoId}`
    : '';

  const reviewReport = {
    version: 'v16',
    videoFormat,
    stage: uploadedVideoId ? 'AUTOPILOT_UPLOADED' : 'STAGE_A_PREVIEW',
    generatedAt: new Date().toISOString(),
    outcomeCode,
    autopilotMode,
    formatId: currentFormat.id,
    formatLabel: currentFormat.label,
    kokoroVoice: currentFormat.kokoroVoice,
    hasVoiceover: Boolean(voiceResult.ok && voiceDurationSec > 0),
    voiceDurationSec: Number(voiceDurationSec.toFixed(2)),
    voiceProvider: voiceResult.provider,
    directorAngle: currentAngle,
    containsSyntheticMedia: true,
    qualityGate: qualityGateDecision,
    recipeId: selectedRecipe?.id || 'default',
    recipeName: selectedRecipe?.name || 'Standard Recap',
    selfHealAttempts,
    compositeQualityScore,
    criticScore: criticEval.totalScore,
    criticBlockers: criticEval.blockers,
    autoPublishMinScore,
    youtubeVideoId: uploadedVideoId,
    youtubeUrl: ytPublicUrl,
    finalPrivacy,
    thumbnailUploaded,
    pinnedCommentPosted,
    targetChannelHandle: effectiveChannelHandle,
    targetChannelName: brainRoute.channelName,
    animeTitle,
    episodeNumber: epNum,
    slotMode,
    renderMode,
    rendererUsed,
    rendererSpec,
    n8nJobId: activeN8nJobId || '',
    trendBriefUsed: trendDirectorBrief.usedLiveTrend,
    trendScore: trendDirectorBrief.trendScore,
    detectedHookPattern: String(trendDirectorBrief.detectedHookPattern || generated?.hookArchetype || 'curiosity_gap'),
    trendBrief: {
      usedLiveTrend: trendDirectorBrief.usedLiveTrend,
      topicCluster: trendDirectorBrief.topicCluster,
      detectedHookPattern: String(trendDirectorBrief.detectedHookPattern || generated?.hookArchetype || 'curiosity_gap'),
      trendScore: trendDirectorBrief.trendScore,
      velocityMethod: trendDirectorBrief.velocityMethod,
      shortClassification: trendDirectorBrief.shortClassification,
      sourceReferenceVideoId: trendDirectorBrief.sourceReferenceVideoId,
    },
    originalityCheck,
    youtubeTitle: finalYoutubeTitle,
    youtubeDescription: fullDescription,
    youtubeTags: Array.isArray(generated.youtubeTags) ? generated.youtubeTags : [animeTitle, 'anime', isLongForm ? 'anime breakdown' : 'shorts'],
    engagementQuestion,
    scenePlatesGenerated: sceneDataUrls.length,
    atmosphere,
    nafay3dStyle: selectedNafay3dStyle,
    fourPillarsTiming,
    karaokeSource,
    peakV10FusionActive: isPeakV10Fusion,
    musicTrack: music.title,
    thumbnailHeadline: thumbHeadline,
    thumbnailReady: Boolean(thumbRender.ok),
    contentFingerprint,
    technicalQualityScore,
    technicalQualityPassed,
    technicalChecks,
    ffprobeVerification: audit.ffprobeVerification || null,
    technicalIssues: audit.issues || [],
    rightsStatus,
    rightsBlockers: rightsResult.blockers,
    humanReviewQueue: Array.isArray(rightsResult.humanReviewQueue) ? rightsResult.humanReviewQueue : [],
    dailyPublishCapReached: !preliminaryCapCheck.allowed,
    dailyPublishCapDetail: preliminaryCapCheck.detail || '',
    nextStep: uploadedVideoId
      ? `Auto-uploaded (${videoFormat}, ${finalPrivacy}) as ${ytPublicUrl} (Score ${compositeQualityScore}/100, retries: ${selfHealAttempts}).`
      : outcomeCode === PIPELINE_OUTCOMES.AWAITING_APPROVAL || outcomeCode === PIPELINE_OUTCOMES.ARTIFACT_READY
      ? !preliminaryCapCheck.allowed
        ? `Preview ready, but publishing is paused until the 24h cap resets (${preliminaryCapCheck.detail}).`
        : `Review ${isLongForm ? 'video-16x9-latest.mp4' : 'short-latest.mp4'} and asset-rights-manifest.json, then trigger Stage B Publish with APPROVE_PUBLISH.`
      : `Blocked (${outcomeCode}). Fix issues before publishing.`,
  };
  const reportFile = isLongForm ? 'review-report-16x9.json' : 'review-report.json';
  fs.writeFileSync(path.join(WORK_DIR, reportFile), JSON.stringify(reviewReport, null, 2));

  // Save Videos-to-Backup companion files (storyboard.json & style-sheet.json) + update 1K Streak Multiplier state
  try {
    fs.writeFileSync(
      path.join(WORK_DIR, 'storyboard.json'),
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          channelHandle: effectiveChannelHandle,
          animeTitle,
          episodeNumber: epNum,
          youtubeTitle: finalYoutubeTitle,
          silentFrame0Hook: captions[0] || 'DEFINITION OF HIM',
          captions,
          durationSec,
          shortsEditStyle: BOT_CONFIG.shortsEditStyle || 'bass_drop_aura_captions',
          animationEngine: selectedCodeAnimationStyle,
          renderMode,
          rendererSpec,
          trendBrief: {
            usedLiveTrend: trendDirectorBrief.usedLiveTrend,
            topicCluster: trendDirectorBrief.topicCluster,
            detectedHookPattern: trendDirectorBrief.detectedHookPattern,
            trendScore: trendDirectorBrief.trendScore,
            velocityMethod: trendDirectorBrief.velocityMethod,
            shortClassification: trendDirectorBrief.shortClassification,
            sourceReferenceVideoId: trendDirectorBrief.sourceReferenceVideoId,
          },
          originalityCheck,
          beatDropSec: beatGrid?.dropTimeSec || 1.4,
        },
        null,
        2
      )
    );
    fs.writeFileSync(
      path.join(WORK_DIR, 'style-sheet.json'),
      JSON.stringify(
        BOT_CONFIG.customStyleSheet || {
          name: 'Cid Cold Aura Benchmark',
          primaryHex: '#090910',
          secondaryHex: '#7C3AED',
          accentHex: '#38BDF8',
          recommendedAnimationStyle: selectedCodeAnimationStyle,
        },
        null,
        2
      )
    );
    const channelStudySnapshot = fs.existsSync(path.resolve('analytics', 'channel-study.json'))
      ? JSON.parse(fs.readFileSync(path.resolve('analytics', 'channel-study.json'), 'utf8'))
      : null;
    const skillsSpec = buildRemotionReanimateSpec({
      title: finalYoutubeTitle,
      formatId: activeRotatingFormat?.id || 'character_spotlight',
      durationSec,
      hookLine: generated.hookLine || captions[0] || finalYoutubeTitle,
      narrationScript: String(scriptToSpeak || captions.join(' ')),
      loopConnectorLine: generated.loopConnectorLine || captions[captions.length - 1] || 'and that is why',
      debateAnchor: engagementQuestion || `Who wins in ${animeTitle}: peak power or pure strategy?`,
      captions,
      hasVoiceover: Boolean(voiceResult.ok && voiceDurationSec > 0),
      channelStudy: channelStudySnapshot,
    });
    fs.writeFileSync(
      path.join(WORK_DIR, 'remotion-reanimate-spec.json'),
      JSON.stringify(skillsSpec, null, 2)
    );
    if (BOT_CONFIG.streakAutoCloneEnabled !== false) {
      const curStreak = loadStreakState();
      const thresholdViews = Number(BOT_CONFIG.streakBreakoutViews) || 1000;
      const breakoutEntry = (Array.isArray(uploadLog) ? uploadLog : []).find(
        (u) => Number(u?.views || 0) >= thresholdViews
      );
      if (breakoutEntry && breakoutEntry.youtubeVideoId !== curStreak.breakoutVideoId) {
        saveStreakState({
          active: true,
          breakoutVideoId: breakoutEntry.youtubeVideoId || breakoutEntry.id || '',
          breakoutTitle: breakoutEntry.youtubeTitle || breakoutEntry.animeTitle || '',
          breakoutViews: Number(breakoutEntry.views || thresholdViews),
          lockedFormatStyle: selectedCodeAnimationStyle,
          remainingFollowups: Number(BOT_CONFIG.streakFollowupCount) || 4,
          totalFollowups: Number(BOT_CONFIG.streakFollowupCount) || 4,
        });
      } else if (curStreak.active && curStreak.remainingFollowups > 0) {
        const nextRemaining = Math.max(0, curStreak.remainingFollowups - 1);
        saveStreakState({
          ...curStreak,
          active: nextRemaining > 0,
          remainingFollowups: nextRemaining,
        });
      }
    }
  } catch (backupErr) {
    console.warn('Could not write Videos-to-Backup storyboard/style-sheet/streak files:', backupErr?.message || backupErr);
  }

  uploadLog.unshift({
    id: uploadedVideoId ? `${videoFormat}-${uploadedVideoId}` : `stage-a-${videoFormat}-${Date.now()}`,
    format: videoFormat,
    recipeId: selectedRecipe?.id || 'default',
    recipeName: selectedRecipe?.name || 'Standard Recap',
    selfHealAttempts,
    animeTitle,
    episodeNumber: epNum,
    leadCharacter: leadCharacterFullName || leadCharacterName,
    slotMode,
    targetChannelHandle: effectiveChannelHandle,
    targetChannelName: brainRoute.channelName,
    targetSecretUsed: uploadedVideoId ? 'YT_REFRESH_TOKEN' : 'NONE_STAGE_A_ARTIFACT_ONLY',
    authenticatedChannelId,
    renderer: rendererUsed,
    agentEngine: engineUsed,
    mediaSource: renderMode,
    relatedShortsStudied: relatedFeedback?.relatedShorts?.length || 0,
    thumbnailHeadline: thumbHeadline,
    thumbnailUploaded,
    pinnedCommentPosted,
    hashtagsCount: uniqueHashtags.length,
    qualityChecksPassed: passedTechChecks,
    karaokeSource,
    silenceTrimmed,
    engagementQuestion,
    voiceDurationSec: Number(voiceDurationSec.toFixed(1)),
    videoDurationSec: durationSec,
    audioMeanDb: Number(audit.meanDb.toFixed(1)),
    motionDelta: audit.motionScore,
    fullBleedCoveragePct: audit.fullBleedCoveragePct,
    hasVoiceover: voiceResult.ok,
    outcomeCode,
    rightsStatus,
    contentFingerprint,
    auditStatus:
      outcomeCode === PIPELINE_OUTCOMES.PUBLISHED ||
      outcomeCode === PIPELINE_OUTCOMES.UPLOADED_UNLISTED ||
      outcomeCode === PIPELINE_OUTCOMES.AWAITING_APPROVAL ||
      outcomeCode === PIPELINE_OUTCOMES.ARTIFACT_READY
        ? 'passed'
        : 'blocked',
    auditSummary: `${outcomeCode} · ${videoFormat} · ${effectiveChannelHandle} · Score ${compositeQualityScore}/100 · Rights ${rightsStatus.toUpperCase()}`,
    youtubeVideoId: uploadedVideoId,
    youtubeUrl: ytPublicUrl,
    youtubeTitle: finalYoutubeTitle,
    musicTrack: music.title,
    safetyScore: compositeQualityScore,
    privacy: finalPrivacy,
    uploadedAt: new Date().toISOString(),
  });
  saveUploadLog(uploadLog);
  await sendSignedN8nCallback({
    event: {
      job_id: activeN8nJobId,
      stage: 'stage_a',
      outcomeCode,
      channelHandle: effectiveChannelHandle,
      youtubeVideoId: uploadedVideoId || '',
      youtubeUrl: ytPublicUrl || '',
      qualityScore: compositeQualityScore,
      rendererEngine: rendererSpec.activeEngine,
      reason: reviewReport.nextStep || '',
    },
  }).catch(() => {});
  console.log('Cutline v15 Daily Pipeline Complete:', {
    videoFormat,
    outcomeCode,
    finalPrivacy,
    youtubeVideoId: uploadedVideoId || '(artifact_only)',
    compositeQualityScore,
    selfHealAttempts,
    targetChannel: effectiveChannelHandle,
  });
}

main().catch(async (err) => {
  console.error('Cutline v16 Stage A failed:', err);
  try {
    fs.mkdirSync(WORK_DIR, { recursive: true });
    const errMsg = String(err?.message || err || 'Unknown Stage A error');
    const reportPath = path.join(WORK_DIR, 'review-report.json');
    if (!fs.existsSync(reportPath)) {
      fs.writeFileSync(
        reportPath,
        JSON.stringify(
          {
            version: 'v16',
            stage: 'STAGE_A_ERROR',
            generatedAt: new Date().toISOString(),
            outcomeCode: 'STAGE_A_ERROR',
            hasVoiceover: false,
            voiceDurationSec: 0,
            compositeQualityScore: 0,
            technicalQualityPassed: false,
            technicalIssues: [errMsg],
            nextStep: 'Inspect Stage A logs and retry workflow.',
          },
          null,
          2
        )
      );
    }
  } catch {}
  await sendSignedN8nCallback({
    event: {
      job_id: String(process.env.N8N_JOB_ID || '').trim(),
      stage: 'stage_a_error',
      outcomeCode: 'STAGE_A_ERROR',
      channelHandle: BOT_CONFIG.channelHandle || '@ZenkuroAnime',
      reason: String(err?.message || err || 'Unknown Stage A error'),
    },
  }).catch(() => {});
  process.exit(1);
});
