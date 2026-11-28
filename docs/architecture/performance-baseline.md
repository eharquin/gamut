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

These targets are measurement thresholds, not requirements: no requirement
identifier is allocated to them. Making them normative would need a prefix in
the [requirement prefix registry](../requirements/requirement-prefix-registry.md).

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
| `vga-many-items` | VGA(2) | 990 | Close to the 1,000-row limit: vectors, inner and outer products, one rotor applied to 247 vectors; one label in ten shown | Typing a coefficient in `v123` |
| `pga-dependency-chain` | PGA(2) | 403 | 300 points, each the previous one moved by a motor, and 100 joins | Drag of the root `P0` |
| `pga-point-lists` | PGA(2) | 10 | `map` over 1,001 and 10,000 elements, and a 61 × 61 grid as a list of lists (14,722 points) | Slider `phase` |
| `pga-rotor-sandwiches` | PGA(2) | 451 | 150 motors as products of exponentials applied to one point, with joins and meets of the images | Drag of `X` |
| `pga-slider-trace` | PGA(2) | 16 | 201 samples, each through four nested user functions (exponentials, joins, meets) | Slider `t` |
| `pga-sdf-marching` | PGA(2) | 25 | Sphere tracing in a field of nested user functions: 30 iterated steps and a 26-point circle at each (806 points) | Drag of the ray origin `O` |
| `vga-folders-notes` | VGA(2) | 601 | 60 nested folders, 300 annotations (half with KaTeX) and 300 vectors | Slider `a` |

