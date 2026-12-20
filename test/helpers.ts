import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const FIXTURE_DIR = path.resolve('test/data/files');
export const CLI_PATH = path.resolve('build/fsim.js');

export function makeTempDir(prefix = 'fsim-test-'): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export function removeDir(dir: string): void {
  fs.rmSync(dir, { recursive: true, force: true });
}

export function writeEmptyFiles(dir: string, relativePaths: string[]): void {
  for (const relativePath of relativePaths) {
    const absolutePath = path.join(dir, relativePath);
    fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
    fs.writeFileSync(absolutePath, '');
  }
}

export function copyFixtureWithoutIgnore(): string {
  const dir = makeTempDir();
  fs.cpSync(FIXTURE_DIR, dir, { recursive: true });
  fs.rmSync(path.join(dir, '.fsimignore'), { force: true });
  return dir;
}

export function runCli(
  args: string[],
  cwd = process.cwd(),
): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd,
    encoding: 'utf8',
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
