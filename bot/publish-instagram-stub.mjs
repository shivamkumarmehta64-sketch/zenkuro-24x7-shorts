/**
 * ZENKURO Instagram Reels Publisher (Minimal Disabled Stub)
 * Disabled by default; failures here NEVER block YouTube or Pinterest.
 */
import { isKillSwitchPaused } from './v14-core.mjs';

const DRY_RUN = String(process.env.DRY_RUN || '').toLowerCase() === 'true' || process.argv.includes('--dry-run');

async function main() {
  if (isKillSwitchPaused(process.env)) {
    console.log('PAUSED active — skipping Instagram Reels stub.');
    return;
  }
  console.log(
    JSON.stringify(
      {
        ok: true,
        stub: true,
        enabled: false,
        platform: 'instagram_reels',
        dryRun: DRY_RUN,
        note: 'Minimal Instagram Reels stub (disabled by default).',
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('Instagram stub error (isolated):', err?.message || err);
  process.exit(1);
});
