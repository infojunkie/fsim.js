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
 * A group is suspicious when membership differs in explicit volume/part
 * markers, or all files have normalized ISBNs and those differ. Suspicious
 * groups are partitioned by volume key first, then by normalized ISBN key
 * within each volume bucket. The original similarity graph (or a complete
 * graph when `adjacency` is null) is re-applied inside every bucket, and
 * resulting components of size < 2 are dropped.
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
      const isbnBuckets = partition(
        volumeBucket,
        (id) => isbnKey(stems[id]!),
        (keys) =>
          keys.every((key) => key.length > 0) &&
          new Set(keys).size > 1,
      );

      for (const bucket of isbnBuckets) {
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
