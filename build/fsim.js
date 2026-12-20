#!/usr/bin/env node

// src/cli.ts
import { createRequire } from "node:module";
import path4 from "node:path";
import meow from "meow";

// src/fsim.ts
import fs4 from "node:fs";
import path3 from "node:path";

// src/bigrams.ts
import path from "node:path";

// src/normalize.ts
var EXTENSION_RE = /^[A-Za-z0-9]{1,8}$/;
function stripExtension(filename) {
  const dot = filename.lastIndexOf(".");
  if (dot <= 0) {
    return filename;
  }
  const extension = filename.slice(dot + 1);
  return EXTENSION_RE.test(extension) ? filename.slice(0, dot) : filename;
}
function compareStrings(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// src/bigrams.ts
function encodeCorpus(paths) {
  const tokenIds = /* @__PURE__ */ new Map();
  const files = new Array(paths.length);
  for (let id = 0; id < paths.length; id++) {
    const relativePath = paths[id];
    const stem = stripExtension(path.basename(relativePath));
    const length = stem.length;
    if (length < 2) {
      files[id] = { id, path: relativePath, bigrams: new Uint32Array(0) };
      continue;
    }
    const bigrams = new Uint32Array(length - 1);
    for (let i = 0; i < length - 1; i++) {
      const key = (stem.charCodeAt(i) << 16 | stem.charCodeAt(i + 1)) >>> 0;
      let tokenId = tokenIds.get(key);
      if (tokenId === void 0) {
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

// src/ignore.ts
import fs from "node:fs";
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
function readIgnoreBlocks(ignoreFile, separator) {
  if (!fs.existsSync(ignoreFile)) {
    return [];
  }
  try {
    const content = fs.readFileSync(ignoreFile, { encoding: "utf8", flag: "r" });
    const blocks = [];
    let current = [];
    for (const rawLine of content.split(/\r\n|\n|\r/)) {
      const line = rawLine.trim();
      if (line === separator) {
        if (current.length > 0) {
          blocks.push(current);
          current = [];
        }
      } else if (line.length > 0) {
        current.push(line);
      }
    }
    if (current.length > 0) {
      blocks.push(current);
    }
    return blocks;
  } catch (error) {
    console.warn(`Failed to read ignore file ${ignoreFile}: ${errorMessage(error)}`);
    return [];
  }
}
function buildFileBlocks(files, blocks) {
  const indexByPath = /* @__PURE__ */ new Map();
  for (let i = 0; i < files.length; i++) {
    indexByPath.set(files[i], i);
  }
  const fileBlocks = files.map(() => []);
  for (let blockId = 0; blockId < blocks.length; blockId++) {
    const ids = [];
    const seen = /* @__PURE__ */ new Set();
    for (const filename of blocks[blockId]) {
      const id = indexByPath.get(filename);
      if (id !== void 0 && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
    if (ids.length > 1) {
      for (const id of ids) {
        fileBlocks[id].push(blockId);
      }
    }
  }
  return fileBlocks;
}

// src/group.ts
function isBlocked(fileBlocks, forbidden) {
  for (const block of fileBlocks) {
    if (forbidden.has(block)) {
      return true;
    }
  }
  return false;
}
function groupFiles(fileCount, adjacency, fileBlocks) {
  const assigned = new Uint8Array(fileCount);
  const groups = [];
  for (let seed = 0; seed < fileCount; seed++) {
    if (assigned[seed]) {
      continue;
    }
    assigned[seed] = 1;
    const forbidden = new Set(fileBlocks[seed]);
    const members = [];
    const queue = [];
    let head = 0;
    const addMember = (id) => {
      assigned[id] = 1;
      members.push(id);
      queue.push(id);
      for (const block of fileBlocks[id]) {
        forbidden.add(block);
      }
    };
    addMember(seed);
    while (head < queue.length) {
      const current = queue[head++];
      for (const neighbor of adjacency[current]) {
        if (assigned[neighbor]) {
          continue;
        }
        if (isBlocked(fileBlocks[neighbor], forbidden)) {
          continue;
        }
        addMember(neighbor);
      }
    }
    if (members.length > 1) {
      members.sort((x, y) => x - y);
      groups.push(members);
    }
  }
  groups.sort((x, y) => x[0] - y[0]);
  return groups;
}
function groupComplete(fileCount, fileBlocks) {
  const assigned = new Uint8Array(fileCount);
  const groups = [];
  for (let seed = 0; seed < fileCount; seed++) {
    if (assigned[seed]) {
      continue;
    }
    assigned[seed] = 1;
    const forbidden = new Set(fileBlocks[seed]);
    const members = [seed];
    for (let candidate = 0; candidate < fileCount; candidate++) {
      if (assigned[candidate]) {
        continue;
      }
      if (isBlocked(fileBlocks[candidate], forbidden)) {
        continue;
      }
      assigned[candidate] = 1;
      members.push(candidate);
      for (const block of fileBlocks[candidate]) {
        forbidden.add(block);
      }
    }
    if (members.length > 1) {
      members.sort((x, y) => x - y);
      groups.push(members);
    }
  }
  groups.sort((x, y) => x[0] - y[0]);
  return groups;
}

// src/listing.ts
import fs2 from "node:fs";
function isSkippedEntry(entry) {
  for (const component of entry.split(/[\\/]+/)) {
    if (component.length > 0 && component !== "." && component !== ".." && (component.startsWith(".") || component.startsWith("@"))) {
      return true;
    }
  }
  return false;
}
function readListing(listingFile) {
  const buffer = fs2.readFileSync(listingFile);
  const entries = [];
  if (buffer.includes(0)) {
    const text = buffer.toString("utf8");
    for (const entry of text.split("\0")) {
      if (entry.length > 0) {
        entries.push(entry);
      }
    }
  } else {
    const text = buffer.toString("utf8");
    for (let line of text.split("\n")) {
      if (line.endsWith("\r")) {
        line = line.slice(0, -1);
      }
      if (line.length > 0) {
        entries.push(line);
      }
    }
  }
  const unique = /* @__PURE__ */ new Set();
  for (const entry of entries) {
    if (!isSkippedEntry(entry)) {
      unique.add(entry);
    }
  }
  return [...unique].sort(compareStrings);
}

// src/scan.ts
import fs3 from "node:fs";
import path2 from "node:path";
function shouldSkip(name) {
  return name.startsWith(".") || name.startsWith("@");
}
function scanFiles(dir2, recursive) {
  const files = [];
  const walk = (absoluteDir, relativeDir) => {
    const entries = fs3.readdirSync(absoluteDir, { withFileTypes: true });
    for (const entry of entries) {
      if (shouldSkip(entry.name)) {
        continue;
      }
      const absolutePath = path2.join(absoluteDir, entry.name);
      const relativePath = relativeDir ? path2.join(relativeDir, entry.name) : entry.name;
      let isDirectory = entry.isDirectory();
      let isFile = entry.isFile();
      if (entry.isSymbolicLink()) {
        try {
          const stats = fs3.statSync(absolutePath);
          isDirectory = stats.isDirectory();
          isFile = stats.isFile();
        } catch {
          continue;
        }
      }
      if (isDirectory) {
        if (recursive) {
          walk(absolutePath, relativePath);
        }
      } else if (isFile) {
        files.push(relativePath);
      }
    }
  };
  walk(dir2, "");
  files.sort(compareStrings);
  return files;
}

// src/similarity.ts
var TOP_BITS = 256;
var MAX_TABLE_SIDE = 2048;
function exactRequiredMatch(minRating, a, b) {
  const denom = a + b;
  let match = Math.floor(minRating * denom / 2);
  if (match < 0) {
    match = 0;
  }
  while (2 * match / denom <= minRating) {
    match++;
  }
  while (match > 0 && 2 * (match - 1) / denom > minRating) {
    match--;
  }
  return match;
}
function diceAtLeast(a, b, required) {
  const na = a.length;
  const nb = b.length;
  let i = 0;
  let j = 0;
  let matches = 0;
  while (i < na && j < nb) {
    const av = a[i];
    const bv = b[j];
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
function findSimilarAdjacency(corpus, minRating) {
  const n = corpus.files.length;
  const adjacency = Array.from({ length: n }, () => []);
  const active = [];
  for (const file of corpus.files) {
    if (file.bigrams.length >= 1) {
      active.push(file);
    }
  }
  active.sort(
    (x, y) => x.bigrams.length - y.bigrams.length || x.id - y.id
  );
  const m = active.length;
  if (m < 2) {
    return adjacency;
  }
  const vocab = corpus.vocabSize;
  const documentFrequency = new Uint32Array(vocab);
  for (const file of active) {
    const bigrams = file.bigrams;
    let previous = -1;
    for (let i = 0; i < bigrams.length; i++) {
      const token = bigrams[i];
      if (token !== previous) {
        documentFrequency[token]++;
        previous = token;
      }
    }
  }
  const bitCount = Math.min(TOP_BITS, vocab);
  const words = Math.ceil(bitCount / 32);
  const bitOf = new Int16Array(vocab).fill(-1);
  if (bitCount > 0) {
    const tokenOrder = new Uint32Array(vocab);
    for (let i = 0; i < vocab; i++) {
      tokenOrder[i] = i;
    }
    tokenOrder.sort(
      (x, y) => documentFrequency[y] - documentFrequency[x] || x - y
    );
    for (let k = 0; k < bitCount; k++) {
      bitOf[tokenOrder[k]] = k;
    }
  }
  const lengths = new Int32Array(m);
  const ids = new Int32Array(m);
  const excessCommon = new Uint32Array(m);
  const tailOccurrences = new Uint32Array(m);
  const bigramLists = new Array(m);
  const bitsets = new Uint32Array(m * words);
  for (let i = 0; i < m; i++) {
    const file = active[i];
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
      const token = bigrams[j];
      let end = j + 1;
      while (end < bigrams.length && bigrams[end] === token) {
        end++;
      }
      const count = end - j;
      const bit = bitOf[token];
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
  const popcount16 = new Uint8Array(65536);
  for (let i = 1; i < 65536; i++) {
    popcount16[i] = popcount16[i >>> 1] + (i & 1);
  }
  const maxLength = lengths[m - 1];
  const side = maxLength + 1;
  let requiredTable = null;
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
      const a = lengths[i];
      while (right + 1 < m && 2 * a / (a + lengths[right + 1]) > minRating) {
        right++;
      }
      lengthLimit[i] = right;
    }
  }
  for (let i = 0; i < m; i++) {
    const a = lengths[i];
    const idI = ids[i];
    const bigramsI = bigramLists[i];
    const offsetI = i * words;
    const excessI = excessCommon[i];
    const tailI = tailOccurrences[i];
    const limit = lengthLimit[i];
    const tableRow = a * side;
    for (let j = i + 1; j <= limit; j++) {
      const b = lengths[j];
      const required = requiredTable !== null ? requiredTable[tableRow + b] : exactRequiredMatch(minRating, a, b);
      const excessJ = excessCommon[j];
      const tailJ = tailOccurrences[j];
      const bound = (excessI < excessJ ? excessI : excessJ) + (tailI < tailJ ? tailI : tailJ);
      if (required > bound) {
        const need = required - bound;
        const offsetJ = j * words;
        let shared = 0;
        for (let w = 0; w < words; w++) {
          const x = (bitsets[offsetI + w] & bitsets[offsetJ + w]) >>> 0;
          shared += popcount16[x & 65535] + popcount16[x >>> 16];
        }
        if (shared < need) {
          continue;
        }
      }
      if (!diceAtLeast(bigramsI, bigramLists[j], required)) {
        continue;
      }
      const idJ = ids[j];
      adjacency[idI].push(idJ);
      adjacency[idJ].push(idI);
    }
  }
  for (const neighbors of adjacency) {
    neighbors.sort((x, y) => x - y);
  }
  return adjacency;
}

// src/suspicious.ts
var ROMANS = {
  i: "I",
  ii: "II",
  iii: "III",
  iv: "IV",
  v: "V",
  vi: "VI",
  vii: "VII",
  viii: "VIII",
  ix: "IX",
  x: "X",
  xi: "XI",
  xii: "XII",
  xiii: "XIII",
  xiv: "XIV",
  xv: "XV",
  xvi: "XVI",
  xvii: "XVII",
  xviii: "XVIII",
  xix: "XIX",
  xx: "XX"
};
var WORD_NUMBERS = {
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  first: "1",
  second: "2",
  third: "3",
  fourth: "4",
  fifth: "5",
  sixth: "6",
  seventh: "7",
  eighth: "8",
  ninth: "9",
  tenth: "10"
};
var ARABIC_NUMBERS = {
  "\u0627\u0644\u0623\u0648\u0644": "1",
  "\u0627\u0644\u062B\u0627\u0646\u064A": "2",
  "\u0627\u0644\u062B\u0627\u0644\u062B": "3",
  "\u0627\u0644\u0631\u0627\u0628\u0639": "4",
  "\u0627\u0644\u062E\u0627\u0645\u0633": "5",
  "\u0627\u0644\u0633\u0627\u062F\u0633": "6",
  "\u0627\u0644\u0633\u0627\u0628\u0639": "7",
  "\u0627\u0644\u062B\u0627\u0645\u0646": "8",
  "\u0627\u0644\u062A\u0627\u0633\u0639": "9",
  "\u0627\u0644\u0639\u0627\u0634\u0631": "10",
  "\u0627\u0644\u062D\u0627\u062F\u064A \u0639\u0634\u0631": "11",
  "\u0627\u0644\u062B\u0627\u0646\u064A \u0639\u0634\u0631": "12"
};
var ARABIC_DIGITS = {
  "\u0660": "0",
  "\u0661": "1",
  "\u0662": "2",
  "\u0663": "3",
  "\u0664": "4",
  "\u0665": "5",
  "\u0666": "6",
  "\u0667": "7",
  "\u0668": "8",
  "\u0669": "9"
};
var NUMBER_TOKEN = String.raw`(?:\d{1,3}(?:st|nd|rd|th)?[A-Za-z]?|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)`;
var VOLUME_PATTERN = new RegExp(
  String.raw`\b(?:vol(?:ume)?s?|tomes?|books?|parts?|pt|bands?|bd)\.?\s*(${NUMBER_TOKEN})(?:\s*(?:,|and|&|-|–|—|to)\s*(${NUMBER_TOKEN}))?(?![A-Za-z0-9])`,
  "gi"
);
var ARABIC_VOLUME_PATTERN = /(?:الجزء|القسم|المجلد|الكتاب)\s*(?:ال)?(الحادي عشر|الثاني عشر|الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|[0-9]{1,3}|[٠-٩]{1,3})/g;
var ISBN_PATTERN = /(?<![0-9A-Za-z])([0-9]{9}[0-9Xx]|[0-9]{13})(?![0-9A-Za-z])/g;
function canonicalNumber(token) {
  const trimmed = token.trim();
  const numeric = /^(\d{1,3})(?:st|nd|rd|th)?([A-Za-z])?$/i.exec(trimmed);
  if (numeric) {
    const value = String(Number(numeric[1]));
    return numeric[2] ? `${value}${numeric[2].toUpperCase()}` : value;
  }
  const lower = trimmed.toLowerCase();
  if (lower in ROMANS) {
    return ROMANS[lower];
  }
  if (lower in WORD_NUMBERS) {
    return WORD_NUMBERS[lower];
  }
  if (trimmed in ARABIC_NUMBERS) {
    return ARABIC_NUMBERS[trimmed];
  }
  let arabicDigits = "";
  for (const character of trimmed) {
    const digit = ARABIC_DIGITS[character];
    if (digit === void 0) {
      return null;
    }
    arabicDigits += digit;
  }
  return arabicDigits.length > 0 ? String(Number(arabicDigits)) : null;
}
function volumeKey(stem) {
  const values = /* @__PURE__ */ new Set();
  for (const match of stem.matchAll(VOLUME_PATTERN)) {
    const first = canonicalNumber(match[1]);
    if (first !== null) {
      values.add(first);
    }
    if (match[2] !== void 0) {
      const second = canonicalNumber(match[2]);
      if (second !== null) {
        values.add(second);
      }
    }
  }
  for (const match of stem.matchAll(ARABIC_VOLUME_PATTERN)) {
    const value = canonicalNumber(match[1]);
    if (value !== null) {
      values.add(value);
    }
  }
  return [...values].sort(compareStrings).join(",");
}
function normalizeIsbn(raw) {
  const isbn = raw.toUpperCase();
  if (isbn.length === 10) {
    const core = `978${isbn.slice(0, 9)}`;
    let total = 0;
    for (let i = 0; i < core.length; i++) {
      total += Number(core[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const check = (10 - total % 10) % 10;
    return `${core}${check}`;
  }
  return isbn;
}
function isbnKey(stem) {
  const values = /* @__PURE__ */ new Set();
  for (const match of stem.matchAll(ISBN_PATTERN)) {
    values.add(normalizeIsbn(match[1]));
  }
  return [...values].sort(compareStrings).join(",");
}
var EDITION_WORD_NUMBERS = {
  first: "1",
  second: "2",
  third: "3",
  fourth: "4",
  fifth: "5",
  sixth: "6",
  seventh: "7",
  eighth: "8",
  ninth: "9",
  tenth: "10"
};
var EDITION_NUMBER_PATTERN = /(?<![0-9A-Za-z])(\d{1,2})\s*(?:st|nd|rd|th)?\s*(?:ed|edition|ed\.)(?![A-Za-z])/gi;
var EDITION_WORD_PATTERN = /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+edition\b/gi;
var EDITION_REVISION_PATTERN = /\b(revised|expanded|enlarged|updated|new\s+edition|international\s+edition)\b/gi;
function editionKey(stem) {
  const values = /* @__PURE__ */ new Set();
  for (const match of stem.matchAll(EDITION_NUMBER_PATTERN)) {
    values.add(String(Number(match[1])));
  }
  for (const match of stem.matchAll(EDITION_WORD_PATTERN)) {
    values.add(EDITION_WORD_NUMBERS[match[1].toLowerCase()]);
  }
  for (const match of stem.matchAll(EDITION_REVISION_PATTERN)) {
    values.add(match[1].toLowerCase().replace(/\s+/g, " "));
  }
  return [...values].sort(compareStrings).join(",");
}
function partition(members, keyOf, shouldPartition) {
  const keys = members.map(keyOf);
  if (!shouldPartition(keys)) {
    return [members];
  }
  const buckets = /* @__PURE__ */ new Map();
  for (let i = 0; i < members.length; i++) {
    const key = keys[i];
    let bucket = buckets.get(key);
    if (bucket === void 0) {
      bucket = [];
      buckets.set(key, bucket);
    }
    bucket.push(members[i]);
  }
  return [...buckets.values()].sort((a, b) => a[0] - b[0]);
}
function componentsWithin(members, adjacency) {
  const allowed = new Set(members);
  const seen = /* @__PURE__ */ new Set();
  const components = [];
  for (const start of members) {
    if (seen.has(start)) {
      continue;
    }
    seen.add(start);
    const queue = [start];
    const component = [];
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      component.push(current);
      for (const neighbor of adjacency[current]) {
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
function splitSuspiciousGroups(groups, adjacency, stems) {
  const result = [];
  for (const group of groups) {
    const volumeBuckets = partition(
      group,
      (id) => volumeKey(stems[id]),
      (keys) => keys.some((key) => key.length > 0) && new Set(keys).size > 1
    );
    for (const volumeBucket of volumeBuckets) {
      let finalBuckets;
      const editionKeys = volumeBucket.map((id) => editionKey(stems[id]));
      if (new Set(editionKeys).size > 1) {
        finalBuckets = [volumeBucket];
      } else {
        finalBuckets = partition(
          volumeBucket,
          (id) => isbnKey(stems[id]),
          (keys) => keys.every((key) => key.length > 0) && new Set(keys).size > 1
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
  result.sort((a, b) => a[0] - b[0]);
  return result;
}

// src/fsim.ts
var DEFAULT_MIN_RATING = 0.7;
var DEFAULT_SEPARATOR = "--";
function statTarget(target) {
  try {
    return fs4.statSync(target);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Cannot access ${target}: ${message}`);
  }
}
function fsim(options) {
  const target = options.dir;
  const minRating = options.minRating ?? DEFAULT_MIN_RATING;
  const separator = options.separator ?? DEFAULT_SEPARATOR;
  const recursive = options.recursive ?? false;
  const splitSuspicious = options.splitSuspicious ?? true;
  const targetStats = statTarget(target);
  let files;
  let defaultIgnoreFile;
  if (targetStats.isDirectory()) {
    files = scanFiles(target, recursive);
    defaultIgnoreFile = path3.join(target, ".fsimignore");
  } else if (targetStats.isFile()) {
    files = readListing(target);
    defaultIgnoreFile = path3.join(path3.dirname(target), ".fsimignore");
  } else {
    throw new Error(`Cannot read ${target}: not a directory or regular file`);
  }
  if (files.length < 2) {
    return [];
  }
  const ignoreBlocks = readIgnoreBlocks(
    options.ignoreFile ?? defaultIgnoreFile,
    separator
  );
  const fileBlocks = buildFileBlocks(files, ignoreBlocks);
  if (Number.isNaN(minRating) || minRating >= 1) {
    return [];
  }
  let groups;
  let adjacency = null;
  if (minRating < 0) {
    groups = groupComplete(files.length, fileBlocks);
  } else {
    const corpus = encodeCorpus(files);
    adjacency = findSimilarAdjacency(corpus, minRating);
    groups = groupFiles(files.length, adjacency, fileBlocks);
  }
  if (splitSuspicious) {
    const stems = files.map(
      (file) => stripExtension(path3.basename(file))
    );
    groups = splitSuspiciousGroups(groups, adjacency, stems);
  }
  return groups.map((group) => group.map((id) => files[id]));
}

// src/cli.ts
var packageJson = createRequire(import.meta.url)("../package.json");
var cli = meow(`
  Usage: ${path4.basename(process.argv[1] ?? "fsim")} /path/to/files-or-listing

  Options:
    -r, --recursive           recurse into subdirectories (default: no recursion)
    -m, --minimum             minimum similarity rating between 0.0 and 1.0 (default: ${DEFAULT_MIN_RATING})
    -s, --separator           separator between similar sets (default: ${DEFAULT_SEPARATOR})
    -i, --ignore              path to ignore file (default: .fsimignore next to target)
    --split-suspicious        split suspicious volume/ISBN groups; keep edition variants (default: enabled; disable with --no-split-suspicious)
    -h, --help                show usage information
    -v, --version             show version information
`, {
  pkg: packageJson,
  autoVersion: false,
  flags: {
    recursive: {
      type: "boolean",
      alias: "r"
    },
    minimum: {
      type: "number",
      alias: "m",
      default: DEFAULT_MIN_RATING
    },
    separator: {
      type: "string",
      alias: "s",
      default: DEFAULT_SEPARATOR
    },
    ignore: {
      type: "string",
      alias: "i"
    },
    splitSuspicious: {
      type: "boolean",
      default: true
    },
    help: {
      type: "boolean",
      alias: "h"
    },
    version: {
      type: "boolean",
      alias: "v"
    }
  }
});
if (cli.flags.version) {
  cli.showVersion();
}
if (cli.flags.help || cli.input.length === 0) {
  cli.showHelp();
}
var dir = cli.input[0];
try {
  const results = fsim({
    dir,
    minRating: cli.flags.minimum,
    separator: cli.flags.separator,
    recursive: cli.flags.recursive,
    ignoreFile: cli.flags.ignore,
    splitSuspicious: cli.flags.splitSuspicious
  });
  for (const result of results) {
    for (const file of result) {
      console.log(file);
    }
    console.log(cli.flags.separator);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`fsim: ${message}`);
  process.exitCode = 1;
}
