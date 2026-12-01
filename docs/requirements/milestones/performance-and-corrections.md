# Performance and Corrections Milestone

**Status:** Draft for review
**Kind:** Product milestone
**Release:** 0.5.0 (release notes added with the release)
**Depends on:** Language Functions and Editing (release 0.4.0), whose
acceptance record is completed by [#378](https://github.com/eharquin/gamut/issues/378)
**Acceptance:** [Performance and Corrections Acceptance Record](../../acceptance/performance-and-corrections.md)
**Applies:** PERF-001 through PERF-004 and PERF-006 (PERF-005 stays
**Planned**); TEST-001 through TEST-005; DOC-002 and DOC-003; CMD-001 through
CMD-008; SEC-001 and SEC-002; A11Y-001 through A11Y-014;
[performance baseline](../../architecture/performance-baseline.md)
**Date:** 2026-11-30

## Objective

Make heavy graphs answer the hand without changing what they compute. A drag,
a pan, a zoom or a keystroke shall cost what its equations cost, not what
the bookkeeping around them costs:
- the evaluation engine computes products directly on their coefficients;
- a change of view evaluates nothing;
- an anchor that cannot hold a position is rejected without evaluating;
- the panel formats only what it shows;
- saving leaves the frame.

Fix the defects found after 0.4.0, each with a test that keeps it fixed.

The milestone is corrective. It changes neither the document format (14) nor
the language version (2), and it is judged on three properties as much as on
its figures:
- every optimization is observationally equivalent to the path it replaces,
  checked against a versioned reference snapshot of results, so that no
  value, diagnostic, identity, canonical byte or drawing changes;
- every performance claim is supported by figures taken before and after
  with the versioned tools of the performance baseline;
- every 0.4.0 document, link, library and archive opens and draws as before.

Dependents-only evaluation ([#392](https://github.com/eharquin/gamut/issues/392)),
packed list evaluation for sampled parametric forms
([#393](https://github.com/eharquin/gamut/issues/393)), one path per point list
([#394](https://github.com/eharquin/gamut/issues/394)), anchor validation
against the current results ([#395](https://github.com/eharquin/gamut/issues/395)),
colour values ([#381](https://github.com/eharquin/gamut/issues/381)) and the
selection of several rows ([#365](https://github.com/eharquin/gamut/issues/365))
belong to release 0.6.0.

## Required workflow

A user, without developer tools, shall be able to do the following:

- **Drag on a heavy graph.** Drag the ray origin of the `pga-sdf-marching`
  benchmark graph, or a point of a sphere-tracing graph of the same size, and
  see the scene follow the pointer markedly more fluidly than in 0.4.0,
  without its periodic stalls.
- **Navigate a heavy graph.** Pan and zoom it at the frame rate of a light
  one.
- **Drag a base near anchors.** Drag the base of a vector across a heavy
  graph without a stall each time a point that cannot be an anchor comes
  near.
- **Type in a long document.** Type in a document of about 1,000 rows without
  waiting for each character.
- **Open older work.** Reopen every 0.4.0 document, scene link, library and
  archive, and find it drawn as before, with the same values in the panel.
- **Use every input.** Do all of the above by keyboard, with a screen reader,
  at 200 % zoom, and in a narrow window.

Excluded from this milestone:
- a frame budget of 16 ms for every gesture (PERF-005);
- a load time of 100 ms on documents of 1,000 rows;
- rendering through a canvas, workers, and WebAssembly;
- the 0.6.0 issues listed above.

## Completion criteria

**How figures are taken.**
- On the reference environment of the acceptance record, on the production
  build.
- With `npm run bench` and the browser protocol of the performance baseline,
  as extended by [#382](https://github.com/eharquin/gamut/issues/382).
- The "before" figures are those of `v0.4.0` (`c8bb794`) on that
  environment.

- **PAC-001 — Evaluation engine:**
  - PGA(2) and VGA(2) products and sums are computed directly on their
    coefficients, with at most one copy per result.
  - A division by a scalar scales instead of inverting the divisor, and keeps
    today's diagnostics for a zero or non-finite divisor.
  - ganja.js remains the test oracle under TEST-003: every product agrees
    with it on random values and on the convention fixtures.

  ([#383](https://github.com/eharquin/gamut/issues/383),
  [#384](https://github.com/eharquin/gamut/issues/384))
- **PAC-002 — Equivalence:**
  - Under PERF-003, a versioned reference snapshot records the results of
    every shipped example and every bench graph, at rest and at the last
    frame of its gesture.
  - The results recorded per row are its status, its diagnostics, its value's
    coefficients within a documented tolerance, its interpretation, its list
    identities, and its positions with their lineage.
  - Every pull request of the milestone passes against the snapshot, or
    explains each difference in review.

  ([#396](https://github.com/eharquin/gamut/issues/396))
- **PAC-003 — View changes and anchors:**
  - Under PERF-001, a pan or a zoom evaluates no row.
  - Under PERF-002, an anchor candidate that cannot hold a position is
    rejected without any evaluation, and the same anchors are offered and
    accepted as in 0.4.0.

  ([#388](https://github.com/eharquin/gamut/issues/388),
  [#389](https://github.com/eharquin/gamut/issues/389))
- **PAC-004 — Persistence off the frame:**
  - Canonical bytes are unchanged under DOC-002.
  - The saved revision is serialized once per revision, and the
    unsaved-changes check does not compare full sources on every frame.
  - Under PERF-004, a gesture or a playback writes the document when it ends,
    when the page is hidden, and at most once per autosave interval, so that
    a reload during a drag loses at most that interval.
  - The history, the guard of #275 and the drag fix of #368 behave as in
    0.4.0.

  ([#385](https://github.com/eharquin/gamut/issues/385),
  [#386](https://github.com/eharquin/gamut/issues/386),
  [#387](https://github.com/eharquin/gamut/issues/387))
- **PAC-005 — Panel and scene:**
  - The panel classifies each value once and formats only the values it
    shows.
  - A rendered element carries its owning item instead of encoding it in its
    identity.
  - Displayed values, scene, labels, drag targets and drawing are unchanged.

  ([#390](https://github.com/eharquin/gamut/issues/390),
  [#391](https://github.com/eharquin/gamut/issues/391))
- **PAC-006 — Drag responsiveness:** Dragging the ray origin `O` of
  `pga-sdf-marching` for 30 seconds meets all of the following, measured by
  `bench/browser/measure.mjs --input stream`. The stream sends moves at 60 Hz
  without waiting for each to be handled, as a mouse does. Input to frame
  runs from each pointer move to the frame painted after the canvas changed.

  | Measure | Threshold | 0.4.0 |
  | --- | --- | --- |
  | Scene updates | at least **20 per second** | about 11 per second |
  | Input-to-frame time, median | at most **50 ms** | 88 to 94 ms |
  | Input-to-frame time, 95th percentile | at most **75 ms** | 113 to 123 ms |
  | Longest frame | at most **100 ms** | spikes of 110 to 127 ms |

  *Method set by review on 2026-11-30.* The thresholds are unchanged; the
  review fixed how they are measured:
  - **The input.** It is a 60 Hz stream, as a mouse sends.
  - **The tool.** It is the versioned protocol of the baseline.
  - **Discarded measures.** A paced input that waits for each move to be
    acknowledged queues moves in the tool, so it is not representative.
    Neither are the first figures, taken with an unversioned script that
    serialized its moves.
- **PAC-007 — Navigation:** Panning and zooming `pga-sdf-marching` paint a
  frame within **16 ms** at the median. In 0.4.0, each navigation frame
  re-evaluated the document, about 80 ms.
- **PAC-008 — Large documents:**
  - A keystroke in `vga-many-items` (990 rows) is painted within **100 ms**
    at the median (0.4.0: 275 ms).
  - The other bench graphs are no slower than in 0.4.0, on their gesture and
    on opening.
  - Their figures before and after are recorded under PERF-006.
- **PAC-009 — Memory:**
  - During the drag of PAC-006, the allocation rate is at most **half** that
    of 0.4.0 (about 88 MB per update).
  - The heap retained after a forced collection stays within 10 MB of its
    value before the drag.
- **PAC-010 — Maintainability:** The panel resizing and row reordering hooks
  are extracted from `App.tsx` with unchanged behaviour
  ([#359](https://github.com/eharquin/gamut/issues/359)).
- **PAC-011 — Corrective fixes:** Every defect closed in the 0.5.0 milestone
  has a regression test, under TEST-005, that fails on the revision before
  its fix. The issue or its pull request names that test.
- **PAC-012 — Compatibility:**
  - The document format stays at version 14 and the language at version 2.
  - The shipped examples and bench graphs keep their canonical bytes.
  - The 0.1.0 to 0.4.0 documents, a 0.4.0 scene link, and a 0.4.0 library and
    archive open and draw as before.
- **PAC-013 — Accessibility and release:**
  - The manual checklist of the acceptance record passes on the supported
    browsers, on the release build.
  - `npm run verify` passes on the release commit.
  - The performance baseline records the figures before and after.
  - The package version, changelog, citation metadata, and release notes are
    updated together.

Completion claims markedly more fluid interaction on the bench graphs and
graphs of their size, on the reference environment. It does not claim a
frame budget on every machine, nor for every document.

## Decisions

**A corrective release.** 0.5.0 keeps the format and the language unchanged,
and it moves the features and the riskiest performance work to 0.6.0:
- #381 needs format 15 and language version 3, and it collides with the
  panel, list and rendering work.
- #365 has no decided design.
- #392, #393 and #394 change evaluation and rendering in depth. They rely on
  the reference snapshot of PAC-002 and on the element ownership of #391,
  which this milestone delivers first.

**Performance requirements.** The baseline kept its 16 ms, 50 ms and 100 ms
targets as thresholds, not requirements. This milestone states what is
claimed, in three places:
- **Lasting guarantees under the new `PERF` prefix**, owned by the design
  requirements and applied here. They are the structural guarantees that hold
  on every machine: no evaluation on a view change, no full evaluation for an
  impossible anchor, equivalence with the replaced path, persistence off the
  frame, and figures before and after.
- **The response targets of the baseline stay Planned (PERF-005).** The
  estimates of the issues put a drag of `pga-sdf-marching` at about 35 to
  40 ms of work once this milestone lands, and at about 12 to 18 ms once the
  0.6.0 work lands too.
- **Numeric milestone criteria (PAC-006 to PAC-009)** on named graphs and one
  reference environment, with a margin over the estimates. A criterion that
  the figures miss is revised by review before acceptance, never claimed.
