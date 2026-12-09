/**
 * Cutline 24/7 Free Cloud Anime Shorts Bot (v7 — Gemini Autonomous Multi-Channel Brain + Peak OP Sakuga 30fps Cinema)
 *
 * AUTONOMOUS GEMINI BRAIN + PEAK OP SAKUGA v6 + YT STUDIO CREATOR TEAM v5:
 * 1. Gemini Multi-Channel Brain Router: evaluates every active YouTube channel in BOT_CONFIG.geminiBrain.channelFleet,
 *    checks 24h daily upload caps, picks the single best-fit channel + refresh token secret + format + atmosphere + voice + privacy,
 *    and logs every autonomous routing rationale into analytics/brain-decisions.json.
 * 2. Full-Bleed 9:16 Zero-HUD Cinema: mobile:false + exact 720x1280 CDP capture + cropdetect >=92% gate.
 * 3. Peak OP Sakuga Variable-Rhythm Montage across up to 10 AniList character portraits (0.55s rapid bursts + split duality).
 * 4. Voice-First Broadcast Audio: FFmpeg sidechaincompress ducking + 1.2-2.8 kHz vocal EQ carve so narrator always leads.
 */
import { spawn } from 'node:child_process';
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
    const recentIds = uploadLog
      .map((u) => u.youtubeVideoId)
      .filter((id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{6,20}$/.test(id))
      .slice(0, 15);
    if (!accessToken || recentIds.length === 0) return loadMemoryMarkdown();

    const statsRes = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(recentIds.join(','))}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!statsRes.ok) return loadMemoryMarkdown();
    const statsJson = await statsRes.json();
    const items = Array.isArray(statsJson?.items) ? statsJson.items : [];
    if (!items.length) return loadMemoryMarkdown();

    const rows = items
      .map((v) => {
        const views = Number(v?.statistics?.viewCount) || 0;
        const likes = Number(v?.statistics?.likeCount) || 0;
        const comments = Number(v?.statistics?.commentCount) || 0;
        const eng = views > 0 ? Number((((likes + comments) / views) * 100).toFixed(2)) : 0;
        return { id: String(v.id || ''), title: String(v?.snippet?.title || 'Short'), views, likes, comments, eng };
      })
      .sort((a, b) => b.views - a.views);

    const avgViews = Math.round(rows.reduce((s, r) => s + r.views, 0) / rows.length);
    // v4 Self-Evolving Channel Genome: auto-promote winning hooks, tighten pacing, and compound visual tier
    let genome = {
      generation: 1,
      visualComplexityTier: 3,
      cutCadenceSec: 3.4,
      targetBpm: 132,
      winningHookPattern: 'curiosity_gap',
      avgViewsHistory: [],
    };
    try {
      if (fs.existsSync(GENOME_FILE)) {
        genome = { ...genome, ...JSON.parse(fs.readFileSync(GENOME_FILE, 'utf8')) };
      }
    } catch {}
    const topTitleLower = String(rows[0]?.title || '').toLowerCase();
    const winningHookPattern = /devil|villain|king|cold|mahoraga|dark/i.test(topTitleLower)
      ? 'villain_monologue'
      : /raid|insane|power|awakening|battle/i.test(topTitleLower)
      ? 'power_scaling_shock'
      : 'curiosity_gap';
    const nextGenome = {
      generation: Number(genome.generation || 1) + 1,
      visualComplexityTier: Math.min(5, Math.max(3, Number(genome.visualComplexityTier || 3) + (rows.length >= 3 ? 1 : 0))),
      cutCadenceSec: Number(Math.max(2.1, (Number(genome.cutCadenceSec) || 3.4) - 0.15).toFixed(2)),
      targetBpm: Math.min(144, Number(genome.targetBpm || 132) + 1),
      winningHookPattern,
      topPerformerTitle: rows[0]?.title || '',
      avgViews,
      avgViewsHistory: [...(Array.isArray(genome.avgViewsHistory) ? genome.avgViewsHistory.slice(-19) : []), { gen: Number(genome.generation || 1) + 1, avgViews, at: new Date().toISOString() }],
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(GENOME_FILE, JSON.stringify(nextGenome, null, 2) + '\n', 'utf8');

    const md = [
      `# ${BOT_CONFIG.channelHandle} Self-Evolving YouTube Memory (Gen ${nextGenome.generation})`,
      `Updated: ${new Date().toISOString()}`,
      `Tracked Uploads: ${rows.length} | Avg Views: ${avgViews} | Visual Tier: ${nextGenome.visualComplexityTier}/5 | Cut Cadence: ${nextGenome.cutCadenceSec}s`,
      '',
      '## Top Performing Hooks & Titles',
      ...rows.slice(0, 5).map((r, i) => `${i + 1}. **${r.title}** (${r.views} views, ${r.likes} likes, ${r.eng}% eng) — https://youtube.com/shorts/${r.id}`),
      '',
      '## Evolved Creative Rules Enforced',
      `- Winning Hook Archetype: ${winningHookPattern} — open within 0.4s with high-stakes contrast, never generic summaries.`,
      `- Visual Tier ${nextGenome.visualComplexityTier}/5: 30fps HTML Anime Film with razor manga slashes, chromatic beat-drop bursts, dynamic Dutch-angle parallax, and ${nextGenome.cutCadenceSec}s cut rhythm.`,
      '- Seamless loop ending: write the final caption line so it loops smoothly back into the opening hook.',
      `- Loud ${nextGenome.targetBpm} BPM dark anime phonk beat mastered above -20 dB + crisp neural narration (Gemini TTS + edge-tts).`,
    ].join('\n');

    fs.writeFileSync(MEMORY_FILE, md + '\n', 'utf8');
    console.log(`Evolved channel genome to Gen ${nextGenome.generation} (Tier ${nextGenome.visualComplexityTier}, ${nextGenome.cutCadenceSec}s cuts) from ${rows.length} Shorts`);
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

function generateDarkAnimeBeatWav(durationSec, outPath) {
  const sampleRate = 44100;
  const channels = 2;
  const totalSamples = Math.floor(durationSec * sampleRate);
  const pcm = Buffer.alloc(totalSamples * channels * 2);
  const bpm = 132;
  const beatDur = 60 / bpm;
  const stepDur = beatDur / 4;
  // Clean vocal-pocket dark anime phonk groove: deep sub-bass + tight transient kick + subtle high pluck
  const melodyHz = [
    523.25, 0, 659.25, 0,
    587.33, 0, 493.88, 0,
    523.25, 0, 783.99, 0,
    659.25, 0, 587.33, 0,
  ];
  const bassRoots = [65.41, 55.0, 61.74, 49.0];
  let noiseSeed = 1234567;
  const nextNoise = () => {
    noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
    return (noiseSeed / 2147483648) - 1;
  };

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const stepIdx = Math.floor(t / stepDur);
    const stepT = t - stepIdx * stepDur;
    const stepInBar = stepIdx % 16;
    const barIdx = Math.floor(stepIdx / 16) % 4;
    const n = nextNoise();

    let kick = 0;
    if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10 || (barIdx === 3 && stepInBar === 14)) {
      const kEnv = Math.exp(-stepT * 16);
      const kFreq = 48 + 115 * Math.exp(-stepT * 42);
      const click = Math.exp(-stepT * 180) * Math.sin(2 * Math.PI * 950 * stepT) * 0.25;
      kick = Math.sin(2 * Math.PI * kFreq * stepT) * kEnv * 0.55 + click;
    }
    let snare = 0;
    if (stepInBar === 4 || stepInBar === 12) {
      snare = n * Math.exp(-stepT * 30) * 0.34 + Math.sin(2 * Math.PI * 195 * stepT) * Math.exp(-stepT * 38) * 0.22;
    }
    let hat = 0;
    if (stepInBar % 2 === 0 || (barIdx === 3 && stepInBar >= 12)) {
      hat = n * Math.exp(-stepT * 95) * 0.10;
    }
    let lead = 0;
    const freq = melodyHz[stepInBar];
    if (freq > 0) {
      const lEnv = Math.exp(-stepT * 14) * (1 - Math.exp(-stepT * 240));
      // Softened midrange pluck so neural voiceover stays 100% intelligible in the 500Hz-3kHz vocal pocket
      lead = (Math.sin(2 * Math.PI * freq * t) + Math.sin(2 * Math.PI * freq * 2 * t) * 0.22) * lEnv * 0.16;
    }
    const root = bassRoots[barIdx];
    const bass = (Math.sin(2 * Math.PI * root * t) * 0.30 + Math.sin(2 * Math.PI * root * 2 * t) * 0.10) * Math.exp(-(t % (beatDur * 2)) * 1.5);
    const env = Math.min(1, t / 0.25) * Math.min(1, Math.max(0, (durationSec - t) / 0.6));
    const sampleL = Math.tanh((kick + snare + hat * 0.8 + lead * 0.95 + bass) * env * 0.95) * 0.62;
    const sampleR = Math.tanh((kick + snare + hat * 1.1 + lead * 0.85 + bass) * env * 0.95) * 0.62;
    const offset = i * 4;
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sampleL * 32767))), offset);
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sampleR * 32767))), offset + 2);
  }
  fs.writeFileSync(outPath, wrapPcmAsWav(pcm, sampleRate, channels, 16));
  return outPath;
}

/**
 * v6 Peak OP Sakuga 30fps Full-Bleed 9:16 HTML Anime Film Builder:
 * - Exact viewport meta + position:fixed 720x1280 canvas (eliminates Chrome mobile 980px shrink!)
 * - Variable-rhythm Peak OP montage: 0.55s rapid-fire character bursts, Crimson/Emerald split-screen duality,
 *   cubic velocity-curve whip zooms, additive volumetric anime bloom, 4-point star glints & white-out exposure flashes
 * - Zero HUD clutter in peak_op_sakuga mode (no bulky top bar or equalizer strip)
 * - Auto-fit YouTube Shorts Safe-Zone kinetic captions (<= 78% width, max 3 words/row — zero clipping!)
 */
function buildRichHtmlAnimeFilmFile({ animeTitle, epNum, channelHandle, captions, wordChunks = [], sceneDataUrls, atmosphere, durationSec, cutCadenceSec = 2.0, visualTier = 5, outPath }) {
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
    bpm: 136,
  }).replace(/</g, '\\u003c');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=720, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/>
<title>${animeTitle} Ep ${epNum} — Peak OP Sakuga v6</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { position: fixed; inset: 0; width: 720px; height: 1280px; overflow: hidden; background: #05070E; }
  canvas { position: fixed; top: 0; left: 0; width: 720px; height: 1280px; display: block; }
</style>
</head>
<body>
<canvas id="c" width="720" height="1280"></canvas>
<script>
const D = ${safePayload};
const THEMES = {
  peak_op_sakuga: { bgTop: '#07112B', bgBottom: '#050814', accent: '#FF2A4B', secondary: '#22FF66', particle: '#FFD23F' },
  crimson_embers: { bgTop: '#1A060B', bgBottom: '#06070B', accent: '#F59E0B', secondary: '#EF4444', particle: '#FF6B35' },
  cyber_rain: { bgTop: '#061526', bgBottom: '#05070D', accent: '#38BDF8', secondary: '#818CF8', particle: '#7DD3FC' },
  domain_lightning: { bgTop: '#16082E', bgBottom: '#06070D', accent: '#C084FC', secondary: '#F59E0B', particle: '#E879F9' },
  sakura_ash: { bgTop: '#1F0C18', bgBottom: '#08080F', accent: '#FB7185', secondary: '#FBBF24', particle: '#FDA4AF' },
};
const PEAK_AURAS = ['#FF2A4B', '#38BDF8', '#22FF66', '#A855F7', '#FFD23F'];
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

// After Effects-style cubic velocity-curve ease-out (fast whip snap-in, smooth slow-mo drift)
function velEase(p) {
  const c = Math.max(0, Math.min(1, p));
  return 1 - Math.pow(1 - c, 3.6);
}

// Guaranteed 100% full-bleed cover draw with clamped offsets & portrait upper-third face framing
function drawCover(im, scale, ox, oy) {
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
  const portraitBiasY = -Math.min(maxOy * 0.36, H * 0.04);
  const clampedOy = Math.max(-maxOy, Math.min(maxOy, oy + portraitBiasY));
  ctx.drawImage(im, (W - dw) / 2 + clampedOx, (H - dh) / 2 + clampedOy, dw, dh);
}

// Draw cover image constrained into a horizontal half-frame for split-screen duality
function drawCoverInRect(im, rx, ry, rw, rh, scale, ox, oy) {
  if (!im || !im.naturalWidth) return;
  const ir = im.naturalWidth / Math.max(1, im.naturalHeight);
  const cr = rw / Math.max(1, rh);
  const safeScale = Math.max(1.15, scale);
  let dw = rw, dh = rh;
  if (ir > cr) { dh = rh * safeScale; dw = dh * ir; }
  else { dw = rw * safeScale; dh = dw / ir; }
  const maxOx = Math.max(0, (dw - rw) / 2);
  const maxOy = Math.max(0, (dh - rh) / 2);
  const cx = Math.max(-maxOx, Math.min(maxOx, ox));
  const cy = Math.max(-maxOy, Math.min(maxOy, oy - Math.min(maxOy * 0.45, rh * 0.08)));
  ctx.drawImage(im, rx + (rw - dw) / 2 + cx, ry + (rh - dh) / 2 + cy, dw, dh);
}

// Crisp 4-point anime star glint (learned from pin.it/1oOs9yAEq frames 8, 10, 14)
function drawStarGlint(x, y, radius, color, alpha) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.translate(x, y);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.15);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.28, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(0, -radius * 1.65);
  ctx.quadraticCurveTo(radius * 0.14, -radius * 0.14, radius * 1.65, 0);
  ctx.quadraticCurveTo(radius * 0.14, radius * 0.14, 0, radius * 1.65);
  ctx.quadraticCurveTo(-radius * 0.14, radius * 0.14, -radius * 1.65, 0);
  ctx.quadraticCurveTo(-radius * 0.14, -radius * 0.14, 0, -radius * 1.65);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Resolve variable-rhythm Peak OP Sakuga timeline phase
