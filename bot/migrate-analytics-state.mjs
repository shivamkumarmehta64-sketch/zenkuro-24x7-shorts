/**
 * ZENKURO Cutline v14 — Analytics State Backup & Decontamination Migrator
 * Usage: npm run migrate-state
 *
 * 1. Backs up existing analytics JSON/Markdown state into analytics/backups/backup-<timestamp>/
 * 2. Cross-checks analytics/uploads.json against analytics/director-dna.json
 * 3. Strips any bot-uploaded video IDs misclassified as human Shorts
 * 4. Initializes the 3 separated learning memory stores without deleting historical data
 */
import fs from 'node:fs';
import path from 'node:path';
import { decontaminateDirectorDna } from './v14-core.mjs';

const ANALYTICS_DIR = path.resolve('analytics');
const BACKUPS_DIR = path.join(ANALYTICS_DIR, 'backups');
const UPLOADS_FILE = path.join(ANALYTICS_DIR, 'uploads.json');
const DIRECTOR_DNA_FILE = path.join(ANALYTICS_DIR, 'director-dna.json');
const MEMORY_MD_FILE = path.join(ANALYTICS_DIR, 'memory.md');

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function main() {
  fs.mkdirSync(ANALYTICS_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupSubdir = path.join(BACKUPS_DIR, `backup-${stamp}`);
  const filesToBackup = [UPLOADS_FILE, DIRECTOR_DNA_FILE, MEMORY_MD_FILE].filter((f) => fs.existsSync(f));

  if (filesToBackup.length > 0) {
    fs.mkdirSync(backupSubdir, { recursive: true });
    for (const f of filesToBackup) {
      fs.copyFileSync(f, path.join(backupSubdir, path.basename(f)));
    }
    console.log(`Backed up ${filesToBackup.length} existing state file(s) to ${path.relative(process.cwd(), backupSubdir)}`);
  }

  const uploads = readJsonSafe(UPLOADS_FILE, []);
  const dna = readJsonSafe(DIRECTOR_DNA_FILE, { version: 'v14', humanShortsStudied: 0, studiedHumanVideos: [] });
  const { cleaned, removedBotIds, contaminatedCount } = decontaminateDirectorDna({
    directorDna: dna,
    uploadLog: uploads,
  });

  fs.writeFileSync(DIRECTOR_DNA_FILE, JSON.stringify(cleaned, null, 2), 'utf8');

  const stores = [
    {
      file: path.join(ANALYTICS_DIR, 'creator-editing-memory.json'),
      seed: {
        version: 'v14',
        dataSource: 'creator_human',
        updatedAt: new Date().toISOString(),
        learningStatus: 'INSUFFICIENT_HUMAN_DATA',
        learningConfidence: 'low',
        records: [],
      },
    },
    {
      file: path.join(ANALYTICS_DIR, 'bot-performance-memory.json'),
      seed: {
        version: 'v14',
        dataSource: 'bot_generated',
        note: 'Self-optimization dataset for ZENKURO bot uploads ONLY.',
        updatedAt: new Date().toISOString(),
        records: [],
      },
    },
    {
      file: path.join(ANALYTICS_DIR, 'competitor-research-memory.json'),
      seed: {
        version: 'v14',
        dataSource: 'external_competitor',
        publicStatsOnly: true,
        updatedAt: new Date().toISOString(),
        records: [],
      },
    },
  ];
  for (const s of stores) {
    if (!fs.existsSync(s.file)) {
      fs.writeFileSync(s.file, JSON.stringify(s.seed, null, 2), 'utf8');
    }
  }

  console.log('Decontamination summary:', {
    removedContaminatedBotIds: removedBotIds,
    contaminatedCount,
    remainingHumanShortsStudied: cleaned.humanShortsStudied ?? 0,
  });
}

main();