The author's slow graphs are not in the repository. `pga-sdf-marching`
reproduces the computational shape of *SPHERE_TRACING* at `n = 30`, the graph
of the drag crash ([#368](https://github.com/eharquin/gamut/issues/368)), and
`pga-slider-trace` that of *Conic_Five_Points*: nested user functions, an
iterated construction and long sampled lists, with other shapes and
constructions. Section 3.3 measures the real graphs with the same tools.

### 2.2 Headless benchmark

`npm run bench` runs `vitest bench` on `bench/pipeline.bench.ts`, locally only
and not in CI, whose runners are too noisy to compare. `bench/pipeline.ts`
replays, outside React, what `App.tsx` computes for a document:

- **load:** parse, migrate, validate and restore the stored JSON;
- **parse rows:** parse every row source once;
- **evaluate document:** `evaluateDocument`, as the `useMemo` of `App.tsx`
  runs it;
- **derive scene:** slider bounds, folder appearances, appearance sources,
  resolved styles, render primitives, the drag-target questions every row and
  glyph asks, the laid-out scene, label placement and its cache key;
- **autosave:** `toCanonicalDocument` and `serializeCanonicalDocument`;
- **frame:** one frame of the gesture: the document with the gesture's row
  rewritten, evaluated, its scene derived, and saved. `useAutosave` writes
  synchronously after every change, so a drag move and a slider frame pay
  for the autosave too.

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
   starts the browser with a new, empty profile and a 1600 × 1000 window,
   stores the graph as the active document (`multivector.document.active.v1`)
   with the performance monitor (#326) shown, and reloads the page.
3. It replays the graph's gesture for 3 s: a drag sends a pointer move every
   16.7 ms, as a 60 Hz mouse does; a slider plays its animation; a keystroke
   types the row's new source one character per painted frame.
4. It reports the frame rate and the frame intervals over the gesture (from
   `requestAnimationFrame`), the performance monitor's means of **Evaluate**
   and **Render**, the long animation frames (over 50 ms), the autosave
   writes, the SVG nodes, and the JavaScript heap: at the end of the gesture,
   at its highest (sampled every 250 ms), and after a forced garbage
   collection before and after the gesture, which tells retained memory from
   garbage. The rises between heap samples give a lower bound of the
   allocation rate.

The monitor's **Render** runs from the start of the render of `App` to its
layout effects. It contains **Evaluate**, which runs in a `useMemo` of that
render, and every other computation of the render; the autosave, a passive
effect, comes after it. `--profile <directory>` writes a CPU profile of
each gesture. Build with `npx vite build --minify false` for it, so that it
names the functions. `--dir` and `--gesture` measure graphs of another
directory.

### 2.4 Environment

| | |
|---|---|
| Machine | 12th Gen Intel Core i5-12400F, 12 threads, Fedora 45 (Linux 7.3.6) |
| Browser | Helium 0.22.5.1 (Chromium 158.0.8127.88), headless |
| Node | 22.23.1 |
| Date | 2026-11-28 |

The headless means vary by about 10 % between runs. The browser frame rate
varies more on gestures near the limit, since Chromium coalesces the pointer
moves it cannot keep up with: two production runs are given where they differ.

## 3. Results

Times are means in milliseconds. Bold figures exceed their target.

### 3.1 Headless stages

| Graph | Load | Parse rows | Evaluate | Derive scene | Autosave | Frame |
|---|---|---|---|---|---|---|
| `vga-many-items` | 15.1 | 1.3 | 12.1 | 7.4 | 96.6 | **117.3** (keystroke; target 50) |
| `pga-dependency-chain` | 5.5 | 0.4 | 10.5 | 3.1 | 40.8 | **55.7** |
| `pga-point-lists` | 0.2 | 0.03 | **1,068** | 6.1 | 1.0 | **1,172** |
| `pga-rotor-sandwiches` | 6.8 | 1.4 | **38.0** | 3.9 | 47.5 | **88.8** |
| `pga-slider-trace` | 0.3 | 0.03 | **91.3** | 1.3 | 1.8 | **92.8** |
| `pga-sdf-marching` | 0.4 | 0.07 | **106.7** | 6.9 | 2.6 | **110.9** |
| `vga-folders-notes` | 10.3 | 0.9 | 6.7 | 3.9 | 64.5 | **76.4** |

Parsing is never the cost: evaluation is, on the PGA(2) constructions, and the
canonical serialization is, on large documents. Every load is under 16 ms.

### 3.2 Browser, production build

| Graph | Gesture | Opened | FPS | Frame p50 / p95 / max | Evaluate | Render | Long frames (3 s) | Autosave writes | SVG nodes | Heap |
|---|---|---|---|---|---|---|---|---|---|---|
| `vga-many-items` | keystroke `v123` | 726 ms | **7.6–8.7** | 33 / 283 / 333 | 11.0 | **165.0** | 27 | 27 of 861 kB | 4,469 | 215 MB |
| `pga-dependency-chain` | drag `P0` | 487 ms | **9.2–16.2** | 133 / 150 / 167 | 9.7 | **75.6** | 23 | 21 of 354 kB | 1,753 | 71 MB |
| `pga-point-lists` | slider `phase` | 1,111 ms | **1** | 1,017 / 1,050 / 1,050 | **839.2** | **663.9** | 5 | 4 of 10 kB | 6,245 | 94 MB |
| `pga-rotor-sandwiches` | drag `X` | 410 ms | **11.6** | 50 / 300 / 367 | **28.1** | **88.2** | 20 | 16 of 406 kB | 1,449 | 106 MB |
| `pga-slider-trace` | slider `t` | 173 ms | **13.0** | 83 / 83 / 100 | **65.0** | **73.8** | 39 | 37 of 15 kB | 1,265 | 170 MB |
| `pga-sdf-marching` | drag `O` | 208 ms | **20.9** | 17 / 100 / 117 | **69.8** | **84.0** | 32 | 31 of 23 kB | 1,954 | 60 MB |
| `vga-folders-notes` | slider `a` | 527 ms | **11.3** | 117 / 133 / 133 | 5.7 | **105.1** | 19 | 17 of 590 kB | 1,745 | 106 MB |

A keystroke in `vga-many-items` takes 268 ms from the key to the painted
frame (p50; 358 ms at most), against a target of 50 ms. The `localStorage`
write itself takes about 1 ms; the serialization before it is the cost.
*Opened* is the time from navigation to the first rows and the monitor.

### 3.3 The author's graphs

Measured with `--dir` on local copies; their content is not reproduced here.

| Graph | Rows | Gesture | Headless evaluate | FPS | Evaluate | Render |
|---|---|---|---|---|---|---|
| SPHERE_TRACING, `n = 30` | 84 | drag `O` | **124.0** | **14.7** | **102.3** | **112.9** |
| SPHERE_TRACING, as stored (`n = 9`) | 84 | drag `O` | **53.4** | **26.7** | **42.0** | **62.2** |
| Conic_Five_Points | 38 | slider `t` | **90.3** | **26.4** | **72.8** | **77.0** |
| Conic_Point_Distance | 72 | drag `X` | **37.9** | **35.0** | **30.3** | **45.4** |
| SDF_MOTORS | 56 | slider `t` | 14.6 | **41.3** | 11.8 | **25.2** |

`pga-sdf-marching` (69.8 ms evaluated, 20.9 FPS) and `pga-slider-trace`
(65.0 ms, 13 FPS) cost the same order as the graphs they reproduce.

### 3.4 Memory during a drag

The heap of section 3.2 is read at the end of the gesture. Dragging the ray
origin of SPHERE_TRACING at `n = 30` for longer shows that the heap does not
leak; it fills with garbage, which the collector reclaims:

| Build | Drag | Frame max | Heap at its highest | Allocated, at least | Retained after GC, before → after |
|---|---|---|---|---|---|
| production | 3 s | 133 ms | 97 MB | | 15.4 → 19.3 MB |
| production | 10 s | 150 ms | 159 MB | 33 MB/s | 15.4 → 20.7 MB |
| production | 20 s | 200 ms | 194 MB | | 15.4 → 23.0 MB |
| production | 60 s | 250 ms | 217 MB | | 15.5 → 23.5 MB |
| development | 3 s | 383 ms | 166 MB | | 30.7 → 37.5 MB |
| development | 10 s | 433 ms | 232 MB | 27 MB/s | 30.7 → 38.0 MB |

The retained heap levels off at about 8 MB above its start (23.0 MB after
20 s, 23.5 MB after 60 s), and the undo history does not grow: a drag is one
transaction. The longest frames grow with the drag, since a major collection
of a heap of 150 to 200 MB adds to a frame that is already over budget.
`pga-sdf-marching` allocates at least 25 MB/s and `vga-many-items`
45 MB/s while typing. The allocations come from the same places as the time:
the arrays `compareCodePoints` builds for every key comparison, and the
ganja.js values, arrays and owned values of every operation (section 4).

### 3.5 Development build

The development build (`npm run dev`) is 2 to 7 times slower on the same
gestures, and its frames reach 400 ms on SPHERE_TRACING at `n = 30`
(section 3.4): 3.9 FPS instead of 9 to 16 on `pga-dependency-chain`, 2.3 instead
of 11.3 on `vga-folders-notes`, and 1.9 s instead of 268 ms per keystroke in
`vga-many-items`. StrictMode renders twice, and React records a performance
measure per component render (#371). Figures taken in development say
nothing about production; they only compare one change with another.

## 4. Bottlenecks

The profiles are CPU profiles of the gestures above, taken on an unminified
production build with `--profile`, and of the headless stages with
`node --cpu-prof`.

### 4.1 The document is serialized three times per change

On `vga-many-items`, `vga-folders-notes` and `pga-dependency-chain`, 48 to 62 %
of the gesture is in `serializeCanonicalDocument`, and 37 % on
`pga-rotor-sandwiches`. Each change of the document serializes it three
times:

1. `useLibrarySession` computes `unsavedChanges` in a `useMemo` that depends
   on `currentCanonical`, which changes on every edit, and it calls
   `comparableSource` on both the current document and the saved revision.
   That is two full serializations during the render of `Editor`, which
   account for two thirds of the serialization time in the profile. The saved
   revision does not change during a drag, yet it is serialized again on
   every move. `discardableChanges`, outside any memo, adds two more when an
   example is open without being saved.
2. `useAutosave` writes the document synchronously after every change, drag
   moves and slider frames included.

Within the serialization, `compareCodePoints`, the key comparator of
`canonicalJson`, takes 66 % of the time. It turns both keys into arrays of
code points on every comparison. A comparator on UTF-16 code units, which
orders the ASCII keys of the format the same way, brings the canonical JSON of
`vga-many-items` from 92.8 to 11.1 ms in an experiment outside the
application (it is exact only for strings without characters beyond the
Basic Multilingual Plane, which a fast path can test).

### 4.2 Every PGA(2) operation goes through ganja.js

On `pga-sdf-marching` and `pga-slider-trace`, 63 and 77 % of the gesture is
in `evaluateDocument`. Each product builds two ganja.js `MultiVector`s,
multiplies them, copies the result into an array, and validates it into an
owned value. On the evaluation-bound graphs, the ganja.js constructor
(`MultiVector`) alone takes up to 23 % of the profile, and `ownedMultivector`
and `fromBackend` 15 to 29 % more. The composite operations loop over grades:

| Operation (PGA(2), one call) | Time | How |
|---|---|---|
| Geometric product | 2.0 µs | one ganja.js round trip |
| Outer product `^` | 55 µs | up to 10 products, 10 sums and grade projections |
| Inner product `\|` | 84 µs | 16 products and 16 sums |
| Inverse | 21 µs | 8 products and an 8 × 8 Gaussian elimination |
| Division by a scalar | 21 µs | the full inverse of the scalar |
| Regressive product `&` | 55 µs | three duals and an outer product |

A direct table of the 64 basis products, checked against the engine on random
values, computes the geometric product in 0.5 µs, or 1.4 µs with the owned
value it returns. The gain is in the composite operations, which a table
computes in one pass instead of 10 to 16 products. Division by a scalar is a
scaling: in `pga-point-lists`, `s / N` and `s / K` make `divide` and
`inverseOwned` 40 % of the evaluation, and `(J - J % m) / m` in the sphere
tracing graphs divides every element of an 806-element list.

### 4.3 Every change evaluates the whole document

`evaluateDocument` starts from nothing on every change. A drag of the ray
origin in the sphere tracing graphs evaluates the rows that do not depend on
it too, such as the field's shapes and the circle angles, and every list
element evaluates through the same per-element bookkeeping:
`retainElementIdentity`, `withLineage` and `retainOperationSources` take
about 7 to 9 % of the evaluation of the list-heavy graphs.

### 4.4 Rendering

React itself is not the bottleneck yet. Without the serializations and the
evaluation, the render of the 990 rows of `vga-many-items` and its commit
(`commitRoot`, 27 % of that profile) remain, with smaller costs that grow with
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
| 1 | A code-unit comparator in `canonicalJson`, with a code-point fallback for strings with surrogates | Serialization about 8 times faster: by estimate, `vga-many-items` keystrokes from about 270 to about 60 ms in the browser | Small; the canonical bytes must not change, which the shipped examples and the key-order test of `canonicalDocument.test.ts` check |
| 2 | Serialize the saved revision once per revision, not on every render, and the current document once per change, and memoize `discardableChanges` | Two of the three serializations of a frame, on graphs saved in the library | Small |
| 3 | A scalar fast path in `divide` and `inverse` (VGA(2) and PGA(2)) | `pga-point-lists` evaluation about 40 % faster; every `x / n` on lists | Small |
| 4 | Autosave out of the frame: write when a gesture or a playback ends and when the page hides, and at most every few hundred milliseconds otherwise | The last serialization of a frame; matters most at 1,000 rows | Medium: crash safety, the history, and the guard of #368 must be kept |
| 5 | Direct PGA(2) (then VGA(2)) product tables for the geometric, outer, inner and regressive products, with ganja.js kept as the test oracle | Composite operations 10 to 50 times faster; evaluation of the PGA(2) graphs likely 2 to 4 times faster | Medium: the conventions of the PGA(2) documents, and tests against ganja.js on random values |
| 6 | Re-evaluate only the rows that depend on a changed row, reusing the other results | A drag re-evaluates its dependents only: large on long documents | High: function rows, positions, lists and diagnostics must stay identical |
| 7 | Rendering: `itemOf` by a map, drag targets parsed once per source, rows and glyphs memoized | Matters once 1 to 4 are done, on documents near 1,000 rows | Medium |
| 8 | Lighter per-element bookkeeping in list evaluation | 7 to 9 % on list-heavy graphs | Medium; to profile again after 3 and 5 |

1, 3 and 5 also cut most of the allocations of section 3.4. 1 to 3 are small
and independent. With them, the frames of the large
documents become dominated by evaluation and rendering, and 4 to 8 can be
judged on new figures.
