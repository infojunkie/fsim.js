import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fsim } from '../src/fsim.ts';
import {
  copyFixtureWithoutIgnore,
  FIXTURE_DIR,
  makeTempDir,
  removeDir,
  writeEmptyFiles,
} from './helpers.ts';

const TCP_GROUP = [
  'TCP-IP Illustrated, Volume 1: The Protocols - W. Richard Stevens.txt',
  'TCP-IP Illustrated, Volume 2: The Implementation - W. Richard Stevens.pdf',
];
const ART_GROUP = [
  'The Art of Computer Programming, Vol. 1: Fundamental Algorithms - Donald E. Knuth.txt',
  'The Art of Computer Programming, Vol. 2: Seminumerical Algorithms - Donald E. Knuth.epub',
];
const AUTOMATA_GROUP = [
  'Introduction to Automata Theory, Languages, and Computation - John E. Hopcroft.txt',
  path.join(
    'subdir',
    'Introduction to Automata Theory, Languages, and Computation - John E. Hopcroft.epub',
  ),
];

test('finds similarly-named files without an ignore file', () => {
  const dir = copyFixtureWithoutIgnore();
  try {
    // Default pass splits volume-differing groups into singletons.
    assert.deepEqual(fsim({ dir, minRating: 0.7, separator: '--' }), []);
    assert.deepEqual(
      fsim({ dir, minRating: 0.7, separator: '--', splitSuspicious: false }),
      [TCP_GROUP, ART_GROUP],
    );
  } finally {
    removeDir(dir);
  }
});

test('ignores specified files from .fsimignore', () => {
  assert.deepEqual(
    fsim({ dir: FIXTURE_DIR, minRating: 0.7, separator: '--' }),
    [],
  );
  assert.deepEqual(
    fsim({
      dir: FIXTURE_DIR,
      minRating: 0.7,
      separator: '--',
      splitSuspicious: false,
    }),
    [ART_GROUP],
  );
});

test('works recursively and sorts results deterministically', () => {
  assert.deepEqual(
    fsim({
      dir: FIXTURE_DIR,
      minRating: 0.7,
      separator: '--',
      recursive: true,
    }),
    [AUTOMATA_GROUP],
  );
  assert.deepEqual(
    fsim({
      dir: FIXTURE_DIR,
      minRating: 0.7,
      separator: '--',
      recursive: true,
      splitSuspicious: false,
    }),
    [AUTOMATA_GROUP, ART_GROUP],
  );
});

test('results do not depend on directory creation order', () => {
  const dir = makeTempDir();
  try {
    const files = [
      'Alpha Astronomy Handbook - Smith.txt',
      'Alpha Astronomy Handbook - Smith.pdf',
      'Beta Culinary Recipes - Jones.txt',
      'Beta Culinary Recipes - Jones.epub',
      'Unrelated Title.txt',
    ];
    writeEmptyFiles(dir, [...files].reverse());
    const expected = fsim({ dir, minRating: 0.7 });
    const fresh = makeTempDir();
    try {
      writeEmptyFiles(fresh, files);
      assert.deepEqual(fsim({ dir: fresh, minRating: 0.7 }), expected);
      assert.deepEqual(expected, [
        ['Alpha Astronomy Handbook - Smith.pdf', 'Alpha Astronomy Handbook - Smith.txt'],
        ['Beta Culinary Recipes - Jones.epub', 'Beta Culinary Recipes - Jones.txt'],
      ]);
    } finally {
      removeDir(fresh);
    }
  } finally {
    removeDir(dir);
  }
});

test('skips dotfiles, @ entries and @ directories', () => {
  const dir = makeTempDir();
  try {
    writeEmptyFiles(dir, [
      'Similar Name One.txt',
      'Similar Name Two.txt',
      '.Similar Name Dot.txt',
      '@Similar Name At.txt',
      '@meta/Similar Name Meta.txt',
    ]);
    const results = fsim({ dir, minRating: 0.7, recursive: true });
    assert.deepEqual(results, [['Similar Name One.txt', 'Similar Name Two.txt']]);
  } finally {
    removeDir(dir);
  }
});

test('supports custom separator for both ignore parsing and output', () => {
  const dir = makeTempDir();
  try {
    writeEmptyFiles(dir, [
      'Alpha Astronomy Handbook - Smith.txt',
      'Alpha Astronomy Handbook - Smith.pdf',
      'Beta Culinary Recipes - Jones.txt',
      'Beta Culinary Recipes - Jones.epub',
    ]);
    fs.writeFileSync(
      path.join(dir, '.fsimignore'),
      'Alpha Astronomy Handbook - Smith.pdf\nAlpha Astronomy Handbook - Smith.txt\n===\n',
    );
    const results = fsim({ dir, minRating: 0.7, separator: '===' });
    assert.deepEqual(results, [
      ['Beta Culinary Recipes - Jones.epub', 'Beta Culinary Recipes - Jones.txt'],
    ]);
  } finally {
    removeDir(dir);
  }
});

test('threshold edge cases preserve old semantics', () => {
  const dir = makeTempDir();
  try {
    writeEmptyFiles(dir, ['a.txt', 'b.txt', 'c.txt']);
    assert.deepEqual(fsim({ dir, minRating: 1 }), []);
    assert.deepEqual(fsim({ dir, minRating: Number.NaN }), []);
    // With a negative threshold every pair (rating >= 0) matches.
    assert.deepEqual(fsim({ dir, minRating: -0.5 }), [['a.txt', 'b.txt', 'c.txt']]);

    fs.writeFileSync(
      path.join(dir, '.fsimignore'),
      'a.txt\nb.txt\n--\n',
    );
    assert.deepEqual(fsim({ dir, minRating: -0.5 }), [['a.txt', 'c.txt']]);
  } finally {
    removeDir(dir);
  }
});
