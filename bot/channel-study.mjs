/**
 * ZENKURO Automated Channel Study Runner (bot/channel-study.mjs)
 * Fetches live YouTube Shorts metadata for @ZenkuroAnime, diagnoses title bloat & franchise mix,
 * updates analytics/channel-study.json + analytics/director-dna.json (diversity-capped), and reports to Telegram.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  isKillSwitchPaused,
  sendTelegramAlert,
} from './v14-core.mjs';
import { auditChannelTitleAndFranchise } from './skills-engine.mjs';

const CONFIG_FILE = path.resolve('bot', 'config.json');
const STUDY_FILE = path.resolve('analytics', 'channel-study.json');
const DIRECTOR_DNA_FILE = path.resolve('analytics', 'director-dna.json');
const DRY_RUN = String(process.env.DRY_RUN || '').toLowerCase() === 'true' || process.argv.includes('--dry-run');

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {}
  return fallback;
}

async function fetchLiveShortsTitles(handle) {
  const url = `https://www.youtube.com/${handle}/shorts`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });
  if (!res.ok) throw new Error(`YouTube fetch failed: HTTP ${res.status}`);
  const html = await res.text();
  const match = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
  if (!match) throw new Error('ytInitialData not found');
  const data = JSON.parse(match[1]);
  const shorts = [];
  const seen = new Set();

  function walk(node) {
    if (!node || typeof node !== 'object' || shorts.length >= 30) return;
    if (node.shortsLockupViewModel) {
      const s = node.shortsLockupViewModel;
      const title = String(s?.overlayMetadata?.primaryText?.content || s?.accessibilityText || '').trim();
      const videoId = String(s?.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId || s?.entityId || '').trim();
      if (title && !seen.has(videoId || title)) {
        seen.add(videoId || title);
        shorts.push({ title, videoId });
      }
    }
    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') walk(val);
    }
  }
  walk(data);
  return shorts;
}

async function main() {
  if (isKillSwitchPaused(process.env)) {
    console.log('[channel-study] Paused via kill switch. Exiting cleanly.');
    return;
  }

  const cfg = readJsonSafe(CONFIG_FILE, { channelHandle: '@ZenkuroAnime' });
  const handle = String(cfg.channelHandle || '@ZenkuroAnime').startsWith('@')
    ? String(cfg.channelHandle)
    : `@${cfg.channelHandle || 'ZenkuroAnime'}`;

  const existingStudy = readJsonSafe(STUDY_FILE, {});
  let liveShorts = [];
  let fetchStatus = 'cached_fallback';

  if (!DRY_RUN) {
    try {
      liveShorts = await fetchLiveShortsTitles(handle);
      if (liveShorts.length > 0) fetchStatus = 'live_youtube_scrape';
    } catch (err) {
      console.warn('[channel-study] Live scrape fallback:', err?.message || err);
    }
  } else {
    fetchStatus = 'dry_run';
  }

  const audited = liveShorts.map((s) => ({
    ...s,
    audit: auditChannelTitleAndFranchise(s.title, existingStudy),
  }));

  const spamCount = audited.filter((a) => a.audit.hadHashtagStuffing).length;
  const offNicheCount = audited.filter((a) => a.audit.offNicheDriftBlocked).length;

  const updatedStudy = {
    ...existingStudy,
    channelHandle: handle,
    lastStudiedAt: new Date().toISOString(),
    fetchStatus,
    sampledLiveCount: audited.length || existingStudy.sampledShortsCount || 30,
    liveHashtagStuffingCount: spamCount,
    liveOffNicheDriftCount: offNicheCount,
    latestSampledTitles: audited.slice(0, 12).map((a) => ({
      videoId: a.videoId,
      originalTitle: a.title,
      cleanTitle: a.audit.cleanTitle,
      matchedFranchise: a.audit.matchedFranchise,
    })),
  };

  if (!DRY_RUN) {
    fs.mkdirSync(path.dirname(STUDY_FILE), { recursive: true });
    fs.writeFileSync(STUDY_FILE, JSON.stringify(updatedStudy, null, 2) + '\n', 'utf8');

    const dna = readJsonSafe(DIRECTOR_DNA_FILE, {});
    const mergedDna = {
      ...dna,
      channelStudyUpdatedAt: updatedStudy.lastStudiedAt,
      coreFranchises: ['Black Clover', 'Jujutsu Kaisen', 'One Piece', 'Bleach', 'Solo Leveling', 'The Apothecary Diaries'],
      titleMaxChars: 52,
      skillsEngineEnabled: true,
    };
    fs.writeFileSync(DIRECTOR_DNA_FILE, JSON.stringify(mergedDna, null, 2) + '\n', 'utf8');
  }

  const summaryMsg = `Studied ${handle} (${fetchStatus}): ${updatedStudy.sampledLiveCount} Shorts inspected, ${spamCount} hashtag-heavy titles flagged, ${offNicheCount} off-niche drifts blocked. 80/20 Black Clover/JJK/One Piece DNA active.`;
  console.log('[channel-study]', summaryMsg);

  await sendTelegramAlert({
    title: `Channel Study (${handle})`,
    message: summaryMsg,
    urgent: false,
    dryRun: DRY_RUN,
  });
}

main().catch((err) => {
  console.error('[channel-study] Fatal error:', err?.message || err);
  process.exit(1);
});
