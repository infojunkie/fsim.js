function isBlocked(fileBlocks: number[], forbidden: Set<number>): boolean {
  for (const block of fileBlocks) {
    if (forbidden.has(block)) {
      return true;
    }
  }
  return false;
}

/**
 * Deterministic greedy connected-component grouping honouring exclusions.
 *
 * Files are processed in index order (lexicographic relative path). Each
 * unassigned seed expands breadth-first over its sorted adjacency list;
 * a candidate joins only if it does not share any ignore block with any
 * member already in the group. Every join adds the candidate's block IDs to
 * the group's forbidden set, so excluded pairs can never end up together,
 * even transitively.
 */
export function groupFiles(
  fileCount: number,
  adjacency: number[][],
  fileBlocks: number[][],
): number[][] {
  const assigned = new Uint8Array(fileCount);
  const groups: number[][] = [];

  for (let seed = 0; seed < fileCount; seed++) {
    if (assigned[seed]) {
      continue;
    }
    assigned[seed] = 1;
    const forbidden = new Set<number>(fileBlocks[seed]!);
    const members: number[] = [];
    const queue: number[] = [];
    let head = 0;

    const addMember = (id: number): void => {
      assigned[id] = 1;
      members.push(id);
      queue.push(id);
      for (const block of fileBlocks[id]!) {
        forbidden.add(block);
      }
    };

    addMember(seed);
    while (head < queue.length) {
      const current = queue[head++]!;
      for (const neighbor of adjacency[current]!) {
        if (assigned[neighbor]) {
          continue;
        }
        if (isBlocked(fileBlocks[neighbor]!, forbidden)) {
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

  groups.sort((x, y) => x[0]! - y[0]!);
  return groups;
}

/**
 * Same grouping semantics when every pair is similar (threshold < 0).
 */
export function groupComplete(
  fileCount: number,
  fileBlocks: number[][],
): number[][] {
  const assigned = new Uint8Array(fileCount);
  const groups: number[][] = [];

  for (let seed = 0; seed < fileCount; seed++) {
    if (assigned[seed]) {
      continue;
    }
    assigned[seed] = 1;
    const forbidden = new Set<number>(fileBlocks[seed]!);
    const members: number[] = [seed];
    for (let candidate = 0; candidate < fileCount; candidate++) {
      if (assigned[candidate]) {
        continue;
      }
      if (isBlocked(fileBlocks[candidate]!, forbidden)) {
        continue;
      }
      assigned[candidate] = 1;
      members.push(candidate);
      for (const block of fileBlocks[candidate]!) {
        forbidden.add(block);
      }
    }
    if (members.length > 1) {
      members.sort((x, y) => x - y);
      groups.push(members);
    }
  }

  groups.sort((x, y) => x[0]! - y[0]!);
  return groups;
}
