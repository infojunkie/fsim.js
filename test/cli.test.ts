import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  FIXTURE_DIR,
  makeTempDir,
  removeDir,
  runCli,
  writeEmptyFiles,
} from './helpers.ts';

const PACKAGE_VERSION = JSON.parse(
  fs.readFileSync(path.resolve('package.json'), 'utf8'),
).version as string;

test('CLI prints groups and separators', () => {
  const dir = makeTempDir();
  try {
    writeEmptyFiles(dir, [
      'Alpha Book - Author.txt',
      'Alpha Book - Author.pdf',
    ]);
    const result = runCli([dir]);
    assert.equal(result.status, 0);
    assert.equal(
      result.stdout,
      'Alpha Book - Author.pdf\nAlpha Book - Author.txt\n--\n',
    );
  } finally {
    removeDir(dir);
  }
});

test('CLI supports -r, -m and -s flags', () => {
  const result = runCli(['-r', '-m', '0.7', '-s', '===', FIXTURE_DIR]);
  assert.equal(result.status, 0);
  assert.equal(
    result.stdout,
    'Introduction to Automata Theory, Languages, and Computation - John E. Hopcroft.txt\n' +
      'subdir/Introduction to Automata Theory, Languages, and Computation - John E. Hopcroft.epub\n' +
      '===\n',
  );
});

test('CLI help and version work from outside the package directory', () => {
  const otherDir = makeTempDir();
  try {
    const help = runCli(['--help'], otherDir);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /Usage:/);
    assert.match(help.stdout, /--recursive/);
    assert.match(help.stdout, /--minimum/);
    assert.match(help.stdout, /--separator/);
    assert.match(help.stdout, /--split-suspicious/);
    assert.doesNotMatch(help.stdout, /--cache/);

    const version = runCli(['--version'], otherDir);
    assert.equal(version.status, 0);
    assert.equal(version.stdout.trim(), PACKAGE_VERSION);
  } finally {
    removeDir(otherDir);
  }
});
