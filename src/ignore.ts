import fs from 'node:fs';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Read a `.fsimignore` file in the same format as fsim's output: groups of
 * relative file paths separated by `separator` lines. Returns one block of
 * paths per group. An unterminated final block is still returned.
 */
export function readIgnoreBlocks(
  ignoreFile: string,
  separator: string,
): string[][] {
  if (!fs.existsSync(ignoreFile)) {
    return [];
  }

  try {
    const content = fs.readFileSync(ignoreFile, { encoding: 'utf8', flag: 'r' });
    const blocks: string[][] = [];
    let current: string[] = [];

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

/**
 * Map every file index to the IDs of the ignore blocks it belongs to.
 * Two files are mutually excluded iff they share at least one block ID.
 * Blocks with fewer than two existing corpus files cannot exclude anything
 * and are dropped.
 */
export function buildFileBlocks(files: string[], blocks: string[][]): number[][] {
  const indexByPath = new Map<string, number>();
  for (let i = 0; i < files.length; i++) {
    indexByPath.set(files[i]!, i);
  }

  const fileBlocks: number[][] = files.map(() => []);
  for (let blockId = 0; blockId < blocks.length; blockId++) {
    const ids: number[] = [];
    const seen = new Set<number>();
    for (const filename of blocks[blockId]!) {
      const id = indexByPath.get(filename);
      if (id !== undefined && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
    if (ids.length > 1) {
      for (const id of ids) {
        fileBlocks[id]!.push(blockId);
      }
    }
  }
  return fileBlocks;
}
