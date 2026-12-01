# Performance benchmarks

The tools of the performance baseline (#367). The method, the figures and the
recommendations are in
[docs/architecture/performance-baseline.md](../docs/architecture/performance-baseline.md).
Run them locally: CI does not run them, since its runners are too noisy to
compare.

## Test graphs

`graphs/` holds synthetic graphs, written by `npm run bench:graphs` from
`graphDefinitions.ts`, where each one is documented; `graphs/manifest.json`
records their sizes and gestures. Do not edit them by hand: change the
definitions, regenerate, and review the diff. `graphs.test.ts`, which runs
with the unit tests, checks that they are up to date and that every row
evaluates.

Graphs from users are never committed. To measure one, keep it outside the
repository and pass its directory to the tools below.

## Headless

```sh
npm run bench
GAMUT_BENCH_GRAPHS=/path/to/graphs GAMUT_BENCH_SET="n=30" npm run bench
```

`pipeline.ts` replays outside React what `App.tsx` computes for a document,
stage by stage; `pipeline.bench.ts` measures each stage and one frame of
each graph's gesture.

## Browser

```sh
npm run build
npx vite preview --port 4173 --strictPort &
node bench/browser/measure.mjs --url http://localhost:4173/gamut/
```

Each gesture lasts at least `--seconds` (3 by default) and until it has made
30 changes, the window the performance monitor averages over. A change is a
painted update of the page, counted from its DOM mutations at most once per
frame. Autosave writes are reported apart: since #387 a gesture writes the
document only every 500 ms and when it ends.

`--window headed` opens a visible window instead of a headless one, as the
acceptance figures of 0.5.0 require (#397). It runs under X11 with the flags
that keep a background window from being throttled. Keep the real mouse off
the window. A window covered by others can still be throttled to one frame
per second by the window manager: a run whose frames jump to 1,000 ms is
void.

**Drag latency and allocation** (PAC-006, PAC-009):
- `--input stream` sends the moves of a drag at 60 Hz without waiting for
  each to be handled, as a mouse does. The default, `--input paced`, waits for
  each, which queues moves in the tool and is not representative of latency.
- Every drag reports its input to frame, from each pointer move to the frame
  painted after the canvas changed.
- `--allocation sampled` records a heap profile of the gesture, collected
  objects included, and reports the megabytes allocated per update. It slows
  the gesture, so take timings without it.

```sh
node bench/browser/measure.mjs --url http://localhost:4173/gamut/ --graphs pga-sdf-marching --input stream --seconds 30
node bench/browser/measure.mjs --url http://localhost:4173/gamut/ --graphs pga-sdf-marching --input stream --seconds 5 --allocation sampled
```

**Gestures that last `--seconds` instead** (#382), since a view change need
not write the document:
- `pan`: drags the canvas background;
- `zoom`: turns the wheel in and out;
- `anchor:row`: sweeps the base of a vector across the canvas.

Name them with `--gesture`, for example:

```sh
node bench/browser/measure.mjs --url http://localhost:4173/gamut/ --graphs pga-sdf-marching --gesture pga-sdf-marching=pan
node bench/browser/measure.mjs --url http://localhost:4173/gamut/ --graphs pga-sdf-marching --gesture pga-sdf-marching=anchor:dir --set "c0=point(0.5, -0.5)"
```

Options: `--browser <chromium>` (default `/opt/helium/helium`, or
`CHROME_PATH`), `--graphs <name,name>`, `--seconds <n>`, `--json <file>`,
`--dir <directory>` with `--gesture <graph=drag:row,graph=slider:row>` and
`--set "n=30"` for other graphs, and `--profile <directory>` for CPU profiles,
after `npx vite build --minify false`. Each run uses a new browser profile and
deletes it.

## Reference snapshot of results

An optimization must not change what GAMUT computes (PERF-003, #396).
`bench/snapshots/` records the evaluation results of every shipped example
at rest, and of every bench graph at rest and at the last frame of its
gesture.

**What each row records:**
- its status and diagnostics;
- its value's coefficients, to 12 significant digits;
- its interpretation and drawn primitive;
- its list element identities, as digests;
- its positions.

**How lists and states are recorded:**
- A list of more than 256 elements is recorded as a summary: the digest of
  every identity, the count of each kind, the sums and sums of squares of
  every coefficient and position, and a sample of 64 elements in full.
- The gesture state records only the rows that differ from the state at rest.

`bench/evaluationSnapshot.test.ts` compares the current results with the
snapshot, and runs with `npm run test`. Numbers may differ by 1e-9, relative
to the larger magnitude, which absorbs a product computed in another order.

```sh
npm run bench:snapshots   # only when a change is meant to alter results
```

Review every difference in the pull request before committing the
regenerated files.
