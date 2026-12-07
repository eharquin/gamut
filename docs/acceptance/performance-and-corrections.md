# Performance and Corrections Acceptance Record

- **Issue:** [#397](https://github.com/eharquin/gamut/issues/397)
- **Release:** [0.5.0](../releases/0.5.0.md)
- **Milestone:** [Performance and Corrections](../requirements/milestones/performance-and-corrections.md)
- **Status:** Accepted, deprecated (2026-12-07)

This record tracks the evidence required to accept release 0.5.0:
- Automated evidence is recorded as each issue lands.
- Performance evidence is a pair of figures, before and after, taken on the
  reference environment below.
- A criterion stays pending until its manual evidence on the release build
  (`npm run preview`) is complete on the supported browsers.
- The deployed evidence follows publication.

## Acceptance decision (2026-12-07)

This release is **accepted as published, and deprecated**. The evidence still
marked pending below was not collected: GAMUT is used through the online tool,
which serves the latest release, and the effort goes to validating that one.
From 0.6.7, a release is accepted after a manual check on Windows and on macOS
with Safari ([project workflow](../project-workflow.md#7-accept-a-release-and-deprecate-the-earlier-ones)).

## Reference environment

The numeric criteria PAC-006 to PAC-009 are judged on one environment. It is
the environment of the browser audit of
[#382](https://github.com/eharquin/gamut/issues/382). Its "before" figures are
taken on `v0.4.0` (`c8bb794`) with the same tools, not copied from the
baseline of [#367](https://github.com/eharquin/gamut/issues/367), which
measured `479abc3` on another machine and browser.

| | |
|---|---|
| Machine | Intel Core i7-13700H |
| Operating system | Fedora Linux 44 |
| Browser | Helium 0.20.3.1 (Chromium 156), headed window, separate profile |
| Node | 24.14.1 |
| Build | Production (`npm run build`, `npx vite preview`) |

## Acceptance matrix

| Criterion | Current evidence | Remaining evidence | Status |
| --- | --- | --- | --- |
| PAC-001 — Evaluation engine | **Scalar division** ([#401](https://github.com/eharquin/gamut/pull/401)): 200 random scalar divisions exact, non-scalar divisors unchanged, zero and overflow diagnostics (`pgaEngine.test.ts`, `vgaEngine.test.ts`).<br>**Direct products** ([#409](https://github.com/eharquin/gamut/pull/409)): 300 random pairs per algebra agree with ganja.js on `*`, `+`, `^`, `\|` (`productTable.test.ts`); convention fixtures unchanged. | Manual checklist. | Automated evidence ready |
| PAC-002 — Equivalence | Reference snapshot of every example and bench graph ([#399](https://github.com/eharquin/gamut/pull/399), `bench/evaluationSnapshot.test.ts`). A perturbed division fails 7 cases. Every later pull request passed against it unchanged. | None. | Met |
| PAC-003 — View changes and anchors | **Pan and zoom** ([#404](https://github.com/eharquin/gamut/pull/404)): no evaluation (`viewEvaluation.integration.test.tsx`).<br>**Anchors** ([#405](https://github.com/eharquin/gamut/pull/405)): impossible anchors rejected without evaluating, never a valid one, in PGA(2) and VGA(2) (`bench/anchorRejection.test.ts`). | Manual checklist. | Automated evidence ready |
| PAC-004 — Persistence off the frame | **Canonical JSON** ([#402](https://github.com/eharquin/gamut/pull/402)): same bytes; 5,000 random strings agree with the code-point order.<br>**Unsaved changes** ([#406](https://github.com/eharquin/gamut/pull/406)): no serialization while only the view changes (`unsavedChanges.integration.test.tsx`).<br>**Autosave** ([#407](https://github.com/eharquin/gamut/pull/407)): writes at the end of a gesture, every 500 ms, on `pagehide` (`useAutosave.test.ts`); 82 → 9 writes in a 5-second drag. | Manual checklist: reload mid-drag. | Automated evidence ready |
| PAC-005 — Panel and scene | **Panel values** ([#408](https://github.com/eharquin/gamut/pull/408)): classification once, nothing formatted when hidden or collapsed, long titles on hover (`panelValues.integration.test.tsx`).<br>**Element owner** ([#403](https://github.com/eharquin/gamut/pull/403)): `ownerId` on every rendered element; scene derivation 5.7 → 1.5 ms. | Manual checklist. | Automated evidence ready |
| PAC-006 — Drag responsiveness | **Before / after**, `measure.mjs --input stream`, 30 s:<br>• updates 12.0 → 22.9–23.2 per second (≥ 20 ✓);<br>• input to frame p50 / p95 87 / 132 → 43–45 / 69–72 ms (≤ 50 / 75 ✓);<br>• longest frame 117 → 100 ms (≤ 100 ✓).<br>The method was set by review: a 60 Hz stream, the thresholds unchanged. | Manual checklist: the 30-second drag. | Met, automated |
| PAC-007 — Navigation | Pan 59.6 and zoom 30.2 updates per second, frame p50 16.7 ms (0.4.0: 63.6 and 16.7 ms with long frames up to 100 ms); no evaluation during either ([#404](https://github.com/eharquin/gamut/pull/404)). | Manual checklist. | Met, automated |
| PAC-008 — Large documents | `vga-many-items` keystroke to paint p50 252 → 91 ms (≤ 100 ✓). Every other bench graph is as fast or faster on its gesture and on opening (figures below). | Manual checklist. | Met, automated |
| PAC-009 — Memory | Allocated per update 88.2–89.3 → 31.0–31.2 MB (≤ half ✓), with `measure.mjs --allocation sampled`. Retained heap 17.8–20.3 MB after the drag, against 15.8–16.3 MB for 0.4.0 (within 10 MB ✓). | None. | Met, automated |
| PAC-010 — Maintainability | `usePanelResize` extracted, behaviour unchanged ([#410](https://github.com/eharquin/gamut/pull/410)). Row reordering was already in `useExpressionFolders`. | None. | Met |
| PAC-011 — Corrective fixes | — | One row per defect in the table below: issue, pull request, regression test. | Pending |
| PAC-012 — Compatibility | — | Format 14 and language 2 unchanged; canonical bytes of the examples and bench graphs unchanged; the 0.1.0 to 0.4.0 documents, a 0.4.0 scene link, and a 0.4.0 library and archive opened on the release build. | Pending |
| PAC-013 — Accessibility and release | — | `npm run verify` on the release commit; release workflow; manual checklist below; [Language Functions and Editing record](language-functions-and-editing.md) complete ([#378](https://github.com/eharquin/gamut/issues/378)); release checklist below. | Pending |

### Corrective fixes (PAC-011)

| Issue | Defect | Pull request | Regression test |
| --- | --- | --- | --- |
| | | | |

### Performance figures

Measured on 2026-11-30 on the reference environment:
- **Before:** `v0.4.0` (`c8bb794`).
- **After:** `main` at `3f192de`, with every development issue of the
  milestone merged.

**Gestures**, from `bench/browser/measure.mjs --window headed`, the protocol
of #382:
- *Updates/s* counts the painted updates of the page.
- *Frame* gives the intervals between frames, p50 / p95 / max.
- *Evaluate* is the performance monitor's mean.

| Graph | Gesture | Updates/s | Frame p50 / p95 / max (ms) | Evaluate (ms) | Opened (ms) |
| --- | --- | --- | --- | --- | --- |
| `pga-sdf-marching` | drag `O` | 11.5 → **22.2** | 16.8 / 83.4 / 101.4 → 16.8 / 49.9 / 70.5 | 63.8 → 32.3 | 231 → 173 |
| `pga-sdf-marching` | pan | 11.4 → **59.6** | 63.6 / 89.2 / 100 → 16.7 / 16.8 / 21.4 | evaluated → none | |
| `pga-sdf-marching` | zoom | 12.5 → **30.2** | 16.7 / 66.6 / 100.1 → 16.7 / 23.2 / 24.8 | evaluated → none | |
| `pga-sdf-marching` | base drag near anchors | 12.0 → **24.7** | 58.8 / 89.4 / 125.7 → 16.8 / 50.1 / 110.4 | 61.9 → 33.7 | |
| `pga-dependency-chain` | drag `P0` | 8.4 → **11.0** | max 133–167 → 109–126 | 8.4 → 3.4 | 378 → 248 |
| `pga-rotor-sandwiches` | drag `X` | 5.7 → **20.0** | 22.1 / 216.8 / 516.8 → 19.2 / 47.7 / 54.1 | 25.7 → 7.2 | 421 → 316 |
| `pga-slider-trace` | slider `t` | 7.7–8.5 → 7.9–8.8 | max 172–269 → 245–311 (noise, 3 runs each) | 64 → 17 | 199 → 139 |
| `pga-point-lists` | slider `phase` | 1.1 → **2.5** | 880 / 992 / 996 → 384 / 555 / 576 | 749 → 289 | 1,110 → 581 |
| `vga-many-items` | keystroke `v123` | keystroke to paint p50 252 → **91** ms, max 337 → 179 ms | | 9.1 → 8.1 | 754–791 → 606–636 |
| `vga-folders-notes` | slider `a` | 5.9 → **17.4** | 66.2 / 130.3 / 133.4 → 54.6 / 74.6 / 125.2 | 11.9 → 4.5 | 612 → 507 |

**Notes on the gestures:**
- *Opened* for `vga-many-items` was 1,023 ms in one run of `main`. Three runs
  of each version later gave 754–791 ms for 0.4.0 and 606–636 ms for `main`.
- *Slider trace:* evaluation and render dropped from 65 and 73 ms to 17 and
  22 ms, yet the playback still advances about 8 times per second. Its limit
  now lies outside evaluation and React: the playback stepping or the drawing
  of the trace. This is left to 0.6.0.

**Input to frame (PAC-006)** and **memory (PAC-009)**, from
`bench/browser/measure.mjs`, drag of `O` on `pga-sdf-marching`:
- The input is a 60 Hz stream, as a mouse sends.
- Input to frame runs from each pointer move to the frame painted after the
  canvas changed.
- The allocation comes from a sampled heap profile of the gesture, collected
  objects included.

| Measure | Command | 0.4.0 | `main` |
| --- | --- | --- | --- |
| Updates per second | `--input stream --seconds 30` | 12.0 | **22.9–23.2** |
| Input to frame p50 / p95 | same | 87.3 / 132.1 ms | **43.0–44.6 / 69.0–71.5 ms** |
| Longest frame | same | 116.7 ms | **100 ms** |
| Allocated per update | `--input stream --allocation sampled` | 88.2–89.3 MB | **31.0–31.2 MB (−65 %)** |
| Heap retained after a forced collection | | 15.8–16.3 MB | 17.8–20.3 MB |

**Earlier figures superseded.** Before these measurements were versioned
(PERF-006), a Playwright script gave input-to-frame figures of 76 / 105 ms
for `main`. Its moves were serialized by the tool, so it was not
representative, and it is superseded. It allocated 93.9 → 32.7 MB per move,
which agrees with the versioned protocol.

## Specification ownership

Issue #397 owns:
- this record and the milestone document;
- the prefix registry entries `PAC` and `PERF`;
- the `PERF` requirements of the [design requirements](../design-requirements.md);
- the figures of the [performance baseline](../architecture/performance-baseline.md).

Each issue updates the specifications of its own behaviour, and #397 checks
them before acceptance.

- [ ] `PERF` requirements in the design requirements; the autosave interval
  in the [limits and interaction constants](../specifications/limits-and-constants.md)
  (#387).
- [ ] Performance baseline: browser audit and protocol (#382), then the
  figures before and after of the release.
- [ ] Technology decisions and TECH requirements amended if ganja.js leaves
  the runtime path and stays only as the test oracle (#384).

## Supported-browser and environment record

Record exact versions. A browser that cannot be tested is listed as untested.
It is not claimed as supported merely because it is expected to work.

The 0.4.0 manual validation ([#378](https://github.com/eharquin/gamut/issues/378))
is the starting point:
- Helium 0.20.3.1 (Chromium 156) and Firefox 159.0 on Linux were driven by
  automation.
- Safari and a screen reader remain to be run by hand.

| Browser | Version | Operating system | Pointer or input setup | How | Result |
| --- | --- | --- | --- | --- | --- |
| Helium (Chromium) | — | Linux | Synthetic mouse and keyboard | Automated (Playwright, DevTools protocol) | Pending |
| Mozilla Firefox | — | Linux | Synthetic mouse and keyboard | Automated (Selenium) | Pending |
| Safari | — | macOS | Trackpad | Manual | Pending |
| Screen reader (Orca or VoiceOver) | — | — | Keyboard | Manual | Pending |
| Microsoft Edge | — | — | — | — | Untested; not claimed |

Automated runs check the workflow and the figures. They do not stand for a
person using a pointing device, the real clipboard, a trackpad, or a screen
reader. A row recorded only by automation says so in its result.

- Tester:
- Test date:
- Revision tested (release build, `npm run preview`):

## Manual workflow checklist

To be completed on every browser in the table above, on the release build.

- [ ] Drag the ray origin `O` of `pga-sdf-marching` for 30 seconds, slowly
  then quickly. The scene follows the pointer with no periodic stall, and
  the performance monitor shows at least 20 updates per second.
- [ ] Do the same on a sphere-tracing graph at `n = 30` kept outside the
  repository, and record its figures without its content.
- [ ] Pan with the pointer and the keyboard, and zoom with the wheel and the
  keyboard, on `pga-sdf-marching`. The motion is as fluid as on an empty
  graph, and the monitor shows no evaluation.
- [ ] Drag the base of a vector across a heavy PGA graph. No stall occurs
  near points that cannot be anchors, and the anchors offered and accepted
  are those of 0.4.0.
- [ ] Play the slider of `pga-slider-trace` and of `pga-point-lists`. The
  playback runs, pauses at once, and the drawing matches 0.4.0.
- [ ] Type in a row of `vga-many-items`: each character appears without a
  visible delay. Scroll the 990 rows of the panel.
- [ ] Reload in the middle of a drag. The document reopens with at most the
  last autosave interval lost.
- [ ] Open a library graph, drag a point, and leave it. The Save marker and
  the leave confirmation behave as in 0.4.0.
- [ ] Drag a point with values shown, then hidden, then with the panel
  collapsed. The values shown are those of 0.4.0.
- [ ] Reproduce each corrective fix of PAC-011 from its issue.
- [ ] Open the 0.1.0 to 0.4.0 regression documents and a 0.4.0 scene link,
  and find them unchanged. Open a 0.4.0 library and archive, and find every
  graph.
- [ ] Repeat the keyboard, focus, accessible-name, screen-reader, 200 % zoom,
  narrow-window and reduced-motion checks on the panel and the canvas during
  and after a drag.

## Release checklist

- [ ] Every issue of the [0.5.0 milestone](https://github.com/eharquin/gamut/milestone/6)
  is closed but this one, and the 0.4.0 record is complete (#378).
- [ ] The browser audit and protocol of #382 are merged in the performance
  baseline, with the pan, zoom and anchor gestures in
  `bench/browser/measure.mjs`.
- [ ] "Before" figures are recorded above: `npm run bench` and the browser
  protocol on `v0.4.0` (`c8bb794`), on the reference environment.
- [ ] "After" figures are recorded above and in the performance baseline,
  with the same tools and environment, on the release commit.
  PAC-006 to PAC-009 are met, or the criterion is revised by review before
  acceptance.
- [x] `npm run verify` passes on the release commit `36fb627`, in the release
  workflow.
- [x] The package version, `CHANGELOG.md`, `CITATION.cff`, and the
  [release notes](../releases/0.5.0.md) are updated together. The release
  notes state the figures before and after (`chore: release 0.5.0`).
- [ ] This record and the milestone status are changed to **Accepted** only
  after all required evidence is present.
- [ ] After publication, the release workflow run, deployed URL, revision,
  tester, and date are recorded below. The documented workflow, the
  30-second drag included, is repeated on the deployed application.

- Workflow: [46643620579](https://github.com/eharquin/gamut/actions/runs/46643620579) (verify and deploy, both successful)
- Deployed URL: <https://eharquin.github.io/gamut/>
- Revision: `v0.5.0` (`36fb627`); the deployed bundle `index-22ycJ7Sm.js` is the one built from that commit
- Deployed smoke test (2026-12-01, automated, `measure.mjs --input stream` on the deployed URL):
  - a pan of `pga-sdf-marching` at 60 FPS, input to frame 46 / 47 ms;
  - a 5-second drag of `O`, input to frame 52 / 94 ms, warm-up included.

  The manual repetition of the workflow on the deployed application is
  postponed with the Safari and screen-reader checks.
- Tester and date:
