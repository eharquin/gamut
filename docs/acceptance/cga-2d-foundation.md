# CGA 2D Foundation Acceptance Record

- **Issue:** [#494](https://github.com/eharquin/gamut/issues/494)
- **Release:** 0.7.0 (release notes added with the release)
- **Milestone:** [CGA 2D Foundation](../requirements/milestones/cga-2d-foundation.md)
- **Status:** Pending

This record tracks the evidence required to accept release 0.7.0, the first
release accepted after a manual check on Windows and on macOS with Safari
([project workflow §7](../project-workflow.md#7-accept-a-release-and-deprecate-the-earlier-ones)):
- Automated evidence is recorded as each issue lands.
- A criterion stays pending until its manual evidence on the deployed build is
  complete on both platforms.
- The manual check also covers the changes of 0.6.7 and 0.6.8, which were
  accepted as published.

## Acceptance matrix

| Criterion | Current evidence | Remaining evidence | Status |
| --- | --- | --- | --- |
| C2D-001 — Registered boundary | The CGA definition, interpretation, and visualizer are registered in `builtinAlgebras.ts` and resolved from the document (#495, #500); `^` and `&` roles are declared by each definition (`outerProduct`, #502) | Review of `App.tsx` for algebra branches | Pending |
| C2D-002 — Convention conformance | — | Fixtures computed with Kingdon 3.3.1 and cross-checked with ganja.js and a power series (#497); conformance suite (#498) | Pending |
| C2D-003 — Language and diagnostics | — | Blades, `n0`, `ninf`, `ps`, constructors, coordinate pairs, reservation and compound-name diagnostics (#499) | Pending |
| C2D-004 — Display frames | — | Round trip of the null and diagonal frames of CGA(2), VGA(2) and PGA(2) display unchanged, approximated terms on frame coordinates (#557) | Pending |
| C2D-005 — Interpretation | — | Entity identifiers, line and circle test, imaginary objects, far-from-origin tolerance boundaries (#500) | Pending |
| C2D-006 — Visualization and manipulation | — | Drawing and dragging fixtures (#500, #501); deployed workflow on both platforms | Pending |
| C2D-007 — Switching algebra | — | Tests in both directions: shared and missing symbols, and the message that `^` and `&` swap roles between PGA(2) and CGA(2) (#502) | Pending |
| C2D-008 — Examples | Seven CGA(2) examples written with `n0` and `ninf`, every named row checked against Kingdon 3.3.1 (#503, [values below](#example-values)) | Deployed check: the seven examples in the library, in the CGA(2) folder | Pending |
| C2D-009 — Packed columns | #446: the drag of `O` on `pga-sdf-marching` allocates 9.5–9.8 MB per update (15.8–16.0 before, target 10); values, identities, positions and diagnostics unchanged (reference snapshot); figures before and after in [performance baseline §9.1](../architecture/performance-baseline.md#91-after-the-allocation-work-of-446) | Deployed check | Pending |
| C2D-010 — Document compatibility | — | CGA(2) canonical round trip; earlier documents unchanged | Pending |
| C2D-011 — Manual acceptance | — | The check below on both platforms, accessibility checklist included (#494) | Pending |
| C2D-012 — Design feedback | — | Requirements confirmed, revised, or removed by the third algebra | Pending |

## Example values

The CGA(2) examples (`src/examples/cga2-*.gamut.json`, #503) are written again
row by row in `scripts/cga2-example-values.py` and evaluated with Kingdon 3.3.1
(numpy 2.5.5, Python 3.15.2), independently of GAMUT and of its engine backend,
with the exponential as a power series and sliders at their initial value.
The values are in `src/examples/cga2ExampleValues.ts`, and
`src/examples/cga2Examples.test.ts` checks each of the 41 named rows of GAMUT
against them within the fixture bound of the convention (§12). The reading of
the Kingdon values:

| Example | Row | Kingdon value, read by the CGA(2) interpretation |
| --- | --- | --- |
| Circles and lines | `K = A ^ B ^ C` | circle, centre (0.136364, 0.0454545), radius 2.13685, weight −11 |
| | `P = K & L` | point pair (2.21474, 0.541929) and (−1.31883, −1.51932) |
| Meeting circles (`x = 1.5`) | `P = K1 & K2` | point pair (1.33333, ±1.49071) |
| A line is a circle through infinity (`r = 2`) | `K = A ^ B ^ R` | circle, centre (0, 0.75), radius 1.25 |
| | `L = A ^ B ^ ninf` | line 2y = 0 |
| Where lines meet | `F = L1 & L2` | flat point at (1, 1), weight 2 |
| | `V = L1 & L3` | direction (2, 2) |
| Inversion in a circle | `Q = K >>> P` | point at (1.2, 0.4), weight −10 |
| | `M = K >>> L` | circle, centre (0, 2), radius 2 |
| Reflection and inversion | `HL = L >>> H` | point at (1.14524, 0.0691013), weight −8.0657 |
| | `HK = K >>> H` | point at (1.32038, 2.64781), weight −8.91321 |
| Rotation, translation and dilation (`t = 0`) | `KT = T >>> K` | circle, centre (−1, 1), radius 0.5 |
| | `KD = D >>> K` | circle, centre (3, 0), radius 0.75 |

## Manual check

On the deployed build (https://eharquin.github.io/gamut/).

| Platform | Browser and version | Input | Result |
| --- | --- | --- | --- |
| Windows | Brave | Mouse and keyboard | Pending |
| macOS | Safari | Trackpad and keyboard | Pending |

The checklist is kept in [#494](https://github.com/eharquin/gamut/issues/494):
the main workflow, the changes of 0.6.7, 0.6.8 and 0.7.0, and the required
workflow of the milestone. Each pull request merged before 0.7.0 that changes
the interface adds its line there.

## Blocking issues

None recorded yet. Problems found during the check are filed as issues, and
fixed or deferred before acceptance.
