import fs from 'node:fs';
import path from 'node:path';
import { compareStrings } from './normalize.ts';

function shouldSkip(name: string): boolean {
  return name.startsWith('.') || name.startsWith('@');
}

/**
 * Collect regular files below `dir`, skipping dotfiles, @-prefixed entries
 * and (when not recursive) subdirectories. Returned paths are relative to
 * `dir`, using the platform separator, and sorted deterministically.
 */
export function scanFiles(dir: string, recursive: boolean): string[] {
  const files: string[] = [];

  const walk = (absoluteDir: string, relativeDir: string): void => {
    const entries = fs.readdirSync(absoluteDir, { withFileTypes: true });
    for (const entry of entries) {
      if (shouldSkip(entry.name)) {
        continue;
      }
      const absolutePath = path.join(absoluteDir, entry.name);
      const relativePath = relativeDir
        ? path.join(relativeDir, entry.name)
        : entry.name;

      let isDirectory = entry.isDirectory();
      let isFile = entry.isFile();
      if (entry.isSymbolicLink()) {
        try {
          const stats = fs.statSync(absolutePath);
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

  walk(dir, '');
  files.sort(compareStrings);
  return files;
}
