# Performance and Corrections Acceptance Record

- **Issue:** [#397](https://github.com/eharquin/gamut/issues/397)
- **Release:** 0.5.0 (release notes added with the release)
- **Milestone:** [Performance and Corrections](../requirements/milestones/performance-and-corrections.md)
- **Status:** In progress

This record tracks the evidence required to accept release 0.5.0:
- Automated evidence is recorded as each issue lands.
- Performance evidence is a pair of figures, before and after, taken on the
  reference environment below.
- A criterion stays pending until its manual evidence on the release build
  (`npm run preview`) is complete on the supported browsers.
- The deployed evidence follows publication.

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
| PAC-001 — Evaluation engine | — | **Scalar division** ([#383](https://github.com/eharquin/gamut/issues/383)): same values and diagnostics on random scalar and non-scalar divisors, and on zero and non-finite divisors.<br>**Direct products** ([#384](https://github.com/eharquin/gamut/issues/384)): agreement with ganja.js on random values and the convention fixtures; shipped examples unchanged.<br>**Figures:** headless evaluation before and after. | Pending |
| PAC-002 — Equivalence | — | Reference snapshot and its test, which fail on a deliberately changed coefficient, diagnostic or identity ([#396](https://github.com/eharquin/gamut/issues/396)). Every performance pull request passes against it. | Pending |
| PAC-003 — View changes and anchors | — | **Pan and zoom** ([#388](https://github.com/eharquin/gamut/issues/388)): no `evaluateDocument` call, checked by the performance probe and a test.<br>**Anchors** ([#389](https://github.com/eharquin/gamut/issues/389)): impossible candidates rejected without evaluation; same anchors offered and accepted.<br>**Figures:** pan, zoom and anchor-drag. | Pending |
| PAC-004 — Persistence off the frame | — | **Canonical JSON** ([#385](https://github.com/eharquin/gamut/issues/385)): byte-identical output on the examples, the bench graphs and the key-order test.<br>**Unsaved changes** ([#386](https://github.com/eharquin/gamut/issues/386)): Save marker, leave confirmation, examples.<br>**Autosave** ([#387](https://github.com/eharquin/gamut/issues/387)): writes at gesture end, on page hide and at most once per interval; reload mid-drag; the #275 guard and the #368 behaviour.<br>**Figures:** serialization and keystroke. | Pending |
| PAC-005 — Panel and scene | — | **Panel values** ([#390](https://github.com/eharquin/gamut/issues/390)): unchanged, with values shown and hidden.<br>**Scene** ([#391](https://github.com/eharquin/gamut/issues/391)): same scene, labels and drag targets.<br>**Figures:** panel and scene shares. | Pending |
| PAC-006 — Drag responsiveness | **0.4.0 audit** ([#382](https://github.com/eharquin/gamut/issues/382)), on the reference environment: about 11 updates per second; input to frame p50 88–94 ms and p95 113–123 ms; spikes of 110–127 ms. | Figures before and after, browser protocol of #382; 30-second drag in the manual checklist. | Pending |
| PAC-007 — Navigation | 0.4.0 analysis: each pan or zoom frame re-evaluates the document, about 80 ms. | Pan and zoom figures before and after. | Pending |
| PAC-008 — Large documents | 0.4.0 baseline ([#367](https://github.com/eharquin/gamut/issues/367)): `vga-many-items` keystroke 275 ms p50. | Figures before and after for every bench graph, headless and browser, with the time to open. | Pending |
| PAC-009 — Memory | 0.4.0 audit: about 88 MB allocated per update; 3.2 minor collections per update; a major collection of 14–24 ms every 2 s. | Allocation rate and retained heap, before and after. | Pending |
| PAC-010 — Maintainability | — | Hooks extracted with unchanged behaviour, existing tests unchanged ([#359](https://github.com/eharquin/gamut/issues/359)). | Pending |
| PAC-011 — Corrective fixes | — | One row per defect in the table below: issue, pull request, regression test. | Pending |
| PAC-012 — Compatibility | — | Format 14 and language 2 unchanged; canonical bytes of the examples and bench graphs unchanged; the 0.1.0 to 0.4.0 documents, a 0.4.0 scene link, and a 0.4.0 library and archive opened on the release build. | Pending |
| PAC-013 — Accessibility and release | — | `npm run verify` on the release commit; release workflow; manual checklist below; [Language Functions and Editing record](language-functions-and-editing.md) complete ([#378](https://github.com/eharquin/gamut/issues/378)); release checklist below. | Pending |

### Corrective fixes (PAC-011)

| Issue | Defect | Pull request | Regression test |
| --- | --- | --- | --- |
| | | | |

### Performance figures

- **Before:** `v0.4.0` on the reference environment.
- **After:** the release commit, on the same environment.
- Times are in milliseconds. The browser columns follow the protocol of #382.

| Graph | Gesture | Updates/s before → after | Input to frame p50 / p95 before → after | Headless frame before → after | Allocated per update before → after |
| --- | --- | --- | --- | --- | --- |
| `pga-sdf-marching` | drag `O` | | | | |
| `pga-sdf-marching` | pan | | | | |
| `pga-sdf-marching` | zoom | | | | |
| `pga-sdf-marching` | base drag near anchors | | | | |
| `pga-dependency-chain` | drag `P0` | | | | |
| `pga-rotor-sandwiches` | drag | | | | |
| `pga-slider-trace` | slider | | | | |
| `pga-point-lists` | slider | | | | |
| `vga-many-items` | keystroke `v123` | | | | |
| `vga-folders-notes` | slider `a` | | | | |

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
- [ ] `npm run verify` passes on the release commit.
- [ ] The package version, `CHANGELOG.md`, `CITATION.cff`, and the release
  notes are updated together. The release notes state the figures before and
  after.
- [ ] This record and the milestone status are changed to **Accepted** only
  after all required evidence is present.
- [ ] After publication, the release workflow run, deployed URL, revision,
  tester, and date are recorded below. The documented workflow, the
  30-second drag included, is repeated on the deployed application.

- Workflow:
- Deployed URL: <https://eharquin.github.io/gamut/>
- Revision:
- Tester and date:
