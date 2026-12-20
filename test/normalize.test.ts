import assert from 'node:assert/strict';
import test from 'node:test';
import { stripExtension } from '../src/normalize.ts';
import { scanFiles } from '../src/scan.ts';
import {
  buildFileBlocks,
  readIgnoreBlocks,
} from '../src/ignore.ts';
import {
  makeTempDir,
  removeDir,
  writeEmptyFiles,
} from './helpers.ts';
import fs from 'node:fs';
import path from 'node:path';

test('stripExtension removes ordinary extensions only', () => {
  assert.equal(stripExtension('foo.pdf'), 'foo');
  assert.equal(stripExtension('foo.PDF'), 'foo');
  assert.equal(stripExtension('foo.tar.gz'), 'foo.tar');
  assert.equal(stripExtension('noext'), 'noext');
  assert.equal(stripExtension('trailing.'), 'trailing.');
  assert.equal(stripExtension('.pdf'), '.pdf');
  assert.equal(stripExtension('.fsimignore'), '.fsimignore');
  assert.equal(stripExtension('Symbol Emergence. Systems'), 'Symbol Emergence. Systems');
  assert.equal(stripExtension('a.12345678'), 'a');
  assert.equal(stripExtension('a.123456789'), 'a.123456789');
  assert.equal(stripExtension('a.b.c'), 'a.b');
});

test('scanFiles skips dotfiles, @ entries and non-recursive subdirectories', () => {
  const dir = makeTempDir();
  try {
    writeEmptyFiles(dir, [
      'normal.txt',
      '.hidden.txt',
      '@at.txt',
      'sub/inner.txt',
      'sub/.nested-hidden.txt',
      '.hdir/deep.txt',
      '@dir/deep.txt',
    ]);
    assert.deepEqual(scanFiles(dir, false), ['normal.txt']);
    assert.deepEqual(scanFiles(dir, true), ['normal.txt', path.join('sub', 'inner.txt')]);
  } finally {
    removeDir(dir);
  }
});

test('readIgnoreBlocks parses blocks, CRLF, trailing unterminated block and override separator', () => {
  const dir = makeTempDir();
  try {
    const ignoreFile = path.join(dir, '.fsimignore');
    fs.writeFileSync(
      ignoreFile,
      '  a.txt \r\n b.txt\r\n--\r\nc.txt\r\n--\r\n\r\nd.txt\n--\n',
    );
    assert.deepEqual(readIgnoreBlocks(ignoreFile, '--'), [
      ['a.txt', 'b.txt'],
      ['c.txt'],
      ['d.txt'],
    ]);
    fs.writeFileSync(ignoreFile, 'a.txt\nb.txt\n===\nc.txt\n');
    assert.deepEqual(readIgnoreBlocks(ignoreFile, '==='), [
      ['a.txt', 'b.txt'],
      ['c.txt'],
    ]);
    assert.deepEqual(readIgnoreBlocks(path.join(dir, 'missing'), '--'), []);
  } finally {
    removeDir(dir);
  }
});

test('buildFileBlocks creates symmetric same-block exclusions and ignores unknown names', () => {
  const files = ['a.txt', 'b.txt', 'c.txt', 'd.txt'];
  const blocks = [
    ['a.txt', 'b.txt', 'missing.txt'],
    ['b.txt', 'c.txt'],
    ['a.txt', 'a.txt'],
    ['d.txt'],
  ];
  const fileBlocks = buildFileBlocks(files, blocks);
  assert.deepEqual(fileBlocks, [
    [0],
    [0, 1],
    [1],
    [],
  ]);
});
