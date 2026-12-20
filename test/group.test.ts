import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFileBlocks } from '../src/ignore.ts';
import { groupComplete, groupFiles } from '../src/group.ts';

test('groupFiles excludes same-block files symmetrically and blocks transitive grouping', () => {
  const files = ['a.txt', 'b.txt', 'c.txt'];
  const adjacency = [
    [1, 2],
    [0, 2],
    [0, 1],
  ];
  // a and c are excluded; b is similar to both.
  const blocks = [['a.txt', 'c.txt']];
  const fileBlocks = buildFileBlocks(files, blocks);
  // Seed a: b joins, c is forbidden even though c is adjacent to a and b.
  assert.deepEqual(groupFiles(files.length, adjacency, fileBlocks), [[0, 1]]);

  // Excluding a and b instead: a groups with c; b ends up alone.
  const otherBlocks = buildFileBlocks(files, [['a.txt', 'b.txt']]);
  assert.deepEqual(groupFiles(files.length, adjacency, otherBlocks), [[0, 2]]);
});

test('groupFiles uses union of same-block pairs for overlapping blocks', () => {
  const files = ['a.txt', 'b.txt', 'c.txt'];
  const blocks = [
    ['a.txt', 'b.txt'],
    ['b.txt', 'c.txt'],
  ];
  const fileBlocks = buildFileBlocks(files, blocks);
  // a and c share no block, so they can group together; b is excluded from both.
  assert.deepEqual(fileBlocks, [[0], [0, 1], [1]]);
  const adjacency = [
    [1, 2],
    [0, 2],
    [0, 1],
  ];
  assert.deepEqual(groupFiles(files.length, adjacency, fileBlocks), [[0, 2]]);
});

test('groupFiles is deterministic and order-independent across adjacency input order', () => {
  const files = ['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt'];
  const adjacency = [
    [4, 2, 1],
    [0, 2],
    [0, 1, 4],
    [4],
    [0, 2, 3],
  ];
  const sorted = adjacency.map((list) => [...list].sort((x, y) => x - y));
  const blocks = buildFileBlocks(files, []);
  assert.deepEqual(groupFiles(5, adjacency, blocks), groupFiles(5, sorted, blocks));
  assert.deepEqual(groupFiles(5, adjacency, blocks), [[0, 1, 2, 3, 4]]);
});

test('groupComplete implements the same semantics for every pair matching', () => {
  const files = ['a.txt', 'b.txt', 'c.txt', 'd.txt'];
  const blocks = buildFileBlocks(files, [['a.txt', 'c.txt']]);
  assert.deepEqual(groupComplete(files.length, blocks), [[0, 1, 3]]);
})
