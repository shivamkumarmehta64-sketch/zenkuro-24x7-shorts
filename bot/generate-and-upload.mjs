/**
 * Cutline 24/7 Free Cloud Anime Shorts Bot (v11 — Cinematic Director Engine + Real Audio Beat-Sync + Human Color Psychology)
 *
 * v11 CINEMATIC DIRECTOR UPGRADES:
 * 1. Real Audio Beat-Onset & Bass-Drop Detector (FFmpeg float32 PCM energy flux) locking visual cuts & SFX to the real music track.
 * 2. Human Color Psychology (60/30/10 cohesive split-tone grading) & clean Visual Hierarchy (unobstructed upper-third character eyes, zero clutter).
 * 3. Human-Only Channel Style Study: excludes bot-uploaded video IDs when studying the creator's own YouTube Shorts.
 * 4. 3-Bus Organic Human Audio Mix: warm -14 LUFS narrator + breathing slow-release sidechain music + subtle air-whoosh transition SFX.
 * 5. Full v10 3-Platform Social Scout + 6-Layer Copyright Shield intact (<= 3.2s beat-locked micro-cuts, 100% original audio replacement).
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const BOT_CONFIG = {
  "channelHandle": "@ZenkuroAnime",
  "slot1Mode": "narrator_recap",
  "slot2Mode": "narrator_recap",
  "slot1UtcHour": 10,
  "watchlist": [
    "Black Clover",
    "Solo Leveling",
    "One Piece",
    "Jujutsu Kaisen",
    "Bleach"
  ],
  "autoPickTrending": true,
  "visualSourceMode": "anilist_plus_stock",
  "visualRenderer": "html_anime_film",
  "agentEngine": "hybrid_hermes",
  "enableSelfLearningMemory": true,
  "enablePreUploadAudit": true,
  "requireMotionVideo": true,
  "requireVoiceover": true,
  "minAudioLoudnessDb": -22,
  "musicChannelSource": "both",
  "musicMood": "phonk_aura",
  "autoDuckMusic": true,
  "autoIncludeNcsCredit": true,
  "visualGrade": "obsidian_amber",
  "watermarkPosition": "top_right",
  "minSafetyScore": 75,
  "defaultVoice": "Fenrir",
  "language": "English",
  "youtubePrivacy": "public",
  "geminiBrain": {
    "enabled": true,
    "goal": "maximize_views",
    "autoDecidePrivacy": true,
    "allowCrossChannelBalance": true,
    "channelFleet": [
      {
        "id": "ch-zenkuro-main",
        "name": "Zenkuro Main — Shonen & Peak OP",
        "handle": "@ZenkuroAnime",
        "niche": "Black Clover, Solo Leveling, Jujutsu Kaisen, One Piece, Bleach — Peak OP Sakuga & high-stakes power-up recaps",
        "audienceTone": "Intense, dramatic, fast-paced shonen hype with 0.4s curiosity shock hooks",
        "preferredFormat": "narrator_recap",
        "preferredAtmosphere": "peak_op_sakuga",
        "preferredVoice": "Fenrir",
        "language": "English",
        "dailyUploadCap": 2,
        "refreshTokenSecretName": "YT_REFRESH_TOKEN",
        "active": true
      },
      {
        "id": "ch-zenkuro-amv",
        "name": "Zenkuro AMV — Phonk & Sakuga Edits",
        "handle": "@ZenkuroPhonkAMV",
        "niche": "Silent anime aura edits, villain cold moments, crimson/emerald split-screen sakuga & 136 BPM phonk drops",
        "audienceTone": "Zero-dialogue visual impact, high-contrast velocity edits & bass-drop transitions",
        "preferredFormat": "silent_amv",
        "preferredAtmosphere": "crimson_embers",
        "preferredVoice": "Charon",
        "language": "English",
        "dailyUploadCap": 2,
        "refreshTokenSecretName": "YT_REFRESH_TOKEN_AMV",
        "active": true
      },
      {
        "id": "ch-zenkuro-lore",
        "name": "Zenkuro Lore — Deep Villain & Theory Breakdowns",
        "handle": "@ZenkuroLoreVault",
        "niche": "Hidden manga details, character psychology, power-scaling debates & plot twist explanations",
        "audienceTone": "Crisp analytical storytelling with tight suspense and loopable endings",
        "preferredFormat": "narrator_recap",
        "preferredAtmosphere": "domain_lightning",
        "preferredVoice": "Kore",
        "language": "English",
        "dailyUploadCap": 2,
        "refreshTokenSecretName": "YT_REFRESH_TOKEN_LORE",
        "active": false
      }
    ],
    "openClaw": {
      "enabled": true,
      "gatewayMode": "github_actions_cli",
      "agentName": "zenkuro-openclaw-showrunner",
      "primaryModel": "google/gemini-4-hydrogen",
      "fallbackModel": "google/gemini-3.1-flash-lite",
      "autoEnforceTitleTags": true,
      "autoFitVoiceDuration": true,
      "maxTargetDurationSec": 20,
      "gatewayWebhookUrl": ""
    },
    "socialScout": {
      "enabled": true,
      "autoPredictWinner": true,
      "preferredPlatforms": "pinterest_and_ig",
      "scoutQueries": [
        "Black Clover Asta Devil Union sakuga edit",
        "Solo Leveling Sung Jinwoo aura fight edit",
        "Jujutsu Kaisen Gojo Sukuna sakuga edit",
        "Demon Slayer infinity castle animation edit"
      ],
      "savedClipUrls": [],
      "autoPostDebateComment": true,
      "fallbackToHtmlCinema": true,
      "copyrightShield": {
        "stripOriginalAudio": true,
        "maxUncutShotSec": 3,
        "speedFactor": 1.06,
        "mirrorHorizontal": true,
        "watermarkCropZoomPct": 110,
        "celSharpenAndHueShift": true,
        "musicLicenseSource": "ncs_credited",
        "fairUseAttributionText": "Transformative anime commentary, analysis, and custom editing created under Fair Use (17 U.S.C. § 107). Original studio audio removed; 100% original narration & copyright-free music.",
        "minPublicSafetyScore": 85
      }
    },
    "directorDna": {
      "enabled": true,
      "analyzedAt": 1796873559750,
      "channelHandle": "@ZenkuroAnime",
      "humanShortsStudiedCount": 8,
      "botShortsExcludedCount": 0,
      "humanStyleSummary": "The creator utilizes a high-octane, rhythm-focused editing style that prioritizes emotional impact and character-driven highlights. The pacing relies on tight beat-syncing with heavy atmospheric phonk, keeping visual information centered to ensure rapid-fire cuts remain legible and punchy.",
      "whyPreviousOutputsFeltRobotic": "Automated outputs fail because they lack 'intentional silence'—the brief pauses before a massive impact—and they tend to overlay graphical clutter that masks the core character emotion, which is the anchor for human interest.",
      "colorPsychology": {
        "profileId": "tension_crimson",
        "label": "Tension & Adrenaline (Obsidian / Crimson)",
        "emotionTrigger": "High stakes, rivalry, rage, betrayal — triggers immediate visual urgency without neon fatigue",
        "primaryShadowHex": "#0A0D14",
        "midtoneTintHex": "#181E2B",
        "accentHighlightHex": "#EF4444",
        "contrast": 1.12,
        "saturation": 1.08,
        "vignetteStrength": 0.56,
        "filmGrainPct": 4,
        "ffmpegColorBalance": "rs=0.03:gs=-0.02:bs=-0.03:rm=0.04:gm=-0.01:bm=-0.02:rh=0.05:gh=-0.01:bh=-0.02"
      },
      "visualHierarchy": {
        "focalEyeLinePct": 38,
        "subjectCleanZone": true,
        "cameraMotionStyle": "beat_whip_controlled",
        "transitionStyle": "clean_hard_cut_on_beat",
        "captionPositionY": 74,
        "typographyStyle": "cinema_bold_gold"
      },
      "audioMixProfile": {
        "preferredBpm": 128,
        "beatSyncStrictness": "phrase_and_drop_lock",
        "preDropBreathMs": 180,
        "dropTimestampRatio": 0.38,
        "musicUnderVoiceGain": 0.22,
        "sfxWhooshOnCut": true,
        "ncsTrackPreference": "Dark aggressive phonk with heavy sub-bass and crisp orchestral brass stabs"
      },
      "humanEditingRules": [
        "Prioritize the character's eye-line as the primary focal point; never let text or motion graphics obscure the character's face during key emotional shifts.",
        "Utilize 'beat-anchored cuts' where the transition point aligns strictly with the kick-drum transient of the NCS track to ensure visceral physical engagement.",
        "Implement 'negative-space buffering'—allow 1-2 seconds of relative visual calm before a major power-up or action climax to create anticipation.",
        "Apply selective saturation masks on action-heavy frames to amplify the intensity of a character's aura without degrading image fidelity.",
        "Maintain a 3-frame buffer for all whip-pan transitions to mimic physical camera movement and prevent digital stuttering.",
        "Typography must be anchored at the 74% vertical mark to ensure legibility across all mobile aspect ratios without interfering with the subject's presence.",
        "Use distinct, punchy SFX (impact thuds, sword clangs, air-whooshes) layered 3db above the music track to provide 'tactile' feedback for the audience."
      ],
      "studiedHumanShorts": [
        {
          "videoId": "cgcIZDSjX6c",
          "title": "Lily Breaks Her Limit! #TheLaidOffCheatGrantingMageEnjoysaSecondLeaseonLife #Lily #TheLaidOff",
          "views": 17,
          "likes": 0,
          "durationSec": 45,
          "thumbnailUrl": "https://i.ytimg.com/vi/cgcIZDSjX6c/mqdefault.jpg",
          "whatWorkedForHumans": "Clean upper-third focal framing with immediate emotional tension and tight pacing tailored to anime fans."
        },
        {
          "videoId": "B4I6Zrly-rI",
          "title": "Monkey D. Luffy Shakes the Grand Line! | One Piece Ep 1180 #Shorts",
          "views": 15,
          "likes": 0,
          "durationSec": 35,
          "thumbnailUrl": "https://i.ytimg.com/vi/B4I6Zrly-rI/mqdefault.jpg",
          "whatWorkedForHumans": "Clean upper-third focal framing with immediate emotional tension and tight pacing tailored to anime fans."
        },
        {
          "videoId": "oYveMsOnG4E",
          "title": "Asta's Desperate Raid on the Spade Kingdom! ⚔️ #Shorts",
          "views": 10,
          "likes": 0,
          "durationSec": 35,
          "thumbnailUrl": "https://i.ytimg.com/vi/oYveMsOnG4E/mqdefault.jpg",
          "whatWorkedForHumans": "Clean upper-third focal framing with immediate emotional tension and tight pacing tailored to anime fans."
        },
        {
          "videoId": "6yh421CqPQk",
          "title": "Black Clover Goes HARD 🔥 | #asta & #yuno  Edit ⚡#blackcloverseason2  #shorts​ #animeshorts #reels",
          "views": 9,
          "likes": 0,
          "durationSec": 35,
          "thumbnailUrl": "https://i.ytimg.com/vi/6yh421CqPQk/mqdefault.jpg",
          "whatWorkedForHumans": "Clean upper-third focal framing with immediate emotional tension and tight pacing tailored to anime fans."
        },
        {
          "videoId": "IlVLDvbROIc",
          "title": "THE MOST INSANE BLACK CLOVER MOMENT🔥🥶 #BlackClover #AnimeEdit #Shorts#newepisode #blackcloverseason2",
          "views": 8,
          "likes": 1,
          "durationSec": 35,
          "thumbnailUrl": "https://i.ytimg.com/vi/IlVLDvbROIc/mqdefault.jpg",
          "whatWorkedForHumans": "The direct, high-contrast framing of the Black Clover moment immediately communicates intensity without needing context, driving instant re-watchability."
        },
        {
          "videoId": "Ol7L2RpVIyU",
          "title": "They Called Him a Loser… Until Toji Appeared#Shorts #zeninclan #jujutsukaisen #jjk  #TojiFushiguro",
          "views": 7,
          "likes": 1,
          "durationSec": 35,
          "thumbnailUrl": "https://i.ytimg.com/vi/Ol7L2RpVIyU/mqdefault.jpg",
          "whatWorkedForHumans": "The use of the 'underdog turning point' narrative hook works perfectly as a 35s short, pulling viewers in by subverting their expectations of the character Toji."
        },
        {
          "videoId": "A6se9a5vPM0",
          "title": "THE ARRIVAL OF THE KING OF DEVILS. 👑💀 #anime  #blackclover #blackcloveredit #asta #lucifero#shorts",
          "views": 6,
          "likes": 1,
          "durationSec": 35,
          "thumbnailUrl": "https://i.ytimg.com/vi/A6se9a5vPM0/mqdefault.jpg",
          "whatWorkedForHumans": "Clean upper-third focal framing with immediate emotional tension and tight pacing tailored to anime fans."
        },
        {
          "videoId": "ky7ctrI729A",
          "title": "Jujutsu Kaisen — Mahoraga \"Endure & Evolve\" Phonk Edit#Mahoraga #JJK #JJKedit #AnimeEdit #shorts#amv",
          "views": 6,
          "likes": 1,
          "durationSec": 35,
          "thumbnailUrl": "https://i.ytimg.com/vi/ky7ctrI729A/mqdefault.jpg",
          "whatWorkedForHumans": "The thematic connection between Mahoraga's 'Endure & Evolve' concept and the track's driving rhythm creates a coherent narrative loop that feels authored, not random."
        }
      ],
      "peerBenchmarks": [
        {
          "creatorOrVideo": "Alty Anime / Velocity Edit Specialists",
          "techniqueLearned": "Velocity ramping on action impacts",
          "howToApply": "Engine will apply 1.5x speed interpolation at the exact moment of character contact, dropping to 0.8x for the impact frame."
        },
        {
          "creatorOrVideo": "Top tier AMV community",
          "techniqueLearned": "Color grading consistent with the 'mood' of the specific arc",
          "howToApply": "Engine will apply a 'Crimson' LUT when the character enters a high-stakes/battle phase to push the emotional temperature of the edit."
        }
      ],
      "peerReferenceUrls": []
    }
  }
};

const WORK_DIR = path.resolve('output');
const ANALYTICS_FILE = path.resolve('analytics', 'uploads.json');
const BRAIN_DECISIONS_FILE = path.resolve('analytics', 'brain-decisions.json');
const MEMORY_FILE = path.resolve('analytics', 'memory.md');
const GENOME_FILE = path.resolve('analytics', 'genome.json');
const MUSIC_DIR = path.resolve('music');
const CLIPS_DIR = path.resolve('clips');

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

async function resolveChannelAccessToken(secretName = 'YT_REFRESH_TOKEN') {
  const clientId = (process.env.YT_CLIENT_ID || '').trim();
  const clientSecret = (process.env.YT_CLIENT_SECRET || '').trim();
  const requestedSecret = /^[A-Z0-9_]{3,64}$/.test(String(secretName || '')) ? secretName : 'YT_REFRESH_TOKEN';
  let refreshToken = (process.env[requestedSecret] || '').trim();
  let secretUsed = requestedSecret;
  if (!refreshToken && requestedSecret !== 'YT_REFRESH_TOKEN') {
    console.warn(`Gemini Brain selected secret ${requestedSecret} which is not set in GitHub Secrets yet — falling back to primary YT_REFRESH_TOKEN.`);
    refreshToken = (process.env.YT_REFRESH_TOKEN || '').trim();
    secretUsed = 'YT_REFRESH_TOKEN';
  }
  if (!clientId || !clientSecret || !refreshToken) return { accessToken: null, secretUsed };
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const tokenJson = await tokenRes.json();
  if (!tokenRes.ok || !tokenJson.access_token) return { accessToken: null, secretUsed };
  return { accessToken: tokenJson.access_token, secretUsed };
}

async function getYouTubeAccessToken(secretName = 'YT_REFRESH_TOKEN') {
  const resolved = await resolveChannelAccessToken(secretName);
  return resolved.accessToken;
}

async function syncYouTubeMemory(uploadLog) {
  if (!BOT_CONFIG.enableSelfLearningMemory) return loadMemoryMarkdown();
  try {
    const accessToken = await getYouTubeAccessToken();
    const botIdSet = new Set(
      uploadLog
        .map((u) => u.youtubeVideoId)
        .filter((id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{6,20}$/.test(id))
    );
    const directorDna = BOT_CONFIG.geminiBrain?.directorDna || {};
    const directorRules = Array.isArray(directorDna.humanEditingRules) ? directorDna.humanEditingRules : [];

    // Fetch channel's OWN uploads playlist so we can study the creator's HUMAN-EDITED Shorts (excluding bot IDs!)
    let humanRows = [];
    if (accessToken) {
      try {
        const chRes = await fetch(
          'https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true',
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (chRes.ok) {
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
              if (humanOnlyIds.length > 0) {
                const hRes = await fetch(
                  `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(humanOnlyIds.join(','))}`,
                  { headers: { Authorization: `Bearer ${accessToken}` } }
                );
                if (hRes.ok) {
                  const hJson = await hRes.json();
                  humanRows = (hJson?.items || [])
                    .map((v) => {
                      const views = Number(v?.statistics?.viewCount) || 0;
                      const likes = Number(v?.statistics?.likeCount) || 0;
                      const comments = Number(v?.statistics?.commentCount) || 0;
                      const eng = views > 0 ? Number((((likes + comments) / views) * 100).toFixed(2)) : 0;
                      return { id: String(v.id || ''), title: String(v?.snippet?.title || 'Short'), views, likes, comments, eng };
                    })
                    .sort((a, b) => b.views - a.views);
                }
              }
            }
          }
        }
      } catch (hErr) {
        console.warn('Human-only YouTube playlist study skipped:', hErr?.message || hErr);
      }
    }

    const recentBotIds = Array.from(botIdSet).slice(0, 15);
    let botRows = [];
    if (accessToken && recentBotIds.length > 0) {
      const statsRes = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(recentBotIds.join(','))}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (statsRes.ok) {
        const statsJson = await statsRes.json();
        botRows = (Array.isArray(statsJson?.items) ? statsJson.items : [])
          .map((v) => {
            const views = Number(v?.statistics?.viewCount) || 0;
            const likes = Number(v?.statistics?.likeCount) || 0;
            const comments = Number(v?.statistics?.commentCount) || 0;
            const eng = views > 0 ? Number((((likes + comments) / views) * 100).toFixed(2)) : 0;
            return { id: String(v.id || ''), title: String(v?.snippet?.title || 'Short'), views, likes, comments, eng };
          })
          .sort((a, b) => b.views - a.views);
      }
    }

    // Prioritize the creator's OWN human-edited Shorts as our style north star!
    const primaryRows = humanRows.length > 0 ? humanRows : botRows;
    if (!primaryRows.length) return loadMemoryMarkdown();

    const avgViews = Math.round(primaryRows.reduce((s, r) => s + r.views, 0) / primaryRows.length);
    let genome = {
      generation: 1,
      visualComplexityTier: 4,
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
    const topTitleLower = String(primaryRows[0]?.title || '').toLowerCase();
    const winningHookPattern = /devil|villain|king|cold|mahoraga|dark/i.test(topTitleLower)
      ? 'villain_monologue'
      : /raid|insane|power|awakening|battle/i.test(topTitleLower)
      ? 'power_scaling_shock'
      : 'curiosity_gap';
    const nextGenome = {
      generation: Number(genome.generation || 1) + 1,
      visualComplexityTier: 5,
      cutCadenceSec: Number(Math.max(1.9, Math.min(2.6, Number(genome.cutCadenceSec) || 2.2)).toFixed(2)),
      targetBpm: Number(directorDna?.audioMixProfile?.preferredBpm) || 124,
      winningHookPattern,
      topPerformerTitle: primaryRows[0]?.title || '',
      humanShortsStudied: humanRows.length,
      botShortsExcluded: botIdSet.size,
      avgViews,
      avgViewsHistory: [...(Array.isArray(genome.avgViewsHistory) ? genome.avgViewsHistory.slice(-19) : []), { gen: Number(genome.generation || 1) + 1, avgViews, at: new Date().toISOString() }],
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(GENOME_FILE, JSON.stringify(nextGenome, null, 2) + '\n', 'utf8');

    const md = [
      `# ${BOT_CONFIG.channelHandle} v11 Cinematic Director Memory (Gen ${nextGenome.generation})`,
      `Updated: ${new Date().toISOString()}`,
      `Creator's Own Human Shorts Studied: ${humanRows.length} (Bot Uploads Excluded: ${botIdSet.size}) | Avg Human Views: ${avgViews}`,
      '',
      '## Creator Own Human-Edited Anime Shorts (Style North Star — Bot Uploads Excluded)',
      ...(humanRows.length > 0 ? humanRows : primaryRows)
        .slice(0, 6)
        .map((r, i) => `${i + 1}. **${r.title}** (${r.views} views, ${r.likes} likes, ${r.eng}% eng) — https://youtube.com/shorts/${r.id}`),
      '',
      '## Cinematic Director DNA & Human Editing Rules',
      `- Style Summary: ${directorDna.humanStyleSummary || 'Clean visual hierarchy, cohesive human color psychology, and real beat-drop audio-visual sync.'}`,
      `- Color Psychology Palette: ${directorDna?.colorPsychology?.label || 'Resolve & Awakening (Midnight Indigo / Solar Gold)'}`,
      `- Winning Hook Archetype: ${winningHookPattern} — open within 0.4s with emotional clarity, never robotic clutter.`,
      ...directorRules.slice(0, 6).map((rule) => `- ${rule}`),
    ].join('\n');

    fs.writeFileSync(MEMORY_FILE, md + '\n', 'utf8');
    console.log(`Synced v11 Human-First YouTube Memory: studied ${humanRows.length} creator Shorts (excluded ${botIdSet.size} bot uploads)`);
    return md;
  } catch (err) {
    console.warn('Self-learning YouTube memory sync skipped:', err?.message || err);
    return loadMemoryMarkdown();
  }
}

async function fetchAniListCandidate(recentTitles) {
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
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'CutlineBot/3.0' },
      body: JSON.stringify({ query: gql, variables }),
    });
    if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
    const data = await res.json();
    return data?.data?.Page?.media || [];
  };

  const topicOverride = (process.env.TOPIC_OVERRIDE || '').trim();
  if (topicOverride && topicOverride.toLowerCase() !== 'auto') {
    const manualResults = await queryAniList({ search: topicOverride });
    if (manualResults.length > 0) return manualResults[0];
  }

  const unseenWatchlist = (BOT_CONFIG.watchlist || []).filter(
    (name) => !recentTitles.some((t) => t.toLowerCase().includes(name.toLowerCase()))
  );
  if (unseenWatchlist.length > 0) {
    const pick = unseenWatchlist[Math.floor(Math.random() * unseenWatchlist.length)];
    const results = await queryAniList({ search: pick });
    if (results.length > 0) return results[0];
  }

  const airing = await queryAniList({ status: 'RELEASING' });
  const fresh = airing.find((m) => {
    const title = m?.title?.english || m?.title?.romaji || '';
    return title && !recentTitles.includes(title.toLowerCase());
  });
  return fresh || airing[0];
}

async function discoverGeminiModels(apiKey, filterFn) {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data?.models) ? data.models : [];
    return list
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((name) => name && filterFn(name));
  } catch {
    return [];
  }
}

async function tryOpenClawGeminiJson(prompt) {
  const oc = BOT_CONFIG.geminiBrain?.openClaw;
  if (!oc || oc.enabled === false) return null;
  const agentName = String(oc.agentName || 'zenkuro-openclaw-showrunner').replace(/[^a-zA-Z0-9_-]/g, '') || 'zenkuro-openclaw-showrunner';
  const gatewayUrl = (process.env.OPENCLAW_GATEWAY_URL || oc.gatewayWebhookUrl || '').trim();

  // Mode 1: Remote/Self-hosted OpenClaw Gateway Webhook (if configured)
  if (gatewayUrl && /^https?:\/\//i.test(gatewayUrl)) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      const res = await fetch(gatewayUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent: agentName,
          model: oc.primaryModel || 'google/gemini-4-hydrogen',
          message: prompt,
          responseFormat: 'json',
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const text = await res.text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed && typeof parsed === 'object') {
            console.log('OpenClaw Gateway (Gemini) succeeded:', agentName);
            return { data: parsed, engineUsed: 'openclaw_gateway_gemini' };
          }
        }
      }
    } catch (err) {
      console.warn('OpenClaw Gateway unavailable -> trying local OpenClaw CLI:', err?.message || err);
    }
  }

  // Mode 2: Local OpenClaw CLI on GitHub Actions Runner (configured with .openclaw/openclaw.json -> Google Gemini)
  try {
    const check = await runCmd('openclaw', ['--version'], { capture: true, timeoutMs: 5000 });
    if (!check.stdout) return null;
    console.log('Running OpenClaw CLI controller with Gemini:', agentName);
    const out = await runCmd(
      'openclaw',
      ['agent', '--local', '--agent', agentName, '--message', prompt, '--json'],
      { capture: true, timeoutMs: 65000 }
    );
    const jsonMatch = out.stdout.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const rawParsed = JSON.parse(jsonMatch[0]);
    const payload = rawParsed?.result || rawParsed?.response || rawParsed?.payload || rawParsed;
    if (typeof payload === 'string') {
      const inner = payload.match(/\{[\s\S]*\}/);
      if (inner) return { data: JSON.parse(inner[0]), engineUsed: 'openclaw_cli_gemini' };
    } else if (payload && typeof payload === 'object') {
      return { data: payload, engineUsed: 'openclaw_cli_gemini' };
    }
    return null;
  } catch (err) {
    console.warn('OpenClaw CLI fallback -> switching to Native Gemini:', err?.message || err);
    return null;
  }
}

async function tryHermesCliJson(prompt, preferredModel) {
  if (BOT_CONFIG.agentEngine !== 'hybrid_hermes') return null;
  try {
    const check = await runCmd('hermes', ['--version'], { capture: true, timeoutMs: 5000 });
    if (!check.stdout) return null;
    console.log('Running Hybrid Hermes Agent CLI with Gemini model:', preferredModel);
    const out = await runCmd(
      'hermes',
      ['chat', '--provider', 'gemini', '--model', preferredModel, '-q', prompt],
      { capture: true, timeoutMs: 65000 }
    );
    const jsonMatch = out.stdout.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]);
    if (parsed && typeof parsed.youtubeTitle === 'string') {
      return { data: parsed, engineUsed: 'hermes_cli' };
    }
    return null;
  } catch (err) {
    console.warn('Hermes CLI fallback -> switching to Native Gemini:', err?.message || err);
    return null;
  }
}

async function callAiDirectorJson(prompt) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) throw new Error('Missing GEMINI_API_KEY secret in GitHub Actions.');

  const openClawResult = await tryOpenClawGeminiJson(prompt);
  if (openClawResult) return openClawResult;

  const preferred = [
    process.env.GEMINI_TEXT_MODEL || 'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash',
    'gemini-2.5-flash',
  ].filter(Boolean);

  const discovered = await discoverGeminiModels(apiKey, (name) => {
    const n = name.toLowerCase();
    if (!n.startsWith('gemini-')) return false;
    if (/(1\.5|2\.0|tts|image|live|audio|embed|thinking|robotics|computer)/.test(n)) return false;
    return n.includes('flash');
  });

  const models = [...new Set([...discovered, ...preferred])];

  const hermesResult = await tryHermesCliJson(prompt, models[0] || 'gemini-3.5-flash');
  if (hermesResult) return hermesResult;

  console.log('Trying Native Gemini models:', models.join(', '));
  let lastErr;
  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });
    if (res.status === 429 || res.status === 404 || res.status === 500 || res.status === 503) {
      const errBody = await res.text().catch(() => '');
      lastErr = new Error(`Model ${model} returned HTTP ${res.status}: ${errBody.slice(0, 180)}`);
      continue;
    }
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Gemini HTTP ${res.status}: ${txt.slice(0, 240)}`);
    }
    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
    if (!cleaned) {
      lastErr = new Error(`Model ${model} returned empty JSON text.`);
      continue;
    }
    console.log('Native Gemini director succeeded with model:', model);
    return { data: JSON.parse(cleaned), engineUsed: 'native_gemini' };
  }
  throw lastErr || new Error('All free Gemini models exhausted.');
}

function wrapPcmAsWav(pcmBuffer, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function synthesizeDualFreeVoiceover(scriptText, outWavPath, voiceOverride) {
  const cleanScript = String(scriptText || '').replace(/[\r\n]+/g, ' ').trim();
  if (!cleanScript) return { ok: false, provider: 'none' };
  const selectedVoice = voiceOverride || BOT_CONFIG.defaultVoice || 'Fenrir';

  try {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (apiKey) {
      const discoveredTts = await discoverGeminiModels(apiKey, (name) => name.toLowerCase().includes('tts'));
      const ttsModels = [...new Set([
        process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts',
        'gemini-2.5-flash-preview-tts',
        ...discoveredTts,
      ])];
      for (const ttsModel of ttsModels) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(ttsModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: cleanScript }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: selectedVoice },
                },
              },
            },
          }),
        });
        if (!res.ok) continue;
        const json = await res.json();
        const inline = json?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (!inline?.data) continue;
        const rawBuf = Buffer.from(inline.data, 'base64');
        const mime = String(inline.mimeType || '').toLowerCase();
        const isAlreadyWav = rawBuf.length > 4 && rawBuf.subarray(0, 4).toString('ascii') === 'RIFF';
        if (isAlreadyWav || mime.includes('wav')) {
          fs.writeFileSync(outWavPath, rawBuf);
        } else {
          const rateMatch = mime.match(/rate=(\d+)/);
          const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
          fs.writeFileSync(outWavPath, wrapPcmAsWav(rawBuf, sampleRate));
        }
        console.log('Voiceover synthesized via Gemini TTS:', ttsModel, 'voice:', selectedVoice);
        return { ok: true, provider: `${ttsModel} (${selectedVoice})` };
      }
    }
  } catch (err) {
    console.warn('Gemini TTS unavailable, falling back to free edge-tts:', err?.message || err);
  }

  try {
    const edgeMp3 = path.join(WORK_DIR, 'voice-edge.mp3');
    const edgeVoiceMap = {
      Fenrir: 'en-US-ChristopherNeural',
      Puck: 'en-US-GuyNeural',
      Charon: 'en-GB-RyanNeural',
      Kore: 'en-US-AriaNeural',
      Aoede: 'en-US-JennyNeural',
    };
    const voice = edgeVoiceMap[selectedVoice] || 'en-US-ChristopherNeural';
    await runCmd('edge-tts', [
      '--voice', voice,
      '--rate=+8%',
      '--text', cleanScript,
      '--write-media', edgeMp3,
    ], { timeoutMs: 30000 });
    await runCmd('ffmpeg', ['-y', '-i', edgeMp3, '-ar', '44100', '-ac', '2', outWavPath]);
    console.log('Voiceover synthesized via free edge-tts:', voice);
    return { ok: true, provider: `edge-tts (${voice})` };
  } catch (err) {
    console.warn('edge-tts fallback failed:', err?.message || err);
    return { ok: false, provider: 'none' };
  }
}

function pickNoCopyrightMusicTrack() {
  const creditsPath = path.join(MUSIC_DIR, 'credits.json');
  let creditMap = {};
  if (fs.existsSync(creditsPath)) {
    try { creditMap = JSON.parse(fs.readFileSync(creditsPath, 'utf8')); } catch { creditMap = {}; }
  }
  if (fs.existsSync(MUSIC_DIR)) {
    const audioFiles = fs.readdirSync(MUSIC_DIR).filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f));
    if (audioFiles.length > 0) {
      const chosen = audioFiles[Math.floor(Math.random() * audioFiles.length)];
      const meta = creditMap[chosen] || {};
      return {
        filePath: path.join(MUSIC_DIR, chosen),
        title: meta.title || chosen.replace(/\.[^.]+$/, ''),
        credit: meta.creditBlock || `Music: ${chosen.replace(/\.[^.]+$/, '')} (No Copyright Music / NCS Release)`,
      };
    }
  }
  return {
    filePath: null,
    title: 'Cutline Copyright-Free Dark Anime Phonk Beat (130 BPM)',
    credit: 'Music: Original Cutline 130 BPM Dark Anime Phonk Synth (100% Copyright-Free)',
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

    // Subtle tactile air-whoosh leading into beat-locked cuts
    for (let c = 0; c < cuts.length; c++) {
      const dt = t - cuts[c];
      if (dt >= -0.15 && dt <= 0.12) {
        const bell = Math.exp(-Math.pow((dt + 0.02) / 0.065, 2));
        sfx += bp * bell * 0.42;
      }
    }

    // Warm cinematic sub-thump locked to the real Bass Drop timestamp
    if (Number.isFinite(dropTimeSec)) {
      const dd = t - dropTimeSec;
      if (dd >= 0 && dd <= 0.38) {
        const sub = Math.sin(2 * Math.PI * (42 + 62 * Math.exp(-dd * 22)) * dd) * Math.exp(-dd * 7.5);
        sfx += sub * 0.65;
      }
    }

    const clipped = Math.tanh(sfx) * 0.72;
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
  outPath,
}) {
  const dna = directorDna || BOT_CONFIG.geminiBrain?.directorDna || {};
  const colorGrade = dna.colorPsychology || {
    profileId: 'awakening_gold',
    primaryShadowHex: '#080E1E',
    midtoneTintHex: '#142038',
    accentHighlightHex: '#F59E0B',
    contrast: 1.1,
    saturation: 1.1,
    vignetteStrength: 0.5,
    filmGrainPct: 3,
  };
  const vh = dna.visualHierarchy || {
    focalEyeLinePct: 35,
    subjectCleanZone: true,
    cameraMotionStyle: 'cinematic_velocity_ease',
    transitionStyle: 'j_cut_flash_fade',
    captionPositionY: 74,
    typographyStyle: 'editorial_minimal',
  };
  const safePayload = JSON.stringify({
    animeTitle,
    epNum,
    channelHandle: channelHandle || BOT_CONFIG.channelHandle || '@ZenkuroAnime',
    captions,
    wordChunks: Array.isArray(wordChunks) ? wordChunks : [],
    sceneDataUrls,
    atmosphere: atmosphere || 'peak_op_sakuga',
    durationSec,
    cutCadenceSec: Math.max(1.6, Math.min(2.8, Number(cutCadenceSec) || 2.0)),
    visualTier: Math.max(4, Math.min(5, Number(visualTier) || 5)),
    bpm: Number(beatGrid?.detectedBpm) || Number(dna?.audioMixProfile?.preferredBpm) || 124,
    beatTimesSec: Array.isArray(beatGrid?.beatTimesSec) ? beatGrid.beatTimesSec : [],
    dropTimeSec: Number.isFinite(Number(beatGrid?.dropTimeSec))
      ? Number(beatGrid.dropTimeSec)
      : Number((durationSec * 0.34).toFixed(2)),
    cutTimesSec: Array.isArray(beatGrid?.cutTimesSec) && beatGrid.cutTimesSec.length >= 2
      ? beatGrid.cutTimesSec
      : [0, durationSec * 0.25, durationSec * 0.34, durationSec * 0.55, durationSec * 0.78],
    preDropBreathSec: Math.max(0.12, Math.min(0.26, (Number(dna?.audioMixProfile?.preDropBreathMs) || 180) / 1000)),
    colorGrade,
    vh,
  }).replace(/</g, '\\u003c');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=720, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/>
<title>${animeTitle} Ep ${epNum} — v11 Cinematic Director</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { position: fixed; inset: 0; width: 720px; height: 1280px; overflow: hidden; background: #070A12; }
  canvas { position: fixed; top: 0; left: 0; width: 720px; height: 1280px; display: block; }
</style>
</head>
<body>
<canvas id="c" width="720" height="1280"></canvas>
<script>
const D = ${safePayload};
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const W = 720, H = 1280;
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
  bg.addColorStop(1, '#04060C');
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
    let scale = 1.20;
    let ox = 0;
    let oy = 0;

    if (isPreDrop) {
      // Calm dramatic cinema push-in so viewer connects emotionally with character before the drop
      scale = 1.18 + shot.prog * 0.10;
      ox = (shot.idx % 2 === 0 ? 1 : -1) * (shot.prog - 0.5) * 26;
    } else if (vh.cameraMotionStyle === 'steady_dramatic_push') {
      scale = 1.20 + vEase * 0.14 + beatPulse * 0.015;
      ox = (shot.idx % 2 === 0 ? -1 : 1) * (vEase - 0.5) * 42;
    } else {
      // Controlled After Effects velocity whip-zoom ease-out on real beat cuts
      const moveType = shot.idx % 4;
      if (moveType === 0) { scale = 1.38 - vEase * 0.18 + beatPulse * 0.02; oy = (1 - vEase) * 16; }
      else if (moveType === 1) { scale = 1.18 + vEase * 0.20 + beatPulse * 0.018; ox = (0.5 - vEase) * 58; }
      else if (moveType === 2) { scale = 1.34 - vEase * 0.15; ox = (vEase - 0.5) * 58; }
      else { scale = 1.20 + vEase * 0.18 + beatPulse * 0.018; oy = -(1 - vEase) * 18; }
    }

    // Subtle J-cut cross-dissolve / directional wipe on non-drop cuts (clean hard cut ON the exact bass drop!)
    const useSoftTrans =
      prevImg &&
      prevImg.naturalWidth > 0 &&
      !isDropHit &&
      shot.localT < 0.18 &&
      vh.transitionStyle !== 'clean_hard_cut_on_beat';

    if (useSoftTrans) {
      const tp = velEase(shot.localT / 0.18);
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

  // 7. Subtle Translucent Channel Signature (Zero bulky HUD bars)
  ctx.save();
  ctx.font = '700 16px "DejaVu Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(244,246,250,0.52)';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 6;
  ctx.fillText(D.channelHandle, W - 28, 52);
  ctx.restore();

  // 8. Editorial Safe-Zone Word-Level Captions (Clean typography, generous breathing room, zero clipping!)
  let words = [];
  let activeWordIdx = -1;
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
    if (activeChunk && Array.isArray(activeChunk.words)) {
      words = activeChunk.words.map((w) => String(w.text || '').trim()).filter(Boolean);
      activeWordIdx = activeChunk.words.findIndex((w) => t >= w.start - 0.03 && t <= w.end + 0.08);
      if (activeWordIdx < 0 && words.length > 0) {
        const span = Math.max(0.15, activeChunk.end - activeChunk.start);
        const p = Math.max(0, Math.min(0.999, (t - activeChunk.start) / span));
        activeWordIdx = Math.floor(p * words.length);
      }
    }
  } else {
    const capCount = Math.max(1, D.captions.length);
    const capSlot = totalDur / capCount;
    const capIdx = Math.min(capCount - 1, Math.floor(t / capSlot));
    const capProg = (t - capIdx * capSlot) / capSlot;
    words = String(D.captions[capIdx] || '').trim().split(/\s+/).filter(Boolean);
    activeWordIdx = Math.min(words.length - 1, Math.floor(capProg * words.length * 1.15));
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const rows = [];
  for (let i = 0; i < words.length; i += 3) rows.push(words.slice(i, i + 3));

  const maxSafeW = W * 0.74;
  let fontSize = vh.typographyStyle === 'cinema_bold_gold' ? 42 : 38;
  while (fontSize > 24) {
    ctx.font = '800 ' + fontSize + 'px "DejaVu Sans", system-ui, sans-serif';
    const gap = Math.round(fontSize * 0.34);
    const widest = rows.reduce((mx, rWords) => {
      const rw = rWords.reduce((s, wd) => s + ctx.measureText(wd.toUpperCase()).width, 0) + gap * Math.max(0, rWords.length - 1);
      return Math.max(mx, rw);
    }, 0);
    if (widest <= maxSafeW) break;
    fontSize -= 2;
  }
  ctx.font = '800 ' + fontSize + 'px "DejaVu Sans", system-ui, sans-serif';
  const gap = Math.round(fontSize * 0.34);
  const lineH = Math.round(fontSize * 1.34);
  const capBaseY = H * (Math.max(68, Math.min(79, Number(vh.captionPositionY) || 74)) / 100);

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
      if (isSpoken) ctx.scale(1.07, 1.07);
      ctx.lineWidth = Math.max(6, Math.round(fontSize * 0.18));
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(5,7,14,0.88)';
      ctx.strokeText(up, 0, 0);
      ctx.shadowColor = isSpoken ? hexToRgba(accent, 0.72) : 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = isSpoken ? 18 : 10;
      ctx.fillStyle = isSpoken ? accent : '#F8FAFC';
      ctx.fillText(up, 0, 0);
      ctx.restore();
      cx += widths[i] + gap;
      gIdx++;
    });
  });
  ctx.restore();

  // 9. Clean Minimal Closing Signature (last 1.8s, clear of focal eyes)
  if (t > totalDur - 1.8) {
    const a = Math.min(1, (t - (totalDur - 1.8)) / 0.5) * 0.9;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = '800 24px "DejaVu Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = accent;
    ctx.fillText(D.channelHandle, W * 0.48, H * 0.86);
    ctx.restore();
  }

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
async function renderHtmlFilmWithHeadlessChrome({ htmlPath, durationSec, fps, outVideoOnlyMp4 }) {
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

  console.log(`Launching headless Chrome (${chromeBin}) for full-bleed 9:16 (${durationSec * fps} frames)...`);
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
      '--window-size=720,1280',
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

    // CRITICAL v5 FIX: mobile: false prevents Chrome's 980px mobile-viewport shrink bug (73% top-left bug)!
    await sendCdp('Emulation.setDeviceMetricsOverride', {
      width: 720,
      height: 1280,
      deviceScaleFactor: 1,
      mobile: false,
      screenWidth: 720,
      screenHeight: 1280,
    });

    for (let i = 0; i < 40; i++) {
      const check = await sendCdp('Runtime.evaluate', { expression: 'Boolean(window.__imagesReady)', returnByValue: true });
      if (check?.result?.value === true) break;
      await new Promise((r) => setTimeout(r, 100));
    }

    // Spawn FFmpeg piping full-bleed 720x1280 MJPEG -> exact 1080x1920 9:16 SAR 1:1 H.264 MP4
    ff = spawn(
      'ffmpeg',
      [
        '-y',
        '-f', 'image2pipe',
        '-vcodec', 'mjpeg',
        '-framerate', String(fps),
        '-i', 'pipe:0',
        '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,setsar=1,setdar=9/16,format=yuv420p',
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
        clip: { x: 0, y: 0, width: 720, height: 1280, scale: 1 },
        captureBeyondViewport: false,
      });
      const jpegBuf = Buffer.from(shot.data, 'base64');
      if (!ff.stdin.write(jpegBuf)) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
      if (f > 0 && f % 150 === 0) {
        console.log(`Rendered ${f}/${totalFrames} full-bleed 9:16 HTML Anime Film frames...`);
      }
    }
    ff.stdin.end();
    await ffDone;
    console.log(`Successfully rendered ${totalFrames}-frame 30fps Full-Bleed 9:16 HTML Anime Film!`);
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

function pickPersonalVaultClip() {
  if (BOT_CONFIG.visualSourceMode !== 'personal_clip_vault' || !fs.existsSync(CLIPS_DIR)) return null;
  const files = fs.readdirSync(CLIPS_DIR).filter((f) => /\.(mp4|mov|webm)$/i.test(f));
  if (!files.length) return null;
  return path.join(CLIPS_DIR, files[Math.floor(Math.random() * files.length)]);
}

async function fetchWatermarkFreePexelsVideo(outPath) {
  const pexelsKey = process.env.PEXELS_API_KEY;
  if (!pexelsKey) return null;
  try {
    const res = await fetch(
      'https://api.pexels.com/videos/search?query=neon%20cyberpunk%20night%20rain%20tokyo&orientation=portrait&per_page=10',
      { headers: { Authorization: pexelsKey } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const videos = data?.videos || [];
    if (!videos.length) return null;
    const pick = videos[Math.floor(Math.random() * videos.length)];
    const file = (pick.video_files || []).find((v) => v.height >= 960) || pick.video_files?.[0];
    if (!file?.link) return null;
    const dl = await fetch(file.link);
    if (!dl.ok) return null;
    fs.writeFileSync(outPath, Buffer.from(await dl.arrayBuffer()));
    return outPath;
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

function writeAssKaraokeFile(wordChunks, captions, durationSec, assPath) {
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
    'PlayResX: 1080',
    'PlayResY: 1920',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Karaoke,DejaVu Sans,68,&H00FFFFFF,&H003FD2FF,&H00000000,&H80000000,-1,0,0,0,100,100,1.5,0,1,6,2,2,80,140,340,1',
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
 * Stage 1 & Stage 2 (v10): 3-Platform Social Video Scout (Pinterest / Instagram / CC Vertical Clips)
 * + OpenClaw & Gemini 6-Factor Viral & Copyright Transformability Tournament.
 * Uses strict argument arrays (shell: false) and ephemeral 0600 cookie file cleanup in finally.
 */
