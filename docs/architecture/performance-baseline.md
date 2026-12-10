# Performance Baseline

**Status:** Baseline measured; no optimization applied  
**Issue:** [#367](https://github.com/eharquin/gamut/issues/367)  
**Date:** 2026-11-28  
**Application measured:** `main` at `479abc3` (the bench files of #367 change no application code)

## 1. Purpose

This report measures what GAMUT costs on versioned test graphs before anything
is optimized. Each optimization it recommends gets its own issue and pull
request, with figures before and after taken by the same tools.

The targets of #367 are used as thresholds:

| Work | Target |
|---|---|
| A drag move or a slider frame, evaluation and render together | 16 ms (60 FPS) |
| Re-evaluation after a keystroke at 1,000 rows | 50 ms |
| Load and autosave | 100 ms |

These targets were first measurement thresholds. They are now PERF-005 of
the [design requirements](../design-requirements.md), with **Planned**
commitment. The structural guarantees PERF-001 to PERF-004 and PERF-006, and
the numeric criteria of the
[Performance and Corrections milestone](../requirements/milestones/performance-and-corrections.md),
are what release 0.5.0 claims
([#397](https://github.com/eharquin/gamut/issues/397)).

## 2. Method

### 2.1 Test graphs

The graphs are synthetic and versioned in `bench/graphs/`. They are written
by `npm run bench:graphs` from `bench/graphDefinitions.ts`, which documents
each one, and `bench/graphs/manifest.json` records their sizes and gestures.
A test (`bench/graphs.test.ts`) checks that the committed files are what the
definitions generate and that every row evaluates, at rest and at the last
frame of the gesture.

| Graph | Algebra | Rows | What it stresses | Gesture |
|---|---|---|---|---|
| `vga-many-items` | VGA(2) | 990 | Close to the 1,000-row limit: vectors, inner and outer products, one rotor applied to 247 vectors; one label in ten shown | Retyping the first coefficient of `v123` |
| `pga-dependency-chain` | PGA(2) | 403 | 300 points, each the previous one moved by a motor, and 100 joins | Drag of the root `P0` |
| `pga-point-lists` | PGA(2) | 10 | `map` over 1,001 and 10,000 elements, and a 61 × 61 grid as a list of lists (14,722 points) | Slider `phase` |
| `pga-rotor-sandwiches` | PGA(2) | 451 | 150 motors as products of exponentials applied to one point, with joins and meets of the images | Drag of `X` |
| `pga-slider-trace` | PGA(2) | 16 | 201 samples, each through four nested user functions (exponentials, joins, meets) | Slider `t` |
| `pga-sdf-marching` | PGA(2) | 25 | Sphere tracing in a field of nested user functions: 30 iterated steps and a 26-point circle at each (806 points) | Drag of the ray origin `O` |
| `vga-folders-notes` | VGA(2) | 601 | 60 nested folders, 300 annotations (half with KaTeX) and 300 vectors | Slider `a` |
| `cga-circle-lists` | CGA(2) | 10 | 400 circles made by `map`, their meets with a fixed circle (real or imaginary pairs), and 4,000 points inverted in it | Slider `phase` |
| `cga-inversion-grid` | CGA(2) | 12 | A 41 × 41 grid of points and its 82 grid lines inverted in a circle | Drag of the centre `C` |
| `cga-versor-chain` | CGA(2) | 303 | 200 points moved by a versor that turns, translates and dilates; 100 circles through three points and their meets with a line | Drag of the root `P0` |

The author's slow graphs are not in the repository. `pga-sdf-marching`
reproduces the computational shape of *SPHERE_TRACING* at `n = 30`, the graph
of the drag crash ([#368](https://github.com/eharquin/gamut/issues/368)), and
`pga-slider-trace` that of *Conic_Five_Points*: nested user functions, an
iterated construction and long sampled lists, with other shapes and
constructions. Section 3.3 measures the real graphs with the same tools.

### 2.2 Headless benchmark

`npm run bench` runs `vitest bench` on `bench/pipeline.bench.ts`, locally only
and not in CI, whose runners are too noisy to compare. `bench/pipeline.ts`
replays, outside React, what the application computes for a document:

- **load:** parse, migrate, validate and restore the stored JSON; the
  application also parses it once more for the library at start, which this
  stage leaves out;
- **parse rows:** parse every row source once;
- **evaluate document:** `evaluateDocument`, as the `useMemo` of `App.tsx`
  runs it;
- **derive scene:** slider bounds, folder appearances, appearance sources,
  resolved styles, render primitives, the drag-target questions every row and
  glyph asks, the laid-out scene, label placement and its cache key;
- **autosave:** `toCanonicalDocument` and `serializeCanonicalDocument`;
- **unsaved-changes check:** what `useLibrarySession` computes once per
  change for a graph that is in the library: the canonical document of the
  open graph, and both it and the saved revision serialized to compare them;
- **frame:** one frame of the gesture for a graph in the library: the
  document with the gesture's row rewritten, evaluated, its scene derived,
  its unsaved changes checked, and saved. `useAutosave` writes synchronously
  after every change, so a drag move and a slider frame pay for the autosave
  too. A graph that is not in the library does not pay for the check.

`GAMUT_BENCH_GRAPHS=<directory>` adds every `*.gamut.json` of a directory,
such as graphs kept out of the repository, and
`GAMUT_BENCH_SET="n=30;t=0.5"` rewrites those rows first. Each run prints
the commit, Node, the system and the CPU.

### 2.3 Browser protocol

`bench/browser/measure.mjs` (Node 22 or later, no dependency) opens each
graph in a headless Chromium over the DevTools protocol:

1. `npm run build`, then `npx vite preview --port 4173 --strictPort`. Every
   figure of this report comes from a production build; the development build
   is compared in section 3.5 only.
2. `node bench/browser/measure.mjs --url http://localhost:4173/gamut/`
   starts the browser with a new, empty profile and a 1600 × 1000 window.
   - **Storage.** A script that runs before the application's writes the
     graph as the active document (`multivector.document.active.v1`) and shows
     the performance monitor (#326). The opened rows are checked against the
     graph.
   - **Library.** A graph opened this way is bound to the library, as the
     author's graphs are: there is no library index yet, so the application
     migrates the active document into the library and binds it.
3. It replays the graph's gesture for at least 3 s, and until it has made 30
   changes, which is the window the monitor averages over (at most 60 s).
   - **Drag.** A drag sends a pointer move every 16.7 ms, as a 60 Hz mouse
     does.
   - **Slider.** A slider plays its animation.
   - **Keystroke.** The keystroke gesture selects the first coefficient of
     its row and types `1.57`, one character per painted frame, again and
     again.
   - **When it reads.** The monitor is read before the pointer is released,
     the playback paused or the typing ends.
   - **Failures.** A gesture that changes nothing, or a navigation during a
     gesture, fails the run.
4. It reports:
   - the frame rate and the frame intervals over the gesture (from
     `requestAnimationFrame`);
   - the monitor's means of **Evaluate** and **Render**;
   - the long animation frames (over 50 ms) and their mean duration;
   - the autosave writes, one per change, and the SVG nodes;
   - the JavaScript heap: at the end of the gesture, at its highest (sampled
     every 250 ms), and after a forced garbage collection before and after the
     gesture, which tells retained memory from garbage;
   - a lower bound of the allocation rate, per second of the gesture, from
     the rises between heap samples.

The monitor's **Render** runs from the start of the render of `Editor`, the
component that holds the document, to its layout effects. It contains
**Evaluate**, which runs in a `useMemo` of that render, and the
unsaved-changes check of the library; the autosave, a passive effect, comes
after it. Both are means of the last 30 measures, which is why a gesture
makes at least 30 changes. The mean duration of the long animation frames is
the work of a whole frame when every frame of the gesture is long, as here.

`--profile <directory>` writes a CPU profile of each gesture. Build with
`npx vite build --minify false` for it, so that it names the functions.
`--dir` and `--gesture` measure graphs of another directory.

### 2.4 Environment

| | |
|---|---|
| Machine | 12th Gen Intel Core i5-12400F, 12 threads, Fedora 45 (Linux 7.3.6) |
| Browser | Helium 0.22.5.1 (Chromium 158.0.8127.88), headless |
| Node | 22.23.1 |
| Date | 2026-11-28 |

The headless means vary by about 10 % between runs. Two production runs of
the browser protocol agree within a few percent, and the figures below are
from the second. The first page of a new Helium is navigated again after its
first press, so the protocol presses once on an unmeasured page first.

## 3. Results

Times are in milliseconds. Bold figures exceed their target.

### 3.1 Headless stages

Means of `npm run bench`:

| Graph | Load | Evaluate | Derive scene | Autosave | Unsaved-changes check | Frame |
|---|---|---|---|---|---|---|
| `vga-many-items` | 14.0 | 12.1 | 7.7 | 95.3 | **181.8** | **294.7** (keystroke; target 50) |
| `pga-dependency-chain` | 5.6 | 10.6 | 3.0 | 38.1 | 74.5 | **127.5** |
| `pga-point-lists` | 0.2 | **1,078** | 6.0 | 1.0 | 2.0 | **1,077** |
| `pga-rotor-sandwiches` | 6.1 | **36.7** | 3.7 | 42.4 | 83.7 | **167.8** |
| `pga-slider-trace` | 0.2 | **83.8** | 1.2 | 1.5 | 3.0 | **92.0** |
| `pga-sdf-marching` | 0.3 | **90.2** | 6.3 | 2.4 | 4.6 | **103.3** |
| `vga-folders-notes` | 9.2 | 6.4 | 3.6 | 59.2 | **116.6** | **186.9** |

- **Parsing.** Parsing every row takes at most 1.4 ms and is never the cost.
- **What costs.** Evaluation is the cost on the PGA(2) constructions, and the
  canonical serialization on large documents: the unsaved-changes check
  serializes twice, the autosave once.
- **Agreement.** The headless frame of `vga-many-items` (295 ms) agrees with
  the browser's keystroke (264 to 275 ms, section 3.2).

### 3.2 Browser, production build

| Graph | Gesture | Duration, changes | FPS | Frame p50 / p95 / max | Evaluate | Render | Long frames, mean | Opened | SVG nodes |
|---|---|---|---|---|---|---|---|---|---|
| `vga-many-items` | keystroke `v123` | 8.9 s, 32 | **7.9** | 17 / 267 / 333 | 11.2 | **184.8** | 32, **257.5** | **811** | 4,469 |
| `pga-dependency-chain` | drag `P0` | 4.4 s, 31 | **15.6** | 17 / 133 / 150 | 10.1 | **81.1** | 31, **132.4** | **460** | 1,753 |
| `pga-point-lists` | slider `phase` | 28.8 s, 31 | **1.1** | 917 / 1,017 / 1,017 | **784.2** | **833.1** | 30, **886.8** | **1,169** | 6,245 |
| `pga-rotor-sandwiches` | drag `X` | 7.8 s, 39 | **14.6** | 17 / 167 / 567 | **27.9** | **102.5** | 45, **157.2** | **452** | 1,449 |
| `pga-slider-trace` | slider `t` | 3.3 s, 38 | **12.1** | 83 / 100 / 100 | **68.7** | **77.7** | 40, **83.3** | **210** | 1,369 |
| `pga-sdf-marching` | drag `O` | 3.2 s, 31 | **20.6** | 17 / 100 / 100 | **70.7** | **88.2** | 31, **98.0** | **244** | 1,954 |
| `vga-folders-notes` | slider `a` | 5.6 s, 32 | **11.4** | 67 / 133 / 150 | 5.2 | **109.5** | 33, **121.0** | **615** | 1,745 |

- **Keystroke.** In `vga-many-items` a keystroke takes 275 ms from the key to
  the painted frame (p50; 352 ms at most), against a target of 50 ms.
- **Frame p50.** A p50 of 17 ms beside a low frame rate means that idle
  frames, while a move is processed in the next one, alternate with long
  frames; the long frames' mean is the work of a change.
- **Autosave.** The `localStorage` write itself takes at most 1.3 ms (861 kB
  for `vga-many-items`); the serialization before it is the cost.
- **Opened.** *Opened* is the time from navigation to the first rows and the
  monitor. A graph of one row opens in 167 ms, which is the start of the
  application itself.
  - The documents of 400 to 1,000 rows take 285 to 645 ms more than that to
    open, and `pga-point-lists` 1,000 ms more, well past the 100 ms target.
  - Their headless load stage is under 15 ms. The rest is the first
    evaluation and render, and the library's own parse of the document.

### 3.3 The author's graphs

Measured with `--dir` on local copies; their content is not reproduced here.

| Graph | Rows | Gesture | Headless evaluate | FPS | Evaluate | Render | Long frames, mean |
|---|---|---|---|---|---|---|---|
| SPHERE_TRACING, `n = 30` | 84 | drag `O` | **124.0** | **16.2** | **90.9** | **117.7** | **127.5** |
| SPHERE_TRACING, as stored (`n = 9`) | 84 | drag `O` | **53.4** | **28.9** | **39.2** | **59.1** | **70.5** |
| Conic_Five_Points | 38 | slider `t` | **90.3** | – | – | – | 24, **86.8** |
| Conic_Point_Distance | 72 | drag `X` | **37.9** | **37.5** | **28.8** | **43.9** | **53.3** |
| SDF_MOTORS | 56 | slider `t` | 14.6 | **40.5** | 10.7 | **22.1** | none |

- **Conic_Five_Points.** Its slider `t` plays once, for 25 changes. The
  monitor's window is therefore not filled, and the frame rate covers the idle
  time after the playback. Its 24 long frames, 86.8 ms on average, are its
  frames.
- **Agreement.** `pga-sdf-marching` (70.7 ms evaluated, 20.6 FPS) and
  `pga-slider-trace` (68.7 ms, 12.1 FPS) cost the same order as the graphs they
  reproduce.

### 3.4 Memory during a drag

The heap does not leak during a drag; it fills with garbage, which the
collector reclaims. Dragging the ray origin of SPHERE_TRACING at `n = 30` for
longer and longer:

| Build | Drag | Frame max | Heap at its highest | Allocated, at least | Retained after GC, before → after |
|---|---|---|---|---|---|
| production | 3 s | 133 ms | 97 MB | | 15.4 → 19.3 MB |
| production | 10 s | 150 ms | 159 MB | 33 MB/s | 15.4 → 20.7 MB |
| production | 20 s | 200 ms | 194 MB | | 15.4 → 23.0 MB |
| production | 60 s | 250 ms | 217 MB | | 15.5 → 23.5 MB |
| development | 3 s | 383 ms | 166 MB | | 30.7 → 37.5 MB |
| development | 10 s | 433 ms | 232 MB | 27 MB/s | 30.7 → 38.0 MB |

- **No leak.** The retained heap levels off at about 8 MB above its start
  (23.0 MB after 20 s, 23.5 MB after 60 s), and the undo history does not
  grow: a drag is one transaction.
- **Longest frames.** They grow with the drag, since a major collection of a
  heap of 150 to 200 MB adds to a frame that is already over budget.
- **Synthetic graphs.** They allocate at least 26 to 42 MB/s on the PGA(2)
  gestures, and 60 MB/s on `vga-many-items` and `vga-folders-notes` (section
  3.2 runs).
- **Sources.** The allocations come from the same places as the time: the
  arrays `compareCodePoints` builds for every key comparison, and the ganja.js
  values, arrays and owned values of every product (section 4).

### 3.5 Development build

The development build (`npm run dev`) is 2 to 7 times slower on the same
gestures, and its frames reach 400 ms on SPHERE_TRACING at `n = 30` (section
3.4):

| Graph | FPS | Long frames, mean |
|---|---|---|
| `pga-dependency-chain` | 3.5 (production: 15.6) | 586 ms |
| `vga-folders-notes` | 2.5 (production: 11.4) | 388 ms |
| `vga-many-items` | 1.8 s per keystroke (production: 275 ms) | |

- **Cause.** The cause is in React's development build: StrictMode renders
  twice, and React records a performance measure per component render (#371).
- **Monitor figures.** Its Evaluate and Render figures are not comparable with
  production ones either: the second render of StrictMode reuses the memoized
  evaluation.
- **Use.** Figures taken in development say nothing about production; they
  only compare one change with another.

## 4. Bottlenecks

The profiles are CPU profiles of the gestures above, taken on an unminified
production build with `--profile`, and of the headless stages with
`node --cpu-prof`.

### 4.1 A library graph is serialized three times per change

- **Share.** On `vga-many-items`, `vga-folders-notes` and
  `pga-dependency-chain`, 48 to 62 % of the gesture is in
  `serializeCanonicalDocument`, and 37 % on `pga-rotor-sandwiches`.
- **Three serializations per change.** For a graph that is in the library,
  as the author's are, each change of the document serializes it three times:
  1. `useLibrarySession` computes `unsavedChanges` in a `useMemo` that depends
     on `currentCanonical`, which changes on every edit. It calls
     `comparableSource` on both the current document and the saved revision:
     two full serializations during the render of `Editor`, two thirds of the
     serialization time in the profile. The saved revision does not change
     during a drag, yet it is serialized again on every move.
  2. `useAutosave` writes the document synchronously after every change,
     drag moves and slider frames included.
- **Other graphs.** A graph that is not in the library pays for the autosave
  alone. `discardableChanges`, outside any memo, serializes twice more on
  every render while an example is open without being saved.
- **The comparator.** Within the serialization, `compareCodePoints`, the key
  comparator of `canonicalJson`, takes 66 % of the time: it turns both keys
  into arrays of code points on every comparison. A comparator on UTF-16 code
  units orders the ASCII keys of the format the same way. In an experiment
  outside the application, it brings the canonical JSON of `vga-many-items`
  from 92.8 to 11.1 ms. It is exact only for strings without characters beyond
  the Basic Multilingual Plane, which a fast path can test.

### 4.2 Every PGA(2) product goes through ganja.js

- **Share.** On `pga-sdf-marching` and `pga-slider-trace`, 63 and 77 % of the
  gesture is in `evaluateDocument`.
- **Each product.** It builds two ganja.js `MultiVector`s, multiplies them,
  copies the result into an array, and validates it into an owned value. On
  the evaluation-bound graphs, the ganja.js constructor (`MultiVector`) alone
  takes up to 23 % of the profile, and `ownedMultivector` and `fromBackend`
  15 to 29 % more.
- **Composite operations.** Duals, grade projections and scaling do not go
  through ganja.js, but the operations built on the product loop over grades:

| Operation (PGA(2), one call) | Time | How |
|---|---|---|
| Geometric product | 2.0 µs | one ganja.js round trip |
| Outer product `^` | 55 µs | 10 products, 10 sums and grade projections |
| Inner product `\|` | 84 µs | 16 products and 16 sums |
| Inverse | 21 µs | 8 products and an 8 × 8 Gaussian elimination |
| Division by a scalar | 21 µs | the full inverse of the scalar |
| Regressive product `&` | 55 µs | three duals and an outer product |

- **A direct table.** A table of the 64 basis products, checked against the
  engine on random values, computes the geometric product in 0.5 µs, or
  1.4 µs with the owned value it returns. The gain is in the composite
  operations, which a table computes in one pass instead of 10 to 16 products.
- **Division by a scalar.** It is a scaling. In `pga-point-lists`, `s / N`
  and `s / K` make `divide` and `inverseOwned` 40 % of the evaluation, and
  `(J - J % m) / m` in the sphere tracing graphs divides every element of an
  806-element list.

### 4.3 Every change evaluates the whole document

- **No reuse.** `evaluateDocument` starts from nothing on every change. A drag
  of the ray origin in the sphere tracing graphs evaluates the rows that do
  not depend on it too, such as the field's shapes and the circle angles.
- **Per element.** Every list element evaluates through the same bookkeeping:
  `retainElementIdentity`, `withLineage` and `retainOperationSources` take
  about 7 to 9 % of the evaluation of the list-heavy graphs.

### 4.4 Rendering

React itself is not the bottleneck yet. Without the serializations and the
evaluation, two costs remain: the render of the 990 rows of `vga-many-items`
and its commit (`commitRoot`, 27 % of that profile). Smaller costs grow with
the size of the document:

- `itemOf` in `App.tsx` finds each glyph's item by a linear search, for every
  glyph and every render (1.5 % of `vga-many-items`);
- the drag-target questions (`headMovable`, `draggableByConstruction`) parse
  each row's source again on every render (about a fifth of the headless
  scene derivation of `vga-many-items`);
- `paletteEntry` finds a style by a linear search (about a quarter of it);
- `useLabelPlacement` builds its cache key with `JSON.stringify` over every
  label request and obstacle on every render.

## 5. Recommendations

Ranked by gain for cost. Each one is a separate issue and pull request, with
figures before and after from `npm run bench` and the browser protocol.

| Rank | Change | Expected gain | Cost |
|---|---|---|---|
| 1 | A code-unit comparator in `canonicalJson`, with a code-point fallback for strings with surrogates | Serialization about 8 times faster; by estimate, `vga-many-items` keystrokes from about 275 to about 60 ms in the browser | Small; the canonical bytes must not change, which the shipped examples and the key-order test of `canonicalDocument.test.ts` check |
| 2 | Serialize the saved revision once per revision, not once per change, and memoize `discardableChanges` | One of the three serializations of a library graph's frame, and the extra ones while an example is open | Small |
| 3 | A scalar fast path in `divide` and `inverse` (VGA(2) and PGA(2)) | `pga-point-lists` evaluation about 40 % faster; every `x / n` on lists | Small |
| 4 | Autosave out of the frame: write when a gesture or a playback ends and when the page hides, and at most every few hundred milliseconds otherwise | The autosave's serialization of a frame; matters most at 1,000 rows | Medium: crash safety, the history, and the guard of #368 must be kept |
| 5 | Direct PGA(2) (then VGA(2)) product tables for the geometric, outer, inner and regressive products, with ganja.js kept as the test oracle | Composite operations 10 to 50 times faster; evaluation of the PGA(2) graphs likely 2 to 4 times faster | Medium: the conventions of the PGA(2) documents, and tests against ganja.js on random values |
| 6 | Re-evaluate only the rows that depend on a changed row, reusing the other results | A drag re-evaluates its dependents only: large on long documents | High: function rows, positions, lists and diagnostics must stay identical |
| 7 | Rendering: `itemOf` by a map, drag targets parsed once per source, rows and glyphs memoized | Matters once 1 to 4 are done, on documents near 1,000 rows | Medium |
| 8 | Lighter per-element bookkeeping in list evaluation | 7 to 9 % on list-heavy graphs | Medium; to profile again after 3 and 5 |

1, 3 and 5 also cut most of the allocations of section 3.4. 1 to 3 are small
and independent. With them, the frames of the large documents become
dominated by evaluation and rendering, and 4 to 8 can be judged on new
figures.

## 6. Browser audit of `pga-sdf-marching`

**Issue:** [#382](https://github.com/eharquin/gamut/issues/382)
**Date:** 2026-11-30
**Application measured:** `v0.4.0` (`c8bb794`)

This audit breaks down one drag move of the heaviest bench graph in the
browser. It gives the "before" figures of the
[Performance and Corrections milestone](../requirements/milestones/performance-and-corrections.md),
and the reference environment of its numeric criteria.

### 6.1 Method

| | |
|---|---|
| Machine | Intel Core i7-13700H, Fedora Linux 44 |
| Browser | Helium 0.20.3.1 (Chromium 156), separate profile, headed window unless stated |
| Build | Production; a build with source maps and no minification for the CPU profiles |
| Gesture | Drag of the ray origin `O`, driven over the DevTools protocol: paced moves (one per painted frame), and streams at 60 Hz and 120 Hz |

**What was recorded:**
- In the page: the input-to-frame time of each move, long animation frames,
  and frame intervals.
- From the browser: a CPU profile, and a trace with style, layout, paint,
  composite and garbage-collection events.

**Headed and headless agree** within the noise:

| | Headed | Headless |
|---|---|---|
| Updates per second, 60 Hz stream | 11.5 | 11.0 |
| Frame interval p95 | 83.4 ms | 83.4 ms |
| Paint, main thread | 2.1 ms | 2.1 ms |

So the scaling and memory runs below are headless.

### 6.2 Latency

| Input | Updates/s | Input to frame p50 / p95 | Work per update |
|---|---|---|---|
| Paced | 10.6 | 88.4 / 112.9 ms | 85.2 ms |
| 60 Hz stream | 11.5 | 94.4 / 122.9 ms | 87.5 ms |
| 120 Hz stream | 11.5 | 90.9 / 114.0 ms | 87.4 ms |

- **One update per move.** Each update is one React scheduler task of 70 to
  80 ms, which holds the evaluation, the render, the commit and the effects.
- **Coalescing.** Chromium already aligns continuous input on frames, and
  coalesces 4 to 7 moves per `pointermove`. No queue builds up.
- **Throughput.** It is bounded by the cost of one update, whatever the rate
  of the mouse.

### 6.3 Breakdown of one move

Total main-thread work: about 85 to 89 ms per move.

| Part | ms | Share |
|---|---|---|
| **Evaluation** (`evaluateDocument`) | **62.0** | **70 %** |
| … division by a scalar through the general 8 × 8 inverse (row `k`) | 13.5 | 15 % |
| … `iterate`: 30 steps of `field` and `step` | 7.3 | 8 % |
| … other products, sums, `^`, `&`, `exp` and `>>>` | 17.1 | 19 % |
| … list construction: owned values, identities, freezing | 4.8 | 5 % |
| … dependency graph, operator dispatch, copies of results | 10.8 | 12 % |
| **React render of the components** | **10.0** | **11 %** |
| … panel values: list formatting and residue | 4.6 | 5 % |
| … `labelPlacementInputs`, of which `ownerOf` 3.3 ms | 3.6 | 4 % |
| **Browser**: style 1.6, layout 3.4, paint 2.1, composite 0.2 | **7.3** | **8 %** |
| Garbage collection in the task | 4.3 | 5 % |
| React commit | 2.6 | 3 % |
| Autosave serialization | 1.5 | 2 % |
| Parsing | 0.13 | – |

**Hottest functions**, self time per move:

| Function | Self time per move |
|---|---|
| `multiplyOwned` (`src/algebra/pgaEngine.ts:42`) | 11.6 ms |
| `addOwned` | 6.5 ms |
| `ownedMultivector` (`src/domain/multivector.ts:20`) | 6.4 ms |
| ganja.js `MultiVector` constructor | 5.5 ms |
| `classifyPga2` | 4.9 ms |
| `ownedList` | 4.6 ms |
| `ownerOf` | 3.3 ms |

**Work done twice or for nothing:**
- `classifyPga2` runs twice per element, once through `interpret` and once
  more for the residue.
- Values are formatted even when hidden or with the panel collapsed.
- `fromBackend` copies every result with a slow `Array.from`.
- `theta`, `J` and `k` do not depend on `O`, yet they are re-evaluated on
  every move, at a cost of at least 16 ms.

**Isolation:**

| Variant | Effect |
|---|---|
| A graph with the row `O` alone | 60 FPS, 2.5 ms of work |
| Canvas hidden (NoViz) | saves 10 to 14 ms; drawing the 806 points costs about 8 ms |
| Values hidden | layout drops from 3.3 to 0.3 ms; script time unchanged |
| Panel collapsed | no change |

### 6.4 Scaling

Headless, paced, medians of three runs.

| Variant | Points drawn | Work per update | Input to frame p50 / p95 |
|---|---|---|---|
| `n = 10`, `ring = 25` | 286 | 35.5 ms | 40.2 / 47.8 ms |
| `n = 30`, `ring = 10` | 341 | 49.3 ms | 51.6 / 61.8 ms |
| **`n = 30`, `ring = 25`** | **806** | **86.6 ms** | **91.1 / 106.9 ms** |
| `n = 30`, `ring = 50` | 1,581 | 141.5 ms | 143.0 / 187.5 ms |
| `n = 60`, `ring = 25` | 1,586 | 156.6 ms | 158.7 / 182.0 ms |
| `n = 100`, `ring = 25` | 2,626 | 249.8 ms | 242.9 / 310.7 ms |

The cost is linear: about 0.075 ms per drawn point, and 2.4 ms per `iterate`
step. A frame of 16 ms holds only about 100 to 150 points today, while the
floor of the computation itself, at about 30 ns per unrolled PGA(2) product,
is about 1 ms for this graph.

### 6.5 Memory

Headless, 30-second drag at 60 Hz.

- **No leak:** the retained heap grows by 1.8 MB, and the DOM node count
  does not change.
- **Allocation:** about 88 MB per update, so about 1 GB/s.
- **Minor collections:** 3.2 per update, of about 1.2 ms each.
- **Major collections:** one of 14 to 24 ms every 2 s or so. They make the
  frame spikes of 105 to 127 ms.

### 6.6 Navigation and anchor gestures

`bench/browser/measure.mjs` gains three gestures:

| Gesture | What it does |
|---|---|
| `pan` | drags the canvas background |
| `zoom` | turns the wheel in and out |
| `anchor:row` | sweeps the base of a vector across the canvas |

They last `--seconds` instead of counting autosave writes, since a view
change need not write the document.

The figures below come from `measure.mjs`, headless, 5 to 8 seconds per
gesture.

| Gesture on `pga-sdf-marching` | FPS | Frame p50 / p95 / max | Evaluation per frame | Autosave writes |
|---|---|---|---|---|
| `drag:O` | 21.3 | 66.6 / 100 / 116.7 ms | 65.3 ms | 57 in 5.3 s |
| `pan` | 20.4 | 66.6 / 83.4 / 100.1 ms | 67.0 ms | 56 in 5.1 s |
| `zoom` | 32.4 | 16.7 / 66.7 / 100 ms | 64.1 ms | 51 in 5.1 s |
| `anchor:dir` with `--set "c0=point(0.5, -0.5)"` | 21.4 | 50 / 83.4 / 133.3 ms | 60.5 ms | 98 in 8.1 s |

**Pan and zoom.** Each frame re-evaluates the whole document and writes it,
as expensively as a drag of `O`, although no value depends on the view.
[#388](https://github.com/eharquin/gamut/issues/388) and
[#387](https://github.com/eharquin/gamut/issues/387) target exactly this.

**Anchor sweep.**
- The `--set` moves `c0` off the origin, where it covers the base of `dir`.
  Moving it does not change the cost of the field.
- The longest frame, 133 ms, is an anchor validation stall, which
  [#389](https://github.com/eharquin/gamut/issues/389) targets.

### 6.7 What each issue is expected to move

| Issue | Rows of this section it targets |
|---|---|
| [#383](https://github.com/eharquin/gamut/issues/383) | Division by a scalar: 13.5 ms |
| [#384](https://github.com/eharquin/gamut/issues/384) | Products, sums, copies and allocation: about 30 ms; most of the garbage collection |
| [#385](https://github.com/eharquin/gamut/issues/385), [#386](https://github.com/eharquin/gamut/issues/386), [#387](https://github.com/eharquin/gamut/issues/387) | Autosave serialization and writes, the unsaved-changes check of a library graph |
| [#388](https://github.com/eharquin/gamut/issues/388) | Evaluation during a pan or a zoom: all of it |
| [#389](https://github.com/eharquin/gamut/issues/389) | Anchor validation stalls on impossible candidates |
| [#390](https://github.com/eharquin/gamut/issues/390) | Classification twice, formatting of hidden values: about 8 ms |
| [#391](https://github.com/eharquin/gamut/issues/391) | `ownerOf`: 3.3 ms |
| [#396](https://github.com/eharquin/gamut/issues/396) | None: it guards that every change above leaves results unchanged |

Release 0.6.0 continues with the following issues:

| Issue | Change |
|---|---|
| [#392](https://github.com/eharquin/gamut/issues/392) | Dependents-only evaluation |
| [#393](https://github.com/eharquin/gamut/issues/393) | Packed lists |
| [#394](https://github.com/eharquin/gamut/issues/394) | One path per point list |
| [#395](https://github.com/eharquin/gamut/issues/395) | Anchor validation against the current results |

## 7. Release 0.5.0

The figures of release 0.5.0 against 0.4.0 are recorded in the
[Performance and Corrections acceptance record](../acceptance/performance-and-corrections.md),
on the reference environment of section 6.

| Measure | 0.4.0 | 0.5.0 |
| --- | --- | --- |
| Drag of `O` on `pga-sdf-marching` | 11.5 updates/s | 22.2 updates/s |
| Evaluation during that drag | 63.8 ms | 32.3 ms |
| Allocated per update (`--allocation sampled`) | 88.8 MB | 31.1 MB |
| Pan | 11.4 updates/s | 59.6 updates/s, nothing evaluated |
| Keystroke to paint in `vga-many-items` | 252 ms | 91 ms |

The remaining costs of section 6.3 are left to release 0.6.0:
- the per-element bookkeeping of lists (#393);
- the re-evaluation of rows that do not depend on the change (#392);
- the drawing of large point lists (#394).


## 8. Release 0.6.0 investigations

### 8.1 The playback of `pga-slider-trace` (#417)

Playing `t` on `pga-slider-trace` advanced about 8 times per second in 0.4.0
and 0.5.0. It still did after the dependents-only evaluation of #392, although
by then a change cost little in the app. Measured on the reference
environment, headed, at commit `4c5bb60`, three runs:

| Measure | Value |
| --- | --- |
| Updates per second | 7.3–8.1 |
| Evaluate (monitor) | 0.8–0.9 ms |
| Render (monitor) | 6.5–6.8 ms |
| Frame p50 | 142–150 ms |
| Long animation frames | 23–25 in 4 s, about 150 ms each |

**The main thread is idle.** A CPU profile of the playback, on a build without
minification, spends 3.8 s of 4.5 s idle. Script takes under 200 ms, and the
V8 `(program)` bucket, where style, layout and paint fall, 344 ms. The frame
loop is not at fault either: the playback writes its value on each
`requestAnimationFrame`, from the time elapsed, so it follows whatever rate
the page reaches.

**The cost is the orientation ticks of the 201 lines of `spokes`.** Variants of
the graph, played on `t`, two runs each:

| Variant | Updates per second | Frame p50 | SVG nodes |
| --- | --- | --- | --- |
| As shipped | 7.6–7.8 | 141–149 ms | 825 |
| `spokes` hidden | 60 | 16.7 ms | 267 |
| `spokes` without orientation ticks | 59.5–59.8 | 16.7 ms | 639 |
| `trace` hidden | 7.7–7.8 | 141–143 ms | 823 |
| Ticks every 480 px instead of 48 px | 59.4 | 16.7 ms | 825 |

Each line clipped to the 1,600 × 1,000 viewport carries a tick every 48 px,
up to 33 per line: several thousand ticks in all. The browser rasterizes them
all at each frame, because the scene is one SVG and any change repaints it
whole, unchanged lines included. That raster work runs off the main thread,
which then waits for the frame. The cost follows the number of ticks: ten
times fewer ticks restore 60 frames per second. Their drawing does not
matter:
- without `stroke-opacity`: 8.5 updates/s;
- with square caps: 9.0 updates/s;
- as one dashed stroke per line instead of a path of subpaths: 8.4–8.9
  updates/s.

A list of lines also shows its ticks by default, unlike a single line, which
starts without them since #221: `defaultOrientationVisible` answers by the
kind, and the kind of a list is `List (n)`.

The fix is tracked in [#440](https://github.com/eharquin/gamut/issues/440).

**After [#440](https://github.com/eharquin/gamut/issues/440).** A scene draws at
most about 1,000 orientation ticks. When the lines showing them would carry
more, their spacing doubles from 48 px as often as needed, which keeps every
other tick in place. A new list of lines also starts without its ticks, as a
single line does. `pga-slider-trace` stores its ticks shown and keeps them,
now every 384 px. Three runs, headed:

| Measure | Before | After |
| --- | --- | --- |
| Updates per second | 7.3–8.1 | 49.4–53.4 |
| Frame p50 | 142–150 ms | 16.7 ms |
| Long animation frames in 3–4 s | 23–25 | 1 |

### 8.2 The drag of `pga-dependency-chain` (#418)

Dragging `P0` of `pga-dependency-chain` updated the scene about 11 times per
second in 0.5.0. Evaluation and React render took about 31 ms of each update,
and about 60 ms went elsewhere. Measured on the reference environment, headed,
with stream input, on a build without minification:

| Measure | `main` before #442 | With #442 |
| --- | --- | --- |
| Changes in 3.2 s | 32 | 58–63 |
| Frame p50 | 90–99 ms | 17–23 ms |
| Evaluate (monitor) | 2.8–2.9 ms | 2.5–2.8 ms |
| Render (monitor) | 28–31 ms | 25–27 ms |
| Long animation frames | 33, about 93 ms each | 11–29, about 55 ms each |

**Most of the cost outside the app was the same as in 8.1.** The 100 lines of
the graph show their orientation ticks, about 3,300 ticks rasterized at each
frame. The tick budget of #442 halves the time of an update. With it, hiding
the ticks changes nothing more.

**What remains, about 52 ms per update, after #442.** A CPU profile of the
drag gives:
- **React render, about 26 ms.** All 400 rows and their glyphs re-render, as
  every row depends on `P0`. #392 already re-evaluates only the dependents,
  which here are all the rows.
- **Native work, about 24 ms per update.** This is 1.5 s of the V8
  `(program)` bucket over the run: style, layout and paint, much of it in the
  expression panel. Its 400 rows rewrite their values at each move, although
  about 20 are in view. Variants, two runs each:

  | Variant | Changes in 3.2 s | Long frames |
  | --- | --- | --- |
  | As shipped | 58–59 | 28–29 |
  | Values hidden | 73–75 | 4–6 |
  | `content-visibility: auto` on the rows | 84–90 | 0–2 |

- **Autosave, a small share.** It writes every 500 ms during a gesture. The
  profile, on a build without minification and with the benchmark's
  instrumentation of storage writes, gave about 45 ms per write. Timed
  headless on the minified code, a write of the 362 kB document takes about
  7 ms:
  - `toCanonicalDocument`: 1.4 ms;
  - one more validation: 1.1 ms;
  - serialization: 4.9 ms.

  That is about 1.5 % of the time, so the autosave is left as it is.
- **A forced layout, 62 ms over the run.** `getBoundingClientRect` is read on
  each pointer move.

**After [#443](https://github.com/eharquin/gamut/issues/443).** The
expression rows have `content-visibility: auto`, so a row out of view skips
its style, layout and paint. Minified build, headed, three runs:

| Measure | Before #443 | After |
| --- | --- | --- |
| `pga-dependency-chain`, changes in 3.1–3.2 s | 57–62 | 87–90 |
| `pga-dependency-chain`, long animation frames | 27–38 | 0–1 |
| `vga-many-items`, keystroke to paint p50 (two runs) | 94 ms | 85–87 ms |
| `vga-many-items`, opened in (two runs) | 640–653 ms | 441–453 ms |

## 9. Release 0.7.0 baseline

The CGA(2) graphs of section 1 were added with the algebra, to measure what
0.7.0 costs before the packed columns of
[#446](https://github.com/eharquin/gamut/issues/446). Taken on 2026-12-10, at
commit `6b535d4` plus the three graphs:
- production build, `vite preview`;
- Chromium 158 headless, stream input, 10 s gestures;
- allocation sampled on separate 5 s gestures;
- i5-12400F × 12, Linux, load average under 1.5.

The memory leak of [#579](https://github.com/eharquin/gamut/issues/579) is
fixed in these figures.

| Graph | Gesture | Updates/s | Frame p50 / p95 | Evaluate | Render | Allocated per update | Retained heap after collection |
| --- | --- | ---: | --- | ---: | ---: | ---: | --- |
| `cga-circle-lists` | slider `phase` | 4.7 | 200 / 267 ms | 66.8 ms | 104.1 ms | 131 MB | 19 → 38 MB, level |
| `cga-inversion-grid` | drag `C` | 33.8 | 16.7 / 50.1 ms | 15.9 ms | 35.2 ms | 30.4 MB | 13 → 17.8 MB, level |
| `cga-versor-chain` | drag `P0` | 42.9 | 16.7 / 33.4 ms | 7.1 ms | 33.2 ms | 21.8 MB | 17.5 → 21 MB, level |
| `pga-point-lists` | slider `phase` | 5.2 | 183 / 283 ms | 60.7 ms | 96.2 ms | 152.4 MB | 22.6 → 53.6 MB, level |
| `pga-sdf-marching` | drag `O` | 59.4 | 16.7 / 16.8 ms | 12.5 ms | 18.4 ms | 15.9 MB | 9.3 → 13.5 MB, level |

**Reading the figures:**
- **Long lists cost the same in CGA(2) as in PGA(2).** About 4,800 drawn objects in `cga-circle-lists` cost what 25,000 points cost in `pga-point-lists`. The render of the circles and pairs takes more than their evaluation.
- **One inversion per point at every move** keeps `cga-inversion-grid` near 34 updates per second, with frequent long frames.
- **Neither drag reaches the target of #446.** The 10 MB per update of `pga-sdf-marching` is still ahead: it measures 15.9 MB.

### 9.1 After the allocation work of #446

[#446](https://github.com/eharquin/gamut/issues/446) proposed packed columns
for long lists. A sampled heap profile of the `pga-sdf-marching` drag found
instead a set of fixed costs per element that could be removed one by one,
which met the target of 10 MB per update without changing how lists are
stored:

| Change | Where |
| --- | --- |
| A plain reference to a list no longer builds a list of empty positions, one per element, that nothing reads | `evaluateDocument.ts` |
| An engine adopts the array a product has just made instead of copying it, and indexing or a list literal shares the frozen coefficients of the value it selects | `domain/multivector.ts`, the three engines, `evaluateExpression.ts` |
| A list freezes its elements in place, without a copy of the array | `domain/languageValue.ts` |
| An element made from one element reads its identity's cached `[id]` | `evaluateExpression.ts` |
| PGA classification keeps its residue and zero tests as bits, makes the ignored coefficients only for a shown value, and gives each entity its flag in place | `pga2Interpretation.ts` |
| `classificationScale`, the exponential of a scalar square, the scalar tests (`hasNonScalarPart`) and the index validation make no temporary arrays or strings | several |
| The name of an element of a list of lists no longer makes a pair at each step of `groups.entries()`: about 100,000 per frame on a 61 × 61 grid | `domain/languageValue.ts` |
| The exact-key check of the canonical format compares keys without sorting two copies | `canonicalDocument.ts` |

Values, identities, positions and diagnostics are unchanged: the reference
snapshot of every example and bench graph passes unchanged.

**Browser**: the before build is `main` at `96b80e7`, the after build that
commit with these changes. Both were built and served at once, and measured
alternately in two rounds:
- production builds, Chromium 158 headless, stream input;
- 8 s gestures for times, 5 s gestures for sampled allocation;
- load average 1 to 4.

| Graph | Measure | Before | After |
| --- | --- | ---: | ---: |
| `pga-sdf-marching` | allocated per update | 15.8–16.0 MB | **9.5–9.8 MB** |
| | evaluate / render | 12.8 / 19.1 ms | 7.7 / 13.4 ms |
| | updates per second | 59.0–59.5 (capped) | 59.5–59.8 (capped) |
| `pga-point-lists` | allocated per update | 142–152 MB | 89–90 MB |
| | evaluate / render | 61 / 100 ms | 46 / 80 ms |
| | updates per second | 5.2 | 5.7–5.8 |
| `cga-circle-lists` | allocated per update | 132–133 MB | 114–116 MB |
| `cga-inversion-grid` | allocated per update | 30 MB | 26–27 MB |
| `cga-versor-chain` | allocated per update | 22–22.5 MB | 18 MB |

**Headless, with garbage collection**: the same frames outside the browser
(`bench/pipeline.ts`: evaluation, scene, unsaved-changes check, and
serialization), two runs each, collections observed with
`PerformanceObserver`:

| Graph | Measure | Before | After |
| --- | --- | ---: | ---: |
| `pga-sdf-marching` (300 frames) | time per frame | 15.0–16.0 ms | 10.7–11.5 ms |
| | allocated per frame | 21.0 MB | 13.2 MB |
| | collections per frame, their time | 1.37, 1.2–1.3 ms | 0.88, 0.9–1.0 ms |
| `pga-point-lists` (60 frames) | time per frame | 70–72 ms | 60 ms |
| | allocated per frame | 143 MB | 89 MB |
| | collections per frame, their time | 9.3, 10.9–11.2 ms | 5.5, 7.6 ms |
| | longest major collection | 5.8–8.2 ms | 5.6–6.2 ms |

Packed columns were not needed for the target. They remain the way to lower
the cost of the longest lists further: what each element still allocates at
each operation is mostly its list element, its value and its identity.

