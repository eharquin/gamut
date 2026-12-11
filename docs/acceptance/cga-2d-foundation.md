# CGA 2D Foundation Acceptance Record

- **Issue:** [#494](https://github.com/eharquin/gamut/issues/494)
- **Release:** 0.7.0, a release candidate ([release notes](../releases/0.7.0.md))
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
| C2D-001 — Registered boundary | The CGA definition, interpretation, and visualizer are registered in `builtinAlgebras.ts` and resolved from the document (#577, #567); the application reads only declared capabilities (`constants`, `naturalScale`, `displayFrames`, `outerProduct`, `appearanceKind`); no component names an algebra identifier, outside the defaults of a new document (VGA) | Deployed check | Pending |
| C2D-002 — Convention conformance | Fixtures computed with Kingdon 3.3.1 and cross-checked with ganja.js and a power series (#560); the engine replays the 77 operation, 50 interpretation, and 13 display fixtures, with the dimension cases (#563) | — | Met |
| C2D-003 — Language and diagnostics | Blades, `n0`, `ninf`, `ps`, constructors, coordinate pairs, reservation and compound-name diagnostics; 137 of the 140 fixture sources evaluated through the language (#565) | — | Met |
| C2D-004 — Display frames | Null and diagonal frames: the convention's texts exactly, every display fixture read back as its value, residue left out before the conversion, VGA(2) and PGA(2) display unchanged (#572) | Deployed check of the Basis setting | Pending |
| C2D-005 — Interpretation | The 50 interpretation fixtures read through the language: kinds, forms, read-outs, sign-preserving natural normalization, far-from-origin boundaries (#567) | — | Met |
| C2D-006 — Visualization and manipulation | Point markers, point pairs, circles, clipped lines, dashed imaginary objects, textual reporting (#567); drag of points, of circles by centre and radius, and of lines, one undo step per gesture, mouse and keyboard (#569) | Deployed workflow on both platforms, light and dark themes | Pending |
| C2D-007 — Switching algebra | Tests in both directions: points of the VGA(2) and PGA(2) examples kept, missing symbols named, a declared `n0` refused with its uses, the roles of `^` and `&` stated (#573), in a dialog of the application (#587) | Deployed check | Pending |
| C2D-008 — Examples | Seven CGA(2) examples written with `n0` and `ninf`, every named row checked against Kingdon 3.3.1 (#503, [values below](#example-values)) | Deployed check: the seven examples in the library, in the CGA(2) folder | Pending |
| C2D-009 — Packed columns | #446: the drag of `O` on `pga-sdf-marching` allocates 9.5–9.8 MB per update (15.8–16.0 before, target 10); values, identities, positions and diagnostics unchanged (reference snapshot); figures before and after in [performance baseline §9.1](../architecture/performance-baseline.md#91-after-the-allocation-work-of-446) | Deployed check | Pending |
| C2D-010 — Document compatibility | A CGA(2) graph with every kind of row round-trips byte for byte through the canonical format, a scene link, and the Text style, in format version 17 and language version 3 (`cgaDocumentCompatibility.test.ts`); format version 17 only drops the theme, a preference of the reader (#595), and needs nothing for CGA(2); since `v0.6.8` the examples, bench graphs and logo graphs changed only by that rewrite, no reference snapshot changed, and only CGA(2) graphs were added, so earlier documents reload and evaluate unchanged; a PGA(2) graph that declares `n0` and `ninf` is unchanged | — | Met |
| C2D-011 — Manual acceptance | — | The check below on both platforms, accessibility checklist included (#494) | Pending |
| C2D-012 — Design feedback | [Design feedback](#design-feedback) below, proposed from the implementation evidence | Maintainer confirmation | Draft for review |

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

## Design feedback

**Draft for review.** Proposed from the implementation evidence; to be
confirmed by the maintainer at acceptance.

### Confirmed

- **Registered boundary.** A third algebra was added through a definition, an
  interpretation, and a visualizer resolved by the registry. The application
  reads declared capabilities only, and no component names an algebra
  identifier (C2D-001).
- **Basis-driven engine contract.** Sixteen coefficients, a signature with a
  negative square, and the product table built from ganja.js fit the contract
  of VGA(2) and PGA(2) unchanged. The inverse by elimination moved to
  `engineSupport.ts` and serves both PGA(2) and CGA(2) (#563).
- **Capability-gated language.** Constructors and functions are those the
  definition registers: `circle` in PGA(2) and `ipoint` in CGA(2) give the
  common unsupported-function diagnostic, which names them (#573).
- **Common evaluation.** Lists, `map`, `iterate`, declared functions,
  incremental evaluation, and labels serve CGA(2) without change. The 41 named
  rows of its examples match Kingdon (#574).
- **Model-independent primitives.** Circles and point pairs are two new
  primitive kinds, drawn, labelled, described, and thumbnailed like the
  others, with no branch on an algebra (#567).
- **Document identifiers.** The algebra, interpretation, and visualizer
  identifiers were enough to store CGA(2) documents: the language stays at
  version 3, and the format needed no change for CGA(2). Format version 17
  comes from another change, the theme as a preference of the reader (#595,
  C2D-010).

### Revised

- **Registered symbols in the language** (ALG-032, ALG-036, language §5 and
  §6).
  - The engine contract gains `constants`, and the tokenizer reads the names
    the active algebra registers. The parser is therefore no longer blind to
    the algebra: it receives that set of names, and the parse cache is keyed
    by it (#565).
  - A row that uses a name the graph declares but the algebra registers is
    refused, as well as the declaration itself, so that `n0` never becomes the
    origin silently (#573).
- **Natural normalization that is not a norm** (CGA-INT-006). The contract
  gains `naturalScale`. The normalization modes are derived from the engine:
  off and auto in VGA(2), off, auto, and norm in CGA(2), with inorm in PGA(2)
  (#567).
- **Definition metadata.**
  - Definitions declare their display frames (`displayFrames`, ALG-038, #572)
    and the role of `^` between their objects (`outerProduct`, CGA-018, #573).
  - The formatter writes values in a frame, and the frame is a preference of
    the browser, not part of the document.
- **Appearance families.** Interpretations may name the kind whose settings
  apply (`appearanceKind`), apart from the kind they show: a CGA circle takes
  the settings of a line, and a pair those of a point. The folder sections of
  the document format are fixed, so no format change was needed (#567).
- **Literal edits.** `LiteralEdit` gains `kept`, arguments left as written, and
  `radiusArgument`, for the centre and radius handles of `circle(x, y, r)`
  (CGA-VIZ-003, #569).
- **Imaginary point pairs** (CGA-VIZ-002). An imaginary pair is drawn as two
  dashed rings at the real radius from its centre, along the line that
  carries it. The classifier gains that line's direction (`axis`).
- **Point pairs are not dragged.** The issue left it to decide: a pair has no
  literal of its own (#569).
- **The algebra-switch question** is a dialog of the application instead of
  the browser's (#587).

### Removed or deferred

- **The Cayley table in the chosen frame** (#557 scope). The Algebra info
  dialog has had no opener since the icons of #562, so the table is not
  written in a frame.
- **The completion list of the editor**, moved from #499 to #566, which has no
  milestone.
- **Packed columns** (#446). The allocation target was met by removing fixed
  costs per element, so lists keep their representation (performance baseline
  §9.1).
- **Read back at full precision, for large numbers** (ALG-038). A coefficient
  of 1E9 or more is written `5.0000E13`, without the sign the language
  requires in an exponent, so such a text does not read back as source. Full
  precision also rounds to 15 places, not to the shortest form. Both are
  shared by every algebra, and changing them would change VGA(2) and PGA(2)
  display.
- **Still planned.** The left contraction `<<` (two fixtures are written with
  it); the scalar blade `e` as a value, a property name only in every algebra;
  CGA-010; the upside-down CGA (#561).

### Found by the third algebra, outside its requirements

- **A memory leak** of every gesture that maps a function of the moving value,
  found while taking the 0.7.0 baseline (#579, fixed by #580).
- **Separators at a fractional browser zoom** (#583, fixed by #585), and the
  first point taking the place of the initial empty row (#584, #586), found
  while checking CGA(2) by hand.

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
