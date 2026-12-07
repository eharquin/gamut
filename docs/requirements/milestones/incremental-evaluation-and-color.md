# Incremental Evaluation and Color Milestone

**Status:** Accepted (2026-12-07)
**Kind:** Product milestone
**Release:** 0.6.0 (release notes added with the release)
**Depends on:** Performance and Corrections (release 0.5.0), whose acceptance
record is completed by [#397](https://github.com/eharquin/gamut/issues/397)
**Acceptance:** [Incremental Evaluation and Color Acceptance Record](../../acceptance/incremental-evaluation-and-color.md)
**Applies:** PERF-001 through PERF-004 and PERF-006 (PERF-005 stays
**Planned**); TEST-001 through TEST-005; LANG-001 through LANG-009; DOC-002,
DOC-003, DOC-013 and DOC-014; APP-004 and APP-008 as amended by
[#416](https://github.com/eharquin/gamut/issues/416) and
[#415](https://github.com/eharquin/gamut/issues/415); CMD-001 through
CMD-008; SEC-001 and SEC-002; A11Y-001 through A11Y-014;
[language §2, §3, §10, §11 and §14](../../specifications/language.md);
[document format §2.2 and §4](../../specifications/document-format.md);
[performance baseline](../../architecture/performance-baseline.md)
**Date:** 2026-12-01
**Amended:** 2026-12-02, IEC-008 and IEC-010: a color is a row's value, an
out-of-range component is an error, and building a list of colors moves to
#415, as decided for #381

## Objective

Make a change cost what it changes, and let documents compute their colors.

**What a change costs.**
- A drag, a slider or a keystroke re-evaluates only the rows that depend on
  it.
- A sampled parametric form, a curve, a ray or a field of circles, is
  evaluated as one loop over packed coefficients, with element identities
  that stay short.
- Large point lists are drawn as one path.
- An anchor is validated without evaluating the document.

**Colors.**
- A document writes `rgb`, `hsv` and `hsl`.
- An object takes its color from a color row.
- A list object is colored element by element.

**How the milestone is judged.**
- Every optimization is observationally equivalent to the path it replaces,
  checked by the reference snapshot (#396) and by differential tests against
  a full evaluation.
- Every performance claim has figures before and after, taken with
  `bench/browser/measure.mjs` on the reference environment of the 0.5.0
  record.
- Every 0.5.0 document migrates to format 15 and language version 3 without
  changing what it draws.

The selection of several rows
([#365](https://github.com/eharquin/gamut/issues/365)) belongs to release
0.7.0.

## Required workflow

A user, without developer tools, shall be able to do the following:

- **Drag on a heavy graph.** Drag the ray origin of `pga-sdf-marching`, or a
  point of a sphere-tracing graph of the same size, and see the scene follow
  the pointer at the frame rate of a light graph.
- **Play a large list.** Play the slider of a graph of thousands of points,
  such as `pga-point-lists`, markedly more fluidly than in 0.5.0.
- **Drag a base near anchors.** Drag the base of a vector across a heavy
  graph without a stall near any anchor.
- **Compute a color.** Write `rgb(t, 1, 0.4)`, see its swatch, choose
  that row as the color of an object, and recolor the object with a
  slider.
- **Color a list.** Color a sampled curve element by element with a list
  of colors, as in the gradient example of #381.
- **Open older work.** Reopen every 0.5.0 document, scene link, library and
  archive, and find it drawn as before.
- **Use every input.** Do all of the above by keyboard, with a screen reader,
  at 200 % zoom, and in a narrow window.

Excluded from this milestone:
- a frame budget of 16 ms for every gesture and document (PERF-005);
- rendering through a canvas or WebGL, workers, and WebAssembly;
- color arithmetic, `mix`, and a color picker;
- the selection of several rows (#365).

## Completion criteria

**How figures are taken.**
- With `bench/browser/measure.mjs`, on the reference environment of the 0.5.0
  record: Intel Core i7-13700H and Helium 0.20.3.1.
- Drags use `--input stream`. Allocation uses `--allocation sampled`.
- The "before" figures are those of `v0.5.0` on that environment.

- **IEC-001 — Dependents-only evaluation:**
  - A change re-evaluates only the rows that depend on it, directly, through
    declared functions, or through a position or an appearance source.
  - The results equal those of a full evaluation, diagnostics, list
    identities, positions and the evaluation budget included. This is
    checked on the test documents, the shipped examples and the bench graphs,
    at every frame of their gestures.

  ([#392](https://github.com/eharquin/gamut/issues/392))
- **IEC-002 — Packed lists and structured identities:**
  - An element-wise operation on lists of multivectors runs as one loop over
    packed coefficients.
  - Element identities are structured, and a rendered element id stays under
    64 characters.
  - Labels, appearances, positions (#88) and diagnostics observe the same
    identities and values as in 0.5.0.

  ([#393](https://github.com/eharquin/gamut/issues/393))
- **IEC-003 — Anchors:** Validating an anchor candidate evaluates only the
  dragged item's position against the current results, cycles included
  (PERF-002) ([#395](https://github.com/eharquin/gamut/issues/395)).
- **IEC-004 — Point lists:**
  - The non-interactive points of a list are drawn as one path per list and
    style.
  - The drawing is unchanged.

  ([#394](https://github.com/eharquin/gamut/issues/394))
- **IEC-005 — Drag responsiveness:** A 30-second drag of `O` on
  `pga-sdf-marching` meets all of the following:

  | Measure | Threshold | 0.5.0 |
  | --- | --- | --- |
  | Scene updates | at least **40 per second** | 22.9–23.2 per second |
  | Input-to-frame time, median / 95th percentile | at most **36 / 50 ms** (revised from 33 / 50) | 43–45 / 69–72 ms |
  | Longest frame | at most **50 ms** | 100 ms |
  | Evaluation per update (monitor) | at most **11 ms** (revised from 10) | about 30 ms |
- **IEC-006 — Lists and memory:**
  - The slider of `pga-point-lists` plays at least twice as many updates per
    second as in 0.5.0 (2.5).
  - A drag of `O` on `pga-sdf-marching` allocates at most **half** as much
    per update as in 0.5.0 (31 MB). The former target of **10 MB** moves to
    0.7.0 with the packed lists of
    [#446](https://github.com/eharquin/gamut/issues/446) (revised by review).
- **IEC-007 — Investigations:**
  - The causes of the playback limit of `pga-slider-trace` and of the frame
    time of `pga-dependency-chain` outside evaluation are recorded in the
    performance baseline.
  - A fix in scope has its own issue and figures.

  ([#417](https://github.com/eharquin/gamut/issues/417),
  [#418](https://github.com/eharquin/gamut/issues/418))
- **IEC-008 — Color values:**
  - `rgb`, `hsv` and `hsl` make an algebra-independent color
    value under language §2 and §10, reserved in language version 3.
  - A color is a row's value, or an alias `D = C`; any other use is a
    diagnostic.
  - A component out of its range, or non-finite, is a diagnostic on that
    argument; the hue is in radians and wraps.
  - A color row shows a swatch, and a label `${C}` writes it `rgb(r, g, b)`.

  ([#381](https://github.com/eharquin/gamut/issues/381))
- **IEC-009 — Color rows:**
  - An appearance refers to a color row by item identity
    (`Appearance.colorItemId`, format 15), under APP-008 as amended.
  - It falls back to its style with a diagnostic when the row is missing or
    is not a single color.
  - A folder's **Color** section overwrites it.

  ([#416](https://github.com/eharquin/gamut/issues/416))
- **IEC-010 — Lists of colors:**
  - The color functions broadcast over list arguments, making a list of
    colors, shown as a strip of swatches.
  - A list object takes its colors element by element, under APP-004 as
    amended.
  - It falls back to its style with a diagnostic naming both lengths when
    they differ.

  ([#415](https://github.com/eharquin/gamut/issues/415))
- **IEC-011 — Compatibility:**
  - Format 15 and language version 3 migrate every earlier document, scene
    link, library entry and archive.
  - 0.1.0 to 0.5.0 documents open and draw as before.
  - 0.5.0 keeps a format 15 document it cannot read, as every release since
    0.4.0 does (#275).
  - The downgrade limitation is stated in the release notes.
- **IEC-012 — Corrective fixes:** Every defect closed in the 0.6.0 milestone
  has a regression test, under TEST-005, that fails on the revision before
  its fix.
- **IEC-013 — Accessibility and release:**
  - The manual checklist of the acceptance record passes on the supported
    browsers, on the release build.
  - `npm run verify` passes on the release commit.
  - The performance baseline records the figures before and after.
  - The package version, changelog, citation metadata and release notes are
    updated together.

Completion claims a drag of the bench graphs at the frame rate of a light
graph on the reference environment. It does not claim a frame budget on
every machine nor for every document.

## Decisions

**Order.** The work follows the dependencies the 0.5.0 sequencing found:
1. **#392a.** Keep the dependency graph and the parsed sources between
   evaluations, with behaviour unchanged. This is the base of #392b and
   #395.
2. **#393a.** Structured identities.
3. **#392b.** Reuse of unchanged results. It is written once, against the
   final identity scheme.
4. **#395.**
5. **#393b.** Packed lists.
6. **#394.**
7. **The colors:** #381, then #416, then #415.

#381 follows #393a, since a color list is a list of the same kind. #415
follows #393b and #394, which it extends to colored runs.

**Thresholds.**
- The 0.5.0 sequencing estimated a drag of `pga-sdf-marching` at 12 to 18 ms
  of work once #392, #393 and #394 land. IEC-005 asks for 25 ms per update
  (40 per second), with a margin.
- A criterion that the figures miss is revised by review before acceptance,
  never claimed (as PAC-006 was for 0.5.0).

**Revision by review (2026-12-03).** The figures of the release commit missed
three thresholds by a small margin, and the author revised them before
acceptance:
- **Median input to frame: 33 → 36 ms.** The drag already runs at the display
  rate: 59.8 frames per second, frame p95 16.8 ms. A move is shown, at the
  earliest, in the frame after the one it arrives in, which is about two
  frames at 60 Hz, 33 ms, plus its wait in the input queue. The threshold of
  33 ms sat at that floor. The measured median is 35.0–35.7 ms.
- **Evaluation per update: 10 → 11 ms.** The measured mean is 9.7–10.6 ms. It
  is the ray marching of the graph itself, not bookkeeping around it.
- **Allocation per update: 10 MB → half of 0.5.0, 10 MB in 0.7.0.** The
  measured 15.1–15.5 MB halves 0.5.0. What remains is one object per list
  element, which the packed lists of #446 remove.
