/**
 * ZENKURO Weekly Analytics & Director DNA Diversity-Capped Optimizer
 * Updates analytics/director-dna.json with performance weights capped so
 * the channel can NEVER collapse into a single repeated template.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  updateDirectorDnaWithDiversityCap,
  sendTelegramAlert,
  isKillSwitchPaused,
} from './v14-core.mjs';

const CONFIG_FILE = path.resolve('bot', 'config.json');
const UPLOADS_FILE = path.resolve('analytics', 'uploads.json');
const DNA_FILE = path.resolve('analytics', 'director-dna.json');
const DRY_RUN = String(process.env.DRY_RUN || '').toLowerCase() === 'true' || process.argv.includes('--dry-run');

function readJsonSafe(p, fallback) {
  try {
    return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fallback;
  } catch {
    return fallback;
  }
}

async function main() {
  if (isKillSwitchPaused(process.env)) {
    console.log('PAUSED=true — skipping weekly analytics optimization.');
    return;
  }
  const cfg = readJsonSafe(CONFIG_FILE, {});
  const uploadLog = readJsonSafe(UPLOADS_FILE, []);
  const currentDna = readJsonSafe(DNA_FILE, {});
  const maxFormatWeight = Number(cfg?.weeklyAnalytics?.maxFormatWeight || 0.35);
  const minFormatWeight = Number(cfg?.weeklyAnalytics?.minFormatWeight || 0.08);

  const nextDna = updateDirectorDnaWithDiversityCap({
    directorDna: currentDna,
    uploadLog,
    maxFormatWeight,
    minFormatWeight,
  });

  if (!DRY_RUN) {
    fs.mkdirSync(path.dirname(DNA_FILE), { recursive: true });
    fs.writeFileSync(DNA_FILE, JSON.stringify(nextDna, null, 2) + '\n', 'utf8');
  }

  const weightsText = Object.entries(nextDna.formatWeights || {})
    .map(([k, v]) => `${k}=${Math.round(Number(v) * 100)}%`)
    .join(', ');

  await sendTelegramAlert({
    title: 'Zenkuro Weekly Analytics',
    message: `Updated director-dna.json (cap ${Math.round(maxFormatWeight * 100)}%): ${weightsText}`,
    urgent: false,
    dryRun: DRY_RUN,
  });

  console.log(JSON.stringify({ ok: true, dryRun: DRY_RUN, formatWeights: nextDna.formatWeights }, null, 2));
}

main().catch((err) => {
  console.error('Weekly analytics failed:', err?.message || err);
  process.exit(1);
});
