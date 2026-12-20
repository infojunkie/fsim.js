import path from 'node:path';
import { stripExtension } from './normalize.ts';

export interface EncodedFile {
  /** Index in the lexicographically sorted relative-path list. */
  id: number;
  /** Relative path as displayed to the user. */
  path: string;
  /** Sorted bigram token IDs, including duplicates (multiset). */
  bigrams: Uint32Array;
}

export interface EncodedCorpus {
  files: EncodedFile[];
  vocabSize: number;
}

/**
 * Encode every filename (extension stripped, basename only) as a sorted
 * bigram multiset. Bigram token IDs are shared across the corpus so token
 * equality is integer equality. Files whose stem is shorter than two UTF-16
 * code units have an empty bigram bag.
 */
export function encodeCorpus(paths: string[]): EncodedCorpus {
  const tokenIds = new Map<number, number>();
  const files: EncodedFile[] = new Array(paths.length);

  for (let id = 0; id < paths.length; id++) {
    const relativePath = paths[id]!;
    const stem = stripExtension(path.basename(relativePath));
    const length = stem.length;

    if (length < 2) {
      files[id] = { id, path: relativePath, bigrams: new Uint32Array(0) };
      continue;
    }

    const bigrams = new Uint32Array(length - 1);
    for (let i = 0; i < length - 1; i++) {
      const key = ((stem.charCodeAt(i) << 16) | stem.charCodeAt(i + 1)) >>> 0;
      let tokenId = tokenIds.get(key);
      if (tokenId === undefined) {
        tokenId = tokenIds.size;
        tokenIds.set(key, tokenId);
      }
      bigrams[i] = tokenId;
    }
    bigrams.sort();
    files[id] = { id, path: relativePath, bigrams };
  }

  return { files, vocabSize: tokenIds.size };
}
