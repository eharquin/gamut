# CGA Convention Version 1

**Status:** Draft for review
**Date:** 2026-12-09
**Convention version:** 1
**Applies to:** CGA geometric dimension 2
**Refines:** CGA-002 through CGA-004, CGA-007 through CGA-009, CGA-014,
CGA-015, CGA-017, CGA-018, CGA-INT-001 through CGA-INT-006, CGA-VIZ-002,
ALG-013, ALG-031, and ALG-038
**Decision record:** [CGA(2) Convention Decisions](../architecture/cga-2d-convention-decisions.md)
**License:** MIT

## 1. Purpose and authority

This document defines the mathematical and numerical conventions selected by
`conventionVersion: 1` of the built-in CGA definition. It is normative for
every conforming CGA backend. Backend behavior, including ganja.js behavior, is
not itself normative. The reference fixtures in
`src/algebra/cga2ReferenceFixtures.ts` are computed from the formulas of this
document by Kingdon, an implementation independent of GAMUT and of its
backend (section 13).

The [VGA convention](vga-conventions.md) is the model for this document. Every
choice that could differ from VGA is aligned with VGA unless a reason is
stated.

## 2. Algebra, metric, and canonical basis

CGA(2) is the real Clifford algebra `Cl(3, 1)`, signature `(3, 1, 0)`, the
conformal model of the Euclidean plane. Its ordered generators `e1, e2, e3, e4`
are mutually orthogonal and satisfy

```text
e1 * e1 = e2 * e2 = e3 * e3 = 1
e4 * e4 = -1
ei * ej = -(ej * ei), when i != j
```

`e1` and `e2` span the Euclidean plane. The scalar blade is `e`. Canonical
blades are ordered by grade, then lexicographically by strictly increasing
generator index:

```text
e, e1, e2, e3, e4, e12, e13, e14, e23, e24, e34,
e123, e124, e134, e234, e1234
```

Source accepts any permutation of a blade's generator indices with the sign of
the permutation, so `e43` denotes `-e34`. Repeated indices are errors.

The pseudoscalar named constant `ps` evaluates to `e1234`. It is invertible:

```text
ps * ps = -1        ps**-1 = -ps
```

It commutes with even values and anticommutes with odd ones.

### 2.1 The null constants `n0` and `ninf`

The definition registers two named constants:

```text
n0   = 0.5 * (e4 - e3)      the origin
ninf = e3 + e4              the point at infinity
```

so that

```text
n0 * n0 = ninf * ninf = 0
n0 | ninf = -1
n0 * ninf = -1 + n0 ^ ninf
n0 ^ ninf = -e34
```

This is the standard scaling, `n0 | ninf = -1`, of Dorst *et al.* and
Hildenbrand; with `e3` as `e+` and `e4` as `e-`, the formulas are those of
`clifford`'s `eo` and `einf`. The constants are values, not blade names: they are combined with
operators (`n0 ^ e1`, never `n0e1`, ALG-037), they are reserved against
document declarations, and they are resolved to their canonical owned values
before any operation (ALG-036).

Coordinates on `n0` and `ninf` are read back from the canonical ones by

```text
a3 e3 + a4 e4 = (a4 - a3) n0 + 0.5 * (a3 + a4) ninf
```

## 3. Grade operations and involutions

