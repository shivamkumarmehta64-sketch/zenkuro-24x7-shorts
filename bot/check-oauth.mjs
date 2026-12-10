/**
 * ZENKURO Cutline v14 — Safe OAuth & Secrets Readiness Diagnostic
 * Usage: npm run check-oauth
 * Reports which channel credentials and expectedChannelIds are present or missing
 * WITHOUT ever printing any secret values!
 */
import fs from 'node:fs';
import path from 'node:path';
import { validateBotConfig, diagnoseOAuthReadiness } from './v14-core.mjs';

const CONFIG_FILE = path.resolve('bot', 'config.json');

function main() {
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
  console.log('=== ZENKURO Cutline v14 OAuth & Secrets Readiness (Values Never Printed) ===');
  console.log(JSON.stringify(report, null, 2));
}

main();
