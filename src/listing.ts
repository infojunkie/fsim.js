import fs from 'node:fs';
import { compareStrings } from './normalize.ts';

function isSkippedEntry(entry: string): boolean {
  for (const component of entry.split(/[\\/]+/)) {
    if (
      component.length > 0 &&
      component !== '.' &&
      component !== '..' &&
      (component.startsWith('.') || component.startsWith('@'))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Read a text file listing of paths (one per line), or a NUL-delimited
 * listing when the file contains NUL bytes (e.g. `find -print0`).
 *
 * Entries are preserved verbatim apart from stripping trailing line-ending
 * CR in newline mode. Empty records and entries with a path component
 * starting with `.` or `@` are skipped. Duplicate entries are collapsed and
 * the result is sorted deterministically.
 */
export function readListing(listingFile: string): string[] {
  const buffer = fs.readFileSync(listingFile);
  const entries: string[] = [];

  if (buffer.includes(0)) {
    const text = buffer.toString('utf8');
    for (const entry of text.split('\0')) {
      if (entry.length > 0) {
        entries.push(entry);
      }
    }
  } else {
    const text = buffer.toString('utf8');
    for (let line of text.split('\n')) {
      if (line.endsWith('\r')) {
        line = line.slice(0, -1);
      }
      if (line.length > 0) {
        entries.push(line);
      }
    }
  }

  const unique = new Set<string>();
  for (const entry of entries) {
    if (!isSkippedEntry(entry)) {
      unique.add(entry);
    }
  }

  return [...unique].sort(compareStrings);
}
