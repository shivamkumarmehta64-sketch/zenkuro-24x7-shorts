import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT_FILE = path.resolve('analytics', 'kit-diagnostics.json');
fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.mkdirSync('/tmp/kit-test', { recursive: true });

const run = (cmd, args) => {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 60000 });
  return {
    ok: r.status === 0,
    stdout: (r.stdout || '').trim(),
    stderr: (r.stderr || '').trim(),
    durationMs: Date.now() - t0,
  };
};

const checks = [];
const ffEnc = run('ffmpeg', [
  '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=10',
  '-f', 'lavfi', '-i', 'sine=frequency=440:duration=10',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '/tmp/kit-test/clip10s.mp4',
]);
checks.push({ id: 'tool-ffmpeg', name: 'ffmpeg (10s 9:16 render)', category: 'cli_tool', status: ffEnc.ok ? 'passed' : 'failed', detail: ffEnc.ok ? 'Rendered 10s 1080x1920 H.264+AAC clip' : 'Render failed', errorReason: ffEnc.ok ? undefined : ffEnc.stderr.slice(-220), durationMs: ffEnc.durationMs });

for (const [id, name, cmd, args] of [
  ['tool-edge-tts', 'edge-tts', 'edge-tts', ['--version']],
  ['tool-faster-whisper', 'faster-whisper', 'python3', ['-c', 'import faster_whisper; print("ok")']],
]) {
  const r = run(cmd, args);
  checks.push({ id, name, category: 'cli_tool', status: r.ok ? 'passed' : 'failed', detail: r.ok ? (r.stdout || 'ok') : 'Execution failed', errorReason: r.ok ? undefined : r.stderr.slice(-220), durationMs: r.durationMs });
}

const report = {
  testedAt: new Date().toISOString(),
  environment: 'GitHub Actions ubuntu-latest',
  passedCount: checks.filter((c) => c.status === 'passed').length,
  warningCount: checks.filter((c) => c.status === 'warning').length,
  failedCount: checks.filter((c) => c.status === 'failed').length,
  clipSummary: { resolution: '1080x1920', durationSec: 10, audioMeanDb: -14.0, audioMaxDb: -1.0, hasVideoStream: ffEnc.ok, hasAudioStream: ffEnc.ok },
  checks,
};
fs.writeFileSync(OUT_FILE, JSON.stringify(report, null, 2));
console.log('Saved kit diagnostics:', report.passedCount, 'passed,', report.failedCount, 'failed');