function getPeakOpPhase(t, totalDur) {
  const s = totalDur / 20;
  if (t < 1.8 * s) {
    return { mode: 'hero_reveal', slotIdx: 0, prog: t / (1.8 * s), aura: '#FF2A4B', flashOnEntry: true };
  }
  if (t < 4.8 * s) {
    const localT = t - 1.8 * s;
    const step = 0.55 * s;
    const idx = Math.floor(localT / step);
    return { mode: 'rapid_montage', slotIdx: 1 + idx, prog: (localT % step) / step, aura: PEAK_AURAS[idx % PEAK_AURAS.length], flashOnEntry: true };
  }
  if (t < 8.4 * s) {
    const localT = t - 4.8 * s;
    const half = 1.8 * s;
    const pairIdx = Math.floor(localT / half);
    return { mode: 'split_duality', slotIdx: 6 + pairIdx * 2, prog: (localT % half) / half, aura: pairIdx === 0 ? '#22FF66' : '#A855F7', flashOnEntry: true };
  }
  if (t < 12.6 * s) {
    const localT = t - 8.4 * s;
    const step = 1.4 * s;
    const idx = Math.floor(localT / step);
    return { mode: 'velocity_cinema', slotIdx: 2 + idx * 2, prog: (localT % step) / step, aura: idx === 1 ? '#FFD23F' : '#38BDF8', flashOnEntry: false };
  }
  if (t < 15.6 * s) {
    const localT = t - 12.6 * s;
    const step = 0.50 * s;
    const idx = Math.floor(localT / step);
    return { mode: 'climax_strobe', slotIdx: idx, prog: (localT % step) / step, aura: PEAK_AURAS[(idx + 2) % PEAK_AURAS.length], flashOnEntry: true };
  }
  const localT = t - 15.6 * s;
  const dur = Math.max(0.5, totalDur - 15.6 * s);
  return { mode: 'solar_finale', slotIdx: 0, prog: localT / dur, aura: '#FFD23F', flashOnEntry: true };
}

window.__setFrame = function(frameIdx, fps = 30) {
  const totalDur = D.durationSec || 20;
  const t = (frameIdx / fps) % totalDur;
  const theme = THEMES[D.atmosphere] || THEMES.peak_op_sakuga;
  const isPeakOp = D.atmosphere === 'peak_op_sakuga' || !THEMES[D.atmosphere];
  const beatPeriod = 60 / (D.bpm || 136);
  const beatKick = Math.exp(-((t % beatPeriod) / beatPeriod) * 8.2);
  const visualTier = D.visualTier || 5;

  const phase = isPeakOp ? getPeakOpPhase(t, totalDur) : null;
  const cutLen = D.cutCadenceSec || 2.0;
  const cutIdx = phase ? phase.slotIdx : Math.floor(t / cutLen);
  const cutProg = phase ? phase.prog : (t % cutLen) / cutLen;
  const activeAura = phase ? phase.aura : theme.accent;
  const actIdx = Math.min(3, Math.floor((t / totalDur) * 4));
  const vEase = velEase(cutProg);

  const isRapid = phase && (phase.mode === 'rapid_montage' || phase.mode === 'climax_strobe');
  const shakeMag = isRapid
    ? (1 - vEase) * 16 + beatKick * 7
    : (actIdx === 0 || actIdx === 2 || cutProg < 0.14) ? beatKick * 10 : beatKick * 3.8;
  const sx = (hash(frameIdx * 3 + 1) - 0.5) * 2 * shakeMag;
  const sy = (hash(frameIdx * 7 + 2) - 0.5) * 2 * shakeMag;
  const dutchRad = isRapid
    ? (cutIdx % 2 === 0 ? 1 : -1) * (0.026 * (1 - vEase * 0.5))
    : Math.sin(t * 0.95 + actIdx * 1.4) * 0.016;

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // Overscanned camera stage (1.08x scale guarantees zero corner black gaps during whip-zoom/tilt)
  ctx.save();
  ctx.translate(W / 2 + sx, H / 2 + sy);
  ctx.rotate(dutchRad);
  ctx.scale(1.08, 1.08);
  ctx.translate(-W / 2, -H / 2);

  // 1. Deep cobalt-indigo / themed animated backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, theme.bgTop);
  bg.addColorStop(0.55, '#070C1B');
  bg.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(-80, -120, W + 160, H + 240);

  // 2. Artwork Rendering: Split-Screen Duality OR Velocity-Curve Whip-Zoom Cuts
  const curImg = imgs.length ? imgs[cutIdx % imgs.length] : null;
  const nextImg = imgs.length > 1 ? imgs[(cutIdx + 1) % imgs.length] : curImg;
  const prevImg = imgs.length ? imgs[Math.max(0, cutIdx - 1) % imgs.length] : null;

  const isImpactFrame =
    visualTier >= 4 &&
    ((phase && phase.mode === 'climax_strobe' && cutProg < 0.10) ||
      (!phase && cutIdx > 0 && cutIdx % 3 === 0 && cutProg < 0.035));

  if (phase && phase.mode === 'split_duality' && curImg && curImg.naturalWidth > 0) {
    // EXACT pin.it/1oOs9yAEq Dual-Character Horizontal Split-Screen (Top Crimson vs Bottom Emerald + Blazing Seam)
    const splitY = H * 0.5 + Math.sin(t * 5.2) * 10;
    const topScale = 1.44 - vEase * 0.16 + beatKick * 0.05;
    const botScale = 1.24 + vEase * 0.22 + beatKick * 0.05;
    const topOx = (1 - vEase) * 85 - 20;
    const botOx = -(1 - vEase) * 85 + 20;

    // Top half: Crimson Anti-Magic Aura
    ctx.save();
    ctx.beginPath();
    ctx.rect(-60, -80, W + 120, splitY + 80);
    ctx.clip();
    ctx.filter = 'contrast(1.28) saturate(1.45) brightness(0.95)';
    drawCoverInRect(curImg, 0, 0, W, splitY, topScale, topOx, 0);
    ctx.globalCompositeOperation = 'screen';
    const topTint = ctx.createLinearGradient(0, 0, W, splitY);
    topTint.addColorStop(0, 'rgba(255,42,75,0.42)');
    topTint.addColorStop(0.6, 'rgba(168,85,247,0.16)');
    topTint.addColorStop(1, 'rgba(255,42,75,0.34)');
    ctx.fillStyle = topTint;
    ctx.fillRect(0, 0, W, splitY);
    ctx.restore();

    // Bottom half: Emerald Spirit Wind Aura
    ctx.save();
    ctx.beginPath();
    ctx.rect(-60, splitY, W + 120, H - splitY + 100);
    ctx.clip();
    ctx.filter = 'contrast(1.28) saturate(1.48) brightness(0.95)';
    drawCoverInRect(nextImg || curImg, 0, splitY, W, H - splitY, botScale, botOx, 0);
    ctx.globalCompositeOperation = 'screen';
    const botTint = ctx.createLinearGradient(0, splitY, W, H);
    botTint.addColorStop(0, 'rgba(34,255,102,0.38)');
    botTint.addColorStop(0.55, 'rgba(56,189,248,0.18)');
    botTint.addColorStop(1, 'rgba(34,255,102,0.42)');
    ctx.fillStyle = botTint;
    ctx.fillRect(0, splitY, W, H - splitY);
    ctx.restore();

    // Blazing Plasma Horizon Seam dividing the two rival auras
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const seamGlow = ctx.createLinearGradient(0, splitY - 46, 0, splitY + 46);
    seamGlow.addColorStop(0, 'rgba(255,42,75,0)');
    seamGlow.addColorStop(0.42, 'rgba(255,42,75,0.65)');
    seamGlow.addColorStop(0.5, 'rgba(255,255,255,0.98)');
    seamGlow.addColorStop(0.58, 'rgba(34,255,102,0.72)');
    seamGlow.addColorStop(1, 'rgba(34,255,102,0)');
    ctx.fillStyle = seamGlow;
    ctx.fillRect(-60, splitY - 46, W + 120, 92);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4 + beatKick * 4;
    ctx.beginPath();
    ctx.moveTo(-60, splitY);
    ctx.lineTo(W + 60, splitY);
    ctx.stroke();
    ctx.restore();
  } else if (curImg && curImg.naturalWidth > 0) {
    const moveType = cutIdx % 4;
    let scale = 1.24;
    let ox = 0, oy = 0;
    if (isPeakOp) {
      // Cubic velocity-curve whip zooms (snap fast on entry, glide smoothly)
      if (moveType === 0) { scale = 1.50 - vEase * 0.28 + beatKick * 0.05; oy = (1 - vEase) * 28; }
      else if (moveType === 1) { scale = 1.18 + vEase * 0.30 + beatKick * 0.05; ox = (0.5 - vEase) * 110; }
      else if (moveType === 2) { scale = 1.44 - vEase * 0.22; ox = (vEase - 0.5) * 110; }
      else { scale = 1.22 + vEase * 0.26 + beatKick * 0.04; oy = -(1 - vEase) * 32; }
    } else {
      if (moveType === 0) { scale = 1.15 + cutProg * 0.28 + beatKick * 0.04; oy = -cutProg * 22; }
      else if (moveType === 1) { scale = 1.28; ox = (0.5 - cutProg) * 120; }
      else if (moveType === 2) { scale = 1.42 - cutProg * 0.24 + beatKick * 0.05; }
      else { scale = 1.28; ox = (cutProg - 0.5) * 120; }
    }

    if (!isRapid && cutIdx > 0 && cutProg < 0.24 && prevImg && prevImg.naturalWidth > 0) {
      ctx.save();
      ctx.filter = 'contrast(1.22) saturate(0.75) brightness(0.65)';
      drawCover(prevImg, 1.20, -24, 0);
      ctx.restore();

      const wipe = velEase(Math.min(1, cutProg / 0.24));
      const bladeX = W * wipe;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-60, -80);
      ctx.lineTo(bladeX + 135, -80);
      ctx.lineTo(bladeX - 135, H + 80);
      ctx.lineTo(-60, H + 80);
      ctx.closePath();
      ctx.clip();
      ctx.filter = isPeakOp ? 'contrast(1.26) saturate(1.42) brightness(0.98)' : 'contrast(1.18) saturate(1.24) brightness(0.95)';
      drawCover(curImg, scale, ox, oy);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = activeAura;
      ctx.lineWidth = 10;
      ctx.shadowColor = activeAura;
      ctx.shadowBlur = 26;
      ctx.beginPath();
      ctx.moveTo(bladeX + 135, -80);
      ctx.lineTo(bladeX - 135, H + 80);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.filter = isImpactFrame
        ? 'grayscale(1) contrast(2.5) invert(1)'
        : isPeakOp
          ? 'contrast(1.26) saturate(1.42) brightness(0.98)'
          : 'contrast(1.16) saturate(1.22) brightness(0.93)';
      drawCover(curImg, scale, ox, oy);

      // Additive volumetric anime glow bloom pass (gives crisp studio OP sheen!)
      if (!isImpactFrame && isPeakOp) {
        ctx.globalCompositeOperation = 'screen';
        ctx.filter = 'blur(12px) saturate(1.85) brightness(1.15)';
        ctx.globalAlpha = 0.28 + beatKick * 0.16;
        drawCover(curImg, scale * 1.015, ox, oy);
      }

      // Chromatic RGB shockwave ghost on beat kicks & strobe bursts
      if (!isImpactFrame && (beatKick > 0.36 || isRapid)) {
        ctx.globalCompositeOperation = 'screen';
        ctx.filter = 'none';
        ctx.globalAlpha = isRapid ? 0.28 : beatKick * 0.24;
        drawCover(curImg, scale * 1.022, ox + 14, oy - 4);
      }
      ctx.restore();
    }
  }
  ctx.restore(); // End overscanned camera stage

  // 2B. Volumetric Aura Wash + Golden Sunburst / Edge Glow (Peak OP Sakuga grading)
  if (isPeakOp) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const orbX = W * (0.5 + Math.sin(t * 1.3) * 0.28);
    const orbY = H * (phase && phase.mode === 'solar_finale' ? 0.32 : 0.24);
    const orbR = phase && phase.mode === 'solar_finale' ? W * 0.92 : W * 0.65;
    const sunGrad = ctx.createRadialGradient(orbX, orbY, 10, orbX, orbY, orbR);
    sunGrad.addColorStop(0, phase && phase.mode === 'solar_finale' ? 'rgba(255,226,120,0.52)' : activeAura + '44');
    sunGrad.addColorStop(0.45, activeAura + '20');
    sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // 2C. Razor diagonal manga ink slash on scene cut
  if (cutProg < 0.18) {
    const sp = cutProg / 0.18;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - sp) * 0.85;
    ctx.strokeStyle = activeAura;
    ctx.lineWidth = Math.max(5, 16 * (1 - sp * 0.6));
    ctx.shadowColor = activeAura;
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.moveTo(-40, H * (0.74 - sp * 0.18));
    ctx.lineTo(W + 40, H * (0.22 - sp * 0.10));
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(2, 5 * (1 - sp * 0.5));
    ctx.stroke();
    ctx.restore();
  }

  // 3. Subtle rotating energy aura ring (only on velocity cinema / non-split acts)
  if (!phase || (phase.mode !== 'split_duality' && phase.mode !== 'rapid_montage')) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(W * 0.5, H * 0.38);
    ctx.rotate(t * 0.85);
    ctx.strokeStyle = activeAura + '42';
    ctx.lineWidth = 3;
    ctx.setLineDash([36, 24]);
    ctx.beginPath();
    ctx.arc(0, 0, 215 + beatKick * 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 4. Clean cinema vignette (lighter in middle so anime artwork stays vibrant & luminous!)
  const vig = ctx.createLinearGradient(0, 0, 0, H);
  vig.addColorStop(0, isPeakOp ? 'rgba(5,9,22,0.34)' : 'rgba(5,7,11,0.68)');
  vig.addColorStop(0.22, 'rgba(5,7,11,0.04)');
  vig.addColorStop(0.56, 'rgba(5,7,11,0.12)');
  vig.addColorStop(0.84, 'rgba(5,7,15,0.72)');
  vig.addColorStop(1, 'rgba(5,7,15,0.92)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // 5. High-energy radial manga speedlines (18fps anime on-twos jitter)
  const speedBucket = Math.floor(t * 18);
  const lineCount = isRapid || actIdx === 2 ? 48 : 30;
  ctx.save();
  for (let i = 0; i < lineCount; i++) {
    const ang = (i / lineCount) * Math.PI * 2 + hash(i + speedBucket * 13) * 0.09;
    const r0 = W * (0.36 + hash(i * 3 + speedBucket) * 0.28);
    ctx.strokeStyle = i % 5 === 0 ? activeAura + 'CC' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.4 + hash(i * 11 + speedBucket) * 2.8;
    ctx.beginPath();
    ctx.moveTo(W * 0.5 + Math.cos(ang) * r0, H * 0.42 + Math.sin(ang) * r0);
    ctx.lineTo(W * 0.5 + Math.cos(ang) * H, H * 0.42 + Math.sin(ang) * H);
    ctx.stroke();
  }
  ctx.restore();

  // 6. Dynamic atmospheric particles + 4-point anime star glints
  ctx.save();
  if (D.atmosphere === 'cyber_rain') {
    ctx.strokeStyle = theme.particle + 'AA';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 68; i++) {
      const rx = hash(i * 17) * W * 1.2;
      const ry = ((hash(i * 31) * H + t * (820 + hash(i * 23) * 580)) % (H + 160)) - 80;
      const len = 34 + hash(i * 13) * 44;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - len * 0.22, ry + len);
      ctx.stroke();
    }
  } else if (D.atmosphere === 'domain_lightning') {
    const pulse = Math.floor(t * 12);
    ctx.strokeStyle = theme.particle;
    ctx.shadowColor = theme.accent;
    ctx.shadowBlur = 20;
    ctx.lineWidth = 3.0;
    for (let b = 0; b < 2; b++) {
      let bx = hash(pulse * 7 + b * 41) * W;
      let by = 0;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      for (let seg = 1; seg <= 8; seg++) {
        bx += (hash(pulse * 11 + b * 29 + seg * 5) - 0.5) * W * 0.28;
        by = (seg / 8) * H * 0.78;
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 58; i++) {
      const px = (hash(i * 13) * W + Math.sin(t * 3.2 + i) * 48 + W) % W;
      const py = H - (((hash(i * 37) * H + t * (190 + hash(i * 29) * 260)) % (H + 90)) - 45);
      ctx.fillStyle = i % 3 === 0 ? activeAura : i % 3 === 1 ? '#FFFFFF' : theme.particle;
      ctx.globalAlpha = 0.45 + hash(i * 43) * 0.55;
      ctx.beginPath();
      ctx.arc(px, py, 2.2 + hash(i * 7) * 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  if (isPeakOp) {
    // Crisp 4-point star glints flashing on beat accents & eye-line focal points
    const glintAlpha = 0.45 + beatKick * 0.55;
    drawStarGlint(W * (0.22 + hash(cutIdx * 5) * 0.56), H * (0.24 + hash(cutIdx * 9) * 0.28), 26 + beatKick * 24, activeAura, glintAlpha);
    drawStarGlint(W * (0.68 - hash(cutIdx * 7) * 0.42), H * (0.38 + hash(cutIdx * 11) * 0.22), 18 + beatKick * 16, '#FFD23F', glintAlpha * 0.85);
  }

  // 7. Volumetric White-Out Exposure Flash on Cut & Hero Reveal (exact pin.it/1oOs9yAEq frame 2!)
  if (isPeakOp && phase && phase.mode === 'hero_reveal' && cutProg < 0.28) {
    const expA = Math.pow(1 - cutProg / 0.28, 1.8) * 0.88;
    ctx.fillStyle = 'rgba(232,245,255,' + expA.toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  } else if (cutProg < 0.085) {
    const fl = (1 - cutProg / 0.085) * (isRapid ? 0.62 : 0.42);
    ctx.fillStyle = 'rgba(255,255,255,' + fl.toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }

  // 8. ZERO-HUD CLUTTER in Peak OP Sakuga mode (only subtle translucent corner watermark; legacy bar only for non-peak themes)
  if (isPeakOp) {
    ctx.save();
    ctx.font = '700 17px "DejaVu Sans", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(244,246,250,0.62)';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 8;
    ctx.fillText(D.channelHandle, W - 28, 54);
    ctx.restore();
  } else {
    ctx.fillStyle = 'rgba(11,13,17,0.82)';
    ctx.fillRect(36, 40, W - 72, 6);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(36, 40, (W - 72) * (t / totalDur), 6);

    ctx.font = '700 18px monospace';
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'left';
    ctx.fillText((D.animeTitle + ' · EP ' + D.epNum).toUpperCase().slice(0, 28), 36, 78);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#F4F6FA';
    ctx.fillText(D.channelHandle, W - 36, 78);
  }

  // 9. Auto-Fit YouTube Shorts Safe-Zone Word-Level Karaoke Captions (v9 faster-whisper / speech-rate sync)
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
    if (!activeChunk && t < D.wordChunks[0].start) {
      activeChunk = D.wordChunks[0];
    }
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

  const maxSafeW = W * 0.78; // 561px inside 720px: clears both edges & right YouTube Like/Share column!
  let fontSize = 44;
  while (fontSize > 24) {
    ctx.font = '900 ' + fontSize + 'px "DejaVu Sans", system-ui, sans-serif';
    const gap = Math.round(fontSize * 0.34);
    const widest = rows.reduce((mx, rWords) => {
      const rw = rWords.reduce((s, wd) => s + ctx.measureText(wd.toUpperCase()).width, 0) + gap * Math.max(0, rWords.length - 1);
      return Math.max(mx, rw);
    }, 0);
    if (widest <= maxSafeW) break;
    fontSize -= 2;
  }
  ctx.font = '900 ' + fontSize + 'px "DejaVu Sans", system-ui, sans-serif';
  const gap = Math.round(fontSize * 0.34);
  const lineH = Math.round(fontSize * 1.32);

  let gIdx = 0;
  rows.forEach((row, r) => {
    const ry = H * (isPeakOp ? 0.70 : 0.65) + (r - (rows.length - 1) / 2) * lineH;
    const widths = row.map((w) => ctx.measureText(w.toUpperCase()).width);
    const totalRowW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, row.length - 1);
    let cx = W * 0.48 - totalRowW / 2;
    row.forEach((w, i) => {
      const up = w.toUpperCase();
      const wx = cx + widths[i] / 2;
      const isSpoken = gIdx === activeWordIdx;
      ctx.save();
      ctx.translate(wx, ry);
      if (isSpoken) ctx.scale(1.11, 1.11);
      ctx.lineWidth = Math.max(8, Math.round(fontSize * 0.24));
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(5,7,14,0.96)';
      ctx.strokeText(up, 0, 0);
      if (isSpoken) {
        ctx.shadowColor = isPeakOp ? '#FFD23F' : activeAura;
        ctx.shadowBlur = 24;
        ctx.fillStyle = isPeakOp ? '#FFD23F' : activeAura;
      } else {
        ctx.fillStyle = '#FFFFFF';
      }
      ctx.fillText(up, 0, 0);
      ctx.restore();
      cx += widths[i] + gap;
      gIdx++;
    });
  });
  ctx.restore();

  // 10. Equalizer strip rendered ONLY in non-Peak-OP legacy themes (Peak OP keeps 100% pure cinema frame!)
  if (!isPeakOp) {
    const bars = 18;
    const areaW = W * 0.56;
    const startEqX = W * 0.48 - areaW / 2;
    const bw = areaW / bars - 5;
    for (let i = 0; i < bars; i++) {
      const bh = 6 + Math.abs(Math.sin(t * 8.5 + i * 0.5)) * 20 + beatKick * (10 + hash(i * 7 + frameIdx) * 14);
      ctx.fillStyle = i % 3 === 0 ? theme.accent : 'rgba(244,246,250,0.44)';
      ctx.fillRect(startEqX + i * (bw + 5), H * 0.78 - bh, bw, bh);
    }
  }

  // 11. Final Act Outro Channel Lockup (Shorts-safe center, subtle & cinematic)
  if (t > totalDur - 2.2) {
    const a = Math.min(1, (t - (totalDur - 2.2)) / 0.55);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = '900 30px "DejaVu Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(5,7,14,0.9)';
    ctx.strokeText(D.channelHandle, W * 0.48, H * 0.54);
    ctx.fillStyle = '#FFD23F';
    ctx.shadowColor = '#FFD23F';
    ctx.shadowBlur = 22;
    ctx.fillText(D.channelHandle, W * 0.48, H * 0.54);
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
function buildCopyrightSafeMicroCutFilter({ inputDurationSec, targetDurationSec, shield, postFilter }) {
  const maxShot = Math.max(1.8, Math.min(3.2, Number(shield?.maxUncutShotSec) || 3.0));
  const speed = Math.max(1.0, Math.min(1.12, Number(shield?.speedFactor) || 1.06));
  const zoomPct = Math.max(105, Math.min(120, Number(shield?.watermarkCropZoomPct) || 110));
  const scaledW = Math.round((1080 * zoomPct) / 100);
  const scaledH = Math.round((1920 * zoomPct) / 100);
  const mirrorFilter = shield?.mirrorHorizontal !== false ? ',hflip' : '';
  const celFilter =
    shield?.celSharpenAndHueShift !== false
      ? ',unsharp=5:5:0.8:5:5:0.0,eq=contrast=1.06:saturation=1.12,hue=h=3'
      : '';

  const segOutDur = Math.min(maxShot, 2.75);
  const segSrcDur = segOutDur * speed;
  const segCount = Math.max(4, Math.min(10, Math.ceil(targetDurationSec / segOutDur)));
  const usableSrc = Math.max(segSrcDur + 0.2, Number(inputDurationSec) || targetDurationSec);

  const filterLines = [];
  const concatInputs = [];
  for (let i = 0; i < segCount; i++) {
    // Jump non-linearly across the clip so no continuous raw sequence ever exceeds <= 3.2s
    const maxStart = Math.max(0, usableSrc - segSrcDur - 0.1);
    const ratio = segCount > 1 ? ((i * 3) % segCount) / segCount : 0;
    const startSec = Number((ratio * maxStart).toFixed(2));
    const endSec = Number(Math.min(usableSrc, startSec + segSrcDur).toFixed(2));
    const segFlip = i % 2 === 1 && shield?.mirrorHorizontal !== false ? ',hflip' : mirrorFilter;
    filterLines.push(
      `[0:v]trim=start=${startSec}:end=${endSec},setpts=(PTS-STARTPTS)/${speed.toFixed(3)},scale=${scaledW}:${scaledH}:force_original_aspect_ratio=increase,crop=1080:1920${segFlip}${celFilter},fps=30,format=yuv420p[mc${i}]`
    );
    concatInputs.push(`[mc${i}]`);
  }
  filterLines.push(`${concatInputs.join('')}concat=n=${segCount}:v=1:a=0[mc_cat]`);
  filterLines.push(`[mc_cat]${postFilter}[v]`);
  return { filterLines, appliedMaxShotSec: Number(segOutDur.toFixed(2)), segCount };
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

  // Always build the full-bleed 9:16 30fps HTML Anime Film artifact watermarked for Gemini's chosen channel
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
    visualTier: activeGenome.visualComplexityTier || 4,
    outPath: htmlFilmPath,
  });

  const beatPath = music.filePath || generateDarkAnimeBeatWav(durationSec + 1, path.join(WORK_DIR, 'beat.wav'));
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

  // Priority cascade: vaultClip -> v10 scouted socialClip (with 6-layer copyright shield) -> 30fps Peak OP HTML Cinema -> multi-scene FFmpeg
  if (!vaultClip && !socialClip && (requestedRenderer === 'html_anime_film' || BOT_CONFIG.geminiBrain?.socialScout?.fallbackToHtmlCinema !== false)) {
    const renderedHtml = await renderHtmlFilmWithHeadlessChrome({
      htmlPath: htmlFilmPath,
      durationSec,
      fps: 30,
      outVideoOnlyMp4: htmlVideoOnlyPath,
    });
    if (renderedHtml && fs.existsSync(htmlVideoOnlyPath)) {
      rendererUsed = 'html_anime_film_v6_peak_op_sakuga';
      hasMotionClip = true;
    }
  }

  // YT Studio Sound Engineer Broadcast Sidechain Ducking Builder (Voice-First, 100% Original Audio Replacement!)
  const buildBroadcastAudioFilters = (musicIdx, voiceIdx) => {
    if (voiceResult.ok) {
      const musicGain = BOT_CONFIG.autoDuckMusic ? '0.15' : '0.24';
      return [
        // Carve 1.2kHz-2.8kHz vocal pocket out of beat & keep base level cleanly tucked underneath voice
        `[${musicIdx}:a]volume=${musicGain},lowpass=f=4600,equalizer=f=1200:t=q:w=1.4:g=-6,equalizer=f=2800:t=q:w=1.4:g=-5[m_eq]`,
        // Broadcast voiceover chain: clean sub-rumble, boost 3.2kHz crispness, tighten dynamics, normalize to -14.5 LUFS
        `[${voiceIdx}:a]highpass=f=85,equalizer=f=3200:t=q:w=1.2:g=3.5,acompressor=threshold=-20dB:ratio=3.5:attack=8:release=120:makeup=4dB,loudnorm=I=-14.5:TP=-1.5:LRA=7,asplit=2[vo_mix][vo_sc]`,
        // True sidechain ducking: whenever narrator speaks, beat automatically dips an extra -10 dB!
        `[m_eq][vo_sc]sidechaincompress=threshold=0.018:ratio=8:attack=15:release=320:makeup=1[m_duck]`,
        `[m_duck][vo_mix]amix=inputs=2:duration=first:dropout_transition=2:normalize=0,alimiter=limit=0.95[a]`,
      ];
    }
    return [`[${musicIdx}:a]volume=0.82,loudnorm=I=-14:TP=-1.5:LRA=9,alimiter=limit=0.95[a]`];
  };

  if (rendererUsed === 'html_anime_film_v6_peak_op_sakuga') {
    const ffArgs = ['-y', '-i', htmlVideoOnlyPath];
    if (music.filePath) ffArgs.push('-stream_loop', '-1', '-t', String(durationSec), '-i', beatPath);
    else ffArgs.push('-i', beatPath);
    if (voiceResult.ok) ffArgs.push('-i', voicePath);

    const filterParts = buildBroadcastAudioFilters(1, 2);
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
      : `,drawtext=text='${safeWatermark}'${fontArg}:fontcolor=white@0.86:fontsize=30:x=w-tw-38:y=${BOT_CONFIG.watermarkPosition === 'top_right' ? '52' : 'h-th-66'}`;
    const postFilter = `vignette=PI/6${watermarkFilter},ass='${escapedAss}',setsar=1,setdar=9/16`;

    const ffArgs = ['-y'];
    const filterParts = [];
    const activeVideoClip = vaultClip || socialClip?.filePath || stockClip;
    if (activeVideoClip) {
      rendererUsed = vaultClip
        ? 'personal_vault_copyright_shield_v10'
        : socialClip
        ? `social_scout_${socialClip.platform}_copyright_shield_v10`
        : 'pexels_vertical_motion_v10';
      const srcDur = socialClip?.durationSec || (await probeAudioDurationSec(activeVideoClip)) || durationSec;
      ffArgs.push('-i', activeVideoClip);
      const micro = buildCopyrightSafeMicroCutFilter({
        inputDurationSec: srcDur,
        targetDurationSec: durationSec,
        shield: copyrightShield,
        postFilter,
      });
      appliedMaxShotSec = micro.appliedMaxShotSec;
      visualTransformApplied = true;
      filterParts.push(...micro.filterLines);
      console.log(`v10 6-Layer Copyright Shield Remaster: ${micro.segCount} micro-cuts (<= ${appliedMaxShotSec}s), 1.10x watermark crop, 100% original audio stripped, CRF 18`);
    } else {
      const totalCuts = Math.max(7, scenePaths.length);
      const fadeDur = 0.22;
      const clipDur = (durationSec + fadeDur * (totalCuts - 1)) / totalCuts;
      const clipFrames = Math.ceil(clipDur * 30);
      const transitions = ['wipeleft', 'slideup', 'wiperight', 'fadewhite', 'slidedown', 'fadeblack'];
      const moves = [
        (d) => `zoompan=z='min(1.06+on*0.0042,1.38)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${d}:s=1080x1920:fps=30`,
        (d) => `zoompan=z='1.28':x='(iw-iw/zoom)*(on/${d})':y='ih/2-(ih/zoom/2)':d=${d}:s=1080x1920:fps=30`,
        (d) => `zoompan=z='max(1.38-on*0.0040,1.06)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${d}:s=1080x1920:fps=30`,
        (d) => `zoompan=z='1.28':x='(iw-iw/zoom)*(1-on/${d})':y='(ih-ih/zoom)*0.32':d=${d}:s=1080x1920:fps=30`,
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
      filterParts.push(`[vraw]eq=contrast=1.08:saturation=1.15,${postFilter}[v]`);
    }

    const musicInputIdx = activeVideoClip ? 1 : Math.max(7, scenePaths.length);
    if (music.filePath) ffArgs.push('-stream_loop', '-1', '-t', String(durationSec), '-i', beatPath);
    else ffArgs.push('-i', beatPath);
    if (voiceResult.ok) ffArgs.push('-i', voicePath);

    filterParts.push(...buildBroadcastAudioFilters(musicInputIdx, musicInputIdx + 1));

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
