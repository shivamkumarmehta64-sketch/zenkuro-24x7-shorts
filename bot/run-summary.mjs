/**
 * ZENKURO Post-Run Silent-Failure Telegram Reporter
 * Always runs after generate/publish (if: always()) and sends ONE Telegram summary:
 * - Published: title + YouTube URL
 * - NOT uploaded: outcomeCode, score, first 3 technicalIssues, whether a voiceover was generated
 * - Stale (> 60 minutes): states that the run was paused or skipped
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildRunSummaryTelegramPayload, sendTelegramAlert } from './v14-core.mjs';

const UPLOADS_FILE = path.resolve('analytics', 'uploads.json');
const REVIEW_REPORT_FILE = path.resolve('output', 'review-report.json');
const DRY_RUN = String(process.env.DRY_RUN || '').toLowerCase() === 'true' || process.argv.includes('--dry-run');

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function main() {
  const uploadLog = readJsonSafe(UPLOADS_FILE, []);
  const reviewReport = readJsonSafe(REVIEW_REPORT_FILE, null);
  const payload = buildRunSummaryTelegramPayload({
    uploadLog,
    reviewReport,
    nowMs: Date.now(),
    staleMinutes: 60,
  });

  const telegram = await sendTelegramAlert({
    title: payload.title,
    message: payload.message,
    urgent: payload.urgent,
    dryRun: DRY_RUN,
  });

  console.log(JSON.stringify({ ok: true, dryRun: DRY_RUN, summary: payload, telegram }, null, 2));
}

main().catch((err) => {
  console.error('Run summary reporter error:', err?.message || err);
  process.exit(0);
});
