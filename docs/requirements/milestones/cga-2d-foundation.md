# CGA 2D Foundation Milestone

**Status:** Draft for review
**Kind:** Product milestone
**Release:** 0.7.0 ([release notes](../../releases/0.7.0.md))
**Depends on:** release 0.6.8
**Acceptance:** [CGA 2D Foundation Acceptance Record](../../acceptance/cga-2d-foundation.md)
**Applies:** CGA-001 through CGA-009 and CGA-011 through CGA-018 (CGA-010
stays **Planned**); CGA-INT-001 through CGA-INT-006; CGA-VIZ-001 through
CGA-VIZ-003; ALG-034, ALG-036 and ALG-038; ALG-001 through ALG-033 and the
Core ALG-037 as exercised by a third definition; A11Y-001 through A11Y-014
**Date:** 2026-12-09

## Objective

Deliver the conformal algebra CGA(2) as the third algebra of GAMUT, and with
it the means to read its values:

- **CGA(2).** Points, point pairs, circles and lines are written, drawn and
  dragged; rotations, translations, dilations and inversions act on them.
  The same language, document, evaluation, interpretation boundary, and
  viewport serve the three algebras.
- **Display frames.** A CGA(2) value is written in the null frame
  `n0, e1, e2, ninf` by default, or in the diagonal frame. The language keeps
  the canonical orthogonal basis; VGA(2) and PGA(2) keep their canonical
  frame.
- **Packed columns.** Long lists of numbers and points are stored as packed
  columns ([#446](https://github.com/eharquin/gamut/issues/446)).
- **Acceptance by hand.** 0.7.0 is the first release accepted after a manual
  check on Windows, with WebKit (Epiphany on Linux, no Mac being available)
  and with Firefox
  ([project workflow §7](../../project-workflow.md#7-accept-a-release-and-deprecate-the-earlier-ones)).
  The check also covers the changes of 0.6.7 and 0.6.8, which were accepted
  as published.

## Required workflow

A user, without developer tools, shall be able to:

- start a new CGA(2) document, or switch a document to CGA(2), and see the
  algebra identified in the expression panel and the algebra information
  dialog;
- write points with `point(x, y)` and `(x, y)`, use `n0` and `ninf`, and build
  point pairs, circles and lines with `^` and with the constructors;
- read each value's classification, centre, radius or equation, and see
  imaginary circles and point pairs reported as such;
- build rotors, translators and dilators with `exp`, invert in a circle, and
  apply them with `>>>`;
- read values in the null frame, switch to the diagonal frame in Settings, and
  copy a displayed value into a row to get the same value;
- drag a literal point and a literal circle by its centre and radius, and undo
  each gesture as one history entry;
- open the CGA(2) examples of the library;
- switch a VGA(2) or PGA(2) graph to CGA(2) and back, with a diagnostic for
  each symbol the target algebra lacks and a confirmation that says that `^`
  and `&` swap roles between PGA(2) and CGA(2);
- save, reload, export, import and share the document, and reopen VGA(2) and
  PGA(2) documents unchanged.

Round points, CGA(3), the logarithm and square root of versors, dragging
lines and point pairs, display frames for VGA(2) and PGA(2), user-defined
display frames, a choice of the orientation of the pseudoscalar, and the
upside-down CGA(2) with points of grade 3
([#561](https://github.com/eharquin/gamut/issues/561)) are excluded.

## Completion criteria

- **C2D-001 — Registered boundary:** The CGA engine, interpretation, and
  visualizer are resolved from the document through the common registry; no
  production component imports a CGA module directly or branches on an
  algebra identifier. VGA(2) and PGA(2) fixtures are unchanged.
- **C2D-002 — Convention conformance:** The CGA(2) engine passes every
  reference fixture of the convention specification, computed with Kingdon
  3.3.1 (CGA-006), plus the parameterization cases, without the fixtures
  referencing backend output.
- **C2D-003 — Language and diagnostics:** Blade names including permuted
  forms, `n0`, `ninf`, `ps`, the constructors, coordinate pairs, and every
  operator of the required workflow evaluate under CGA(2) with
  source-localized diagnostics, including the reservation of `n0` and `ninf`
  and the compound-name diagnostic (CGA-016).
- **C2D-004 — Display frames:** For the null and diagonal frames of CGA(2)
  and every tested value, the displayed text at full precision, read as
  source, gives the same value within the fixture tolerance. VGA(2) and
  PGA(2) display are unchanged character for character; canonical inspection
  and the reference snapshot are unchanged; approximated terms are omitted
  on frame coordinates (ALG-038).
- **C2D-005 — Interpretation:** Fixtures cover every entity identifier of
  CGA-INT-002, the line and circle test, real and imaginary circles and pairs,
  tolerance boundaries far from the origin, and sign-preserving normalization.
- **C2D-006 — Visualization and manipulation:** Fixtures and the deployed
  workflow cover point markers, point pairs, circles, clipped lines, imaginary
  objects, textual reporting of undrawn entities, and the drag of points and
  circles as one recoverable history entry, in the light and dark themes.
- **C2D-007 — Switching algebra:** Tests in both directions cover coordinate
  pairs, `point(x, y)`, `line(a, b, c)`, `e0`, `e3`, `e4`, `n0` and `ninf`,
  the PGA(2) functions without a counterpart, `ps` and `e12`, a declaration
  named `n0`, and the confirmation that `^` and `&` swap roles (CGA-018).
- **C2D-008 — Examples:** CGA(2) examples are in the library, written with
  `n0` and `ninf`, and their values are checked with the independent
  implementation and recorded.
- **C2D-009 — Packed columns:** The acceptance of
  [#446](https://github.com/eharquin/gamut/issues/446) is met: same values,
  identities, positions and diagnostics, the figures before and after, and the
  allocation target of a drag on `pga-sdf-marching`.
- **C2D-010 — Document compatibility:** Canonical export and import round-trip
  a CGA(2) document without schema changes beyond the identifiers already
  defined; earlier documents reload unchanged.
- **C2D-011 — Manual acceptance:** The main workflow, the changes of 0.6.7,
  0.6.8 and 0.7.0, the required workflow above, and the manual accessibility
  checklist of the 2D workflow, with mouse, trackpad and keyboard, are
  checked on the
  deployed build on Windows, with WebKit (Epiphany on Linux, no Mac being
  available) and with Firefox
  ([#494](https://github.com/eharquin/gamut/issues/494)), and the platforms and
  browser versions are recorded.
- **C2D-012 — Design feedback:** The acceptance record identifies which
  algebra-definition, interpretation, and visualization requirements were
  confirmed, revised, or removed by the third algebra.

Completion claims a usable CGA(2) foundation and display frames, not a
complete conformal geometry system.
