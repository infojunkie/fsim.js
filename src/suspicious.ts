import { compareStrings } from './normalize.ts';

const ROMANS: Record<string, string> = {
  i: 'I',
  ii: 'II',
  iii: 'III',
  iv: 'IV',
  v: 'V',
  vi: 'VI',
  vii: 'VII',
  viii: 'VIII',
  ix: 'IX',
  x: 'X',
  xi: 'XI',
  xii: 'XII',
  xiii: 'XIII',
  xiv: 'XIV',
  xv: 'XV',
  xvi: 'XVI',
  xvii: 'XVII',
  xviii: 'XVIII',
  xix: 'XIX',
  xx: 'XX',
};

const WORD_NUMBERS: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  first: '1',
  second: '2',
  third: '3',
  fourth: '4',
  fifth: '5',
  sixth: '6',
  seventh: '7',
  eighth: '8',
  ninth: '9',
  tenth: '10',
};

const ARABIC_NUMBERS: Record<string, string> = {
  'الأول': '1',
  'الثاني': '2',
  'الثالث': '3',
  'الرابع': '4',
  'الخامس': '5',
  'السادس': '6',
  'السابع': '7',
  'الثامن': '8',
  'التاسع': '9',
  'العاشر': '10',
  'الحادي عشر': '11',
  'الثاني عشر': '12',
};

const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

const NUMBER_TOKEN = String.raw`(?:\d{1,3}(?:st|nd|rd|th)?[A-Za-z]?|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)`;

const VOLUME_PATTERN = new RegExp(
  String.raw`\b(?:vol(?:ume)?s?|tomes?|books?|parts?|pt|bands?|bd)\.?\s*(${NUMBER_TOKEN})(?:\s*(?:,|and|&|-|–|—|to)\s*(${NUMBER_TOKEN}))?(?![A-Za-z0-9])`,
  'gi',
);

const ARABIC_VOLUME_PATTERN =
  /(?:الجزء|القسم|المجلد|الكتاب)\s*(?:ال)?(الحادي عشر|الثاني عشر|الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|[0-9]{1,3}|[٠-٩]{1,3})/g;

const ISBN_PATTERN = /(?<![0-9A-Za-z])([0-9]{9}[0-9Xx]|[0-9]{13})(?![0-9A-Za-z])/g;

function canonicalNumber(token: string): string | null {
  const trimmed = token.trim();
  const numeric = /^(\d{1,3})(?:st|nd|rd|th)?([A-Za-z])?$/i.exec(trimmed);
  if (numeric) {
    const value = String(Number(numeric[1]));
    return numeric[2] ? `${value}${numeric[2].toUpperCase()}` : value;
  }
  const lower = trimmed.toLowerCase();
  if (lower in ROMANS) {
    return ROMANS[lower]!;
  }
  if (lower in WORD_NUMBERS) {
    return WORD_NUMBERS[lower]!;
  }
  if (trimmed in ARABIC_NUMBERS) {
    return ARABIC_NUMBERS[trimmed]!;
  }
  let arabicDigits = '';
  for (const character of trimmed) {
    const digit = ARABIC_DIGITS[character];
    if (digit === undefined) {
      return null;
    }
    arabicDigits += digit;
  }
  return arabicDigits.length > 0 ? String(Number(arabicDigits)) : null;
}

/**
 * Extract a canonical, sorted key for explicit volume/tome/part/book
 * markers found in a filename stem. Returns an empty string when no marker
 * is present.
 */
export function volumeKey(stem: string): string {
  const values = new Set<string>();
  for (const match of stem.matchAll(VOLUME_PATTERN)) {
    const first = canonicalNumber(match[1]!);
    if (first !== null) {
      values.add(first);
    }
    if (match[2] !== undefined) {
      const second = canonicalNumber(match[2]);
      if (second !== null) {
        values.add(second);
      }
    }
  }
  for (const match of stem.matchAll(ARABIC_VOLUME_PATTERN)) {
    const value = canonicalNumber(match[1]!);
    if (value !== null) {
      values.add(value);
    }
  }
  return [...values].sort(compareStrings).join(',');
}