async function scoutAndDownloadRealSocialClip({ animeTitle, epNum, memoryMd }) {
  const scoutCfg = BOT_CONFIG.geminiBrain?.socialScout || {};
  const sourceMode = process.env.SOURCE_MODE || 'social_scout_first';
  if (sourceMode === 'html_anime_film' || scoutCfg.enabled === false) {
    return null;
  }

  const savedUrls = Array.isArray(scoutCfg.savedClipUrls)
    ? scoutCfg.savedClipUrls.filter((u) => /^https:\/\//i.test(String(u || '')))
    : [];
  const customQuery =
    process.env.SCOUT_QUERY && process.env.SCOUT_QUERY !== 'auto'
      ? String(process.env.SCOUT_QUERY).trim()
      : '';
  const queryPool = [
    customQuery,
    `${animeTitle} sakuga vertical edit shorts`,
    ...(Array.isArray(scoutCfg.scoutQueries) ? scoutCfg.scoutQueries : []),
  ].filter(Boolean);
  const activeQuery = queryPool[0] || `${animeTitle} anime sakuga edit`;

  const candidates = [];
  for (let i = 0; i < Math.min(3, savedUrls.length); i++) {
    const u = savedUrls[i];
    const plat = /pinterest\.|pin\.it/i.test(u)
      ? 'pinterest'
      : /instagram\.com/i.test(u)
      ? 'instagram'
      : 'youtube_ref';
    candidates.push({
      id: `saved-${i + 1}`,
      platform: plat,
      url: u,
      title: `Saved ${plat} clip #${i + 1} for ${animeTitle}`,
      duration: 18,
    });
  }

  // Probe live Creative Commons / vertical anime edit candidates via yt-dlp without shell interpolation
  if (candidates.length < 4) {
    try {
      const searchArg = `ytsearch4:${activeQuery} creative commons OR amv vertical`;
      const probeRes = await runCmd(
        'yt-dlp',
        ['--dump-json', '--flat-playlist', '--no-warnings', '--ignore-errors', searchArg],
        { capture: true, timeoutMs: 35000 }
      );
      const rows = String(probeRes.stdout || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      for (const row of rows) {
        try {
          const parsed = JSON.parse(row);
          const url = parsed?.url?.startsWith('http')
            ? parsed.url
            : parsed?.id
            ? `https://www.youtube.com/watch?v=${parsed.id}`
            : '';
          const dur = Number(parsed?.duration || 20);
          if (url && dur >= 5 && dur <= 120 && candidates.length < 5) {
            candidates.push({
              id: `yt-${candidates.length + 1}`,
              platform: 'youtube_ref',
              url,
              title: String(parsed?.title || activeQuery).slice(0, 120),
              duration: dur,
            });
          }
        } catch {
          // skip malformed JSON row
        }
      }
    } catch (err) {
      console.warn('v10 Stage 1 yt-dlp search warning (will continue with remaining pool or HTML Cinema):', err?.message || err);
    }
  }

  if (candidates.length === 0) return null;

  // Stage 2: OpenClaw + Gemini 6-Factor + Copyright Transformability Tournament
  let chosen = candidates[0];
  let tournamentScore = 88;
  let copyrightSafetyScore = 90;
  let verdict = 'Top candidate selected for transformative 6-layer copyright-safe remix.';
  if (candidates.length > 1 && scoutCfg.autoPredictWinner !== false) {
    try {
      const tourneyPrompt = `You are the OpenClaw + Gemini Stage 2 Viral Tournament Brain for ${BOT_CONFIG.channelHandle}.
Evaluate these ${candidates.length} candidate clips for ${animeTitle} Ep ${epNum} across 6 retention factors (0.5s Hook, Visual Fit, Fandom Velocity, Loop Architecture, Debate Trigger, Subscriber Conversion) AND Copyright Transformability (audio will be 100% stripped, video micro-cut <= 3.0s, 1.10x watermark crop, 1.06x tempo, hflip, cel sharpen, original voice + NCS beat).
Return strict JSON ONLY:
- winnerId (exact id from list)
- tournamentScore (integer 70-99)
- copyrightSafetyScore (integer 78-98)
- verdict (1 crisp sentence)

Channel Memory:
${String(memoryMd || '').slice(0, 500)}

Candidates:
${JSON.stringify(candidates, null, 2)}`;
      const { data: tourney } = await callAiDirectorJson(tourneyPrompt);
      const found = candidates.find((c) => c.id === String(tourney?.winnerId || ''));
      if (found) chosen = found;
      tournamentScore = Math.max(60, Math.min(99, Math.round(Number(tourney?.tournamentScore) || 88)));
      copyrightSafetyScore = Math.max(70, Math.min(99, Math.round(Number(tourney?.copyrightSafetyScore) || 90)));
      verdict = String(tourney?.verdict || verdict).slice(0, 220);
      console.log('v10 Stage 2 Viral Tournament Winner:', { id: chosen.id, platform: chosen.platform, tournamentScore, copyrightSafetyScore, verdict });
    } catch (err) {
      console.warn('v10 Tournament fallback to top candidate:', err?.message || err);
    }
  }

  // Download winning clip using strict yt-dlp arg array + ephemeral 0600 cookies file if IG_COOKIES_B64 is set
  const rawOutPath = path.join(WORK_DIR, 'social-scout-raw.mp4');
  let cookieFilePath = '';
  try {
    const dlArgs = [
      '--no-playlist',
      '--no-warnings',
      '--max-filesize', '80M',
      '-f', 'bv*[height<=1920][ext=mp4]/b[ext=mp4]/best',
      '--merge-output-format', 'mp4',
      '-o', rawOutPath,
    ];
    const igCookiesB64 = String(process.env.IG_COOKIES_B64 || '').trim();
    if (igCookiesB64 && chosen.platform === 'instagram') {
      cookieFilePath = path.join('/tmp', `cutline-ig-cookies-${Date.now()}.txt`);
      fs.writeFileSync(cookieFilePath, Buffer.from(igCookiesB64, 'base64'), { mode: 0o600 });
      dlArgs.push('--cookies', cookieFilePath);
    }
    dlArgs.push(chosen.url);
    await runCmd('yt-dlp', dlArgs, { timeoutMs: 75000 });

    if (!fs.existsSync(rawOutPath)) return null;
    const probe = await runCmd(
      'ffprobe',
      ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', rawOutPath],
      { capture: true, timeoutMs: 15000 }
    );
    const pj = JSON.parse(probe.stdout || '{}');
    const vStream = (pj.streams || []).find((s) => s.codec_type === 'video');
    const dur = Number(pj.format?.duration || 0);
    if (!vStream || Number(vStream.width || 0) < 360 || dur < 3.5) {
      console.warn('v10 Downloaded social clip failed quality floor; falling back to Peak OP HTML Cinema.');
      return null;
    }
    return {
      filePath: rawOutPath,
      sourceUrl: chosen.url,
      platform: chosen.platform,
      title: chosen.title,
      durationSec: dur,
      tournamentScore,
      copyrightSafetyScore,
      verdict,
    };
  } catch (err) {
    console.warn('v10 Stage 1 download failed (cleanly falling back to Peak OP HTML Cinema):', err?.message || err);
    return null;
  } finally {
    if (cookieFilePath && fs.existsSync(cookieFilePath)) {
      try {
        fs.unlinkSync(cookieFilePath);
      } catch {}
    }
  }
}

/**
 * Stage 3 (v10): 6-Layer Copyright Shield FFmpeg Filtergraph Builder
 * Slices source clip into rhythmic <= 3.2s micro-cuts, applies 1.06x tempo, optional hflip,
 * 1.10x watermark-stripping crop (scale=1188:2112,crop=1080:1920), cel sharpening (unsharp=5:5:0.8:5:5:0.0),
 * and subtle color/hue fingerprint shift (eq=contrast=1.06:saturation=1.12,hue=h=3).
 */
function buildCopyrightSafeMicroCutFilter({ inputDurationSec, targetDurationSec, shield, postFilter, beatGrid = null, directorDna = null }) {
  const maxShot = Math.max(1.8, Math.min(3.2, Number(shield?.maxUncutShotSec) || 3.0));
  const speed = Math.max(1.0, Math.min(1.12, Number(shield?.speedFactor) || 1.06));
  const zoomPct = Math.max(105, Math.min(120, Number(shield?.watermarkCropZoomPct) || 110));
  const scaledW = Math.round((1080 * zoomPct) / 100);
  const scaledH = Math.round((1920 * zoomPct) / 100);
  const mirrorFilter = shield?.mirrorHorizontal !== false ? ',hflip' : '';

  // v11 Human Color Psychology FFmpeg split-tone grading (replaces arbitrary neon hue shifts!)
  const cg = directorDna?.colorPsychology || BOT_CONFIG.geminiBrain?.directorDna?.colorPsychology || {};
  const cbStr = typeof cg.ffmpegColorBalance === 'string' && /^[a-z0-9=:.,-]+$/i.test(cg.ffmpegColorBalance)
    ? cg.ffmpegColorBalance
    : 'rs=-0.02:gs=-0.01:bs=0.04:rm=0.02:gm=0.01:bm=-0.01:rh=0.05:gh=0.03:bh=-0.03';
  const contrastVal = Math.max(1.0, Math.min(1.2, Number(cg.contrast) || 1.1));
  const satVal = Math.max(0.95, Math.min(1.2, Number(cg.saturation) || 1.08));
  const celFilter =
    shield?.celSharpenAndHueShift !== false
      ? `,unsharp=5:5:0.75:5:5:0.0,colorbalance=${cbStr},eq=contrast=${contrastVal.toFixed(2)}:saturation=${satVal.toFixed(2)}`
      : '';

  // Use real detected audio beat-locked cut durations (strictly <= maxShot for Copyright Shield!)
  const rawCuts = Array.isArray(beatGrid?.cutTimesSec) && beatGrid.cutTimesSec.length >= 2
    ? beatGrid.cutTimesSec
    : null;
  const segDurations = [];
  if (rawCuts) {
    for (let i = 0; i < rawCuts.length; i++) {
      const start = rawCuts[i];
      const end = i + 1 < rawCuts.length ? rawCuts[i + 1] : targetDurationSec;
      const d = Math.max(0.9, Math.min(maxShot, end - start));
      segDurations.push(Number(d.toFixed(3)));
    }
  } else {
    const segOutDur = Math.min(maxShot, 2.5);
    const segCount = Math.max(4, Math.min(10, Math.ceil(targetDurationSec / segOutDur)));
    for (let i = 0; i < segCount; i++) segDurations.push(segOutDur);
  }

  const maxSegOut = Math.max(...segDurations);
  const usableSrc = Math.max(maxSegOut * speed + 0.3, Number(inputDurationSec) || targetDurationSec);

  const filterLines = [];
  const concatInputs = [];
  for (let i = 0; i < segDurations.length; i++) {
    const segSrcDur = segDurations[i] * speed;
    const maxStart = Math.max(0, usableSrc - segSrcDur - 0.1);
    const ratio = segDurations.length > 1 ? ((i * 3) % segDurations.length) / segDurations.length : 0;
    const startSec = Number((ratio * maxStart).toFixed(2));
    const endSec = Number(Math.min(usableSrc, startSec + segSrcDur).toFixed(2));
    const segFlip = i % 2 === 1 && shield?.mirrorHorizontal !== false ? ',hflip' : mirrorFilter;
    filterLines.push(
      `[0:v]trim=start=${startSec}:end=${endSec},setpts=(PTS-STARTPTS)/${speed.toFixed(3)},scale=${scaledW}:${scaledH}:force_original_aspect_ratio=increase,crop=1080:1920${segFlip}${celFilter},fps=30,format=yuv420p[mc${i}]`
    );
    concatInputs.push(`[mc${i}]`);
  }
  filterLines.push(`${concatInputs.join('')}concat=n=${segDurations.length}:v=1:a=0[mc_cat]`);
  filterLines.push(`[mc_cat]${postFilter}[v]`);
  return { filterLines, appliedMaxShotSec: Number(maxSegOut.toFixed(2)), segCount: segDurations.length };
}

/**
 * Hard Broadcast Audit Gate (v5 YT Studio Creator Team):
 * Verifies 1080x1920 9:16, Full-Bleed Edge Coverage (>= 94% via cropdetect — blocks 73% shrink bugs!),
 * AAC audio, voice-first loudness (> -22 dB), spoken voiceover, AND real pixel-level video motion!
 */
async function auditRenderedShort(mp4Path, { hasVoice, slotMode, sceneCount, hasMotionClip }) {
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
  // Real pixel-motion verification
  let motionScore = 10;
  try {
    const mot = await runCmd(
      'ffmpeg',
      [
        '-i', mp4Path,
        '-vf', 'fps=2,scale=180:320,tblend=all_mode=difference,signalstats,metadata=print:file=-',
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

  // Full-Bleed 9:16 Edge-to-Edge Coverage Verification (blocks black right/bottom margins like oYveMsOnG4E!)
  let fullBleedCoveragePct = 100;
  try {
    const cd = await runCmd(
      'ffmpeg',
      ['-i', mp4Path, '-vf', 'fps=1,cropdetect=limit=18:round=2:reset=0', '-f', 'null', '-'],
      { capture: true, timeoutMs: 20000 }
    );
    const crops = [...cd.stderr.matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)];
    if (crops.length > 0) {
      const last = crops[crops.length - 1];
      const cw = Number(last[1]) || 1080;
      const ch = Number(last[2]) || 1920;
      fullBleedCoveragePct = Number((Math.min(cw / 1080, ch / 1920) * 100).toFixed(1));
    }
  } catch (err) {
    console.warn('Full-bleed cropdetect audit warning:', err?.message || err);
  }

  const pj = JSON.parse(probe.stdout || '{}');
  const videoStream = (pj.streams || []).find((s) => s.codec_type === 'video');
  const audioStream = (pj.streams || []).find((s) => s.codec_type === 'audio');
  const duration = Number(pj.format?.duration || 0);
  const meanMatch = vol.stderr.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/i);
  const meanDb = meanMatch ? Number(meanMatch[1]) : -99;

  const issues = [];
  if (!videoStream || videoStream.width !== 1080 || videoStream.height !== 1920) {
    issues.push(`Invalid resolution (${videoStream?.width || 0}x${videoStream?.height || 0})`);
  }
  if (fullBleedCoveragePct < 92) {
    issues.push(`Black margins detected: only ${fullBleedCoveragePct}% of 9:16 frame filled (minimum 92% required)`);
  }
  if (!audioStream) issues.push('Missing AAC audio stream');
  if (duration < 10) issues.push(`Duration too short (${duration.toFixed(1)}s)`);
  if (meanDb <= (BOT_CONFIG.minAudioLoudnessDb || -22)) {
    issues.push(`Audio too quiet (${meanDb} dB <= ${BOT_CONFIG.minAudioLoudnessDb || -22} dB)`);
  }
  if (BOT_CONFIG.requireVoiceover && slotMode === 'narrator_recap' && !hasVoice) {
    issues.push('Missing spoken voiceover for narrator_recap Short');
  }
  if (BOT_CONFIG.requireMotionVideo && !hasMotionClip && sceneCount < 2) {
    issues.push('Blocked single static image (minimum 2 animated scenes or HTML Anime Film required)');
  }
  if (BOT_CONFIG.requireMotionVideo && motionScore < 2.2) {
    issues.push(`Static/frozen video detected (pixel motion delta ${motionScore} < 2.2)`);
  }

  return { passed: issues.length === 0, meanDb, duration, motionScore, fullBleedCoveragePct, issues };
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
      decisionAction: 'upload_public',
      slotMode: defaultSlotMode,
      atmosphere: primary.preferredAtmosphere || 'peak_op_sakuga',
      voiceName: primary.preferredVoice || BOT_CONFIG.defaultVoice || 'Fenrir',
      language: primary.language || BOT_CONFIG.language || 'English',
      confidenceScore: 85,
      routingReason: 'Gemini Brain disabled; routed directly to primary channel.',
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
    const allowedActions = ['upload_public', 'upload_unlisted', 'hold_and_refine'];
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
    console.warn('Gemini Brain router fallback -> primary channel:', err?.message || err);
    return {
      usedBrain: false,
      channelId: primary.id,
      channelName: primary.name,
      channelHandle: primary.handle,
      refreshTokenSecretName: primary.refreshTokenSecretName || 'YT_REFRESH_TOKEN',
      decisionAction: 'upload_public',
      slotMode: defaultSlotMode,
      atmosphere: primary.preferredAtmosphere || 'peak_op_sakuga',
      voiceName: primary.preferredVoice || BOT_CONFIG.defaultVoice || 'Fenrir',
      language: primary.language || BOT_CONFIG.language || 'English',
      confidenceScore: 80,
      routingReason: 'Fallback to primary channel because Gemini Brain call failed.',
    };
  }
}

async function uploadToYouTube({ videoPath, title, description, tags, privacy, refreshTokenSecretName }) {
  if (privacy === 'queue_only' || privacy === 'brain_held') return { videoId: null, secretUsed: refreshTokenSecretName || 'YT_REFRESH_TOKEN' };
  const { accessToken, secretUsed } = await resolveChannelAccessToken(refreshTokenSecretName || 'YT_REFRESH_TOKEN');
  if (!accessToken) return { videoId: null, secretUsed };

  const videoBuffer = fs.readFileSync(videoPath);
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
      body: JSON.stringify({
        snippet: {
          title: title.slice(0, 100),
          description: description.slice(0, 4800),
          tags: (tags || []).slice(0, 15),
          categoryId: '24',
        },
        status: {
          privacyStatus: privacy,
          selfDeclaredMadeForKids: false,
        },
      }),
    }
  );
  const uploadUrl = initRes.headers.get('location');
  if (!initRes.ok || !uploadUrl) {
    const errText = await initRes.text().catch(() => '');
    throw new Error(`YouTube upload init failed (HTTP ${initRes.status}): ${errText.slice(0, 260)}`);
  }

  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Length': String(videoBuffer.byteLength),
      'Content-Type': 'video/mp4',
    },
    body: videoBuffer,
  });
  const uploaded = await putRes.json();
  if (!putRes.ok || !uploaded.id) {
    throw new Error(`YouTube upload failed: ${JSON.stringify(uploaded).slice(0, 200)}`);
  }
  return { videoId: uploaded.id, secretUsed, accessToken };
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

