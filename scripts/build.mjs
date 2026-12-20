import fs from 'node:fs';
import { build } from 'esbuild';

await build({
  entryPoints: ['src/cli.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'es2022',
  outfile: 'build/fsim.js',
  banner: { js: '#!/usr/bin/env node' },
  external: ['meow'],
  logLevel: 'info',
});
fs.chmodSync('build/fsim.js', 0o755);

await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'es2022',
  outfile: 'build/index.js',
  logLevel: 'info',
});
