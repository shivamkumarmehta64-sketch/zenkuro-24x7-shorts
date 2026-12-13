/**
 * ZENKURO Pinterest Video Pins Publisher (Stub — Independent Job)
 * - Uses Pinterest API v5 media registration + pin creation stub
 * - Isolated job: failures here NEVER block YouTube or Instagram.
 */
import { isKillSwitchPaused, sendTelegramAlert } from './v14-core.mjs';

const DRY_RUN = String(process.env.DRY_RUN || '').toLowerCase() === 'true' || process.argv.includes('--dry-run');

async function main() {
  if (isKillSwitchPaused(process.env)) {
    console.log('PAUSED active — skipping Pinterest Video Pins stub.');
    return;
  }
  const accessToken = String(process.env.PINTEREST_ACCESS_TOKEN || '').trim();
  const boardId = String(process.env.PINTEREST_BOARD_ID || '').trim();

  console.log(
    JSON.stringify(
      {
        ok: true,
        stub: true,
        platform: 'pinterest_video_pins',
        dryRun: DRY_RUN,
        configured: Boolean(accessToken && boardId),
        note: 'Stub ready. Configure PINTEREST_ACCESS_TOKEN and PINTEREST_BOARD_ID to activate Pinterest API v5 video pin uploads.',
      },
      null,
      2
    )
  );
}

main().catch(async (err) => {
  await sendTelegramAlert({ title: 'Pinterest Pin Job Failed', message: err?.message || String(err), urgent: false, dryRun: DRY_RUN });
  console.error('Pinterest stub error (isolated from YouTube):', err?.message || err);
  process.exit(1);
});
