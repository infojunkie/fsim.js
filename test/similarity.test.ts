import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { encodeCorpus } from '../src/bigrams.ts';
import { findSimilarAdjacency } from '../src/similarity.ts';
import { stripExtension } from '../src/normalize.ts';
import { mulberry32 } from './helpers.ts';

function bigramBag(stem: string): Map<string, number> {
  const bag = new Map<string, number>();
  for (let i = 0; i < stem.length - 1; i++) {
    const key = stem.slice(i, i + 2);
    bag.set(key, (bag.get(key) ?? 0) + 1);
  }
  return bag;
}

// Reference implementation matching the original fsim Dice formula exactly.
function oracleDice(first: string, second: string): number {
  if (first.length < 2 || second.length < 2) {
    return 0;
  }
  const map1 = bigramBag(first);
  const map2 = bigramBag(second);
  let match = 0;
  for (const [key, count] of map1) {
    const other = map2.get(key);
    if (other !== undefined) {
      match += Math.min(count, other);
    }
  }
  return 2.0 * match / (first.length + second.length - 2);
}

function bruteAdjacency(paths: string[], minRating: number): number[][] {
  const stems = paths.map((p) => stripExtension(path.basename(p)));
  const adjacency: number[][] = paths.map(() => []);
  for (let i = 0; i < paths.length; i++) {
    for (let j = i + 1; j < paths.length; j++) {
      if (oracleDice(stems[i]!, stems[j]!) > minRating) {
        adjacency[i]!.push(j);
        adjacency[j]!.push(i);
      }
    }
  }
  for (const list of adjacency) {
    list.sort((x, y) => x - y);
  }
  return adjacency;
}

function assertMatchesOracle(paths: string[], minRating: number): void {
  const expected = bruteAdjacency(paths, minRating);
  const actual = findSimilarAdjacency(encodeCorpus(paths), minRating);
  assert.deepEqual(actual, expected, `rating ${minRating}, n=${paths.length}`);
}

test('exact similarity matches brute force on fixture-sized and random inputs', () => {
  const random = mulberry32(12345);
  const alphabet = 'abcdefghijklmnopqrstuvwxyz ABC-0123456789';
  const thresholds = [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1];

  for (let round = 0; round < 25; round++) {
    const count = 2 + Math.floor(random() * 35);
    const names: string[] = [];
    for (let i = 0; i < count; i++) {
      const length = 1 + Math.floor(random() * 50);
      let name = '';
      for (let k = 0; k < length; k++) {
        name += alphabet[Math.floor(random() * alphabet.length)];
      }
      names.push(`${name}.txt`);
    }
    // Add some near-duplicates so matches actually occur.
    for (let i = 0; i < Math.min(3, count); i++) {
      const base = names[i]!.slice(0, -4);
      const cut = Math.max(0, base.length - 1 - Math.floor(random() * 3));
      names.push(`${base.slice(0, cut)}${randomChar(random)}${base.slice(cut)}.pdf`);
    }
    const threshold = thresholds[Math.floor(random() * thresholds.length)]!;
    assertMatchesOracle(names, threshold);
  }
});

function randomChar(random: () => number): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  return alphabet[Math.floor(random() * alphabet.length)]!;
}

test('bitset filter with tail tokens is exact when vocabulary exceeds 256', () => {
  const random = mulberry32(99);
  const alphabet = Array.from({ length: 180 }, (_, i) =>
    String.fromCharCode(0x4e00 + i),
  );
  const paths: string[] = [];
  const makeName = (length: number): string => {
    let result = '';
    for (let i = 0; i < length; i++) {
      result += alphabet[Math.floor(random() * alphabet.length)];
    }
    return result;
  };
  for (let i = 0; i < 30; i++) {
    const base = makeName(25);
    paths.push(`${base}.txt`);
    // Near-duplicate sharing most bigrams but introducing distinct tokens.
    paths.push(`${base.slice(0, 20)}${makeName(5)}.txt`);
  }
  paths.push('a.txt', 'b.txt', 'ab.txt');
  for (const threshold of [0, 0.4, 0.6, 0.7, 0.8]) {
    assertMatchesOracle(paths, threshold);
  }
});

test('ratio filter is strict at an exact Dice boundary', () => {
  const first = 'abcdefghijkl';
  const second = 'abcdefghijkm';
  const rating = oracleDice(first, second);
  const paths = [`${first}.txt`, `${second}.txt`];
  assert.equal(findSimilarAdjacency(encodeCorpus(paths), rating).flat().length, 0);
  assert.equal(findSimilarAdjacency(encodeCorpus(paths), rating - 1e-9).flat().length, 2);
  // Strings shorter than two characters always rate 0.
  const shortPaths = ['a.txt', 'b.txt', 'a.pdf'];
  assert.equal(findSimilarAdjacency(encodeCorpus(shortPaths), 0).flat().length, 0);
});
