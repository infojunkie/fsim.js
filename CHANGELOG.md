Unreleased
- Added default second pass that treats matches differing in explicit
  volume/part markers or normalized ISBNs as suspicious, partitions them by
  volume then ISBN, and re-applies the metric inside each bucket; disable with
  `--no-split-suspicious`.
- Added listing mode: pass a text file of paths (newline- or NUL-delimited) to
  `fsim` instead of a directory, with `-i/--ignore` support and sibling
  `.fsimignore` default.
- Rewrote CLI and tests in strict TypeScript using ESM and esbuild.
- Replaced O(n^2) pair scan with an exact bigram-bitset overlap filter and
  length-ratio pruning for much faster matching on large directories.
- Made output ordering deterministic (sorted groups and members).
- Made `.fsimignore` exclusions symmetric and able to block transitive
  grouping; overlapping ignore blocks use the union of same-block pairs.
- Ignore dotfiles, @-prefixed files, and @-prefixed directories; subdirectories
  still require `--recursive`.
- Improved extension stripping: strips 1-8 alphanumeric extensions, keeps
  leading-dot names and titles with dots followed by spaces.
- Removed the `--cache` option and `.fsimcache` file handling.
- Fixed `--version` output.

v1.4.0
- Removed option to specify ignore file name
- Modified behaviour of fsim to read ignore file from the target directory
