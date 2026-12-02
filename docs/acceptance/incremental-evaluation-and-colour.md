# Incremental Evaluation and Colour Acceptance Record

- **Issue:** [#419](https://github.com/eharquin/gamut/issues/419)
- **Release:** 0.6.0 (release notes added with the release)
- **Milestone:** [Incremental Evaluation and Colour](../requirements/milestones/incremental-evaluation-and-colour.md)
- **Status:** In progress

This record tracks the evidence required to accept release 0.6.0:
- Automated evidence is recorded as each issue lands.
- Performance evidence is a pair of figures, before and after, taken with
  `bench/browser/measure.mjs` on the reference environment below.
- A criterion stays pending until its manual evidence on the release build
  is complete on the supported browsers.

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
| IEC-001 — Dependents-only evaluation | — | A differential test of dependents-only against full evaluation at every gesture frame of the examples and bench graphs; the reference snapshot unchanged ([#392](https://github.com/eharquin/gamut/issues/392)). | Pending |
| IEC-002 — Packed lists and structured identities | — | The same identities as observed by labels, appearances and positions; rendered ids under 64 characters; packed broadcasting equal to element-wise on random lists ([#393](https://github.com/eharquin/gamut/issues/393)). | Pending |
| IEC-003 — Anchors | — | The same results as a full evaluation on a matrix of candidates, cycles included ([#395](https://github.com/eharquin/gamut/issues/395)). | Pending |
| IEC-004 — Point lists | — | The same drawing on the scene tests and the examples; SVG node counts before and after ([#394](https://github.com/eharquin/gamut/issues/394)). | Pending |
| IEC-005 — Drag responsiveness | 0.5.0: 22.9–23.2 updates per second; input to frame 43–45 / 69–72 ms; longest frame 100 ms. | Figures after, `--input stream --seconds 30`. | Pending |
| IEC-006 — Lists and memory | 0.5.0: `pga-point-lists` 2.5 updates per second; 31 MB allocated per update. | Figures after. | Pending |
| IEC-007 — Investigations | — | The causes recorded in the performance baseline ([#417](https://github.com/eharquin/gamut/issues/417), [#418](https://github.com/eharquin/gamut/issues/418)). | Pending |
| IEC-008 — Colour values | — | Colour functions, broadcasting, clamping, diagnostics, reserved names, language 2 → 3 ([#381](https://github.com/eharquin/gamut/issues/381)). | Pending |
| IEC-009 — Colour rows | — | `colorItemId`, fallbacks, folder section, copy without the row, format 14 → 15 ([#416](https://github.com/eharquin/gamut/issues/416)). | Pending |
| IEC-010 — Lists of colours | — | Element-wise colouring, length diagnostics, the gradient example ([#415](https://github.com/eharquin/gamut/issues/415)). | Pending |
| IEC-011 — Compatibility | — | Migrations to format 15 and language 3; the 0.1.0 to 0.5.0 documents; DOC-014 in 0.5.0. | Pending |
| IEC-012 — Corrective fixes | — | One row per defect: issue, pull request, regression test. | Pending |
| IEC-013 — Accessibility and release | — | `npm run verify` on the release commit; the manual checklist below; the release checklist below. | Pending |

### Performance figures

To be filled as the issues land, then on the release commit.

| Graph | Gesture | `v0.5.0` | 0.6.0 |
| --- | --- | --- | --- |
| `pga-sdf-marching` | drag `O`, stream, 30 s | 23 updates/s, input to frame 44 / 70 ms, longest frame 100 ms, evaluate 30 ms | |
| `pga-sdf-marching` | drag `O`, allocation | 31 MB per update | |
| `pga-point-lists` | slider `phase` | 2.5 updates/s | |
| `pga-slider-trace` | slider `t` | 7.9–8.8 updates/s | |
| `pga-dependency-chain` | drag `P0` | 10.8–11.2 updates/s | |
| `pga-sdf-marching` | anchor sweep | 24.7 updates/s, longest frame 110 ms | |
| `vga-many-items` | keystroke `v123` | 91 ms to paint | |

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
  colour of `E = point(1, 1)`, then move `t`: `E` changes colour. Rename and
  unname the row: `E` keeps it. Delete it: `E` falls back with a diagnostic.
- [ ] Colour a list of points with a list of colours of the same length, of
  length one, and of another length. Draw the Bézier gradient of #381.
- [ ] Write `rgb(255, 0, 0)` and read the diagnostic that reminds of the
  0 to 1 range. Write
  `rgb(1, 0, 0) + rgb(0, 1, 0)` and read the diagnostic.
- [ ] Turn on a folder's **Color** section over rows that use a colour row,
  and copy that folder into a graph without the row.
- [ ] Open the 0.1.0 to 0.5.0 regression documents and a 0.5.0 scene link
  unchanged. Open a 0.5.0 library and archive, and find every graph.
- [ ] Repeat the keyboard, focus, accessible-name, screen-reader, 200 % zoom,
  narrow-window and reduced-motion checks for colour rows, swatches and the
  appearance menu.

## Release checklist

- [ ] Every issue of the [0.6.0 milestone](https://github.com/eharquin/gamut/milestone/7)
  is closed but this one.
- [ ] "Before" figures from `v0.5.0` and "after" figures from the release
  commit, with `measure.mjs`, on the reference environment. IEC-005 and
  IEC-006 are met, or revised by review before acceptance.
- [ ] `npm run verify` passes on the release commit.
- [ ] The package version, `CHANGELOG.md`, `CITATION.cff`, and the release
  notes are updated together. The release notes state the downgrade
  limitation of format 15.
- [ ] This record and the milestone status are changed to **Accepted** only
  after all required evidence is present.
- [ ] After publication, the release workflow run, deployed URL, revision,
  tester, and date are recorded below.

- Workflow:
- Deployed URL: <https://eharquin.github.io/gamut/>
- Revision:
- Tester and date:
