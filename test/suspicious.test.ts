import assert from 'node:assert/strict';
import test from 'node:test';
import { fsim } from '../src/fsim.ts';
import {
  editionKey,
  isbnKey,
  normalizeIsbn,
  splitSuspiciousGroups,
  volumeKey,
} from '../src/suspicious.ts';
import {
  makeTempDir,
  removeDir,
  runCli,
  writeEmptyFiles,
} from './helpers.ts';

test('volumeKey extracts explicit volume markers in all supported forms', () => {
  assert.equal(volumeKey('Title Volume 1'), '1');
  assert.equal(volumeKey('Title Vol. II'), 'II');
  assert.equal(volumeKey('Title Vol. 2nd'), '2');
  assert.equal(volumeKey('Title Volume 4A'), '4A');
  assert.equal(volumeKey('Title Book Four'), '4');
  assert.equal(volumeKey('Title Part I-II'), 'I,II');
  assert.equal(volumeKey('Title Volumes 1, 2'), '1,2');
  assert.equal(volumeKey('Title Tome 3'), '3');
  assert.equal(volumeKey('Title Band 5'), '5');
  assert.equal(volumeKey('Title Bd. 6'), '6');
  assert.equal(volumeKey('تراث الإسلام الجزء الأول'), '1');
  assert.equal(volumeKey('تراث الإسلام الجزء الثاني'), '2');
  assert.equal(volumeKey('تراث الإسلام الجزءالأول'), '1');
  assert.equal(volumeKey('كتاب القسم الثاني'), '2');
  assert.equal(volumeKey('كتاب القسم ٣'), '3');
  assert.equal(volumeKey('Title with no marker'), '');
});

test('isbnKey normalizes ISBN-10 to ISBN-13 and detects differing ISBNs', () => {
  assert.equal(normalizeIsbn('9814374296'), '9789814374293');
  assert.equal(normalizeIsbn('9789814374293'), '9789814374293');
  assert.equal(
    isbnKey('Book (2012) 9814374296'),
    isbnKey('Book (2013) 9789814374293'),
  );
  assert.notEqual(
    isbnKey('Book 9781111111111'),
    isbnKey('Book 9781111111112'),
  );
  assert.equal(isbnKey('Book with no ISBN'), '');
});

test('editionKey extracts numbered and revision edition markers', () => {
  assert.equal(editionKey('Title, 2ed'), '2');
  assert.equal(editionKey('Title, 3rd ed.'), '3');
  assert.equal(editionKey('Title, 2nd edition'), '2');
  assert.equal(editionKey('Title, First Edition'), '1');
  assert.equal(editionKey('Title, Second Edition'), '2');
  assert.equal(editionKey('Title, Revised and Expanded Edition'), 'expanded,revised');
  assert.equal(editionKey('Title, New Edition'), 'new edition');
  assert.equal(editionKey('Title, International Edition'), 'international edition');
  assert.equal(editionKey('Title with no marker'), '');
});

test('splitSuspiciousGroups keeps same-volume edition differences out of ISBN splitting', () => {
  const complete = [[1], [0]];
  // Edition marker differs (2 vs missing): keep the group despite differing ISBNs.
  const differingEditions = [
    'Beta Book, 2ed (2020) 9781111111111',
    'Beta Book (2020) 9782222222222',
  ];
  assert.deepEqual(
    splitSuspiciousGroups([[0, 1]], complete, differingEditions),
    [[0, 1]],
  );

  // Same explicit edition: ISBN split still applies.
  const sameEdition = [
    'Beta Book, 2ed (2020) 9781111111111',
    'Beta Book, 2nd edition (2020) 9782222222222',
  ];
  assert.deepEqual(
    splitSuspiciousGroups([[0, 1]], complete, sameEdition),
    [],
  );

  // Volume split happens before the edition short-circuit.
  const volumeAndEdition = [
    'Beta Book Volume 1, 2ed (2020) 9781111111111',
    'Beta Book Volume 2 (2020) 9782222222222',
  ];
  assert.deepEqual(
    splitSuspiciousGroups([[0, 1]], complete, volumeAndEdition),
    [],
  );
});

test('splitSuspiciousGroups partitions by volume before ISBN and re-applies adjacency', () => {
  // Group 0-1-2 is connected as 0-1-2; files 0 and 2 are volume 1, file 1 volume 2.
  // After splitting, bucket {0,2} has no edge and disappears; bucket {1} is a singleton.
  const stems = [
    'Alpha Book Volume 1',
    'Alpha Book Volume 2',
    'Alpha Book Volume 1 (reprint)',
  ];
  const adjacency = [[1], [0, 2], [1]];
  assert.deepEqual(
    splitSuspiciousGroups([[0, 1, 2]], adjacency, stems),
    [],
  );

  // If the same-volume pair is directly similar, it survives as its own group.
  const withEdge = [[1, 2], [0, 2], [0, 1]];
  assert.deepEqual(
    splitSuspiciousGroups([[0, 1, 2]], withEdge, stems),
    [[0, 2]],
  );
});