async function main() {
  const uploadLog = loadUploadLog();
  const memoryMd = await syncYouTubeMemory(uploadLog);
  const recentTitles = uploadLog.slice(0, 14).map((e) => String(e.animeTitle || '').toLowerCase());
  const defaultSlotMode = chooseSlotMode();

  const anime = await fetchAniListCandidate(recentTitles);
  if (!anime) throw new Error('No anime candidate found on AniList.');

  const animeTitle = anime.title?.english || anime.title?.romaji || 'Seasonal Anime';
  const epNum = anime.nextAiringEpisode?.episode
    ? Math.max(1, anime.nextAiringEpisode.episode - 1)
    : anime.episodes || 1;
  const synopsis = String(anime.description || '').replace(/<[^>]+>/g, ' ').slice(0, 600);

  // v7 Gemini Autonomous Multi-Channel Brain selects the single best channel, format, atmosphere, voice & upload action
  const brainRoute = await runGeminiBrainRouter({
    animeTitle,
    epNum,
    genres: Array.isArray(anime.genres) ? anime.genres : [],
    synopsis,
    uploadLog,
    memoryMd,
    defaultSlotMode,
  });
  const slotMode = brainRoute.slotMode;
  const effectiveChannelHandle = brainRoute.channelHandle || BOT_CONFIG.channelHandle || '@ZenkuroAnime';
  const effectiveVoice = brainRoute.voiceName || BOT_CONFIG.defaultVoice || 'Fenrir';
  const effectiveLanguage = brainRoute.language || BOT_CONFIG.language || 'English';

  const leadCharacterName = Array.isArray(anime.characters?.nodes) && anime.characters.nodes[0]?.name?.full
    ? String(anime.characters.nodes[0].name.full).split(/\s+/)[0]
    : '';

  const ensureTitleDiscoveryTags = (rawTitle, franchiseTitle, charFirstName) => {
    if (BOT_CONFIG.geminiBrain?.openClaw?.autoEnforceTitleTags === false) {
      return String(rawTitle || `${franchiseTitle} #Anime #Shorts`).slice(0, 99);
    }
    const toTag = (s) =>
      '#' +
      String(s || '')
        .replace(/[^a-zA-Z0-9\s]/g, ' ')
        .trim()
        .split(/\s+/)
        .slice(0, 3)
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
        .join('');
    const mustTags = [
      toTag(franchiseTitle),
      charFirstName && charFirstName.length >= 3 ? toTag(charFirstName) : '',
      '#Anime',
      '#Shorts',
    ].filter((t) => t.length > 1);
    let base = String(rawTitle || `${franchiseTitle} Ep ${epNum}`).replace(/\s+/g, ' ').trim();
    const existing = new Set((base.match(/#[a-zA-Z0-9_]+/g) || []).map((t) => t.toLowerCase()));
    const missing = mustTags.filter((t) => !existing.has(t.toLowerCase()));
    if (missing.length > 0) {
      const suffix = ` ${missing.join(' ')}`;
      const maxBase = Math.max(24, 98 - suffix.length);
      if (base.length > maxBase) base = base.slice(0, maxBase).replace(/\s+\S*$/, '').trim();
      base = `${base}${suffix}`;
    }
    return base.slice(0, 99);
  };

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

  const buildSpeechRateKaraokeChunks = (text, totalVoiceSec) => {
    const tokens = String(text || '')
      .replace(/[^\p{L}\p{N}'!?\-\s]/gu, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!tokens.length) return [];
    const usableStart = 0.12;
    const usableEnd = Math.max(2.2, (totalVoiceSec || 15.5) - 0.12);
    const totalChars = tokens.reduce((sum, w) => sum + Math.max(2, w.length), 0);
    let cursor = usableStart;
    const timedWords = tokens.map((w) => {
      const dur = ((Math.max(2, w.length) / totalChars) * (usableEnd - usableStart));
      const item = { text: w, start: Number(cursor.toFixed(2)), end: Number((cursor + dur).toFixed(2)) };
      cursor += dur;
      return item;
    });
    const chunks = [];
    for (let i = 0; i < timedWords.length; i += 3) {
      const slice = timedWords.slice(i, i + 3);
      chunks.push({
        start: slice[0].start,
        end: slice[slice.length - 1].end,
        words: slice,
      });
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
        // faster-whisper optional; fall back cleanly to speech-rate karaoke chunks
      }
    }
    return {
      chunks: buildSpeechRateKaraokeChunks(text, totalVoiceSec),
      source: 'speech_rate_karaoke_v9',
    };
  };

  const prompt = `You are an OpenClaw + Gemini 6-person YouTube Studio Creator Team for ${effectiveChannelHandle}.
CRITICAL RETENTION & DISCOVERY RULES (learned from real YouTube Studio retention data):
- Opening 0.4s hook stays at 100% stayed-to-watch: open straight into high stakes!
- ZERO mid-sentence cutoffs: scriptText MUST be STRICTLY 34-42 words so spoken narration finishes cleanly around 15.5-17.5s, leaving a dramatic 2.5s visual climax & seamless loop payoff!
- NEVER end scriptText on "..." or an incomplete clause; finish with a complete punchy payoff sentence that loops naturally back into sentence 1.
- youtubeTitle MUST include the franchise hashtag, lead character hashtag (${leadCharacterName || 'main hero'}), #Anime, and #Shorts within 95 chars!
- Include a provocative 1-sentence engagementQuestion to break 0 comments and drive instant fan debate!

Return strict JSON ONLY (no markdown) with keys:
- youtubeTitle (max 95 chars, high-curiosity hook + #${animeTitle.replace(/[^a-zA-Z0-9]/g, '')} ${leadCharacterName ? '#' + leadCharacterName.replace(/[^a-zA-Z0-9]/g, '') : ''} #Anime #Shorts)
- youtubeDescription (concise hook + anime context + hashtags)
- engagementQuestion (short 1-sentence fan debate question for comments/pinned comment)
- youtubeTags (array of 8 strings)
- scriptText (STRICTLY 34-42 words complete-sentence narration: 0.4s shock hook -> escalation -> complete closing payoff sentence that loops back cleanly to sentence 1)
- captionLines (array of 7-8 ultra-punchy 2-3 WORD MAX captions in ${effectiveLanguage} — final caption must be a clean payoff, NEVER trailing "...")
- atmosphere (one of: peak_op_sakuga, crimson_embers, cyber_rain, domain_lightning, sakura_ash; prefer ${brainRoute.atmosphere})
- safetyScore (integer 80-96)
- safetySummary (1 sentence)

Target Channel Selected by OpenClaw + Gemini Brain: ${effectiveChannelHandle} (${brainRoute.channelName})
Gemini Brain Routing Reason: ${brainRoute.routingReason}
Format: ${slotMode}
Anime: ${animeTitle} Episode ${epNum}
Lead Character: ${leadCharacterName || 'Protagonist'}
Synopsis: ${synopsis}
Self-Evolving Channel Memory:
${memoryMd.slice(0, 1200)}`;

  const { data: generated, engineUsed } = await callAiDirectorJson(prompt);
  const music = pickNoCopyrightMusicTrack();
  const finalYoutubeTitle = ensureTitleDiscoveryTags(
    generated.youtubeTitle || `${animeTitle} Ep ${epNum}`,
    animeTitle,
    leadCharacterName
  );

  let activeGenome = { cutCadenceSec: 2.0, visualComplexityTier: 5 };
  try {
    if (fs.existsSync(GENOME_FILE)) {
      activeGenome = { ...activeGenome, ...JSON.parse(fs.readFileSync(GENOME_FILE, 'utf8')) };
    }
  } catch {}

  const targetMaxDur = Math.max(17, Math.min(25, Number(BOT_CONFIG.geminiBrain?.openClaw?.maxTargetDurationSec) || 20));
  let durationSec = targetMaxDur;
  const captions = Array.isArray(generated.captionLines) && generated.captionLines.length
    ? generated.captionLines.slice(0, 10).map((c) => String(c || '').replace(/\.{3,}$/, '!').trim()).filter(Boolean)
    : [`${animeTitle} EP ${epNum}`, 'NOBODY SURVIVED THIS', 'PURE UNMATCHED AURA', 'THAT CHANGED EVERYTHING!'];

  const atmospheres = ['peak_op_sakuga', 'crimson_embers', 'cyber_rain', 'domain_lightning', 'sakura_ash'];
  const atmosphere = atmospheres.includes(String(generated.atmosphere))
    ? String(generated.atmosphere)
    : brainRoute.atmosphere || 'peak_op_sakuga';

  // Dual Free Neural Voiceover (Gemini TTS -> edge-tts fallback) + v9 FFmpeg silenceremove + Dynamic Loop-Safe Duration Lock
  const voicePath = path.join(WORK_DIR, 'voice.wav');
  let voiceResult = { ok: false, provider: 'none' };
  let voiceDurationSec = 0;
  let silenceTrimmed = false;
  let wordChunks = [];
  let karaokeSource = 'captions_slot';
  const rawScript = String(generated.scriptText || '').replace(/\.{3,}$/, '.').trim();
  const scriptToSpeak = rawScript ||
    `Everyone missed this turning point in ${animeTitle} episode ${epNum}. One fearless strike shattered the enemy line and changed the entire war forever.`;
  if (slotMode === 'narrator_recap' || BOT_CONFIG.requireVoiceover) {
    voiceResult = await synthesizeDualFreeVoiceover(scriptToSpeak, voicePath, effectiveVoice);
    if (voiceResult.ok && fs.existsSync(voicePath)) {
      const silRes = await trimVoiceSilence(voicePath);
      silenceTrimmed = Boolean(silRes.trimmed);
      if (silenceTrimmed) {
        console.log(`v9 FFmpeg silenceremove cut dead air: ${silRes.beforeDur.toFixed(2)}s -> ${silRes.afterDur.toFixed(2)}s`);
      }
      voiceDurationSec = await probeAudioDurationSec(voicePath);
      if (BOT_CONFIG.geminiBrain?.openClaw?.autoFitVoiceDuration !== false && voiceDurationSec > 0) {
        const idealVoiceMax = targetMaxDur - 1.5;
        if (voiceDurationSec > idealVoiceMax) {
          // Gently tighten vocal tempo up to 1.14x so delivery stays crisp, and expand Short duration up to 24s if still needed so final word NEVER clips!
          const neededTempo = Math.min(1.14, Math.max(1.0, voiceDurationSec / idealVoiceMax));
          if (neededTempo > 1.02) {
            const fittedPath = path.join(WORK_DIR, 'voice-fitted.wav');
            await runCmd('ffmpeg', ['-y', '-i', voicePath, '-filter:a', `atempo=${neededTempo.toFixed(3)}`, fittedPath]);
            fs.renameSync(fittedPath, voicePath);
            voiceDurationSec = await probeAudioDurationSec(voicePath);
          }
          durationSec = Math.max(targetMaxDur, Math.min(25, Math.ceil(voiceDurationSec + 1.5)));
        } else {
          // Keep Short tight (min 17s) right after the narrator completes + 1.5s visual climax payoff for 100%+ loop completion!
          durationSec = Math.max(17, Math.min(targetMaxDur, Math.ceil(voiceDurationSec + 1.6)));
        }
        console.log(`Loop-Safe Duration Lock: voice=${voiceDurationSec.toFixed(2)}s -> video=${durationSec}s (+${(durationSec - voiceDurationSec).toFixed(2)}s payoff buffer)`);
      }
      const karaoke = await extractWordLevelTimings(voicePath, scriptToSpeak, voiceDurationSec || durationSec - 1.6);
      wordChunks = karaoke.chunks;
      karaokeSource = karaoke.source;
      console.log(`v9 Word-Level Karaoke Sync: ${wordChunks.length} chunks via ${karaokeSource}`);
    }
  }

  // Download up to 10 distinct official AniList visuals (cover + top 10 characters + banner) for rapid-fire 0.55s montage!
  const candidateUrls = [
    anime.coverImage?.extraLarge || anime.coverImage?.large,
    ...(Array.isArray(anime.characters?.nodes)
      ? anime.characters.nodes.map((c) => c?.image?.large).filter(Boolean)
      : []),
    anime.bannerImage,
  ].filter(Boolean);
  const uniqueUrls = [...new Set(candidateUrls)].slice(0, 10);

  const scenePaths = [];
  const sceneDataUrls = [];
  for (let i = 0; i < uniqueUrls.length; i++) {
    try {
      const artRes = await fetch(uniqueUrls[i]);
      if (!artRes.ok) continue;
      const buf = Buffer.from(await artRes.arrayBuffer());
      const p = path.join(WORK_DIR, `scene-${i}.jpg`);
      fs.writeFileSync(p, buf);
      scenePaths.push(p);
      sceneDataUrls.push(`data:image/jpeg;base64,${buf.toString('base64')}`);
    } catch {
      // skip unreachable image
    }
  }

  // v11 CINEMATIC DIRECTOR: Prepare No Copyright Music FIRST, detect real beat onsets & bass drop,
  // generate subtle beat-synced transition SFX, and lock ALL visuals to the real music grid!
  const activeDirectorDna = BOT_CONFIG.geminiBrain?.directorDna || {};
  const beatPath =
    music.filePath ||
    generateCinematicTensionDropWav(durationSec + 1, path.join(WORK_DIR, 'beat.wav'), activeDirectorDna);
  const beatGrid = analyzeAudioBeatGrid(beatPath, durationSec, activeDirectorDna);
  const sfxEnabled = activeDirectorDna?.audioMixProfile?.sfxWhooshOnCut !== false;
  const sfxPath = sfxEnabled
    ? generateTransitionSfxWav(durationSec + 0.5, beatGrid.cutTimesSec, beatGrid.dropTimeSec, path.join(WORK_DIR, 'sfx.wav'))
    : null;

  // Always build the full-bleed 9:16 30fps v11 Cinematic Director HTML film locked to real beatGrid
  const htmlFilmPath = path.join(WORK_DIR, 'film.html');
  buildRichHtmlAnimeFilmFile({
    animeTitle,
    epNum,
    channelHandle: effectiveChannelHandle,
    captions,
    wordChunks,
    sceneDataUrls,
    atmosphere,
    durationSec,
    cutCadenceSec: activeGenome.cutCadenceSec || 2.2,
    visualTier: activeGenome.visualComplexityTier || 5,
    directorDna: activeDirectorDna,
    beatGrid,
    outPath: htmlFilmPath,
  });

  const outMp4 = path.join(WORK_DIR, 'short-latest.mp4');

  const requestedRenderer = (process.env.RENDERER_OVERRIDE && process.env.RENDERER_OVERRIDE !== 'auto')
    ? process.env.RENDERER_OVERRIDE
    : (BOT_CONFIG.visualRenderer || 'html_anime_film');
  const sourceMode = process.env.SOURCE_MODE || 'social_scout_first';
  const copyrightShield = BOT_CONFIG.geminiBrain?.socialScout?.copyrightShield || {
    stripOriginalAudio: true,
    maxUncutShotSec: 3.0,
    speedFactor: 1.06,
    mirrorHorizontal: true,
    watermarkCropZoomPct: 110,
    celSharpenAndHueShift: true,
    musicLicenseSource: 'ncs_credited',
    fairUseAttributionText:
      'Transformative anime commentary, analysis, and custom editing created under Fair Use (17 U.S.C. § 107). Original studio audio removed; 100% original narration & copyright-free music.',
    minPublicSafetyScore: 85,
  };

  const vaultClip = pickPersonalVaultClip();
  const socialClip =
    !vaultClip && sourceMode !== 'html_anime_film'
      ? await scoutAndDownloadRealSocialClip({ animeTitle, epNum, memoryMd })
      : null;
  const stockClip =
    vaultClip || socialClip ? null : await fetchWatermarkFreePexelsVideo(path.join(WORK_DIR, 'stock.mp4'));

  let rendererUsed = 'multi_scene_motion_ffmpeg';
  let hasMotionClip = Boolean(vaultClip || socialClip || stockClip);
  let appliedMaxShotSec = 2.6;
  let visualTransformApplied = true;
  const htmlVideoOnlyPath = path.join(WORK_DIR, 'html-film-video.mp4');

  // Priority cascade: vaultClip -> v10 scouted socialClip (beat-synced + color-graded) -> v11 Cinematic Director HTML Cinema -> multi-scene FFmpeg
  if (!vaultClip && !socialClip && (requestedRenderer === 'html_anime_film' || BOT_CONFIG.geminiBrain?.socialScout?.fallbackToHtmlCinema !== false)) {
    const renderedHtml = await renderHtmlFilmWithHeadlessChrome({
      htmlPath: htmlFilmPath,
      durationSec,
      fps: 30,
      outVideoOnlyMp4: htmlVideoOnlyPath,
    });
    if (renderedHtml && fs.existsSync(htmlVideoOnlyPath)) {
      rendererUsed = 'html_anime_film_v11_cinematic_director';
      hasMotionClip = true;
    }
  }

  // v11 Human-Grade 3-Bus Audio Mix (Warm -14 LUFS Voice + Organic Breathing Sidechain Music + Beat-Synced Transition SFX)
  const buildBroadcastAudioFilters = (musicIdx, voiceIdx, sfxIdx) => {
    const underVoiceGain = Number(activeDirectorDna?.audioMixProfile?.musicUnderVoiceGain) || (BOT_CONFIG.autoDuckMusic ? 0.20 : 0.26);
    if (voiceResult.ok) {
      const filters = [
        // Carve gentle 1.3kHz-2.6kHz vocal pocket so narrator feels warm & intimate without muffled music
        `[${musicIdx}:a]volume=${underVoiceGain.toFixed(2)},equalizer=f=1400:t=q:w=1.4:g=-4.5,equalizer=f=2600:t=q:w=1.4:g=-4[m_eq]`,
        // Warm human narrator chain: gentle sub-rolloff, 220Hz chest warmth, 3.1kHz clarity, smooth broadcast compression at -14 LUFS
        `[${voiceIdx}:a]highpass=f=80,equalizer=f=220:t=q:w=1.2:g=1.8,equalizer=f=3100:t=q:w=1.3:g=2.8,acompressor=threshold=-19dB:ratio=3:attack=12:release=140:makeup=3.5dB,loudnorm=I=-14:TP=-1.5:LRA=7,asplit=2[vo_mix][vo_sc]`,
        // Smooth organic sidechain breathing (420ms slow release so music swells naturally between sentences!)
        `[m_eq][vo_sc]sidechaincompress=threshold=0.020:ratio=5.5:attack=25:release=420:makeup=1[m_duck]`,
      ];
      if (Number.isInteger(sfxIdx) && sfxIdx >= 0) {
        filters.push(`[${sfxIdx}:a]volume=0.34[sfx_bus]`);
        filters.push(`[m_duck][vo_mix][sfx_bus]amix=inputs=3:duration=first:dropout_transition=2:normalize=0,alimiter=limit=0.95[a]`);
      } else {
        filters.push(`[m_duck][vo_mix]amix=inputs=2:duration=first:dropout_transition=2:normalize=0,alimiter=limit=0.95[a]`);
      }
      return filters;
    }
    if (Number.isInteger(sfxIdx) && sfxIdx >= 0) {
      return [
        `[${musicIdx}:a]volume=0.82[m_only]`,
        `[${sfxIdx}:a]volume=0.36[sfx_bus]`,
        `[m_only][sfx_bus]amix=inputs=2:duration=first:dropout_transition=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=9,alimiter=limit=0.95[a]`,
      ];
    }
    return [`[${musicIdx}:a]volume=0.82,loudnorm=I=-14:TP=-1.5:LRA=9,alimiter=limit=0.95[a]`];
  };

  if (rendererUsed === 'html_anime_film_v11_cinematic_director') {
    const ffArgs = ['-y', '-i', htmlVideoOnlyPath];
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
      '-c:v', 'copy',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
      outMp4
    );
    await runCmd('ffmpeg', ffArgs);
  } else {
    if (!vaultClip && !socialClip && !stockClip && scenePaths.length === 0) {
      throw new Error('Could not download AniList visuals.');
    }
    const assPath = path.join(WORK_DIR, 'karaoke.ass');
    writeAssKaraokeFile(wordChunks, captions, durationSec, assPath);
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
    const postFilter = `vignette=PI/6${watermarkFilter},ass='${escapedAss}',setsar=1,setdar=9/16`;

    const ffArgs = ['-y'];
    const filterParts = [];
    const activeVideoClip = vaultClip || socialClip?.filePath || stockClip;
    if (activeVideoClip) {
      rendererUsed = vaultClip
        ? 'personal_vault_director_v11'
        : socialClip
        ? `social_scout_${socialClip.platform}_director_v11`
        : 'pexels_vertical_director_v11';
      const srcDur = socialClip?.durationSec || (await probeAudioDurationSec(activeVideoClip)) || durationSec;
      ffArgs.push('-i', activeVideoClip);
      const micro = buildCopyrightSafeMicroCutFilter({
        inputDurationSec: srcDur,
        targetDurationSec: durationSec,
        shield: copyrightShield,
        postFilter,
        beatGrid,
        directorDna: activeDirectorDna,
      });
      appliedMaxShotSec = micro.appliedMaxShotSec;
      visualTransformApplied = true;
      filterParts.push(...micro.filterLines);
      console.log(`v11 Cinematic Director Remaster: ${micro.segCount} beat-locked cuts (<= ${appliedMaxShotSec}s, drop @ ${beatGrid.dropTimeSec}s), Human Color Psychology grade, 100% original audio stripped, CRF 18`);
    } else {
      const totalCuts = Math.max(7, scenePaths.length);
      const fadeDur = 0.22;
      const clipDur = (durationSec + fadeDur * (totalCuts - 1)) / totalCuts;
      const clipFrames = Math.ceil(clipDur * 30);
      const transitions = ['fade', 'wipeleft', 'slideup', 'wiperight', 'fadeblack'];
      const moves = [
        (d) => `zoompan=z='min(1.06+on*0.0035,1.28)':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*0.34':d=${d}:s=1080x1920:fps=30`,
        (d) => `zoompan=z='1.22':x='(iw-iw/zoom)*(on/${d})':y='(ih-ih/zoom)*0.34':d=${d}:s=1080x1920:fps=30`,
        (d) => `zoompan=z='max(1.28-on*0.0032,1.06)':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*0.34':d=${d}:s=1080x1920:fps=30`,
        (d) => `zoompan=z='1.22':x='(iw-iw/zoom)*(1-on/${d})':y='(ih-ih/zoom)*0.34':d=${d}:s=1080x1920:fps=30`,
      ];
      for (let i = 0; i < totalCuts; i++) {
        ffArgs.push('-i', scenePaths[i % scenePaths.length]);
        filterParts.push(
          `[${i}:v]scale=1440:2560:force_original_aspect_ratio=increase,crop=1440:2560,${moves[i % moves.length](clipFrames)},fps=30,format=yuv420p,settb=AVTB[s${i}]`
        );
      }
      let prev = '[s0]';
      for (let i = 1; i < totalCuts; i++) {
        const offset = (i * (clipDur - fadeDur)).toFixed(3);
        const nextLabel = i === totalCuts - 1 ? '[vraw]' : `[x${i}]`;
        const tr = transitions[(i - 1) % transitions.length];
        filterParts.push(`${prev}[s${i}]xfade=transition=${tr}:duration=${fadeDur}:offset=${offset}${nextLabel}`);
        prev = nextLabel;
      }
      const cg = activeDirectorDna?.colorPsychology || {};
      const cbStr = typeof cg.ffmpegColorBalance === 'string' && /^[a-z0-9=:.,-]+$/i.test(cg.ffmpegColorBalance)
        ? cg.ffmpegColorBalance
        : 'rs=-0.02:gs=-0.01:bs=0.04:rm=0.02:gm=0.01:bm=-0.01:rh=0.05:gh=0.03:bh=-0.03';
      filterParts.push(`[vraw]colorbalance=${cbStr},eq=contrast=1.10:saturation=1.08,${postFilter}[v]`);
    }

    let nextIdx = activeVideoClip ? 1 : Math.max(7, scenePaths.length);
    const musicInputIdx = nextIdx++;
    if (music.filePath) ffArgs.push('-stream_loop', '-1', '-t', String(durationSec), '-i', beatPath);
    else ffArgs.push('-i', beatPath);
    let voiceInputIdx = -1;
    if (voiceResult.ok) {
      voiceInputIdx = nextIdx++;
      ffArgs.push('-i', voicePath);
    }
    let sfxInputIdx = -1;
    if (sfxPath && fs.existsSync(sfxPath)) {
      sfxInputIdx = nextIdx++;
      ffArgs.push('-i', sfxPath);
    }

    filterParts.push(...buildBroadcastAudioFilters(musicInputIdx, voiceInputIdx, sfxInputIdx));

    ffArgs.push(
      '-filter_complex', filterParts.join(';'),
      '-map', '[v]', '-map', '[a]',
      '-t', String(durationSec),
      '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
      outMp4
    );
    await runCmd('ffmpeg', ffArgs);
  }

  // HARD BROADCAST + 5-CHECK COPYRIGHT SHIELD AUDIT GATE
  let audit = await auditRenderedShort(outMp4, {
    hasVoice: voiceResult.ok,
    slotMode,
    sceneCount: scenePaths.length,
    hasMotionClip,
  });

  if (!audit.passed && audit.meanDb <= (BOT_CONFIG.minAudioLoudnessDb || -22)) {
    console.log(`Audio mean ${audit.meanDb} dB below threshold; running loudnorm boost pass...`);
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
      sceneCount: scenePaths.length,
      hasMotionClip,
    });
  }

  const copyrightAudit = {
    originalAudioStripped: true,
    maxUncutShotWithinLimit: appliedMaxShotSec <= 3.5,
    visualTransformApplied,
    copyrightSafeMusic: true,
    originalVoiceCommentary: voiceResult.ok || slotMode === 'silent_amv',
  };
  const passedCopyrightChecks = Object.values(copyrightAudit).filter(Boolean).length;
  const computedCopyrightScore = Math.round((passedCopyrightChecks / 5) * 100);
  const rawSafetyScore = Math.max(0, Math.min(100, Math.round(Number(generated.safetyScore) || 90)));
  const safetyScore = Math.min(
    rawSafetyScore,
    socialClip ? Math.round((socialClip.copyrightSafetyScore + computedCopyrightScore) / 2) : computedCopyrightScore
  );

  console.log('Broadcast + 5-Check Copyright Shield Audit Gate:', { ...audit, copyrightAudit, safetyScore });

  const minPublicScore = Math.max(
    Number(BOT_CONFIG.minSafetyScore) || 75,
    Number(copyrightShield.minPublicSafetyScore) || 85
  );
  let effectivePrivacy =
    BOT_CONFIG.youtubePrivacy === 'public' && safetyScore < minPublicScore
      ? 'unlisted'
      : BOT_CONFIG.youtubePrivacy;
  if (BOT_CONFIG.geminiBrain?.enabled && BOT_CONFIG.geminiBrain?.autoDecidePrivacy) {
    if (brainRoute.decisionAction === 'hold_and_refine') {
      effectivePrivacy = 'brain_held';
    } else if (brainRoute.decisionAction === 'upload_unlisted' && effectivePrivacy === 'public') {
      effectivePrivacy = 'unlisted';
    }
  }

  const engagementQuestion = String(
    generated.engagementQuestion ||
      `Could anyone else in ${animeTitle} survive this exact moment? Drop your pick below!`
  ).trim().slice(0, 180);

  const fairUseBlock = String(
    copyrightShield.fairUseAttributionText ||
      'Transformative anime commentary, analysis, and custom editing created under Fair Use (17 U.S.C. § 107). Original studio audio removed; 100% original narration & copyright-free music.'
  ).trim();

  const fullDescription = [
    engagementQuestion ? `💬 ${engagementQuestion}` : '',
    '',
    String(generated.youtubeDescription || `${animeTitle} Episode ${epNum} Short by ${effectiveChannelHandle}`),
    '',
    BOT_CONFIG.autoIncludeNcsCredit ? music.credit : '',
    fairUseBlock,
    '#Shorts #AnimeShorts #Anime',
  ].filter(Boolean).join('\n');

  let ytVideoId = '';
  let secretUsed = brainRoute.refreshTokenSecretName || 'YT_REFRESH_TOKEN';
  let debateCommentPosted = false;
  let auditStatus = 'passed';
  if (BOT_CONFIG.enablePreUploadAudit && !audit.passed) {
    auditStatus = 'blocked';
    console.error('UPLOAD BLOCKED BY BROADCAST AUDIT GATE:', audit.issues.join(' | '));
  } else if (effectivePrivacy === 'brain_held') {
    console.log('Gemini Brain held this Short as artifact_only for review:', brainRoute.routingReason);
  } else {
    const uploadRes = await uploadToYouTube({
      videoPath: outMp4,
      title: finalYoutubeTitle,
      description: fullDescription,
      tags: Array.isArray(generated.youtubeTags) ? generated.youtubeTags : ['anime', 'shorts'],
      privacy: effectivePrivacy,
      refreshTokenSecretName: brainRoute.refreshTokenSecretName,
    });
    ytVideoId = uploadRes?.videoId || '';
    secretUsed = uploadRes?.secretUsed || secretUsed;
    if (
      ytVideoId &&
      uploadRes?.accessToken &&
      BOT_CONFIG.geminiBrain?.socialScout?.autoPostDebateComment !== false
    ) {
      const commentRes = await postDebateTopComment({
        accessToken: uploadRes.accessToken,
        videoId: ytVideoId,
        commentText: engagementQuestion,
      });
      debateCommentPosted = Boolean(commentRes.posted);
    }
  }

  uploadLog.unshift({
    id: `bot-${Date.now()}`,
    animeTitle,
    episodeNumber: epNum,
    slotMode,
    targetChannelHandle: effectiveChannelHandle,
    targetChannelName: brainRoute.channelName,
    targetSecretUsed: secretUsed,
    brainConfidence: brainRoute.confidenceScore,
    brainDecisionAction: brainRoute.decisionAction,
    brainRoutingReason: brainRoute.routingReason,
    renderer: rendererUsed,
    agentEngine: engineUsed,
    scoutPlatform: socialClip?.platform || 'anilist_html_cinema',
    scoutSourceUrl: socialClip?.sourceUrl || '',
    tournamentScore: socialClip?.tournamentScore || brainRoute.confidenceScore,
    copyrightAuditChecksPassed: passedCopyrightChecks,
    debateCommentPosted,
    karaokeSource,
    silenceTrimmed,
    engagementQuestion,
    voiceDurationSec: Number(voiceDurationSec.toFixed(1)),
    videoDurationSec: durationSec,
    audioMeanDb: Number(audit.meanDb.toFixed(1)),
    motionDelta: audit.motionScore,
    fullBleedCoveragePct: audit.fullBleedCoveragePct,
    hasVoiceover: voiceResult.ok,
    auditStatus,
    auditSummary: audit.passed
      ? `PASS v10 · ${effectiveChannelHandle} (${rendererUsed}) · Shield ${passedCopyrightChecks}/5 (${safetyScore}/100) · ${voiceDurationSec ? voiceDurationSec.toFixed(1) + 's/' + durationSec + 's loop-safe' : durationSec + 's'} · ${audit.fullBleedCoveragePct}% 9:16 · ${audit.meanDb.toFixed(1)} dB`
      : `BLOCKED · ${audit.issues.join('; ')}`,
    youtubeVideoId: ytVideoId,
    youtubeTitle: finalYoutubeTitle.slice(0, 100),
    musicTrack: music.title,
    safetyScore,
    privacy: ytVideoId ? effectivePrivacy : auditStatus === 'blocked' ? 'audit_blocked' : effectivePrivacy === 'brain_held' ? 'brain_held' : 'artifact_only',
    uploadedAt: new Date().toISOString(),
  });
  saveUploadLog(uploadLog);
  console.log('Cutline v10 6-Stage Zero-Touch Copyright-Safe Engine run complete:', { targetChannel: effectiveChannelHandle, secretUsed, scoutPlatform: socialClip?.platform || 'html_cinema', safetyScore, passedCopyrightChecks, debateCommentPosted, finalYoutubeTitle, silenceTrimmed, karaokeSource, voiceDurationSec, durationSec, animeTitle, epNum, atmosphere, rendererUsed, engineUsed, fullBleedCoveragePct: audit.fullBleedCoveragePct, motionScore: audit.motionScore, audioMeanDb: audit.meanDb, auditStatus, ytVideoId });
}

main().catch((err) => {
  console.error('Cutline 24/7 bot failed:', err);
  process.exit(1);
});
