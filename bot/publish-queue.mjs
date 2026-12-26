// ZENKURO approval-by-push YouTube publisher.
// Runs only when bench/upload-queue.json is pushed (after user approval) or manually dispatched.
// Idempotent: entries with published:true are skipped.
import fs from 'node:fs';
import path from 'node:path';

const QUEUE_FILE = path.resolve('bench', 'upload-queue.json');
const EXPECTED_CHANNEL_ID = 'UCHZtyjEhdx6MFqo7HDt4Sfw';

const { YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN } = process.env;
if (!YT_CLIENT_ID || !YT_CLIENT_SECRET || !YT_REFRESH_TOKEN) {
  console.error('Missing YouTube secrets in environment.');
  process.exit(1);
}

async function getAccessToken() {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: YT_CLIENT_ID,
      client_secret: YT_CLIENT_SECRET,
      refresh_token: YT_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error(`Token refresh failed: ${res.status}`);
  return data.access_token;
}

async function verifyChannel(token) {
  const res = await fetch('https://www.googleapis.com/youtube/v3/channels?part=id&mine=true', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  const id = data?.items?.[0]?.id;
  if (id !== EXPECTED_CHANNEL_ID) throw new Error(`Channel mismatch: got ${id || 'none'}`);
  console.log(`Channel verified: ${id}`);
}

async function uploadVideo(token, item) {
  const dl = await fetch(item.url);
  if (!dl.ok) throw new Error(`Download failed for ${item.id}: ${dl.status}`);
  const buf = Buffer.from(await dl.arrayBuffer());
  console.log(`${item.id}: downloaded ${buf.length} bytes`);

  const meta = {
    snippet: {
      title: String(item.title).slice(0, 100),
      description: item.description || '',
      tags: item.tags || [],
      categoryId: '24',
    },
    status: (() => {
      const publishAt = item.publishAt ? new Date(item.publishAt) : null;
      if (publishAt && !Number.isNaN(publishAt.getTime()) && publishAt.getTime() > Date.now()) {
        // YouTube native scheduling: private + publishAt, auto-public at that time.
        return {
          privacyStatus: 'private',
          publishAt: publishAt.toISOString(),
          madeForKids: false,
          selfDeclaredMadeForKids: false,
        };
      }
      return {
        privacyStatus: item.privacyStatus || 'public',
        madeForKids: false,
        selfDeclaredMadeForKids: false,
      };
    })(),
  };

  const init = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Upload-Content-Type': 'video/mp4',
        'X-Upload-Content-Length': String(buf.length),
      },
      body: JSON.stringify(meta),
    }
  );
  if (!init.ok) throw new Error(`Upload init failed for ${item.id}: ${init.status} ${await init.text()}`);
  const sessionUrl = init.headers.get('location');
  if (!sessionUrl) throw new Error(`No upload session URL for ${item.id}`);

  const put = await fetch(sessionUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(buf.length) },
    body: buf,
  });
  const data = await put.json().catch(() => ({}));
  if (!put.ok || !data.id) throw new Error(`Upload failed for ${item.id}: ${put.status} ${JSON.stringify(data).slice(0, 300)}`);
  return data.id;
}

const queue = JSON.parse(fs.readFileSync(QUEUE_FILE, 'utf8'));
const items = Array.isArray(queue) ? queue : queue.videos || [];
const pending = items.filter((i) => !i.published);
if (!pending.length) { console.log('Nothing pending.'); process.exit(0); }

const token = await getAccessToken();
await verifyChannel(token);

let failures = 0;
for (const item of pending) {
  try {
    const videoId = await uploadVideo(token, item);
    item.published = true;
    item.videoId = videoId;
    item.publishedAt = new Date().toISOString();
    console.log(`${item.publishAt ? 'Scheduled' : 'Published'} ${item.id}${item.publishAt ? ' for ' + item.publishAt : ''}: https://www.youtube.com/shorts/${videoId}`);
  } catch (err) {
    failures++;
    item.lastError = String(err.message || err).slice(0, 300);
    console.error(`Failed ${item.id}: ${item.lastError}`);
  }
  fs.writeFileSync(QUEUE_FILE, JSON.stringify(Array.isArray(queue) ? items : { ...queue, videos: items }, null, 2) + '\n');
}
process.exit(failures ? 1 : 0);
