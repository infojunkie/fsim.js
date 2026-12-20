const EXTENSION_RE = /^[A-Za-z0-9]{1,8}$/;

/**
 * Remove a trailing file extension from a basename.
 *
 * Only suffixes made of 1-8 ASCII letters/digits are treated as extensions.
 * Leading-dot names (e.g. `.fsimignore`) and dots followed by spaces or
 * punctuation (e.g. `Symbol Emergence. Systems`) are left untouched.
 */
export function stripExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot <= 0) {
    return filename;
  }
  const extension = filename.slice(dot + 1);
  return EXTENSION_RE.test(extension) ? filename.slice(0, dot) : filename;
}

/**
 * Deterministic, locale-independent string comparison by UTF-16 code units.
 */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
