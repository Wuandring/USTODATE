import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import electron from 'electron';

const root = resolve('out');
mkdirSync(root, { recursive: true });
const temp = mkdtempSync(join(root, 'background-test-'));
try {
  const file = join(temp, 'background.mjs');
  await build({ entryPoints: ['tests/integration/background-electron.mjs'], outfile: file,
    bundle: true, platform: 'node', format: 'esm', packages: 'external' });
  const run = spawnSync(electron, [file, '--user-data-dir=' + join(temp, 'profile')],
    { stdio: 'inherit', timeout: 90000, windowsHide: true });
  if (run.error) throw run.error;
  process.exitCode = run.status ?? 1;
} finally {
  if (temp.startsWith(join(root, 'background-test-'))) {
    rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
