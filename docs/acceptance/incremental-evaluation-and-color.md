# Incremental Evaluation and Color Acceptance Record

- **Issue:** [#419](https://github.com/eharquin/gamut/issues/419)
- **Release:** 0.6.0 ([release notes](../releases/0.6.0.md))
- **Milestone:** [Incremental Evaluation and Color](../requirements/milestones/incremental-evaluation-and-color.md)
- **Status:** Accepted, deprecated (2026-12-07)

This record tracks the evidence required to accept release 0.6.0:
- Automated evidence is recorded as each issue lands.
- Performance evidence is a pair of figures, before and after, taken with
  `bench/browser/measure.mjs` on the reference environment below.
- A criterion stays pending until its manual evidence on the release build
  is complete on the supported browsers.

## Acceptance decision (2026-12-07)

This release is **accepted as published, and deprecated**. The evidence still
marked pending below was not collected: GAMUT is used through the online tool,
which serves the latest release, and the effort goes to validating that one.
From 0.6.7, a release is accepted after a manual check on Windows and on macOS
with Safari ([project workflow](../project-workflow.md#7-accept-a-release-and-deprecate-the-earlier-ones)).

## Reference environment

The environment of the
[0.5.0 record](performance-and-corrections.md#reference-environment). The
"before" figures are taken on `v0.5.0` (`36fb627`) with the same tools.

| | |
|---|---|
| Machine | Intel Core i7-13700H |
| Operating system | Fedora Linux 44 |
| Browser | Helium 0.20.3.1 (Chromium 156), separate profile |
| Build | Production (`npm run build`, `npx vite preview`) |

## Acceptance matrix

| Criterion | Current evidence | Remaining evidence | Status |
| --- | --- | --- | --- |
| IEC-001 — Dependents-only evaluation | Each row is re-evaluated only when a row it depends on changed ([#421](https://github.com/eharquin/gamut/pull/421), [#424](https://github.com/eharquin/gamut/pull/424)). `bench/incrementalEvaluation.test.ts` checks the incremental evaluation against a full one, as exact text, at every gesture frame of the shipped examples and the bench graphs. The reference snapshot passes unchanged (`bench/evaluationSnapshot.test.ts`). | None. | Met, automated |
| IEC-002 — Packed lists and structured identities | Structured `ElementIdentity` objects ([#423](https://github.com/eharquin/gamut/pull/423), [#426](https://github.com/eharquin/gamut/pull/426)), lineage without copies ([#429](https://github.com/eharquin/gamut/pull/429)), `map` on columns ([#431](https://github.com/eharquin/gamut/pull/431)), per-element presentation ([#432](https://github.com/eharquin/gamut/pull/432)). Rendered ids are `item:index`. `bench/columnMap.test.ts` checks the column path against per-element evaluation on random bodies, in PGA and VGA. The reference snapshot is unchanged. | The packed storage of long lists moved to 0.7.0 ([#446](https://github.com/eharquin/gamut/issues/446)), by review. | Met in its revised scope |
| IEC-003 — Anchors | An anchor candidate is validated by evaluating only the dragged row ([#425](https://github.com/eharquin/gamut/pull/425)). `bench/incrementalEvaluation.test.ts` validates every anchor candidate of the shipped examples as a full evaluation does, cycles included. | Manual checklist: base drag near anchors. | Automated evidence ready |
| IEC-004 — Point lists | The plain markers of a long point list are drawn as one path per list and style ([#430](https://github.com/eharquin/gamut/pull/430)), and as one path per color run when colored ([#439](https://github.com/eharquin/gamut/pull/439)). Covered by `groupedListMarkers.test.tsx` (12 tests); the scene tests and the examples are unchanged. | None. | Met, automated |
| IEC-005 — Drag responsiveness | 30-second drags of `O`, three runs: 46.3–47.1 updates per second (≥ 40 ✓). Input to frame 35.0–35.7 / 45.5–46.2 ms (≤ 36 / 50 ✓, revised). Longest frame 33.4–34.2 ms (≤ 50 ✓). Evaluation 9.7–10.6 ms (≤ 11 ✓, revised). The thresholds were revised by review: see the [milestone](../requirements/milestones/incremental-evaluation-and-color.md#decisions). | Manual checklist: the 30-second drag. | Met as revised, automated |
| IEC-006 — Lists and memory | `pga-point-lists` plays 6.2–6.5 updates per second (0.5.0: 2.5, ≥ 5 ✓). A drag of `O` allocates 15.1–15.5 MB per update (0.5.0: 31 MB), at most half ✓. The 10 MB target moved to 0.7.0 with #446, by review. | Manual checklist: the point-list playback. | Met as revised, automated |
| IEC-007 — Investigations | The causes are recorded in sections 8.1 and 8.2 of the [performance baseline](../architecture/performance-baseline.md) ([#441](https://github.com/eharquin/gamut/pull/441), [#444](https://github.com/eharquin/gamut/pull/444)). Both fixes landed with figures: [#442](https://github.com/eharquin/gamut/pull/442) (tick budget: `pga-slider-trace` 7.7 → 52 updates per second) and [#445](https://github.com/eharquin/gamut/pull/445) (rows out of view: `pga-dependency-chain` about 19 → 28 updates per second). | None. | Met |
| IEC-008 — Color values | `rgb`, `hsv`, `hsl`, the diagnostics, the reserved names and language 3 ([#435](https://github.com/eharquin/gamut/pull/435), [#437](https://github.com/eharquin/gamut/pull/437)). Covered by `colorValues.test.ts` (18 tests), `color.test.ts` (9), `colorSpace.test.ts` (5), `colorRows.integration.test.tsx` (15) and `migrateLanguage.test.ts`. Out-of-range components are refused with a diagnostic, as decided in #381, rather than clamped. | Manual checklist: the color diagnostics. | Automated evidence ready |
| IEC-009 — Color rows | `colorItemId`, fallbacks with a diagnostic, the folder **Color** section, copy without the row, and format 14 → 15 ([#436](https://github.com/eharquin/gamut/pull/436)). Covered by `colorRows.test.ts` (13 tests) and `colorRowAppearance.integration.test.tsx` (5). | Manual checklist: color rows. | Automated evidence ready |
| IEC-010 — Lists of colors | Lists of colors, broadcasting and indexing ([#438](https://github.com/eharquin/gamut/pull/438)). Element-by-element coloring, length diagnostics, a gradient for fewer colors, and at most 64 colors for a long list ([#438](https://github.com/eharquin/gamut/pull/438), [#439](https://github.com/eharquin/gamut/pull/439)). Covered by `renderedAppearance.test.tsx`, `appearancePalette.test.ts` and `colorRowAppearance.integration.test.tsx`. The Bézier gradient ships as the example `pga2-bezier-gradient`. On a ring of 1,000 points, coloring costs 42 instead of 46 updates per second with 64 colors (24 before the bands). | Manual checklist: colored lists. | Automated evidence ready |
| IEC-011 — Compatibility | Format 14 → 15 and language 2 → 3 migrations (`colorRows.test.ts`, `canonicalDocument.test.ts`, `migrateLanguage.test.ts`). The shipped examples and bench graphs are stored in the current format, byte for byte (`examples.test.ts`, `bench/graphs.test.ts`). The downgrade limitation is stated in the [release notes](../releases/0.6.0.md). | Open the 0.1.0 to 0.5.0 documents, a 0.5.0 scene link, and a 0.5.0 library and archive on the release build. Check that 0.5.0 keeps a format 15 document it cannot read (#275). | Automated evidence ready |
| IEC-012 — Corrective fixes | No defect was filed in the milestone. | None. | Met |
| IEC-013 — Accessibility and release | `npm run verify` passes on the release commit (see the release notes). | The manual checklist and the release checklist below. | Pending |

### Performance figures

`v0.5.0` figures are those of the 0.5.0 record. 0.6.0 figures were taken on `main` at `0cc8811`, with every development issue of the milestone merged:
- production build, headed, reference environment;
- the 0.6.0 gestures are two runs of `measure.mjs --window headed`, without the run that overlapped another process;
- the drag of `O` was measured three times for 30 s with `--input stream`;
- the allocation was measured twice with `--allocation sampled`.

| Graph | Gesture | `v0.5.0` | 0.6.0 |
| --- | --- | --- | --- |
| `pga-sdf-marching` | drag `O`, stream, 30 s | 23 updates/s, input to frame 44 / 70 ms, longest frame 100 ms, evaluate 30 ms | **46–47 updates/s**, input to frame 35 / 46 ms, longest frame 34 ms, evaluate 9.7–10.6 ms |
| `pga-sdf-marching` | drag `O`, allocation | 31 MB per update | **15.1–15.5 MB** per update |
| `pga-sdf-marching` | pan | 59.6 updates/s | 59.6–59.8 updates/s |
| `pga-sdf-marching` | zoom | 30.2 updates/s | **57.9–59.0 updates/s** |
| `pga-point-lists` | slider `phase` | 2.5 updates/s | **6.2–6.5 updates/s**, evaluate 51–52 ms |
| `pga-slider-trace` | slider `t` | 7.9–8.8 updates/s | **53–54 updates/s** |
| `pga-dependency-chain` | drag `P0` | 10.8–11.2 updates/s | **27–28 updates/s**, 0–2 long frames |
| `pga-rotor-sandwiches` | drag `X` | 20.0 updates/s | **28–29 updates/s** |
| `vga-folders-notes` | slider `a` | 17.4 updates/s | **22.6–22.7 updates/s** |
| `pga-sdf-marching` | anchor sweep | 24.7 updates/s, longest frame 110 ms | **59.7–59.9 updates/s**, longest frame 23 ms |
| `vga-many-items` | keystroke `v123` | 91 ms to paint | **85–87 ms** to paint (p50), opened in 417–431 ms instead of 606–636 ms |

For the drags and sliders, *updates/s* counts the changes painted over the gesture, about 3 s each. The `FPS` column of `measure.mjs` counts frames, painted or not.

## Supported-browser and environment record

Record exact versions. A browser that cannot be tested is listed as untested.
It is not claimed as supported merely because it is expected to work.

| Browser | Version | Operating system | Pointer or input setup | How | Result |
| --- | --- | --- | --- | --- | --- |
| Helium (Chromium) | — | Linux | Synthetic mouse and keyboard | Automated | Pending |
| Mozilla Firefox | — | Linux | Synthetic mouse and keyboard | Automated | Pending |
| Safari | — | macOS | Trackpad | Manual | Pending |
| Screen reader (Orca or VoiceOver) | — | — | Keyboard | Manual | Pending |
| Microsoft Edge | — | — | — | — | Untested; not claimed |

## Manual workflow checklist

To be completed on every browser in the table above, on the release build.

- [ ] Drag the ray origin `O` of `pga-sdf-marching` for 30 seconds: the scene
  follows the pointer like a light graph.
- [ ] Play the slider of `pga-point-lists`: the playback is markedly more
  fluid than in 0.5.0.
- [ ] Drag the base of a vector across a heavy graph: no stall near any
  anchor, and the same anchors are offered and accepted as in 0.5.0.
- [ ] Labels, appearances and positions of list elements (`P[0]`,
  `B[0][0]`) are those of 0.5.0.
- [ ] Write `t` as a slider and `rgb(t, 1, 0.4)`. Choose that row as the
  color of `E = point(1, 1)`, then move `t`: `E` changes color. Rename and
  unname the row: `E` keeps it. Delete it: `E` falls back with a diagnostic.
- [ ] Color a list of points with a list of colors of the same length, of
  length one, and of another length. Draw the Bézier gradient of #381.
- [ ] Write `rgb(255, 0, 0)` and read the diagnostic that reminds of the
  0 to 1 range. Write
  `rgb(1, 0, 0) + rgb(0, 1, 0)` and read the diagnostic.
- [ ] Turn on a folder's **Color** section over rows that use a color row,
  and copy that folder into a graph without the row.
- [ ] Open the 0.1.0 to 0.5.0 regression documents and a 0.5.0 scene link
  unchanged. Open a 0.5.0 library and archive, and find every graph.
- [ ] Repeat the keyboard, focus, accessible-name, screen-reader, 200 % zoom,
  narrow-window and reduced-motion checks for color rows, swatches and the
  appearance menu.

## Release checklist

- [x] Every issue of the [0.6.0 milestone](https://github.com/eharquin/gamut/milestone/7)
  is closed but this one.
- [x] "Before" figures from `v0.5.0` and "after" figures from the release
  commit, with `measure.mjs`, on the reference environment. IEC-005 and
  IEC-006 are met, or revised by review before acceptance. The figures were
  taken at `0cc8811`. The release commit `eba3321` changes only the
  documents and the version, and the deployed smoke test below agrees with
  them.
- [x] `npm run verify` passes on the release commit: 117 test files and
  2,500 tests.
- [x] The package version, `CHANGELOG.md`, `CITATION.cff`, and the release
  notes are updated together. The release notes state the downgrade
  limitation of format 15.
- [ ] This record and the milestone status are changed to **Accepted** only
  after all required evidence is present.
- [x] After publication, the release workflow run, deployed URL, revision,
  tester, and date are recorded below.

- Workflow: [47090511764](https://github.com/eharquin/gamut/actions/runs/47090511764) (verify and deploy, both successful)
- Deployed URL: <https://eharquin.github.io/gamut/>
- Revision: `v0.6.0` (`eba3321`). The deployed bundle `index-BdKzW23G.js` is the one built from that commit, and holds the new example.
- Deployed smoke test (2026-12-03, automated, `measure.mjs --input stream --window headed` on the deployed URL):
  - a pan of `pga-sdf-marching`: 59.7 FPS, input to frame 46.7 / 47.9 ms;
  - a 5-second drag of `O`: 223 changes, longest frame 33.4 ms, input to frame 36.2 / 45.3 ms, evaluation 9.9 ms;
  - a drag of `P0` on `pga-dependency-chain`: 85 changes in 3.1 s, input to frame 36.4 / 55.1 ms.

  The manual repetition of the workflow on the deployed application is
  pending, with the Safari and screen-reader checks.
- Tester and date:
