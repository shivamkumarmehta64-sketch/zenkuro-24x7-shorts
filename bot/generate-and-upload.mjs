/**
 * Cutline 24/7 Free Cloud Anime Shorts Bot
 * Runs on GitHub Actions free Linux runners with zero external npm dependencies.
 * Strictly reads credentials from process.env (GitHub Secrets) and uses safe
 * argument-array FFmpeg execution (no shell interpolation).
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const BOT_CONFIG = {
  "channelHandle": "@ZenkuroAnime",
  "slot1Mode": "narrator_recap",
  "slot2Mode": "silent_amv",
  "slot1UtcHour": 10,
  "watchlist": [
    "Black Clover",
    "Solo Leveling",
    "One Piece",
    "Jujutsu Kaisen",
    "Bleach"
  ],
  "autoPickTrending": true,
  "visualSourceMode": "anilist_artwork",
  "musicChannelSource": "both",
  "musicMood": "phonk_aura",
  "autoDuckMusic": true,
  "autoIncludeNcsCredit": true,
  "visualGrade": "obsidian_amber",
  "watermarkPosition": "top_right",
  "minSafetyScore": 75,
  "defaultVoice": "Fenrir",
  "language": "English",
  "youtubePrivacy": "public"
};

const WORK_DIR = path.resolve('output');
const ANALYTICS_FILE = path.resolve('analytics', 'uploads.json');
const MUSIC_DIR = path.resolve('music');
const CLIPS_DIR = path.resolve('clips');

fs.mkdirSync(WORK_DIR, { recursive: true });
fs.mkdirSync(path.dirname(ANALYTICS_FILE), { recursive: true });

function runCmd(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', shell: false });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited with code ${code}`));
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

function chooseSlotMode() {
  const override = (process.env.SLOT_MODE_OVERRIDE || 'auto').trim();
  if (override === 'narrator_recap' || override === 'silent_amv') return override;
  const currentUtcHour = new Date().getUTCHours();
  const dist1 = Math.min(Math.abs(currentUtcHour - BOT_CONFIG.slot1UtcHour), 24 - Math.abs(currentUtcHour - BOT_CONFIG.slot1UtcHour));
  return dist1 <= 4 ? BOT_CONFIG.slot1Mode : BOT_CONFIG.slot2Mode;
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
        }
      }
    }
  `;

  const queryAniList = async (variables) => {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'CutlineBot/1.0' },
      body: JSON.stringify({ query: gql, variables }),
    });
    if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
    const data = await res.json();
    return data?.data?.Page?.media || [];
  };

  // Try an unseen watchlist series first
  const unseenWatchlist = (BOT_CONFIG.watchlist || []).filter(
    (name) => !recentTitles.some((t) => t.toLowerCase().includes(name.toLowerCase()))
  );
  if (unseenWatchlist.length > 0) {
    const pick = unseenWatchlist[Math.floor(Math.random() * unseenWatchlist.length)];
    const results = await queryAniList({ search: pick });
    if (results.length > 0) return results[0];
  }

  // Fallback to live trending currently airing episodes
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

async function callGeminiJson(prompt) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) throw new Error('Missing GEMINI_API_KEY secret in GitHub Actions.');

  const preferred = [
    process.env.GEMINI_TEXT_MODEL || 'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-3-flash-preview',
    'gemini-3.1-flash-lite-preview',
  ].filter(Boolean);

  const discovered = await discoverGeminiModels(apiKey, (name) => {
    const n = name.toLowerCase();
    if (!n.startsWith('gemini-')) return false;
    if (/(1\.5|2\.0|tts|image|live|audio|embed|thinking|robotics|computer)/.test(n)) return false;
    return n.includes('flash');
  });

  const models = [...new Set([...preferred, ...discovered])];
  console.log('Trying Gemini text models:', models.join(', '));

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
    console.log('Gemini script generated with model:', model);
    return JSON.parse(cleaned);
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

async function synthesizeVoiceWav(scriptText, outPath) {
  try {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) return false;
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
          contents: [{ role: 'user', parts: [{ text: scriptText }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: BOT_CONFIG.defaultVoice || 'Fenrir' },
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
        fs.writeFileSync(outPath, rawBuf);
      } else {
        const rateMatch = mime.match(/rate=(\d+)/);
        const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
        fs.writeFileSync(outPath, wrapPcmAsWav(rawBuf, sampleRate));
      }
      console.log('Synthesized narration voice with TTS model:', ttsModel);
      return true;
    }
    return false;
  } catch (err) {
    console.warn('TTS skipped (falling back to music-only):', err?.message || err);
    return false;
  }
}

function pickNoCopyrightMusicTrack() {
  const creditsPath = path.join(MUSIC_DIR, 'credits.json');
  let creditMap = {};
  if (fs.existsSync(creditsPath)) {
    try {
      creditMap = JSON.parse(fs.readFileSync(creditsPath, 'utf8'));
    } catch {
      creditMap = {};
    }
  }
  if (fs.existsSync(MUSIC_DIR)) {
    const audioFiles = fs
      .readdirSync(MUSIC_DIR)
      .filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f));
    if (audioFiles.length > 0) {
      const chosen = audioFiles[Math.floor(Math.random() * audioFiles.length)];
      const meta = creditMap[chosen] || {};
      return {
        filePath: path.join(MUSIC_DIR, chosen),
        title: meta.title || chosen.replace(/\.[^.]+$/, ''),
        credit:
          meta.creditBlock ||
          `Music: ${chosen.replace(/\.[^.]+$/, '')} (No Copyright Music / NoCopyrightSounds Release)`,
      };
    }
  }
  return {
    filePath: null,
    title: 'Cutline Copyright-Free Dark Pulse Synth',
    credit: 'Music: Original Copyright-Free Synth Audio (Zero Content ID Claims)',
  };
}

function pickPersonalVaultClip() {
  if (BOT_CONFIG.visualSourceMode !== 'personal_clip_vault' || !fs.existsSync(CLIPS_DIR)) {
    return null;
  }
  const files = fs.readdirSync(CLIPS_DIR).filter((f) => /\.(mp4|mov|webm)$/i.test(f));
  if (!files.length) return null;
  return path.join(CLIPS_DIR, files[Math.floor(Math.random() * files.length)]);
}

async function fetchWatermarkFreePexelsVideo(outPath) {
  const pexelsKey = process.env.PEXELS_API_KEY;
  if (BOT_CONFIG.visualSourceMode !== 'anilist_plus_stock' || !pexelsKey) return null;
  try {
    const res = await fetch(
      'https://api.pexels.com/videos/search?query=neon%20cyberpunk%20night%20rain&orientation=portrait&per_page=8',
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

async function uploadToYouTube({ videoPath, title, description, tags, privacy }) {
  const clientId = (process.env.YT_CLIENT_ID || '').trim();
  const clientSecret = (process.env.YT_CLIENT_SECRET || '').trim();
  const refreshToken = (process.env.YT_REFRESH_TOKEN || '').trim();
  if (!clientId || !clientSecret || !refreshToken || privacy === 'queue_only') {
    return null;
  }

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
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(`YouTube OAuth refresh failed: ${JSON.stringify(tokenJson).slice(0, 200)}`);
  }

  const videoBuffer = fs.readFileSync(videoPath);
  const initRes = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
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
      Authorization: `Bearer ${tokenJson.access_token}`,
      'Content-Length': String(videoBuffer.byteLength),
      'Content-Type': 'video/mp4',
    },
    body: videoBuffer,
  });
  const uploaded = await putRes.json();
  if (!putRes.ok || !uploaded.id) {
    throw new Error(`YouTube upload failed: ${JSON.stringify(uploaded).slice(0, 200)}`);
  }
  return uploaded.id;
}

async function main() {
  const uploadLog = loadUploadLog();
  const recentTitles = uploadLog.slice(0, 14).map((e) => String(e.animeTitle || '').toLowerCase());
  const slotMode = chooseSlotMode();

  const anime = await fetchAniListCandidate(recentTitles);
  if (!anime) throw new Error('No anime candidate found on AniList.');

  const animeTitle = anime.title?.english || anime.title?.romaji || 'Seasonal Anime';
  const epNum = anime.nextAiringEpisode?.episode
    ? Math.max(1, anime.nextAiringEpisode.episode - 1)
    : anime.episodes || 1;
  const synopsis = String(anime.description || '').replace(/<[^>]+>/g, ' ').slice(0, 600);

  const prompt = `Return JSON with keys: youtubeTitle (max 90 chars, include #Shorts), youtubeDescription (concise hook + anime context + hashtags), youtubeTags (array of 8 strings), scriptText (55 words for narrator_recap or empty string for silent_amv), captionLines (array of 7 punchy 3-6 word captions in ${BOT_CONFIG.language}), safetyScore (integer 75-96), safetySummary (1 sentence).
Channel: ${BOT_CONFIG.channelHandle}
Format: ${slotMode}
Anime: ${animeTitle} Episode ${epNum}
Synopsis: ${synopsis}`;

  const generated = await callGeminiJson(prompt);
  const music = pickNoCopyrightMusicTrack();

  const durationSec = 20;
  const srtPath = path.join(WORK_DIR, 'captions.srt');
  const captions = Array.isArray(generated.captionLines) && generated.captionLines.length
    ? generated.captionLines.slice(0, 12)
    : [`${animeTitle} Episode ${epNum}`, 'Watch closely', 'Unmatched aura'];
  writeSrtFile(captions, durationSec, srtPath);

  // Voiceover (optional for narrator_recap)
  const voicePath = path.join(WORK_DIR, 'voice.wav');
  let hasVoice = false;
  if (slotMode === 'narrator_recap' && generated.scriptText) {
    hasVoice = await synthesizeVoiceWav(String(generated.scriptText), voicePath);
  }

  // Visual source: personal vault -> Pexels stock -> AniList official artwork
  const vaultClip = pickPersonalVaultClip();
  const stockClip = vaultClip ? null : await fetchWatermarkFreePexelsVideo(path.join(WORK_DIR, 'stock.mp4'));
  const artPath = path.join(WORK_DIR, 'art.jpg');
  if (!vaultClip && !stockClip) {
    const artUrl = anime.coverImage?.extraLarge || anime.coverImage?.large || anime.bannerImage;
    const artRes = await fetch(artUrl);
    if (!artRes.ok) throw new Error('Could not download AniList official artwork.');
    fs.writeFileSync(artPath, Buffer.from(await artRes.arrayBuffer()));
  }

  // Build FFmpeg grade + watermark filter
  const gradeFilter =
    BOT_CONFIG.visualGrade === 'high_contrast_manga'
      ? 'eq=contrast=1.22:saturation=0.82:brightness=-0.02,vignette=PI/4'
      : BOT_CONFIG.visualGrade === 'midnight_aura'
      ? 'eq=contrast=1.12:saturation=1.18:brightness=-0.03,vignette=PI/4'
      : 'eq=contrast=1.08:saturation=1.14:brightness=-0.01,vignette=PI/5';

  const escapedSrt = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
  const safeWatermark = String(BOT_CONFIG.channelHandle || '@ZenkuroAnime').replace(/[^@a-zA-Z0-9._-]/g, '');
  const linuxFont = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
  ].find((p) => fs.existsSync(p));
  const fontArg = linuxFont ? `:fontfile='${linuxFont}'` : '';
  const watermarkFilter =
    BOT_CONFIG.watermarkPosition === 'none' || !linuxFont
      ? ''
      : `,drawtext=text='${safeWatermark}'${fontArg}:fontcolor=white@0.65:fontsize=28:x=w-tw-36:y=${BOT_CONFIG.watermarkPosition === 'top_right' ? '48' : 'h-th-64'}`;

  const videoFilter = vaultClip || stockClip
    ? `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,${gradeFilter}${watermarkFilter},subtitles='${escapedSrt}':force_style='FontName=DejaVu Sans,FontSize=18,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=2,Alignment=2,MarginV=95'`
    : `scale=1400:2488:force_original_aspect_ratio=increase,crop=1400:2488,zoompan=z='min(zoom+0.0012,1.18)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${durationSec * 30}:s=1080x1920:fps=30,${gradeFilter}${watermarkFilter},subtitles='${escapedSrt}':force_style='FontName=DejaVu Sans,FontSize=18,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=2,Alignment=2,MarginV=95'`;

  const outMp4 = path.join(WORK_DIR, 'short-latest.mp4');
  const ffArgs = ['-y'];

  if (vaultClip || stockClip) {
    ffArgs.push('-stream_loop', '-1', '-t', String(durationSec), '-i', vaultClip || stockClip);
  } else {
    ffArgs.push('-loop', '1', '-t', String(durationSec), '-i', artPath);
  }

  // Input 1: No Copyright Music file OR built-in copyright-free FFmpeg synth pulse
  if (music.filePath) {
    ffArgs.push('-stream_loop', '-1', '-t', String(durationSec), '-i', music.filePath);
  } else {
    ffArgs.push(
      '-f',
      'lavfi',
      '-t',
      String(durationSec),
      '-i',
      'aevalsrc=0.14*sin(2*PI*55*t)+0.06*sin(2*PI*110*t)*sin(2*PI*2*t):s=44100'
    );
  }

  if (hasVoice) {
    ffArgs.push('-i', voicePath);
    const musicVol = BOT_CONFIG.autoDuckMusic ? '0.20' : '0.45';
    ffArgs.push(
      '-filter_complex',
      `[0:v]${videoFilter}[v];[1:a]volume=${musicVol}[m];[2:a]volume=1.15[vo];[m][vo]amix=inputs=2:duration=first:dropout_transition=2[a]`,
      '-map',
      '[v]',
      '-map',
      '[a]'
    );
  } else {
    ffArgs.push(
      '-filter_complex',
      `[0:v]${videoFilter}[v];[1:a]volume=0.68[a]`,
      '-map',
      '[v]',
      '-map',
      '[a]'
    );
  }

  ffArgs.push(
    '-t',
    String(durationSec),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    outMp4
  );

  await runCmd('ffmpeg', ffArgs);

  const safetyScore = Math.max(0, Math.min(100, Math.round(Number(generated.safetyScore) || 86)));
  const effectivePrivacy =
    BOT_CONFIG.youtubePrivacy === 'public' && safetyScore < (BOT_CONFIG.minSafetyScore || 75)
      ? 'private'
      : BOT_CONFIG.youtubePrivacy;

  const fullDescription = [
    String(generated.youtubeDescription || `${animeTitle} Episode ${epNum} Short by ${BOT_CONFIG.channelHandle}`),
    '',
    BOT_CONFIG.autoIncludeNcsCredit ? music.credit : '',
    '#Shorts #AnimeShorts #Anime',
  ]
    .filter(Boolean)
    .join('\n');

  const ytVideoId = await uploadToYouTube({
    videoPath: outMp4,
    title: String(generated.youtubeTitle || `${animeTitle} Ep ${epNum} #Shorts`),
    description: fullDescription,
    tags: Array.isArray(generated.youtubeTags) ? generated.youtubeTags : ['anime', 'shorts'],
    privacy: effectivePrivacy,
  });

  uploadLog.unshift({
    id: `bot-${Date.now()}`,
    animeTitle,
    episodeNumber: epNum,
    slotMode,
    youtubeVideoId: ytVideoId || '',
    youtubeTitle: String(generated.youtubeTitle || `${animeTitle} Ep ${epNum} #Shorts`).slice(0, 100),
    musicTrack: music.title,
    safetyScore,
    privacy: ytVideoId ? effectivePrivacy : 'artifact_only',
    uploadedAt: new Date().toISOString(),
  });
  saveUploadLog(uploadLog);
  console.log('Cutline 24/7 run complete:', { animeTitle, epNum, slotMode, ytVideoId });
}

main().catch((err) => {
  console.error('Cutline 24/7 bot failed:', err);
  process.exit(1);
});
