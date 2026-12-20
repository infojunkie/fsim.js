# fsim

[![npm version](https://badge.fury.io/js/fsim.svg)](https://badge.fury.io/js/fsim)
![GitHub Build Status](https://github.com/infojunkie/isbn-info/workflows/Test/badge.svg)

A console tool to find similarly-named files.

```
npm i -g fsim
fsim /path/to/files
// Hector Zenil - A Computable Universe. Understanding and Exploring Nature as Computation (2012) 9814374296.pdf
// Hector Zenil - A Computable Universe. Understanding and Exploring Nature as Computation (2013) 9789814374293.pdf
// --
```

## Usage
```
  Usage: fsim /path/to/files-or-listing

  Options:
    -r, --recursive           recurse into subdirectories (default: no recursion)
    -m, --minimum             minimum similarity rating between 0.0 and 1.0 (default: 0.7)
    -s, --separator           separator between similar sets (default: --)
    -i, --ignore              path to ignore file (default: .fsimignore next to target)
    --split-suspicious        split suspicious volume/ISBN groups; keep edition variants (default: enabled; disable with --no-split-suspicious)
    -h, --help                show usage information
    -v, --version             show version information
```

Similarity is the Sørensen–Dice coefficient over filename bigrams. File
extensions are stripped before comparison: a trailing `.` followed by 1–8
ASCII letters/digits is treated as an extension, except for leading-dot
names (e.g. `.fsimignore`).

Files and directories whose names start with `.` or `@` are skipped. Results
are deterministic: groups are sorted by their first relative path and members
are sorted within each group.

## Suspicious matches
By default, groups produced by the similarity pass get a second pass with this
order of operations:

1. **Volume split.** Files with different explicit volume/part markers are
   partitioned by volume key. Volume differences make a group suspicious.
   Volume markers include `Volume`, `Vol.`, `Tome`, `Book`, `Part`, `Band`,
   `Bd.` and Arabic `الجزء` / `القسم` / `المجلد` / `الكتاب`, with digits,
   Roman numerals or word numbers.
2. **Edition short-circuit.** Within each volume bucket, edition markers are
   compared. If they differ (a missing marker counts as its own value), the
   bucket is **not suspicious** and is kept intact even when normalized ISBNs
   differ. Edition markers include `2ed`, `3ed`, `2nd edition`,
   `First Edition`, `Revised`, `Expanded`, `Enlarged`, `Updated`,
   `New Edition` and `International Edition`. This keeps subsequent editions
   of the same work as related matches rather than hiding them.
3. **ISBN split.** Only when edition markers match (or are both absent), files
   with present normalized ISBNs that differ are treated as suspicious and
   partitioned by normalized ISBN. ISBN-10 and ISBN-13 forms of the same ISBN
   are considered equal.

The similarity metric is re-applied inside each resulting bucket, and
components with fewer than two files are dropped. Missing or malformed ISBNs
are not treated as an ISBN difference, and title/subtitle/format/companion
differences are left to `.fsimignore`.

Use `--no-split-suspicious` (or `splitSuspicious: false` in the programmatic
API) to disable this second pass and see the raw similarity groups.

## Listing mode
If the positional argument is a regular file instead of a directory, fsim
reads it as a text listing of paths (one path per line). Paths are used
verbatim for output, sorting and ignore matching, so no files need to exist
on disk.

- UTF-8, newline-delimited (CRLF line endings are accepted).
- If the file contains NUL bytes it is read as NUL-delimited instead
  (e.g. `find /path -type f -print0 > list.nul`).
- Empty lines, duplicate entries, and entries where any path component starts
  with `.` or `@` are skipped (`.` and `..` path segments are not treated as
  hidden names).
- `--recursive` is ignored in listing mode; the listing is already flat.
- The ignore file defaults to `.fsimignore` in the listing file's directory;
  use `-i/--ignore` to choose a different file.

If `fsim` finds an ignore file with the same format as its own output, it will
read it and ignore the similar results that it finds contained therein.
Exclusions are symmetric: any two files listed in the same ignore block are
never placed in the same output group, even transitively through other similar
files. This is useful to ignore similarly-named files that are known to be
different.
