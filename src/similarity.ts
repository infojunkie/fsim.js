import type { EncodedCorpus } from './bigrams.ts';

const TOP_BITS = 256;
const MAX_TABLE_SIDE = 2048;

/** Smallest integer match count m with 2.0 * m / denom > minRating. */
function exactRequiredMatch(minRating: number, a: number, b: number): number {
  const denom = a + b;
  let match = Math.floor(minRating * denom / 2);
  if (match < 0) {
    match = 0;
  }
  while (2.0 * match / denom <= minRating) {
    match++;
  }
  while (match > 0 && 2.0 * (match - 1) / denom > minRating) {
    match--;
  }
  return match;
}

/** Exact multiset intersection check against a precomputed required match. */
function diceAtLeast(a: Uint32Array, b: Uint32Array, required: number): boolean {
  const na = a.length;
  const nb = b.length;
  let i = 0;
  let j = 0;
  let matches = 0;

  while (i < na && j < nb) {
    const av = a[i]!;
    const bv = b[j]!;
    if (av === bv) {
      matches++;
      i++;
      j++;
      if (matches >= required) {
        return true;
      }
    } else if (av < bv) {
      i++;
    } else {
      j++;
    }
    const remainingA = na - i;
    const remainingB = nb - j;
    const remaining = remainingA < remainingB ? remainingA : remainingB;
    if (matches + remaining < required) {
      return false;
    }
  }
  return matches >= required;
}

/**
 * Compute the undirected adjacency list of files whose Dice similarity of
 * bigram multisets is strictly greater than `minRating`.
 *
 * The pairwise pass is exact. For speed it first applies:
 *  - the exact length-ratio bound: 2 * min(a, b) / (a + b) > threshold;
 *  - an exact upper bound on the multiset overlap using a 256-bit presence
 *    bitset over the most frequent bigram types plus the multiplicity excess
 *    (unique-token overlap + excess + tail occurrences).
 * Only pairs that survive both filters are verified with the exact merge.
 */
export function findSimilarAdjacency(
  corpus: EncodedCorpus,
  minRating: number,
): number[][] {
  const n = corpus.files.length;
  const adjacency: number[][] = Array.from({ length: n }, () => []);

  const active: typeof corpus.files = [];
  for (const file of corpus.files) {
    if (file.bigrams.length >= 1) {
      active.push(file);
    }
  }
  active.sort(
    (x, y) => x.bigrams.length - y.bigrams.length || x.id - y.id,
  );
  const m = active.length;
  if (m < 2) {
    return adjacency;
  }

  // Document frequency (number of files containing each bigram type).
  const vocab = corpus.vocabSize;
  const documentFrequency = new Uint32Array(vocab);
  for (const file of active) {
    const bigrams = file.bigrams;
    let previous = -1;
    for (let i = 0; i < bigrams.length; i++) {
      const token = bigrams[i]!;
      if (token !== previous) {
        documentFrequency[token]++;
        previous = token;
      }
    }
  }

  // Select the most frequent bigram types for the bitset filter.
  const bitCount = Math.min(TOP_BITS, vocab);
  const words = Math.ceil(bitCount / 32);
  const bitOf = new Int16Array(vocab).fill(-1);
  if (bitCount > 0) {
    const tokenOrder = new Uint32Array(vocab);
    for (let i = 0; i < vocab; i++) {
      tokenOrder[i] = i;
    }
    tokenOrder.sort(
      (x, y) => documentFrequency[y]! - documentFrequency[x]! || x - y,
    );
    for (let k = 0; k < bitCount; k++) {
      bitOf[tokenOrder[k]!] = k;
    }
  }

  const lengths = new Int32Array(m);
  const ids = new Int32Array(m);
  const excessCommon = new Uint32Array(m);
  const tailOccurrences = new Uint32Array(m);
  const bigramLists: Uint32Array[] = new Array(m);
  const bitsets = new Uint32Array(m * words);

  for (let i = 0; i < m; i++) {
    const file = active[i]!;
    const bigrams = file.bigrams;
    lengths[i] = bigrams.length;
    ids[i] = file.id;
    bigramLists[i] = bigrams;

    let commonOccurrences = 0;
    let uniqueCommon = 0;
    let tail = 0;
    const offset = i * words;

    let j = 0;
    while (j < bigrams.length) {
      const token = bigrams[j]!;
      let end = j + 1;
      while (end < bigrams.length && bigrams[end] === token) {
        end++;
      }
      const count = end - j;
      const bit = bitOf[token]!;
      if (bit >= 0) {
        commonOccurrences += count;
        uniqueCommon++;
        bitsets[offset + (bit >>> 5)] |= 1 << (bit & 31);
      } else {
        tail += count;
      }
      j = end;
    }
    excessCommon[i] = commonOccurrences - uniqueCommon;
    tailOccurrences[i] = tail;
  }

  // Popcount lookup table for 16-bit halves.
  const popcount16 = new Uint8Array(65536);
  for (let i = 1; i < 65536; i++) {
    popcount16[i] = popcount16[i >>> 1]! + (i & 1);
  }

  // Length-ratio window (active is sorted by bigram count ascending).
  const maxLength = lengths[m - 1]!;
  const side = maxLength + 1;
  let requiredTable: Uint32Array | null = null;
  if (side <= MAX_TABLE_SIDE) {
    requiredTable = new Uint32Array(side * side);
    for (let a = 1; a <= maxLength; a++) {
      const row = a * side;
      for (let b = 1; b <= maxLength; b++) {
        requiredTable[row + b] = exactRequiredMatch(minRating, a, b);
      }
    }
  }

  const lengthLimit = new Int32Array(m);
  {
    let right = 0;
    for (let i = 0; i < m; i++) {
      if (right < i) {
        right = i;
      }
      const a = lengths[i]!;
      while (
        right + 1 < m &&
        2.0 * a / (a + lengths[right + 1]!) > minRating
      ) {
        right++;
      }
      lengthLimit[i] = right;
    }
  }

  for (let i = 0; i < m; i++) {
    const a = lengths[i]!;
    const idI = ids[i]!;
    const bigramsI = bigramLists[i]!;
    const offsetI = i * words;
    const excessI = excessCommon[i]!;
    const tailI = tailOccurrences[i]!;
    const limit = lengthLimit[i]!;
    const tableRow = a * side;

    for (let j = i + 1; j <= limit; j++) {
      const b = lengths[j]!;
      const required = requiredTable !== null
        ? requiredTable[tableRow + b]!
        : exactRequiredMatch(minRating, a, b);

      const excessJ = excessCommon[j]!;
      const tailJ = tailOccurrences[j]!;
      const bound = (excessI < excessJ ? excessI : excessJ) +
        (tailI < tailJ ? tailI : tailJ);

      if (required > bound) {
        const need = required - bound;
        const offsetJ = j * words;
        let shared = 0;
        for (let w = 0; w < words; w++) {
          const x = (bitsets[offsetI + w]! & bitsets[offsetJ + w]!) >>> 0;
          shared += popcount16[x & 0xffff]! + popcount16[x >>> 16]!;
        }
        if (shared < need) {
          continue;
        }
      }

      if (!diceAtLeast(bigramsI, bigramLists[j]!, required)) {
        continue;
      }
      const idJ = ids[j]!;
      adjacency[idI]!.push(idJ);
      adjacency[idJ]!.push(idI);
    }
  }

  for (const neighbors of adjacency) {
    neighbors.sort((x, y) => x - y);
  }
  return adjacency;
}
