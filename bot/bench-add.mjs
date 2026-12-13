/**
 * ZENKURO Bench Queue CLI
 * Usage: npm run bench:add -- <mp4> <title>
 * Copies a finished MP4 into bench/, computes its SHA-256 hash, and appends an entry
 * to bench/manifest.json with approved: false for human review.
 */
import { addVideoToBenchManifest } from './v14-core.mjs';

const args = process.argv.slice(2);
const mp4Path = args[0];
const title = args.slice(1).join(' ').trim();

if (!mp4Path || !title) {
  console.error('Usage: npm run bench:add -- <path-to-mp4> <title>');
  process.exit(1);
}

try {
  const { entry, manifestPath } = addVideoToBenchManifest({ mp4Path, title });
  console.log(
    JSON.stringify(
      {
        ok: true,
        id: entry.id,
        filePath: entry.filePath,
        videoHash: entry.videoHash,
        approved: entry.approved,
        manifestPath,
        nextStep: 'Review the video in bench/, then flip approved to true in bench/manifest.json.',
      },
      null,
      2
    )
  );
} catch (err) {
  console.error('bench:add failed:', err?.message || err);
  process.exit(1);
}