/** Convert an ISBN-10 to ISBN-13; ISBN-13 inputs are returned uppercased. */
export function normalizeIsbn(raw: string): string {
  const isbn = raw.toUpperCase();
  if (isbn.length === 10) {
    const core = `978${isbn.slice(0, 9)}`;
    let total = 0;
    for (let i = 0; i < core.length; i++) {
      total += Number(core[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const check = (10 - (total % 10)) % 10;
    return `${core}${check}`;
  }
  return isbn;
}

/**
 * Extract a canonical, sorted key of normalized ISBNs found in a filename
 * stem. Returns an empty string when no ISBN is present.
 */
export function isbnKey(stem: string): string {
  const values = new Set<string>();
  for (const match of stem.matchAll(ISBN_PATTERN)) {
    values.add(normalizeIsbn(match[1]!));
  }
  return [...values].sort(compareStrings).join(',');
}

const EDITION_WORD_NUMBERS: Record<string, string> = {
  first: '1',
  second: '2',
  third: '3',
  fourth: '4',
  fifth: '5',
  sixth: '6',
  seventh: '7',
  eighth: '8',
  ninth: '9',
  tenth: '10',
};

const EDITION_NUMBER_PATTERN =
  /(?<![0-9A-Za-z])(\d{1,2})\s*(?:st|nd|rd|th)?\s*(?:ed|edition|ed\.)(?![A-Za-z])/gi;

const EDITION_WORD_PATTERN =
  /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+edition\b/gi;

const EDITION_REVISION_PATTERN =
  /\b(revised|expanded|enlarged|updated|new\s+edition|international\s+edition)\b/gi;

/**
 * Extract a canonical, sorted key for explicit edition markers found in a
 * filename stem: numbered editions (`2ed`, `2nd edition`, `First Edition`)
 * and revision markers (`Revised`, `Expanded`, `Updated`, `New Edition`,
 * `International Edition`). Returns an empty string when no marker is
 * present.
 */
export function editionKey(stem: string): string {
  const values = new Set<string>();
  for (const match of stem.matchAll(EDITION_NUMBER_PATTERN)) {
    values.add(String(Number(match[1])));
  }
  for (const match of stem.matchAll(EDITION_WORD_PATTERN)) {
    values.add(EDITION_WORD_NUMBERS[match[1]!.toLowerCase()]!);
  }
  for (const match of stem.matchAll(EDITION_REVISION_PATTERN)) {
    values.add(match[1]!.toLowerCase().replace(/\s+/g, ' '));
  }
  return [...values].sort(compareStrings).join(',');
}

function partition(
  members: number[],
  keyOf: (id: number) => string,
  shouldPartition: (keys: string[]) => boolean,
): number[][] {
  const keys = members.map(keyOf);
  if (!shouldPartition(keys)) {
    return [members];
  }
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < members.length; i++) {
    const key = keys[i]!;
    let bucket = buckets.get(key);
    if (bucket === undefined) {
      bucket = [];
      buckets.set(key, bucket);
    }
    bucket.push(members[i]!);
  }
  return [...buckets.values()].sort((a, b) => a[0]! - b[0]!);
}

function componentsWithin(
  members: number[],
  adjacency: number[][],
): number[][] {
  const allowed = new Set(members);
  const seen = new Set<number>();
  const components: number[][] = [];

  for (const start of members) {
    if (seen.has(start)) {
      continue;
    }
    seen.add(start);
    const queue = [start];
    const component: number[] = [];
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head]!;
      component.push(current);
      for (const neighbor of adjacency[current]!) {
        if (allowed.has(neighbor) && !seen.has(neighbor)) {
          seen.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    component.sort((a, b) => a - b);
    components.push(component);
  }
  return components;
}

/**
 * Second pass applied to first-pass groups.
 *
 * Order of operations:
 *  1. Partition by explicit volume/part key when those differ. Volume
 *     differences make a group suspicious.
 *  2. Within each volume bucket, compare explicit edition markers. If they
 *     differ (a missing marker counts as its own value), the bucket is NOT
 *     suspicious and is kept intact even when normalized ISBNs differ. This
 *     short-circuit keeps subsequent editions of the same work as related
 *     matches rather than hiding them.
 *  3. Otherwise, if all files have ISBNs and normalized ISBNs differ, the
 *     bucket is suspicious and is partitioned by normalized ISBN.
 *  4. Re-apply the original similarity graph (or a complete graph when
 *     `adjacency` is null) inside every resulting bucket and drop components
 *     of size < 2.
 */
export function splitSuspiciousGroups(
  groups: number[][],
  adjacency: number[][] | null,
  stems: string[],
): number[][] {
  const result: number[][] = [];

  for (const group of groups) {
    const volumeBuckets = partition(
      group,
      (id) => volumeKey(stems[id]!),
      (keys) => keys.some((key) => key.length > 0) &&
        new Set(keys).size > 1,
    );

    for (const volumeBucket of volumeBuckets) {
      let finalBuckets: number[][];
      const editionKeys = volumeBucket.map((id) => editionKey(stems[id]!));
      if (new Set(editionKeys).size > 1) {
        // Differing editions short-circuit the suspicious (ISBN) evaluation.
        finalBuckets = [volumeBucket];
      } else {
        finalBuckets = partition(
          volumeBucket,
          (id) => isbnKey(stems[id]!),
          (keys) =>
            keys.every((key) => key.length > 0) &&
            new Set(keys).size > 1,
        );
      }

      for (const bucket of finalBuckets) {
        if (bucket.length < 2) {
          continue;
        }
        if (adjacency === null) {
          result.push([...bucket].sort((a, b) => a - b));
          continue;
        }
        for (const component of componentsWithin(bucket, adjacency)) {
          if (component.length > 1) {
            result.push(component);
          }
        }
      }
    }
  }

  result.sort((a, b) => a[0]! - b[0]!);
  return result;
}
