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
| C2D-001 — Registered boundary | — | Registry resolution of the CGA definition, interpretation, and visualizer (#498, #500); review of `App.tsx` for algebra branches | Pending |
| C2D-002 — Convention conformance | — | Fixtures computed with Kingdon 3.3.1 and cross-checked with ganja.js and a power series (#497); conformance suite (#498) | Pending |
| C2D-003 — Language and diagnostics | — | Blades, `n0`, `ninf`, `ps`, constructors, coordinate pairs, reservation and compound-name diagnostics (#499) | Pending |
| C2D-004 — Display frames | — | Round trip of the null and diagonal frames of CGA(2), VGA(2) and PGA(2) display unchanged, approximated terms on frame coordinates (#557) | Pending |
| C2D-005 — Interpretation | — | Entity identifiers, line and circle test, imaginary objects, far-from-origin tolerance boundaries (#500) | Pending |
| C2D-006 — Visualization and manipulation | — | Drawing and dragging fixtures (#500, #501); deployed workflow on both platforms | Pending |
| C2D-007 — Switching algebra | — | Tests in both directions: shared and missing symbols, and the message that `^` and `&` swap roles between PGA(2) and CGA(2) (#502) | Pending |
| C2D-008 — Examples | — | CGA(2) examples in the library, values checked independently (#503) | Pending |
| C2D-009 — Packed columns | — | Acceptance of #446: values unchanged, figures before and after, allocation of a drag | Pending |
| C2D-010 — Document compatibility | — | CGA(2) canonical round trip; earlier documents unchanged | Pending |
| C2D-011 — Manual acceptance | — | The check below on both platforms, accessibility checklist included (#494) | Pending |
| C2D-012 — Design feedback | — | Requirements confirmed, revised, or removed by the third algebra | Pending |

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