test('splitSuspiciousGroups splits differing normalized ISBNs and treats missing ISBN as unknown', () => {
  const stems = [
    'Beta Book (2020) 9781111111111',
    'Beta Book (2020) 9782222222222',
  ];
  const complete = [[1], [0]];
  assert.deepEqual(splitSuspiciousGroups([[0, 1]], complete, stems), []);

  const missingIsbn = ['Beta Book (2020) 9781111111111', 'Beta Book (2020)'];
  assert.deepEqual(
    splitSuspiciousGroups([[0, 1]], complete, missingIsbn),
    [[0, 1]],
  );

  // Volume difference overrides an identical ISBN.
  const sameIsbnVolumes = [
    'Beta Book Volume 1 (2020) 9781111111111',
    'Beta Book Volume 2 (2020) 9781111111111',
  ];
  assert.deepEqual(
    splitSuspiciousGroups([[0, 1]], complete, sameIsbnVolumes),
    [],
  );
});

test('fsim splits volume-differing groups by default and keeps duplicate copies per volume', () => {
  const dir = makeTempDir();
  try {
    writeEmptyFiles(dir, [
      'Alpha Astronomy Handbook Volume 1.pdf',
      'Alpha Astronomy Handbook Volume 1.txt',
      'Alpha Astronomy Handbook Volume 2.pdf',
      'Alpha Astronomy Handbook Volume 2.txt',
    ]);
    const expectedSplit = [
      [
        'Alpha Astronomy Handbook Volume 1.pdf',
        'Alpha Astronomy Handbook Volume 1.txt',
      ],
      [
        'Alpha Astronomy Handbook Volume 2.pdf',
        'Alpha Astronomy Handbook Volume 2.txt',
      ],
    ];
    assert.deepEqual(fsim({ dir, minRating: 0.7 }), expectedSplit);
    assert.deepEqual(
      fsim({ dir, minRating: 0.7, splitSuspicious: false }),
      [[
        'Alpha Astronomy Handbook Volume 1.pdf',
        'Alpha Astronomy Handbook Volume 1.txt',
        'Alpha Astronomy Handbook Volume 2.pdf',
        'Alpha Astronomy Handbook Volume 2.txt',
      ]],
    );
  } finally {
    removeDir(dir);
  }
});

test('fsim splits differing ISBNs but keeps equivalent ISBN-10/ISBN-13', () => {
  const dir = makeTempDir();
  try {
    writeEmptyFiles(dir, [
      'Beta Culinary Recipes - Jones (2020) 9781111111111.pdf',
      'Beta Culinary Recipes - Jones (2020) 9781111111112.pdf',
      'Gamma Gardening Guide - Lee (2012) 9814374296.pdf',
      'Gamma Gardening Guide - Lee (2013) 9789814374293.pdf',
    ]);
    assert.deepEqual(
      fsim({ dir, minRating: 0.7 }),
      [[
        'Gamma Gardening Guide - Lee (2012) 9814374296.pdf',
        'Gamma Gardening Guide - Lee (2013) 9789814374293.pdf',
      ]],
    );
  } finally {
    removeDir(dir);
  }
});

test('fsim keeps differing editions within a volume bucket but still splits volumes first', () => {
  const dir = makeTempDir();
  try {
    writeEmptyFiles(dir, [
      'Beta Culinary Recipes - Jones, 1st ed (2020) 9781111111111.pdf',
      'Beta Culinary Recipes - Jones, 2ed (2020) 9782222222222.pdf',
    ]);
    assert.deepEqual(fsim({ dir, minRating: 0.7 }), [[
      'Beta Culinary Recipes - Jones, 1st ed (2020) 9781111111111.pdf',
      'Beta Culinary Recipes - Jones, 2ed (2020) 9782222222222.pdf',
    ]]);
  } finally {
    removeDir(dir);
  }

  const volumeDir = makeTempDir();
  try {
    writeEmptyFiles(volumeDir, [
      'Alpha Astronomy Handbook Volume 1, 2ed.txt',
      'Alpha Astronomy Handbook Volume 2.txt',
    ]);
    assert.deepEqual(fsim({ dir: volumeDir, minRating: 0.7 }), []);
  } finally {
    removeDir(volumeDir);
  }
});

test('CLI --no-split-suspicious disables the default second pass', () => {
  const dir = makeTempDir();
  try {
    writeEmptyFiles(dir, [
      'Alpha Astronomy Handbook Volume 1.pdf',
      'Alpha Astronomy Handbook Volume 2.pdf',
    ]);
    assert.equal(runCli([dir]).stdout, '');
    const combined = runCli(['--no-split-suspicious', dir]);
    assert.equal(combined.status, 0);
    assert.equal(
      combined.stdout,
      'Alpha Astronomy Handbook Volume 1.pdf\n' +
        'Alpha Astronomy Handbook Volume 2.pdf\n--\n',
    );
    const help = runCli(['--help']);
    assert.match(help.stdout, /--split-suspicious/);
  } finally {
    removeDir(dir);
  }
});
