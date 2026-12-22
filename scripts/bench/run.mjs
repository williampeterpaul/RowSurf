// Dev-only: runs the bench over a copy of a database, a fresh app in a fresh scratch folder each round,
// after one round thrown away to warm up, and prints the medians. Build the app first:
//
//   npm run build
//   npm run bench -- --db=<a database with one large table> [--rounds=3] [--out=summary.json]
import { spawnSync } from 'child_process';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { build } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const option = (name) =>
  process.argv
    .find((entry) => entry.startsWith(`--${name}=`))
    ?.slice(name.length + 3);

const db = resolve(option('db'));
const rounds = Number(option('rounds') ?? 3);

// The page decodes the socket's messages with devalue, as the app does, so main.js runs it ahead of page.js.
const [
  {
    output: [{ code: devalue }]
  }
] = await build({
  configFile: false,
  logLevel: 'silent',
  build: {
    write: false,
    lib: {
      entry: fileURLToPath(import.meta.resolve('devalue')),
      formats: ['iife'],
      name: 'devalue'
    }
  }
});

const launch = () => {
  const dir = mkdtempSync(join(tmpdir(), 'rowsurf-bench-'));
  const out = join(dir, 'result.json');

  try {
    for (const suffix of ['', '-wal'])
      if (existsSync(db + suffix))
        copyFileSync(db + suffix, join(dir, `rowsurf.sqlite${suffix}`));

    // Read once, so the copy is in the system's cache as a database in use would be.
    readFileSync(join(dir, 'rowsurf.sqlite'));
    writeFileSync(join(dir, 'devalue.js'), devalue);

    const { status } = spawnSync(
      join(root, 'node_modules', '.bin', 'electron'),
      ['-r', join(root, 'scripts', 'bench', 'main.js'), root],
      {
        stdio: 'inherit',
        env: { ...process.env, BENCH_DIR: dir, BENCH_OUT: out }
      }
    );

    if (status !== 0) throw new Error(`the bench exited with ${status}`);

    return JSON.parse(readFileSync(out, 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

/** The numbers worth comparing across rounds, one key each. */
const flatten = (result) => {
  const entries = [
    ['first rows', result.startup.firstRows],
    ...result.flings.flatMap((fling) =>
      ['fps', 'dropped', 'loading', 'repeated'].map((key) => [
        `fling ${fling.speed / 1000}k px/s (${
          fling.perFrame
        } px a frame) ${key}`,
        fling[key]
      ])
    ),
    ...['fps', 'loading', 'repeated'].map((key) => [
      `scrub ${key}`,
      result.scrub[key]
    ]),
    ['jump median', result.jumpMedian],
    ['jump max', result.jumpMax],
    ['jump painted median', result.jumpPaintedMedian],
    ['jump painted max', result.jumpPaintedMax],
    ...result.searches.flatMap((search) =>
      ['firstScreen', 'complete', 'count'].map((key) => [
        `search ${search.term} ${key}`,
        search[key]
      ])
    ),
    ['typing first screen', result.typing.firstScreen],
    ['typing complete', result.typing.complete],
    ...[
      'fps',
      'loading',
      'repeated',
      'deltas',
      'deltaGapMin',
      'reruns',
      'rerunGapMin'
    ].map((key) => [`writes ${key}`, result.writes[key]]),
    ['fetch idle p50', result.fetch.p50],
    ['fetch idle p95', result.fetch.p95],
    ['fetch idle max', result.fetch.max],
    ['fetch, every read in the run, p95', result.fetches.p95]
  ];

  return Object.fromEntries(entries);
};

const median = (values) => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const middle = sorted.length >> 1;

  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};

launch();

const results = Array.from({ length: rounds }, launch);
const flat = results.map(flatten);
const summary = Object.fromEntries(
  Object.keys(flat[0]).map((key) => [key, median(flat.map((run) => run[key]))])
);

console.log(
  `\n| | median | ${flat.map((_, index) => index + 1).join(' | ')} |`
);
console.log(`|---|---|${flat.map(() => '---').join('|')}|`);

for (const [key, value] of Object.entries(summary))
  console.log(
    `| ${key} | ${value} | ${flat.map((run) => run[key]).join(' | ')} |`
  );

if (option('out'))
  writeFileSync(option('out'), JSON.stringify({ summary, results }, null, 2));
