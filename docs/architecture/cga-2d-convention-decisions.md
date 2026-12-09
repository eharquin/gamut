# CGA(2) Convention Decisions

**Status:** Draft for review
**Issue:** #497
**Date:** 2026-12-09
**Decision owner:** Algebra-definition and interpretation architecture

## 1. Purpose

This record fixes the scientific conventions of the conformal algebra CGA(2)
before its implementation. It is non-normative: the decisions become the
normative [CGA convention specification](../specifications/cga-conventions.md)
and refine the [CGA requirements](../requirements/algebras/cga.md). Every
sign-sensitive formula is fixed by a reference fixture computed with Kingdon,
independently of GAMUT and of ganja.js (D11).

The VGA and PGA conventions are the models. Where a choice could differ from
them, it is aligned with them unless a reason is recorded.

## 2. Identity and configuration (D1)

- Definition `org.multivector.cga`, `definitionVersion: 1`, parameterized as a
  CGA(n) family with parameters `{ "dimension": 2 }`; only dimension 2 is
  supported by this version, other values are invalid.
- `conventionVersion: 1` for the choices in this record.
- Interpretation `org.multivector.cga-2d`, version 1, declaring
  `model: "direct-with-dual-vectors"` (D3). Visualizer
  `org.multivector.cga-2d`, version 1.

## 3. Generators, constants, and canonical basis (D2)

Generators `e1, e2, e3, e4`, with `e1² = e2² = e3² = 1` and `e4² = -1`, mutually
orthogonal; canonical blades ordered by grade, then by increasing indices, as
VGA and PGA. `ps = e1234`, with `ps² = -1`.

The null vectors are **named constants**, not generators or blade names:

```text
n0   = 0.5 * (e4 - e3)        ninf = e3 + e4
n0² = ninf² = 0               n0 | ninf = -1
```

- **Why a diagonal basis in the language.** A blade name juxtaposes indices,
  which is unambiguous only in an orthogonal basis, where the outer and
  geometric products of distinct generators coincide. The literature writes
  products of null vectors with an explicit operator (`o ∧ e1` in Dorst
  *et al.*), and the libraries keep an orthonormal basis and expose the null
  vectors as values (`eo`, `einf` in `clifford`; `no`, `ni` defined by the
  user in ganja.js examples). Hence ALG-037: `e` followed by indices names only
  canonical orthogonal blades, and `n0 ^ e1` is written with its operator.