Grade projection, reverse, grade involution, and Clifford conjugate follow
[VGA convention section 3](vga-conventions.md#3-grade-operations-and-involutions)
verbatim, over the sixteen canonical blades of section 2.

## 4. Outer, inner, and contraction products

The outer product, left contraction, and the symmetric grade-difference inner
product `A | B` are defined by the same grade formulas as
[VGA convention section 4](vga-conventions.md#4-outer-inner-and-contraction-products),
applied with the metric of section 2. For two points of section 9,

```text
point(x1, y1) | point(x2, y2) = -0.5 * ((x1 - x2)**2 + (y1 - y2)**2)
```

so `point(1, 2) | point(4, 6) = -12.5`.

## 5. Duality and regressive product

Duality is right multiplication by the pseudoscalar, as in VGA:

```text
!A = A * ps
```

Because `ps * ps = -1`, the dual is not an involution: `!!A = -A`. For example,

```text
!e = e1234       !e1 = e234      !e2 = -e134     !e3 = e124      !e4 = e123
!e12 = -e34      !e34 = e12      !e1234 = -1
```

The regressive product uses this duality, as in VGA:

```text
A & B = !((!A) ^ (!B))
```

It is the intersection of the direct objects of section 10:

```text
circle(0, 0, 1) & line(0, 1, -0.5)   = -0.5e12 - e14     a real point pair
circle(0, 0, 1) & line(0, 1, -2)     = -2e12 - e14       an imaginary point pair
circle(0, 0, 1) & circle(1, 0, 1)    = -0.5e12 + e24     a real point pair
line(1, 0, 0) & line(0, 1, -1)       = e23 + e24 - e34   the flat point (0, 1)
```

## 6. Inverse, division, powers, and sandwich action

Invertibility, division, integer powers, and the sandwich action follow
[VGA convention section 6](vga-conventions.md#6-inverse-division-powers-and-sandwich-action)
verbatim:

```text
A / B   = A * B**-1, only when B is invertible
V >>> A = V * A * ~V
```

A null value, such as a point, `n0`, or `ninf`, has no inverse; dividing by it
is a domain diagnostic.

The sandwich action applies to every versor, even or odd, with no implicit
grade involution. A vector or a trivector acts as an odd versor:

- a dual circle `s` (section 10) inverts in its circle: `(n0 - 0.5 * ninf) >>>
  point(2, 0)` is the point `(0.5, 0)` with weight `-4`;
- a direct circle `C` gives the same inversion, since `C` is a multiple of
  `!s`: `circle(0, 0, 1) >>> point(2, 0)` is the same value. On an even
  argument, such as a point pair, the two results are opposite: the same
  object with the opposite weight;
- a dual line reflects in its line: `(e1 + ninf) >>> point(0, 0)` is the point
  `(2, 0)` with weight `-1`.

As in PGA, the weight of a point acted on by an odd versor is negated, and the
interpretation shows it.

## 7. Norms and normalization

The norm `norm(A)` is the VGA Clifford norm evaluated in `Cl(3, 1)`:

```text
norm(A) = sqrt(abs(<A * cliffordConjugate(A)>0))
```

Points are null, so the norm of a point is zero; the norm of a dual circle
`w * (c - 0.5 * r**2 * ninf)` is `abs(w * r)`. No `inorm` is advertised. The
language function `normalize(A)` divides by this norm and reports a zero norm
as a domain diagnostic, as in VGA.

The geometric scale of an object is its **weight**, read by the interpretation
(section 10). When an item's normalization is `natural`, a value classified
as a point, a circle, a flat point, or a pair at infinity is divided by the
absolute value of its weight, and a line by the norm `sqrt(a**2 + b**2)` of its
equation. The divisor is positive, so normalization preserves the sign of the
weight, including the sign produced by odd versors and the orientation of a
circle. A point pair has no weight (section 10.1) and is not normalized. A
value whose divisor is zero, or that has no such divisor, is left unchanged
with the normalization-unavailable state. In the
[document format](document-format.md), `euclidean` divides by `norm`, which is
zero on points, and `ideal` needs `inorm`, which CGA(2) does not advertise:
an item carried over from PGA(2) with either mode keeps it and, where it does
not apply, shows the normalization-unavailable state.

## 8. Exponential

The exponential follows [VGA convention section 8](vga-conventions.md#8-exponential):
the power series, with the closed forms for an argument `X` whose square is
exactly scalar.

In `Cl(3, 1)` the square of a bivector `B` is always `a + b * ps`, with no
grade-2 part, and `ps` commutes with `B` and squares to `-1`. CGA(2) therefore
also supports every bivector, with `z = a + b * ps` read as a complex number
whose imaginary unit is `ps`:

```text
exp(B) = cosh(q) + (sinh(q) / q) * B,   q = sqrt(z), when z != 0
exp(B) = 1 + B,                         when z = 0
```

The functions are those of complex numbers; the result does not depend on the
branch of the square root. When `b = 0` this reduces exactly to the VGA closed
forms. Other arguments whose square is not scalar receive a capability
diagnostic.

Consequences, each fixed by a reference fixture:

- `exp(-(theta/2) * e12)` is the rotation by `theta` about the origin:
  `exp(-pi/4 * e12) >>> point(1, 0)` is `point(0, 1)`;
- `exp(-0.5 * (tx * e1 + ty * e2) ^ ninf) = 1 - 0.5 * (tx * e1 + ty * e2) ^ ninf`
  is the translation by `(tx, ty)`;
- `exp(0.5 * log(s) * n0 ^ ninf)` is the dilation by `s > 0` about the origin;
  it leaves the image of `point(x, y)` with weight `1/s`;
- a rotation about a point `c` is the exponential of the rotation bivector
  translated to `c`: `exp(-(theta/2) * (T >>> e12))`, where `T` translates the
  origin to `c`.

The logarithm and square root of versors are not part of convention
version 1; `log` and `sqrt` of a non-scalar CGA value receive a capability
diagnostic.

## 9. Constructors

The following constructors are CGA capabilities. Their arguments use the common
scalar boundary, and their results are owned values on the canonical basis:

```text
point(x, y)     = n0 + x * e1 + y * e2 + 0.5 * (x**2 + y**2) * ninf
circle(x, y, r) = -((point(x, y) - 0.5 * r**2 * ninf) * ps)
line(a, b, c)   = -((a * e1 + b * e2 - c * ninf) * ps)
```

- `point(x, y)` is null and normalized: `-(ninf | point(x, y)) = 1`.
- `circle(x, y, r)` is the direct circle of centre `(x, y)` and radius
  `abs(r)`, oriented counter-clockwise (positive weight, section 10), with the
  same three numbers that a drag rewrites (CGA-VIZ-003). `circle(x, y, 0)` is
  the point `(x, y)` read through its dual. A circle about a computed centre
  `C`, a normalized point, is written in dual form, `C - 0.5 * r**2 * ninf`,
  or in direct form as `-!(C - 0.5 * r**2 * ninf)`; `!` of the dual form,
  without the minus sign, is the same circle clockwise. `r^2` would be the
  outer product `2 * r`, not a square.
- `line(a, b, c)` is the direct line `a x + b y + c = 0`, the same equation as
  PGA's `line(a, b, c)`. `(a, b) = (0, 0)` is a domain diagnostic. It is
  exactly the line through two of its points: `line(a, b, c) = P ^ Q ^ ninf`
  for every point `P` of the line and `Q = P + (b, -a)`, so
  `line(0, 1, 0) = point(0, 0) ^ point(1, 0) ^ ninf = e134`.

A coordinate pair denotes `point` ([language section 7](language.md#7-vectors-and-tuples)):
`(x, y)` is `point(x, y)`. Any other number of components is an arity error.

The other objects are written with the outer product of points, which is the
construction taught with CGA:

```text
P ^ Q              the point pair of P and Q
P ^ Q ^ R          the circle through P, Q, R (a line when they are collinear)
P ^ Q ^ ninf       the line through P and Q
P ^ ninf           the flat point at P
```

There are no versor constructors: rotations, translations, and dilations are
written with `exp` (section 8), and inversions and reflections with a circle
or a line and `>>>` (section 6).

## 10. Interpretation conventions

The standard CGA(2) interpretation (`org.multivector.cga-2d`, version 1)
declares `model: "direct-with-dual-vectors"`:

- values of grades 2 and 3 are read in their **direct** form: an object is the
  outer product of its points;
- a value of grade 1 is a point when it is null, and otherwise it is read in
  its **dual** form, as the circle or the line whose points `X` satisfy
  `X | s = 0`. A grade-1 value cannot be a direct circle or line, so this
  reading is never ambiguous. Each description states the form it read.

Grade 2 is read in direct form only. The outer product `s1 ^ s2` of two dual
circles is the dual of their intersection, so its direct reading describes
another pair: the intersection is `!(s1 ^ s2)` or, of the direct circles,
`C1 & C2`.

A point is therefore of grade 1 and objects are built by joining points. This
is the reverse of the plane-based PGA(2) interpretation, and `^` and `&` swap
their geometric roles between the two algebras:

| | PGA(2) | CGA(2) |
| --- | --- | --- |
| A point | grade 2 | grade 1 |
| `^` | intersection (meet) | join |
| `&` | join | intersection (meet) |

The expression reference and the confirmation of an algebra switch say so
(CGA-018). A reading in which circles and lines are vectors, `^` intersects,
and a point is of grade 3, the counterpart of plane-based PGA, is planned
with its own constructors (#561), which decides whether it is another
interpretation or another version of CGA; it is not part of convention
version 1.

### 10.1 Weight and read-outs

The **weight** of a grade-1 value `s` is

```text
w(s) = -(ninf | s)          the n0 coordinate of s
```

For a grade-1 value with `w != 0`, the centre and squared radius are

```text
centre = (s_e1 / w, s_e2 / w)
r**2   = (s * s) / w**2
```

and for `w = 0` the value is `a e1 + b e2 + d ninf`, the dual line
`a x + b y - d = 0`. A grade-3 value `C` is read through `s = !C`: same
centre, squared radius, weight, and line equation. A counter-clockwise circle
has a positive weight: `point(0, 0) ^ point(2, 0) ^ point(0, 2)` has weight `4`
and the reversed order `-4`.

A grade-2 point pair `B` is read with

```text
m       = ninf << B              (a vector)
r**2    = (B * B) / (m * m)      the squared half-distance
centre  = the point <B * ninf * B>1, read as above
points  = <(B - sqrt(B * B)) * m>1 and <(B + sqrt(B * B)) * m>1, when B * B > 0
```

so `point(0, 0) ^ point(1, 0)` has centre `(0.5, 0)`, `r**2 = 0.25`, and the
points `(0, 0)` and `(1, 0)`, in that order; `point(1, 0) ^ point(0, 0)` gives
them in the other order. A point pair has no weight: `P ^ Q` scales with the
distance of its points, so no scale of it is canonical.

A flat point `F` (with `F ^ ninf = 0`) is read through `s = <n0 * F>1`, which
is not a point: its position is the centre `(s_e1 / w, s_e2 / w)` of `s`, and
its weight is `w(s)`. For `F = k * (P ^ ninf)`, with `P` a normalized point,
the weight is `k`, so `ninf ^ P` has weight `-1`.

A grade-2 blade with `ninf << B = 0` that is not flat is `a e12 + (p e1 + q e2)
^ ninf` with `a != 0`: the **pair at infinity** about `(x, y) = (-q / a, p / a)`,
in which two circles centred at `(x, y)` meet. Its weight is `a`. As in PGA,
where the half-turn about a point is that point, the half-turn
`exp(-pi/2 * e12) = -e12` reads as the pair at infinity about the origin with
weight `-1`.

### 10.2 Classification

Classification is by the grades present (section 10.3); then the first
matching row of the value's grade applies:

| Grade | Condition | Entity |
| --- | --- | --- |
| 0 | — | scalar (including zero) |
| 1 | `w != 0`, `r**2 = 0` | point |
| 1 | `w != 0`, `r**2 > 0` | circle (dual form) |
| 1 | `w != 0`, `r**2 < 0` | imaginary circle (dual form) |
| 1 | `w = 0`, `(a, b) != 0` | line (dual form) |
| 1 | `w = 0`, `(a, b) = 0` | point at infinity |
| 2 | `B ^ B != 0` | not a blade: the versor rule below |
| 2 | `B ^ ninf = 0`, flat point weight `!= 0` | flat point |
| 2 | `B ^ ninf = 0`, flat point weight `= 0` | direction `(x, y)` of `(x e1 + y e2) ^ ninf` |
| 2 | `ninf << B = 0` | pair at infinity |
| 2 | `B * B > 0` | point pair |
| 2 | `B * B < 0` | imaginary point pair |
| 2 | `B * B = 0` | tangent, at its centre |
| 3 | `!C` with `w != 0` | circle, imaginary circle, or point (`r**2 = 0`) |
| 3 | `!C` with `w = 0`, `(a, b) != 0` | line |
| 3 | `!C` with `w = 0`, `(a, b) = 0` | line at infinity |
| 4 | — | pseudoscalar |

A value not classified above is read as a versor when `V * ~V` is `1` or `-1`
within the tolerance of section 10.3:

- an even versor is a *rotor* when its grade-2 part lies on `e12`, a
  *translator* when it lies on `e1 ^ ninf` and `e2 ^ ninf`, a *dilator* when it
  lies on `n0 ^ ninf`, a *motor* when it lies on `e12`, `e1 ^ ninf`, and
  `e2 ^ ninf`, and an *even versor* otherwise;
- an odd value is an *odd versor*;

and otherwise as a *multivector*. A blade is always read as its entity, at any
scale: `e12` and `1.5e12` are both pairs at infinity.

Two values that differ by a non-zero scalar factor denote the same object.
This projective equivalence is reported by the interpretation through the
weight; it is never the meaning of `==`.

Imaginary circles and point pairs are drawn dashed, at the real radius
`sqrt(abs(r**2))` about their centre, and their rows say that they are
imaginary (CGA-VIZ-002). Directions, pairs at infinity, versors, the point at
infinity, the line at infinity, the pseudoscalar, and multivectors are
reported textually.

### 10.3 Tolerances

Classification uses the tolerance policy of CGA-INT-004. `scale` is the
largest magnitude among the value's coefficients, and `k` the largest
magnitude among the coefficients of the value divided by its weight (of `B`
divided by `sqrt(abs(m * m))` for a point pair).

```text
epsilon_grade  = 1E-10 + 1E-12 * scale      a grade is present above it
epsilon_weight = 1E-10 + 1E-12 * scale      w, (a, b), B ^ ninf, ninf << B are zero below it
epsilon_blade  = 1E-10 + 1E-12 * scale**2   B ^ B is zero below it
epsilon_radius = 1E-10 + 1E-13 * k**2       r**2, or B * B / (m * m), is zero below it
epsilon_versor = 1E-10 + 1E-6               V * ~V against 1 or -1
```

The floors and the versor term are those of PGA(2). The relative terms are
smaller than PGA's `1E-9` because CGA coefficients grow with the squared
distance from the origin while their rounding error stays a few units of
`2.2E-16` times the largest one: with these terms a normalized point is read
as a point up to about 1.4 million units from the origin, where PGA's term
would read a point 45 000 units away as a line. The radius test is scaled by
`k**2` because the cancellation in `s * s` is about `2.2E-16 * k**2` (up to a
few times that after several operations). With it, a point 1000 units from
the origin is not read as an imaginary circle, and a circle of radius `0.01`
at 100 units is still a circle; a circle smaller than about `0.16` at 1000
units, or `0.0016` at 100 units, is read as a point. The tolerances govern
classification only; they never alter owned coefficients.

The read-outs inherit the same cancellation: a position or centre divides by
a weight computed from coefficients as large as `scale`, so its relative
error is about `2.2E-16 * scale / abs(w)`, and a squared radius has an
absolute error of about `2.2E-16 * k**2`. A point 1000 units from the origin
is placed to about `1E-7`. Fixtures compare read-outs with these bounds
(section 12).

## 11. Owned values, canonical inspection, and display frames

Canonical inspection is identical to
[VGA convention section 9](vga-conventions.md#9-owned-values-and-canonical-inspection),
over the sixteen canonical blades of section 2.

The definition declares two display frames (ALG-038):

- **diagonal**: the canonical basis, written as canonical inspection;
- **null**, the default: the vectors `n0, e1, e2, ninf`, in that order. Its
  blades are their outer products, ordered by grade, then lexicographically in
  that order. A blade is written as the outer product of its symbols, the
  Euclidean part as one blade name:

```text
e
n0, e1, e2, ninf
n0^e1, n0^e2, n0^ninf, e12, e1^ninf, e2^ninf
n0^e12, n0^e1^ninf, n0^e2^ninf, e12^ninf
n0^e12^ninf
```

Every text is valid source; a value written in the null frame at full
precision and read again gives the same value up to the rounding of the
frame conversion, within the fixture tolerance of section 12. For example:

| Source | Diagonal | Null |
| --- | --- | --- |
| `point(1, 2)` | `e1 + 2e2 + 2e3 + 3e4` | `n0 + e1 + 2e2 + 2.5ninf` |
| `point(0, 0) ^ point(1, 0)` | `0.5e13 - 0.5e14 - 0.5e34` | `n0^e1 + 0.5n0^ninf` |
| `point(0, 0) ^ point(1, 0) ^ point(0, 1)` | `-0.5e123 + 0.5e124 + 0.5e134 - 0.5e234` | `n0^e12 + 0.5n0^e1^ninf - 0.5n0^e2^ninf` |
| `point(0, 0) ^ point(1, 0) ^ ninf` | `e134` | `n0^e1^ninf` |
| `exp(-0.5 * e1 ^ ninf)` | `1 - 0.5e13 - 0.5e14` | `1 - 0.5e1^ninf` |
| `n0 * ninf` | `-1 - e34` | `-1 + n0^ninf` |
| `ps` | `e1234` | `-n0^e12^ninf` |
| `e3` | `e3` | `-n0 + 0.5ninf` |
| `e4` | `e4` | `n0 + 0.5ninf` |

## 12. Numerical policy

Identical to [VGA convention section 10](vga-conventions.md#10-numerical-policy):
algebraically exact decisions use owned coefficients; fixture comparison uses
`absoluteFloor = relativeTerm = 64 * Number.EPSILON`. For values built by
several products of large coefficients, the relative term applies to the
value's largest coefficient, and read-outs are compared with the bounds of
section 10.3, as VGA section 10 allows with an error analysis. The
classification tolerances of section 10.3 are an interpretation policy and
never alter owned coefficients.

## 13. Minimum independent reference fixtures

`src/algebra/cga2ReferenceFixtures.ts` holds the convention-version-one
fixtures. It is generated by `scripts/cga2-reference-fixtures.py` with Kingdon
3.3.1 (numpy 2.5.5, sympy 1.14.0), which evaluates the formulas of this
document; the script classifies each interpretation fixture by the rules of
section 10 and asserts the kind the fixture is meant to show. The file is
regenerated, never edited by hand. The fixtures cover:

- generator squares, anticommutation, a permuted blade name, `ps` and its
  square, `n0`, `ninf`, their squares, inner, outer, and geometric products;
- left contraction, reverse, the inverses of `ps` and `e4`, integer powers,
  and the norm of a point, a dual circle, and a line;
- the dual of every canonical blade and the double dual `!!A = -A`;
- the embedding, its nullity and weight, and the inner product of two points;
- point pairs, circles, lines, and flat points built by outer products, and
  the constructors `circle` and `line`, with their orientation;
- incidence on and off a circle;
- the meets of section 5: real and imaginary point pairs, two circles, two
  lines;
- rotors, translators, dilators, a rotation about a point, the exponential of a
  general bivector, inversions in a dual and a direct circle, and a reflection
  in a dual line;
- the interpretation of every entity and versor kind of section 10.2, the
  scalar zero included, with forms, weights, centres, squared radii, line
  equations, pair points in both orders, flat point positions, directions,
  and natural normalization; negative and scaled weights; a point read
  through `circle(x, y, 0)`; the meets that give a tangent, a direction, and a
  pair at infinity; a non-blade bivector;
- the tolerance boundaries of section 10.3: points 1000 and 100 000 units from
  the origin, a far circle, a small circle at 100 units, and a circle at 1000
  units small enough to read as a point;
- the null frame and the display table of section 11, with non-dyadic
  coefficients, a coefficient written with an exponent, and one whose null
  form shows the rounding of the conversion.

`src/algebra/cga2ReferenceFixtures.test.ts` recomputes every operation,
interpretation, and display value with the products of ganja.js, checks the
exponentials against the power series, classifies and reads every
interpretation fixture with its own implementation of section 10, and reads
every display text back as a value. Every CGA backend shall pass the
fixtures. A backend's own output,
including ganja.js output, is never their reference.
