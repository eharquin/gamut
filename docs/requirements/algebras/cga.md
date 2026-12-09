# CGA Requirements

**Status:** Draft for review
**Date:** 2026-12-09
**Initial supported dimension:** 2
**Planned dimensions:** 3
**Decision records:** [CGA(2) Convention Decisions](../../architecture/cga-2d-convention-decisions.md)
**Amended:** 2026-12-09, CGA-006, CGA-007, CGA-014, CGA-015, CGA-018,
CGA-INT-001, CGA-INT-002, CGA-INT-004, CGA-INT-006, and CGA-VIZ-001 to
CGA-VIZ-003 refined by convention version 1 (#497)
**License:** MIT

## 1. Definition

CGA shall be implemented as the parameterized conformal family CGA(n), whose
first activated member is CGA(2): the conformal model of the Euclidean plane,
in which points, point pairs, circles and lines are blades, and rotations,
translations, dilations and inversions are versors.

- **CGA-001:** The initial definition shall accept geometric dimension 2 and
  use signature `(3, 1, 0)`, so four generators for a two-dimensional geometry
  (ALG-026, ALG-027). Its architecture and serialized configuration shall
  remain dimension-parameterized; a dimension other than 2 is an invalid
  parameter of `definitionVersion: 1`, not an unsupported preview.
- **CGA-002:** It shall expose the generators `e1, e2, e3, e4`, with
  `e1² = e2² = e3² = 1` and `e4² = -1`, mutually orthogonal (ALG-037), in the
  canonical order defined by its convention version. `e1` and `e2` span the
  Euclidean plane. Source shall accept permuted blade names with the induced
  sign (`e43 = -e34`); repeated indices are errors, as in every algebra.
- **CGA-003:** It shall register the named constants `n0` and `ninf`
  (ALG-032), a partial frame of derived constants (ALG-034) resolved to their
  canonical owned values before any operation (ALG-036):

  ```text
  n0   = 0.5(e4 - e3)
  ninf = e3 + e4
  ```

  so that `n0² = ninf² = 0` and `n0 · ninf = -1`. This is the standard
  scaling of the literature (Dorst *et al.*, Hildenbrand) and of the
  independent implementations (`clifford`'s `eo` and `einf`, Kingdon).
  `n0` is the origin and `ninf` the point at infinity. They are reserved
  against document declarations and are not blade names: they are combined
  with operators (ALG-037), and `n0 ^ ninf` differs from
  `n0 * ninf = -1 + n0 ^ ninf`.
- **CGA-004:** The point constructor shall be the conformal embedding

  ```text
  point(x, y) = n0 + x e1 + y e2 + 0.5(x² + y²) ninf
  ```

  which is null for every `(x, y)` and normalized: `-ninf · point(x, y) = 1`.
- **CGA-005:** Evaluation support shall be independent of the availability of a
  geometry interpretation or visualizer.
- **CGA-006:** The conformance suite shall replay the reference fixtures of the
  convention specification and shall include parameterization cases that
  detect assumptions tied to dimension 2. The fixtures shall be computed by an
  implementation independent of GAMUT and of its engine backend (ALG-021):
  Kingdon 3.3.1, not ganja.js. Their source and version are recorded.
- **CGA-007:** The definition shall provide addition, subtraction, scalar
  multiplication, geometric, outer, inner, left-contraction, and regressive
  products; reverse, grade involution, and the dual of the convention; grade
  projection and coefficient access; integer powers; inverse and division
  where mathematically defined; the sandwich action; the exponential of every
  bivector; and the norm of the convention, each as an identified capability
  (ALG-028). The logarithm and square root of versors are not part of
  convention version 1: `log` and `sqrt` of a non-scalar value shall produce a
  capability diagnostic (ALG-012).
- **CGA-008:** Basis order, the formulas of `n0` and `ninf`, the embedding,
  duality, inner product, norms, exponential, display frames, and numerical
  tolerances shall follow the version selected by `conventionVersion`. The
  initial behavior is defined by the CGA convention version 1 specification,
  `docs/specifications/cga-conventions.md` (#497), and shall be tested under
  ALG-013 and ALG-031.
- **CGA-009:** `ps` shall be registered as the pseudoscalar named constant and
  evaluate to `e1234`, whose square is `-1`.

The following requirement is **Planned** and does not block the first CGA
milestone:

- **CGA-010:** CGA(3), signature `(4, 1, 0)`, shall become a fully supported
  configuration with its own convention section, interpretation, and reference
  fixtures before any 3D conformal visualizer is claimed.

## 2. Registration and language exposure

- **CGA-011:** The CGA definition shall be resolved through the common algebra
  registry from `document.algebra` (ALG-004); no application component shall
  construct a CGA engine directly or branch on `algebraId`.
- **CGA-012:** Constructors, `n0`, and `ninf` shall be exposed to the language
  only through their capability identifiers (ALG-029): a document evaluated
  under another algebra shall receive the common capability or unknown-symbol
  diagnostic, and VGA and PGA documents shall be unaffected by CGA
  registration.
- **CGA-013:** A canonical document shall identify the CGA definition,
  parameters, definition and convention versions, and the interpretation and
  visualizer identifiers using the existing document format; no CGA-specific
  schema fork is permitted.
- **CGA-014:** Besides `point`, the definition shall provide
  `circle(x, y, r)`, the counter-clockwise circle of centre `(x, y)` and
  radius `abs(r)`, and `line(a, b, c)`, the line `a x + b y + c = 0`, with the
  name and equation of PGA's `line`. Point pairs, circles through three
  points, lines through two points, and flat points are written
  with the outer product of points (`P ^ Q`, `P ^ Q ^ R`, `P ^ Q ^ ninf`,
  `P ^ ninf`), and versors with `exp` and `>>>`; no other constructor is
  registered.
- **CGA-015:** The CGA definition shall declare `point` as the constructor a
  coordinate pair denotes ([language section 7](../../specifications/language.md#7-vectors-and-tuples)):
  `(x, y)` shall evaluate exactly as `point(x, y)`, with the component rules
  of language section 7. Any other number of components shall receive the
  tuple arity diagnostic in `definitionVersion: 1`.
- **CGA-016:** A compound identifier made of `n0`, `ninf`, and generator
  indices, such as `n0e1`, `e1ninf`, or `n0ninf`, is not a blade name
  (ALG-037). Its diagnostic shall say so and suggest the operator form, such
  as `n0 ^ e1`. Where it reads as a name of MultiVector Studio (`e0`, `einf`,
  `e0inf`), the diagnostic shall suggest `n0`, `ninf`, or `n0 ^ ninf`.
- **CGA-017:** The definition shall declare two display frames (ALG-038):
  - **null** (the default): `n0, e1, e2, ninf`, in that order, each blade
    written as the outer product of these symbols, the Euclidean part as its
    blade name (`n0^e12`, `n0^e1^ninf`);
  - **diagonal**: the canonical `e1, e2, e3, e4`.

  For example:

  | Value | Diagonal | Null |
  | --- | --- | --- |
  | `point(1, 2)` | `e1 + 2e2 + 2e3 + 3e4` | `n0 + e1 + 2e2 + 2.5ninf` |
  | `point(0, 0) ^ point(1, 0)` | `0.5e13 - 0.5e14 - 0.5e34` | `n0^e1 + 0.5n0^ninf` |
  | `point(0, 0) ^ point(1, 0) ^ point(0, 1)` | `-0.5e123 + 0.5e124 + 0.5e134 - 0.5e234` | `n0^e12 + 0.5n0^e1^ninf - 0.5n0^e2^ninf` |
  | `point(0, 0) ^ point(1, 0) ^ ninf` | `e134` | `n0^e1^ninf` |
  | `n0 * ninf` | `-1 - e34` | `-1 + n0^ninf` |

- **CGA-018:** Reading a document again in another algebra (#483) shall keep
  the meaning of coordinate pairs, of `point(x, y)`, and of `line(a, b, c)`,
  and shall give a diagnostic that names each symbol absent from the target
  algebra: `e0` of PGA(2) in CGA(2), whose origin is `n0`; `e3`, `e4`, `n0`,
  and `ninf` in VGA(2) or PGA(2); and the PGA(2) functions without a CGA(2)
  counterpart, `point(x, y, w)`, a three-component tuple, `ipoint`, and
  `inorm`. Symbols present in both algebras keep their name but not their
  value: `ps` is `e12` in VGA(2), `e012` in PGA(2), and `e1234` in CGA(2); the
  PGA(2) origin `e12` is a CGA(2) pair at infinity; and the PGA(2) meet
  `l1 ^ l2` of two lines is zero in CGA(2), where lines meet with `&`. The
  confirmation of the switch shall say so. A declaration
  named `n0` or `ninf`, read in CGA(2), shall receive a diagnostic that names
  the reserved constant. The confirmation of a switch between PGA(2) and
  CGA(2) shall say that `^` and `&` swap their geometric roles: in PGA(2) `^`
  intersects and `&` joins, in CGA(2) `^` joins and `&` intersects. An item
  whose position source refers to a value that is no longer a point in the
  target algebra shall keep the reference and report it as unavailable.

## 3. Conformal geometry interpretation

The requirements in this section have **Milestone** commitment and apply only
to milestones that explicitly include the standard CGA interpretation.

- **CGA-INT-001:** GAMUT shall provide one versioned standard CGA(2)
  interpretation, `org.multivector.cga-2d`, independently of the CGA algebra
  definition, declaring `model: "direct-with-dual-vectors"`: values of grades 2
  and 3 are read in their direct (outer product) form, and a non-null grade-1
  value in its dual form, as the circle or line it represents. Each
  description states the form it read.
- **CGA-INT-002:** The interpretation shall use stable semantic entity
  identifiers for scalars (including the all-zero value), Euclidean points,
  the point at infinity, point pairs, pairs at infinity, tangents, flat
  points, directions,
  circles, lines, the line at infinity, rotors, translators, dilators, motors,
  other even versors, odd versors (reflections and inversions), the
  pseudoscalar, and mixed multivectors, independently of user-facing names and
  appearance. Imaginary circles and imaginary point pairs are identified as
  such, with their real centre and the squared radius whose sign makes them
  imaginary.
- **CGA-INT-003:** A line and a circle, both of the same grade, shall be told
  apart by the geometric test of the convention (whether the blade contains
  `ninf`), not by grade alone.
- **CGA-INT-004:** Classification shall use a declared tolerance policy of the
  form `epsilon = absoluteFloor + relativeTerm * scale`. The scale of each
  test shall follow how its rounding error grows with the distance from the
  origin, which the `ninf` coefficient carries quadratically, so that a far
  point is not reported as an imaginary circle and a far circle not as a
  line, with the boundaries stated by the convention. The tolerance governs
  classification only: it shall not alter owned coefficients, dependent
  evaluation, or the exact zero used for algebra-level grade membership.
- **CGA-INT-005:** The interpretation shall describe a point by its Euclidean
  position and weight, a circle by its centre, radius and weight, a line by
  its equation, and a point pair by its two points or, when imaginary, by its
  centre and squared radius. It shall never make `==` mean projective
  equivalence.
- **CGA-INT-006:** Normalization shall divide by the absolute value of the
  weight of the classified kind, only when it is strictly positive, and shall
  preserve the sign of the weight, so the orientation of a circle and the
  negation produced by odd versors survive normalization and are visible in
  the description. A kind without a weight is not normalized.

## 4. Visualization

- **CGA-VIZ-001:** A 2D CGA visualizer shall render Euclidean points as point
  markers, point pairs as their two point markers, tangents and flat points as
  point markers, circles as circles, and lines as unbounded lines clipped to
  the viewport, whether read in direct or dual form, reusing the common 2D
  viewport, appearance, label, and display-settings requirements without
  CGA-specific viewport behavior.
- **CGA-VIZ-002:** Imaginary circles and point pairs shall be drawn dashed, at
  the real radius `sqrt(abs(r^2))` about their centre, and the row shall state
  that the object is imaginary. Directions, versors, the point at infinity, the
  line at infinity, the pseudoscalar, and mixed multivectors shall be reported
  textually and shall not be drawn.
- **CGA-VIZ-003:** Direct manipulation shall move a point whose source is a
  literal `point(x, y)` or a coordinate pair, and a circle whose source is a
  literal `circle(x, y, r)`, by its centre and by a radius handle, rewriting
  those literals with the deterministic precision rules of EDIT and
  INTERACT2D, one history entry per gesture; a coordinate pair keeps its
  spelling. The centre is draggable when `x` and `y` are literals, the radius
  handle when `r` is, and the radius is rewritten as a non-negative number.
  Lines and point pairs are not draggable in this milestone; their points
  are.

## 5. Conventions

The formulas, read-outs, and tolerances behind these requirements are fixed by
[CGA convention version 1](../../specifications/cga-conventions.md), and the
reasons for each choice by the
[decision record](../../architecture/cga-2d-convention-decisions.md).
