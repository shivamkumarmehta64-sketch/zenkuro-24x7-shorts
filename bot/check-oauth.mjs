/**
 * ZENKURO Autopilot V2 — Safe OAuth & Channel Readiness Diagnostic
 * Usage:
 *   npm run check-oauth              # Offline presence/config check
 *   node bot/check-oauth.mjs --probe # Live sanitized OAuth HTTP 400 triage + channels.list check
 * NEVER prints client secrets, refresh tokens, or access tokens!
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  validateBotConfig,
  diagnoseOAuthReadiness,
  resolveChannelCredentialsStrict,
  exchangeRefreshTokenForAccessToken,
  verifyAuthenticatedChannelId,
} from './v14-core.mjs';

const CONFIG_FILE = path.resolve('bot', 'config.json');
const SHOULD_PROBE = process.argv.includes('--probe') || String(process.env.PROBE_OAUTH || '').toLowerCase() === 'true';

async function main() {
  if (!fs.existsSync(CONFIG_FILE)) {
    console.error('Missing bot/config.json');
    process.exit(1);
  }
  const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  const cfgCheck = validateBotConfig(cfg);
  if (!cfgCheck.valid) {
    console.error('Invalid bot/config.json:', cfgCheck.errors.join(' | '));
    process.exit(1);
  }
  const report = diagnoseOAuthReadiness(cfg, process.env);

  if (SHOULD_PROBE) {
    const activeChannels = (cfg?.geminiBrain?.channelFleet || []).filter((c) => c.active === true);
    const probes = [];
    for (const ch of activeChannels) {
      const creds = resolveChannelCredentialsStrict(ch, process.env);
      if (!creds.ok) {
        probes.push({
          handle: ch.handle,
          ok: false,
          outcomeCode: creds.outcomeCode,
          reason: creds.reason,
        });
        continue;
      }
      const tok = await exchangeRefreshTokenForAccessToken(creds);
      if (!tok.ok) {
        probes.push({
          handle: ch.handle,
          ok: false,
          outcomeCode: tok.outcomeCode,
          httpStatus: tok.httpStatus,
          googleError: tok.googleError,
          googleErrorDescription: tok.googleErrorDescription,
          probableCause: tok.probableCause,
          remediation: tok.remediation,
          reason: tok.reason,
        });
        continue;
      }
      const chanVerify = await verifyAuthenticatedChannelId({
        accessToken: tok.accessToken,
        expectedChannelId: creds.expectedChannelId,
        expectedHandle: ch.handle,
        allowEmptyExpected: !creds.expectedChannelId,
      });
      probes.push({
        handle: ch.handle,
        ok: chanVerify.ok,
        tokenExchangeOk: true,
        grantedScopes: tok.grantedScopes,
        authenticatedChannelId: chanVerify.authenticatedChannelId,
        authenticatedTitle: chanVerify.authenticatedTitle,
        expectedChannelIdLocked: Boolean(creds.expectedChannelId),
        reason: chanVerify.reason,
      });
    }
    report.liveProbes = probes;
  }

  console.log('=== ZENKURO Autopilot V2 OAuth & Secrets Readiness (Values Never Printed) ===');
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error('OAuth check failed:', err?.message || err);
  process.exit(1);
});
