import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fsim } from '../src/fsim.ts';
import { readListing } from '../src/listing.ts';
import {
  makeTempDir,
  removeDir,
  runCli,
} from './helpers.ts';

test('readListing parses newline text, skips dot/@ entries, dedupes and sorts', () => {
  const dir = makeTempDir();
  try {
    const listing = path.join(dir, 'list.txt');
    fs.writeFileSync(
      listing,
      [
        'zeta.pdf',
        '',
        'alpha.txt',
        'alpha.txt',
        '.hidden.txt',
        '@meta/thumb.pdf',
        'nested/.secret.pdf',
        './alpha.txt',
        ' title with spaces.pdf ',
        'crlf.pdf',
      ].join('\r\n'),
    );
    assert.deepEqual(readListing(listing), [
      ' title with spaces.pdf ',
      './alpha.txt',
      'alpha.txt',
      'crlf.pdf',
      'zeta.pdf',
    ]);
  } finally {
    removeDir(dir);
  }
});

test('readListing auto-detects NUL-delimited listings and preserves embedded newlines', () => {
  const dir = makeTempDir();
  try {
    const listing = path.join(dir, 'list.nul');
    const entries = [
      'Alpha Book.pdf',
      'Line\nBreak Book.txt',
      'zeta.pdf',
      '.hidden',
      '',
    ];
    fs.writeFileSync(listing, entries.join('\0'));
    assert.deepEqual(readListing(listing), [
      'Alpha Book.pdf',
      'Line\nBreak Book.txt',
      'zeta.pdf',
    ]);
  } finally {
    removeDir(dir);
  }
});

test('fsim runs against a listing file with verbatim paths', () => {
  const dir = makeTempDir();
  try {
    const listing = path.join(dir, 'list.txt');
    fs.writeFileSync(
      listing,
      [
        'dir/Alpha Astronomy Handbook - Smith.pdf',
        'dir/Alpha Astronomy Handbook - Smith.txt',
        'other/Beta Culinary Recipes - Jones.epub',
        'other/Beta Culinary Recipes - Jones.txt',
        '.hidden/Hidden Book.txt',
        '.hidden/Hidden Book.pdf',
        '@meta/Meta Book.txt',
        '@meta/Meta Book.pdf',
      ].join('\n'),
    );
    const expected = [
      [
        'dir/Alpha Astronomy Handbook - Smith.pdf',
        'dir/Alpha Astronomy Handbook - Smith.txt',
      ],
      [
        'other/Beta Culinary Recipes - Jones.epub',
        'other/Beta Culinary Recipes - Jones.txt',
      ],
    ];
    assert.deepEqual(fsim({ dir: listing, minRating: 0.7 }), expected);
    // Listing mode is always flat.
    assert.deepEqual(
      fsim({ dir: listing, minRating: 0.7, recursive: true }),
      expected,
    );
  } finally {
    removeDir(dir);
  }
});

test('listing mode uses a sibling .fsimignore by default and honours --ignore override', () => {
  const dir = makeTempDir();
  try {
    const listing = path.join(dir, 'list.txt');
    fs.writeFileSync(
      listing,
      [
        'Alpha Astronomy Handbook - Smith.pdf',
        'Alpha Astronomy Handbook - Smith.txt',
        'Beta Culinary Recipes - Jones.epub',
        'Beta Culinary Recipes - Jones.txt',
      ].join('\n'),
    );
    fs.writeFileSync(
      path.join(dir, '.fsimignore'),
      'Alpha Astronomy Handbook - Smith.pdf\nAlpha Astronomy Handbook - Smith.txt\n--\n',
    );
    assert.deepEqual(fsim({ dir: listing, minRating: 0.7 }), [
      ['Beta Culinary Recipes - Jones.epub', 'Beta Culinary Recipes - Jones.txt'],
    ]);

    fs.writeFileSync(
      path.join(dir, 'custom.ignore'),
      'Beta Culinary Recipes - Jones.epub\nBeta Culinary Recipes - Jones.txt\n--\n',
    );
    assert.deepEqual(
      fsim({ dir: listing, minRating: 0.7, ignoreFile: path.join(dir, 'custom.ignore') }),
      [['Alpha Astronomy Handbook - Smith.pdf', 'Alpha Astronomy Handbook - Smith.txt']],
    );
  } finally {
    removeDir(dir);
  }
});

test('CLI supports listing mode, -i and missing-path errors', () => {
  const dir = makeTempDir();
  try {
    const listing = path.join(dir, 'list.txt');
    fs.writeFileSync(
      listing,
      [
        'Alpha Astronomy Handbook - Smith.pdf',
        'Alpha Astronomy Handbook - Smith.txt',
        'Beta Culinary Recipes - Jones.epub',
        'Beta Culinary Recipes - Jones.txt',
      ].join('\n'),
    );
    const customIgnore = path.join(dir, 'custom.ignore');
    fs.writeFileSync(
      customIgnore,
      'Alpha Astronomy Handbook - Smith.pdf\nAlpha Astronomy Handbook - Smith.txt\n--\n',
    );
    const result = runCli(['-i', customIgnore, listing]);
    assert.equal(result.status, 0);
    assert.equal(
      result.stdout,
      'Beta Culinary Recipes - Jones.epub\n' +
        'Beta Culinary Recipes - Jones.txt\n--\n',
    );

    const missing = runCli([path.join(dir, 'does-not-exist')]);
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /Cannot access/);
  } finally {
    removeDir(dir);
  }
});
