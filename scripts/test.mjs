import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const outdir = path.resolve('node_modules/.cache/fsim-tests');
fs.rmSync(outdir, { recursive: true, force: true });
fs.mkdirSync(outdir, { recursive: true });

const entries = fs
  .readdirSync('test')
  .filter((name) => name.endsWith('.test.ts'))
  .map((name) => path.join('test', name));

await build({
  entryPoints: entries,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'es2022',
  outdir,
  outbase: 'test',
  sourcemap: 'inline',
  logLevel: 'warning',
});

const tests = fs
  .readdirSync(outdir)
  .filter((name) => name.endsWith('.js'))
  .map((name) => path.join(outdir, name));

const result = spawnSync(process.execPath, ['--test', ...tests], {
  stdio: 'inherit',
});
process.exit(result.status ?? 1);