- **Why `n0` and `ninf`.** A prefix other than `e` marks a vector that is not
  a generator of the orthogonal basis. `n0` and `ninf` do not collide with
  PGA's `e0`: a PGA(2) origin `e0` gets a diagnostic in CGA(2) instead of
  silently becoming another vector. The symbols the algebras share, such as
  `ps` and `e12`, keep their names with other values; CGA-018 lists them and
  the switch confirmation says so (#502).
- **Why this scaling.** `n0 | ninf = -1` makes the embedding of D5 null and
  normalized. It is the scaling of Dorst *et al.*, Hildenbrand, and `clifford`,
  so values compare with the literature and the fixtures without a change of
  sign or scale. A scaling with `n0 | ninf = -0.5`, also considered, keeps
  the embedding null only if it becomes `n0 + x + x² ninf`, unlike every
  reference.

## 4. Reading of values (D3)

Values of grades 2 and 3 are read in their **direct** form: an object is the
outer product of its points (`P ^ Q`, `P ^ Q ^ R`, `P ^ Q ^ ninf`). A grade-1
value is a point when null; otherwise it is read in its **dual** form, as the
circle or the line whose points satisfy `X | s = 0`, and drawn as such.

- The direct form is the construction taught with CGA and the one of
  MultiVector Studio.
- Drawing a non-null vector as its dual circle lets a user write the common
  form `c - 0.5 * r**2 * ninf` and see the circle. It is never ambiguous: a
  grade-1 value cannot be a direct circle or line.
- Grade 2 is read in direct form only. The outer product `s1 ^ s2` of two dual
  circles is the dual of their intersection, and its direct reading describes
  another pair; the user takes `!` of it, or intersects the direct objects with
  the regressive product (D4). The specification states this caveat in its
  section 10.

Each description states the form it read, so the reading is visible.

**Points of grade 1, the reverse of PGA.** GAMUT's PGA(2) is plane-based: a
point is of grade 2, `^` intersects and `&` joins. Here a point is of grade 1,
`^` joins and `&` intersects:

| | PGA(2) | CGA(2) |
| --- | --- | --- |
| A point | grade 2 | grade 1 |
| `^` | intersection (meet) | join |
| `&` | join | intersection (meet) |

Each algebra follows its literature. In PGA the plane-based reading dominates
(Gunn, De Keninck) and is fixed by PGA convention version 1. In CGA the point
as a null vector, `n0 + x + 0.5 x² ninf`, is the embedding of Dorst *et al.*,
Hildenbrand, `clifford`, and MultiVector Studio; making the point of grade 3
would make `point(x, y)` return the dual of the embedding every course
writes. The swap is made visible instead: in the expression reference (#499)
and in the confirmation of an algebra switch (#502, CGA-018).

The "upside-down" reading of CGA, with circles and lines as vectors, `^` as
intersection, and points of grade 3, is planned with its own constructors
(#561), which decides whether it is another interpretation or another
version of CGA. It does not change this convention.

## 5. Duality and regressive product (D4)

`!A = A * ps` and `A & B = !((!A) ^ (!B))`, as VGA. The double dual negates,
`!!A = -A`, as in VGA(2). The regressive product of direct objects is their
intersection: two circles, or a circle and a line, meet in a point pair, real
or imaginary, or in a tangent; two concentric circles in a pair at infinity;
two lines in a flat point, or in a direction when they are parallel.

## 6. Constructors (D5)

```text
point(x, y)     = n0 + x * e1 + y * e2 + 0.5 * (x**2 + y**2) * ninf
circle(x, y, r) = -((point(x, y) - 0.5 * r**2 * ninf) * ps)
line(a, b, c)   = -((a * e1 + b * e2 - c * ninf) * ps)   the line a x + b y + c = 0
(x, y)          = point(x, y)
```

- `point` is null and normalized: `-(ninf | point(x, y)) = 1`.
- `circle(x, y, r)` takes numbers, like `point(x, y)` and `line(a, b, c)`, so
  that a drag rewrites three literals. It is counter-clockwise, a positive
  multiple of the circle through three of its points in counter-clockwise
  order. A circle about a computed centre `C` is the dual form
  `C - 0.5 * r**2 * ninf`, which D3 draws as a circle; its direct form is
  `-!(C - 0.5 * r**2 * ninf)`, since `circle` is defined with that sign.
- **Squares are written `**2`.** `^` is the outer product, so `r^2` is
  `2 * r`; the documents write `r**2`.
- `line(a, b, c)` keeps the name and the equation of PGA's constructor, so a
  graph switched between PGA(2) and CGA(2) keeps its lines. It equals `P ^ Q ^ ninf` for a point `P` of the line
  and `Q = P + (b, -a)`.
- No constructor for point pairs, circles through three points, or lines
  through two points: they are `P ^ Q`, `P ^ Q ^ R`, and `P ^ Q ^ ninf`, the
  forms D3 reads. CGA-014 is amended accordingly.
- No round point `point(x, y, r)`: round points are left for later.

## 7. Versors and exponential (D6)

- **`exp` only, as PGA.** Rotations, translations, and dilations are written
  with `exp`; inversions and reflections with a circle or a line and `>>>`.
  There are no `rotor`, `translator`, or `dilator` constructors; CGA-014 is
  amended. The recipes are in the expression reference (#499).
- **Closed form for every bivector.** The square of a bivector of `Cl(3, 1)` is
  `a + b * ps`; with `ps` as imaginary unit, `exp(B) = cosh(q) +
  (sinh(q)/q) B`, `q = sqrt(a + b ps)`. It covers the loxodromic combination of
  a rotation and a dilation, whose square is not scalar, and reduces to the
  VGA forms when `b = 0`. It is checked against the power series.
- **Signs**, aligned with VGA and PGA: `exp(-(theta/2) e12)` rotates by
  `theta`; `exp(-0.5 * t ^ ninf)` translates by `t`; `exp(0.5 * log(s) * n0 ^
  ninf)` dilates by `s`.
- **No logarithm or square root** of versors in version 1. They give a
  capability diagnostic and are left to a later issue.

## 8. Norms, weight, and normalization (D7)

`norm` is the VGA Clifford norm; it is zero on points, so it does not
normalize them. The scale of an object is its **weight** `w = -(ninf | s)`,
read by the interpretation; a flat point's weight is that of `<n0 * F>1`.
`natural` normalization divides by `abs(w)` for points, circles, flat points,
and pairs at infinity, and by `sqrt(a**2 + b**2)` for lines, preserving signs.
A point pair is not normalized: `P ^ Q` grows with the distance between its
points, so none of its scales is canonical, and choosing one would hide that
distance. The weight's sign carries the orientation of a circle
(counter-clockwise positive) and the negation by odd versors. No `inorm`.

## 9. Classification and tolerances (D8)

The entities, read-outs, and tolerances are in section 10 of the
specification. Two choices are recorded here:

- **Line or circle** is decided by the weight of `!C`, as MultiVector Studio
  did with its `e0` coefficient, not by grade alone (CGA-INT-003).
- **Every grade-2 blade has an entity.** Rows are tried in order and a
  non-blade (`B ^ B != 0`) goes to the versor rule. The blades
  `a e12 + t ^ ninf` are the pairs at infinity in which concentric circles
  meet; reading them as entities keeps the reading independent of scale
  (`e12` and `1.5e12` read alike). The half-turn `-e12` therefore reads as the
  pair at infinity about the origin, as PGA(2) reads its half-turn `e12` as
  the origin.
- **Tolerances.** The floors and the versor term are PGA's. The relative
  terms for grades, weights, and blades are `1E-12`, not PGA's `1E-9`: CGA
  coefficients grow with the squared distance from the origin, and with
  `1E-9` a normalized point 45 000 units away would read as a line; with
  `1E-12` the limit is about 1.4 million units, while the rounding error of
  `c4 - c3` stays near `2.2E-16` times the largest coefficient. The radius
  test is `1E-10 + 1E-13 * k**2`, `k` the largest coefficient relative to the
  weight, because the cancellation in `s * s` grows with `k**2`; a consequence,
  stated in the specification, is that a circle smaller than about `0.16` at
  1000 units reads as a point. MultiVector Studio's constants (`1E-5` relative
  grades, `1E-6 * (1 + x² + y²)` for the null test) absorbed Float32 noise and
  are not adopted.

## 10. Imaginary objects and display (D9, D10)

- **Imaginary circles and point pairs are drawn dashed** at the real radius
  `sqrt(abs(r^2))` about their centre, and their rows say "imaginary".
- **Display frames** (#557): the null frame `n0, e1, e2, ninf` is the default
  and writes each blade as the outer product of its symbols (`n0^e1`,
  `n0^e12^ninf`), so the text is valid source. The diagonal frame is canonical
  inspection.

## 11. Reference fixtures (D11)

The fixtures are computed by `scripts/cga2-reference-fixtures.py` with Kingdon
3.3.1, evaluating the formulas of the specification. `clifford` was
considered; it did not build on the Python 3.15 of the review machine (its
`h5py` dependency), and Kingdon is enough for CGA-006. The script also
writes out the classification of section 10 and asserts the kind each
interpretation fixture is meant to show. The fixture test recomputes every
value with ganja.js products, compares the exponentials with the power
series, classifies and reads every interpretation fixture with a second,
separately written implementation of section 10, and reads every display
text back as a value. Kingdon and ganja.js agree on every value; the two
classifiers agree on every kind and read-out.

A discrepancy between a library and the specification is resolved by a
recorded decision, never by adopting the library's sign.

## 12. Relation to MultiVector Studio

Studio's `cga310` adapter uses the same basis, signature, embedding, null
vectors (named `e0` and `einf`), direct reading, the dual's `e0` coefficient to
tell lines from circles, and the same point-pair extraction. GAMUT renames the
null vectors (D2), computes in Float64 with its own tolerances (D8), does not
adopt round points or compound blade names such as `e0inf` or `e12inf` (D2,
D5), and adopts VGA's duality `A * ps`, where Studio called ganja's `Dual`.
Studio's ten example graphs are ported in #503 with these renamings.

## 13. Review checklist

- [ ] D1 identity and `model: "direct-with-dual-vectors"`
- [ ] D2 basis `e1` to `e4`, constants `n0` and `ninf`, scaling
- [ ] D3 direct reading, vectors as dual circles and lines
- [ ] D4 duality and regressive product
- [ ] D5 constructors `point`, `circle`, `line`, and the outer products
- [ ] D6 `exp` only, closed form for every bivector, no logarithm
- [ ] D7 norm, weight, normalization
- [ ] D8 classification and tolerances
- [ ] D9 imaginary objects dashed
- [ ] D10 display frames
- [ ] D11 fixtures with Kingdon, cross-checked with ganja.js
