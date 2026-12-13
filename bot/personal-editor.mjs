import fs from 'node:fs';
import path from 'node:path';
import {
  auditChannelTitleAndFranchise,
  buildRemotionReanimateSpec,
  buildVisualResetSchedule,
  validateShortsSafeZone,
} from './skills-engine.mjs';

const CHANNEL_STUDY_FILE = path.resolve('analytics', 'channel-study.json');
const REFERENCES_FILE = path.resolve('References', 'manifest.json');
const OUTPUT_DIR = path.resolve('Output');

function readJson(filePath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

export function selectReferenceSet(channelStudy = {}, manifest = {}) {
  const winners = Array.isArray(manifest?.winnerReferences)
    ? manifest.winnerReferences.slice(0, 5)
    : [];
  const misses = Array.isArray(manifest?.missReferences)
    ? manifest.missReferences.slice(0, 3)
    : [];
  return {
    channelHandle: '@ZenkuroAnime',
    winners,
    misses,
    allocation: {
      blackClover: 45,
      highVelocityShonen: 35,
      breakoutSeasonal: 20,
    },
    source: manifest?.purpose || 'Structural references only',
  };
}

export function buildStoryboard({
  topic = 'Asta Defies the Devil',
  franchise = 'Black Clover',
  formatId = 'character_spotlight',
  referenceSet = null,
} = {}) {
  const title = `${topic.slice(0, 44).trim()} #Shorts`;
  const hookWords = String(topic).trim().split(/\s+/).filter(Boolean).slice(0, 5);
  const hookLine = hookWords.join(' ') || 'The Hidden Rule';
  const loopConnectorLine = `and that is why the ending proves the hook`;
  const narrationScript =
    `${hookLine}. The character's hidden rule rewrites the battle before anyone notices. ` +
    `One visual reset reveals the real power, then the payoff shows why the crowd was wrong. ` +
    `The final choice creates the loop by making the opening question feel unavoidable.`;
  const captions = [
    'NOBODY NOTICED',
    topic.toUpperCase().slice(0, 28),
    'THE RULE CHANGES',
    'WATCH THE PROOF',
    'THAT IS THE SECRET',
  ];
  const resetSchedule = buildVisualResetSchedule({ durationSec: 20, fps: 30, formatId });
  const safeZone = validateShortsSafeZone({ captions, boxX: 100, boxY: 1220, boxWidth: 800, fontSizePx: 64 });

  return {
    schemaVersion: 1,
    channelHandle: '@ZenkuroAnime',
    franchise,
    formatId,
    canvas: { width: 1080, height: 1920, fps: 30 },
    title,
    hookLine,
    loopConnectorLine,
    narrationScript,
    debateAnchor: `Would you rank ${topic} above the other anime peak forms?`,
    acts: [
      { beat: 'pattern_interrupt', startSec: 0.0, endSec: 1.7, intent: 'Cold-open with visual and scale punch.' },
      { beat: 'promise', startSec: 1.7, endSec: 5.2, intent: 'State the hidden rule or contradiction.' },
      { beat: 'evidence', startSec: 5.2, endSec: 10.8, intent: 'Show one verifiable frame or plot fact.' },
      { beat: 'payoff', startSec: 10.8, endSec: 16.6, intent: 'Resolve the hook with the strongest visual.' },
      { beat: 'loop', startSec: 16.6, endSec: 20.0, intent: 'Reconnect the final clause to the opening question.' },
    ],
    captions,
    resetSchedule,
    safeZone,
    referenceSet: referenceSet || selectReferenceSet({}, {}),
  };
}

export function buildQaReport(storyboard, channelStudy = {}) {
  const spec = buildRemotionReanimateSpec({
    title: storyboard.title,
    formatId: storyboard.formatId,
    durationSec: 20,
    hookLine: storyboard.hookLine,
    narrationScript: storyboard.narrationScript,
    loopConnectorLine: storyboard.loopConnectorLine,
    debateAnchor: storyboard.debateAnchor,
    captions: storyboard.captions,
    hasVoiceover: true,
    channelStudy,
  });
  const titleAudit = auditChannelTitleAndFranchise(storyboard.title, channelStudy);
  const blockers = [
    ...spec.safeZone.issues,
    ...spec.rubric.loopCheck.issues,
  ];
  if (!titleAudit.allowed) blockers.push(titleAudit.reason);
  if (storyboard.title.length > 52) blockers.push('Title exceeds 52 characters.');

  return {
    schemaVersion: 1,
    scoreOutOf100: spec.rubric.totalScore,
    scoreOutOf10: Number((spec.rubric.totalScore / 10).toFixed(1)),
    rubric: spec.rubric,
    titleAudit,
    safeZone: spec.safeZone,
    passed: blockers.length === 0 && spec.rubric.passed,
    blockers,
    humanReviewRequired: true,
  };
}

export function buildHyperframesComposition(storyboard) {
  const duration = 20;
  const captions = Array.isArray(storyboard?.captions) ? storyboard.captions : [];
  const captionMarkup = captions.map((caption, index) => {
    const start = 0.0 + (index * (duration / Math.max(1, captions.length)));
    const end = Math.min(duration, start + (duration / Math.max(1, captions.length)) - 0.08);
    return `<div id="caption-${index + 1}" class="caption clip" data-layout-allow-safe-zone data-start="${start.toFixed(2)}" data-duration="${(end - start).toFixed(2)}" data-track-index="${index + 1}">${String(caption).replace(/[<>]/g, '')}</div>`;
  }).join('\n        ');
  const resetMarkup = (Array.isArray(storyboard?.resetSchedule?.beats) ? storyboard.resetSchedule.beats : [])
    .slice(1)
    .map((beat, index) => {
      const flashDuration = 0.12;
      return `<div id="reset-${index + 1}" class="reset clip flash-${index % 3}" data-start="${beat.startSec}" data-duration="${flashDuration}" data-track-index="${index + 20}"></div>`;
    }).join('\n        ');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <style>
      :root { --obsidian: #080a12; --crimson: #ef4444; --gold: #ffcc66; --ink: #ffffff; }
      * { box-sizing: border-box; }
      html, body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; background: var(--obsidian); }
      #stage { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: radial-gradient(circle at 50% 38%, #2b1020 0, #15182a 38%, var(--obsidian) 78%); }
      #stage::before { content: ""; position: absolute; inset: 0; background: repeating-linear-gradient(115deg, transparent 0 70px, rgba(255,255,255,.025) 71px 73px); transform-origin: center; animation: drift 20s linear infinite; }
      .hook { position: absolute; left: 72px; right: 150px; top: 230px; z-index: 4; color: var(--ink); font: 900 92px/0.96 Montserrat, Arial, sans-serif; text-transform: uppercase; letter-spacing: -4px; text-shadow: 0 8px 0 #b91c1c, 0 18px 40px rgba(0,0,0,.8); animation: hookPunch 1.7s cubic-bezier(.2,.9,.2,1) both; }
      .caption { position: absolute; left: 72px; width: 858px; top: 1220px; z-index: 5; color: var(--ink); text-align: center; font: 900 64px/1 Montserrat, Arial, sans-serif; text-transform: uppercase; text-shadow: 0 6px 0 var(--crimson), 0 12px 28px rgba(0,0,0,.95); }
      .reset { position: absolute; inset: 0; z-index: 3; pointer-events: none; opacity: 0; background: white; animation: flash .12s ease-out both; }
      .flash-1 { background: var(--crimson); }
      .flash-2 { background: var(--gold); }
      .rule { position: absolute; left: 72px; bottom: 420px; width: 858px; height: 8px; z-index: 4; background: linear-gradient(90deg, var(--gold), var(--crimson), transparent); transform-origin: left; animation: ruleCut 20s steps(8, end) infinite; }
      @keyframes hookPunch { 0% { transform: scale(.92) translateY(30px); opacity: 0 } 18% { transform: scale(1.13) translateY(-8px); opacity: 1 } 100% { transform: scale(1) translateY(0); opacity: 1 } }
      @keyframes drift { to { transform: translateX(180px) scale(1.08) } }
      @keyframes flash { 0% { opacity: .85 } 100% { opacity: 0 } }
      @keyframes ruleCut { 0%,100% { transform: scaleX(.08) } 12.5%,87.5% { transform: scaleX(1) } }
    </style>
  </head>
  <body>
    <div id="stage" data-composition-id="zenkuro-short" data-no-timeline data-start="0" data-duration="${duration}" data-width="1080" data-height="1920">
      <div id="hook-title" class="hook clip" data-layout-allow-safe-zone data-start="0" data-duration="1.7" data-track-index="0">${String(storyboard?.hookLine || 'THE HIDDEN RULE').replace(/[<>]/g, '')}</div>
      <div id="progress-rule" class="rule clip" data-start="0" data-duration="${duration}" data-track-index="19"></div>
      ${captionMarkup}
      ${resetMarkup}
    </div>
  </body>
</html>
`;
}

export function main() {
  const args = process.argv.slice(2);
  const topicArg = args.find((arg) => arg.startsWith('--topic='));
  const franchiseArg = args.find((arg) => arg.startsWith('--franchise='));
  const topic = topicArg?.slice('--topic='.length) || 'Asta Defies the Devil';
  const franchise = franchiseArg?.slice('--franchise='.length) || 'Black Clover';
  const channelStudy = readJson(CHANNEL_STUDY_FILE, {});
  const manifest = readJson(REFERENCES_FILE, {});
  const referenceSet = selectReferenceSet(channelStudy, manifest);
  const storyboard = buildStoryboard({ topic, franchise, referenceSet });
  const qa = buildQaReport(storyboard, channelStudy);

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, 'storyboard.json'), JSON.stringify(storyboard, null, 2) + '\n');
  fs.writeFileSync(path.join(OUTPUT_DIR, 'qa-report.json'), JSON.stringify(qa, null, 2) + '\n');
  const hyperframesDir = path.join(OUTPUT_DIR, 'hyperframes');
  fs.mkdirSync(hyperframesDir, { recursive: true });
  fs.writeFileSync(path.join(hyperframesDir, 'index.html'), buildHyperframesComposition(storyboard));
  fs.writeFileSync(path.join(hyperframesDir, 'hyperframes.json'), JSON.stringify({
    $schema: 'https://hyperframes.heygen.com/schema/hyperframes.json',
    registry: 'https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry',
    paths: { blocks: 'compositions', components: 'compositions/components', assets: 'assets' },
  }, null, 2) + '\n');

  console.log(JSON.stringify({
    storyboard: 'Output/storyboard.json',
    qaReport: 'Output/qa-report.json',
    hyperframesComposition: 'Output/hyperframes/index.html',
    scoreOutOf100: qa.scoreOutOf100,
    passed: qa.passed,
    humanReviewRequired: qa.humanReviewRequired,
  }, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
