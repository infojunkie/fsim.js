import fs from 'node:fs';
import path from 'node:path';
import { encodeCorpus } from './bigrams.ts';
import { buildFileBlocks, readIgnoreBlocks } from './ignore.ts';
import { groupComplete, groupFiles } from './group.ts';
import { readListing } from './listing.ts';
import { stripExtension } from './normalize.ts';
import { scanFiles } from './scan.ts';
import { findSimilarAdjacency } from './similarity.ts';
import { splitSuspiciousGroups } from './suspicious.ts';

export const DEFAULT_MIN_RATING = 0.7;
export const DEFAULT_SEPARATOR = '--';

export interface FsimOptions {
  /** Directory to scan, or a text listing file of paths. */
  dir: string;
  minRating?: number;
  separator?: string;
  recursive?: boolean;
  /** Override the ignore file (defaults to .fsimignore next to the target). */
  ignoreFile?: string;
  /**
   * Split suspicious groups that differ in volume/part markers or normalized
   * ISBNs into volume/ISBN buckets (default: true).
   */
  splitSuspicious?: boolean;
}

function statTarget(target: string): fs.Stats {
  try {
    return fs.statSync(target);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Cannot access ${target}: ${message}`);
  }
}

/**
 * Find groups of similarly-named files in `options.dir`, which may be a
 * directory or a text listing file of paths.
 *
 * Results are deterministic: groups are ordered by their first (smallest)
 * path and members are sorted lexicographically. Dotfiles and entries
 * starting with `@` are skipped, as are subdirectories unless `recursive`
 * is true (listing mode is always flat).
 */
export function fsim(options: FsimOptions): string[][] {
  const target = options.dir;
  const minRating = options.minRating ?? DEFAULT_MIN_RATING;
  const separator = options.separator ?? DEFAULT_SEPARATOR;
  const recursive = options.recursive ?? false;
  const splitSuspicious = options.splitSuspicious ?? true;

  const targetStats = statTarget(target);
  let files: string[];
  let defaultIgnoreFile: string;
  if (targetStats.isDirectory()) {
    files = scanFiles(target, recursive);
    defaultIgnoreFile = path.join(target, '.fsimignore');
  } else if (targetStats.isFile()) {
    files = readListing(target);
    defaultIgnoreFile = path.join(path.dirname(target), '.fsimignore');
  } else {
    throw new Error(`Cannot read ${target}: not a directory or regular file`);
  }

  if (files.length < 2) {
    return [];
  }

  const ignoreBlocks = readIgnoreBlocks(
    options.ignoreFile ?? defaultIgnoreFile,
    separator,
  );
  const fileBlocks = buildFileBlocks(files, ignoreBlocks);

  if (Number.isNaN(minRating) || minRating >= 1) {
    return [];
  }

  let groups: number[][];
  let adjacency: number[][] | null = null;
  if (minRating < 0) {
    groups = groupComplete(files.length, fileBlocks);
  } else {
    const corpus = encodeCorpus(files);
    adjacency = findSimilarAdjacency(corpus, minRating);
    groups = groupFiles(files.length, adjacency, fileBlocks);
  }

  if (splitSuspicious) {
    const stems = files.map((file) =>
      stripExtension(path.basename(file)),
    );
    groups = splitSuspiciousGroups(groups, adjacency, stems);
  }

  return groups.map((group) => group.map((id) => files[id]!));
}
