import { createRequire } from 'node:module';
import path from 'node:path';
import meow from 'meow';
import {
  DEFAULT_MIN_RATING,
  DEFAULT_SEPARATOR,
  fsim,
} from './fsim.ts';

// meow resolves package.json relative to module.parent, which is absent when
// the bundled CLI imports it from ESM. Pass the package metadata explicitly
// so --version and --help work from any working directory.
const packageJson = createRequire(import.meta.url)('../package.json') as {
  name?: string;
  version?: string;
  description?: string;
  bin?: Record<string, string>;
};

const cli = meow(`
  Usage: ${path.basename(process.argv[1] ?? 'fsim')} /path/to/files-or-listing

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
      type: 'boolean',
      alias: 'r',
    },
    minimum: {
      type: 'number',
      alias: 'm',
      default: DEFAULT_MIN_RATING,
    },
    separator: {
      type: 'string',
      alias: 's',
      default: DEFAULT_SEPARATOR,
    },
    ignore: {
      type: 'string',
      alias: 'i',
    },
    splitSuspicious: {
      type: 'boolean',
      default: true,
    },
    help: {
      type: 'boolean',
      alias: 'h',
    },
    version: {
      type: 'boolean',
      alias: 'v',
    },
  },
});

if (cli.flags.version) {
  cli.showVersion();
}

if (cli.flags.help || cli.input.length === 0) {
  cli.showHelp();
}

const dir = cli.input[0]!;
try {
  const results = fsim({
    dir,
    minRating: cli.flags.minimum,
    separator: cli.flags.separator,
    recursive: cli.flags.recursive,
    ignoreFile: cli.flags.ignore,
    splitSuspicious: cli.flags.splitSuspicious,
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
