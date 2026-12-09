"""Generate the CGA(2) reference fixtures of convention version 1.

The values come from Kingdon, an implementation independent of GAMUT and of
its engine backend (ganja.js), as CGA-006 requires. Every formula used here is
the one written in docs/specifications/cga-conventions.md; the script only
evaluates them.

The interpretation fixtures are classified by the rules of section 10, written
out below, and each kind is asserted against the one the fixture is meant to
show, so a rule and its intent cannot drift apart silently.

Usage, from the repository root:

    python3 -m venv .venv-fixtures
    .venv-fixtures/bin/pip install kingdon==3.3.1 numpy==2.5.5 sympy==1.14.0
    .venv-fixtures/bin/python -I scripts/cga2-reference-fixtures.py > src/algebra/cga2ReferenceFixtures.ts
"""

import cmath
import json
import math
import platform
import sys

import kingdon
import numpy
import sympy
from kingdon import Algebra

assert kingdon.__version__ == '3.3.1', kingdon.__version__

ALG = Algebra(signature=[1, 1, 1, -1], start_index=1)
B = ALG.blades
e1, e2, e3, e4 = B.e1, B.e2, B.e3, B.e4
ONE = e1 * e1
PS = B.e1234

BASIS = ['e', 'e1', 'e2', 'e3', 'e4', 'e12', 'e13', 'e14', 'e23', 'e24', 'e34',
         'e123', 'e124', 'e134', 'e234', 'e1234']

# Section 2: the null constants.
n0 = 0.5 * (e4 - e3)
ninf = e3 + e4


def coefficients(x):
    out = []
    for name in BASIS:
        try:
            value = getattr(x, name)
        except AttributeError:
            value = 0
        out.append(float(value))
    return [0.0 if abs(v) < 1e-14 else v for v in out]


def scalar(x):
    return coefficients(x)[0]


def grade(x, k):
    return x.grade(k)


# Section 5: duality and regressive product, as in VGA.
def dual(a):
    return a * PS


def regressive(a, b):
    return dual(dual(a) ^ dual(b))


# Section 6: sandwich, as in VGA.
def sandwich(v, a):
    return v * a * ~v


# Section 9: constructors.
def point(x, y):
    return n0 + x * e1 + y * e2 + 0.5 * (x * x + y * y) * ninf


def dual_circle(cx, cy, r):
    return point(cx, cy) - 0.5 * r * r * ninf


def circle(cx, cy, r):
    return -(dual_circle(cx, cy, r) * PS)


def dual_line(a, b, c):
    return a * e1 + b * e2 - c * ninf


def line(a, b, c):
    return -(dual_line(a, b, c) * PS)


# Section 8: exponential of a bivector, B * B = a + b ps.
def exp_bivector(bv):
    square = bv * bv
    z = complex(scalar(square), coefficients(square)[15])
    if z == 0:
        return ONE + bv
    root = cmath.sqrt(z)
    c = cmath.cosh(root)
    s = cmath.sinh(root) / root
    as_mv = lambda w: w.real * ONE + w.imag * PS
    return as_mv(c) + as_mv(s) * bv


def clean(value):
    if isinstance(value, float):
        # Only cancellation noise is removed, which also turns -0 into 0;
        # every other value keeps its full binary64 precision.
        return 0.0 if abs(value) < 1e-14 else value
    if isinstance(value, (list, tuple)):
        return [clean(v) for v in value]
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()}
    return value


# Section 11: the null frame n0, e1, e2, ninf, and its blades as outer products.
FRAME = [('n0', n0), ('e1', e1), ('e2', e2), ('ninf', ninf)]


def frame_blades():
    out = []
    for mask in range(16):
        value = ONE
        names = []
        for i, (name, vector) in enumerate(FRAME):
            if mask >> i & 1:
                value = value ^ vector
                names.append(name)
        out.append((bin(mask).count('1'), mask, names, value))
    out.sort(key=lambda t: (t[0], [i for i in range(4) if t[1] >> i & 1]))
    return out


FRAME_BLADES = frame_blades()


def blade_text(names):
    text = []
    euclid = [n for n in names if n in ('e1', 'e2')]
    if 'n0' in names:
        text.append('n0')
    if euclid:
        text.append('e' + ''.join(n[1] for n in euclid))
    if 'ninf' in names:
        text.append('ninf')
    return '^'.join(text)


# Section 10: interpretation, written from the specification.
GRADE = [0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4]
I = {name: i for i, name in enumerate(BASIS)}


def raw(x):
    """Canonical coefficients without cleaning: classification sees the noise."""
    out = []
    for name in BASIS:
        try:
            out.append(float(getattr(x, name)))
        except AttributeError:
            out.append(0.0)
    return out


def largest(c):
    return max((abs(v) for v in c), default=0.0)


# Section 10.3.
def eps_grade(scale):
    return 1e-10 + 1e-12 * scale


def eps_weight(scale):
    return 1e-10 + 1e-12 * scale


def eps_blade(scale):
    return 1e-10 + 1e-12 * scale * scale


def eps_radius(k):
    return 1e-10 + 1e-13 * k * k


EPS_VERSOR = 1e-10 + 1e-6


def weight_of(c):
    # w(s) = -(ninf | s), the n0 coordinate: c4 - c3.
    return c[I['e4']] - c[I['e3']]


def read_vector(c, scale):
    """Section 10.1 for a grade-1 value given by its coefficients."""
    w = weight_of(c)
    if abs(w) > eps_weight(scale):
        s = sum(v * blade for v, blade in zip(c[1:5], (e1, e2, e3, e4)))
        r2 = scalar(s * s) / (w * w)
        k = scale / abs(w)
        centre = [c[1] / w, c[2] / w]
        if abs(r2) <= eps_radius(k):
            return {'kind': 'point', 'position': centre, 'weight': w}
        kind = 'circle' if r2 > 0 else 'imaginary-circle'
        return {'kind': kind, 'centre': centre, 'squaredRadius': r2, 'weight': w}
    a, b, d = c[1], c[2], 0.5 * (c[3] + c[4])
    if math.hypot(a, b) > eps_weight(scale):
        return {'kind': 'line', 'equation': [a, b, -d]}
    return {'kind': 'point-at-infinity'}


def read_bivector(x, c, scale):
    """Section 10.1 and the grade-2 rows of section 10.2, first match."""
    if abs(raw(x ^ x)[15]) > eps_blade(scale):
        return None
    if largest(raw(x ^ ninf)) <= eps_weight(scale):
        s = raw(grade(n0 * x, 1))
        w = weight_of(s)
        if abs(w) > eps_weight(scale):
            return {'kind': 'flat-point', 'position': [s[1] / w, s[2] / w], 'weight': w}
        return {'kind': 'direction', 'direction': [c[I['e13']], c[I['e23']]]}
    m = grade(ninf * x, 1)
    mc = raw(m)
    if largest(mc) <= eps_weight(scale):
        a, p, q = c[I['e12']], c[I['e13']], c[I['e23']]
        return {'kind': 'pair-at-infinity', 'centre': [-q / a, p / a], 'weight': a}
    bb = scalar(x * x)
    m2 = scalar(m * m)
    r2 = bb / m2
    k = scale / math.sqrt(abs(m2))
    cv = raw(grade(x * ninf * x, 1))
    cw = weight_of(cv)
    out = {'centre': [cv[1] / cw, cv[2] / cw], 'squaredRadius': r2}
    if abs(r2) <= eps_radius(k):
        out['squaredRadius'] = 0.0
        return {'kind': 'tangent', **out}
    if r2 < 0:
        return {'kind': 'imaginary-point-pair', **out}
    points = []
    for sign in (-1, 1):
        pc = raw(grade((x + sign * math.sqrt(bb)) * m, 1))
        pw = weight_of(pc)
        points.append([pc[1] / pw, pc[2] / pw])
    return {'kind': 'point-pair', **out, 'points': points}


def read_versor(x, c, scale, grades):
    vv = raw(x * ~x)
    if not (abs(abs(vv[0]) - 1) <= EPS_VERSOR and largest(vv[1:]) <= EPS_VERSOR):
        return {'kind': 'multivector'}
    if grades <= {1, 3}:
        return {'kind': 'odd-versor'}
    if not grades <= {0, 2, 4}:
        return {'kind': 'multivector'}
    e = eps_grade(scale)
    zero = lambda *names: all(abs(c[I[n]]) <= e for n in names)
    on_ninf = abs(c[I['e13']] - c[I['e14']]) <= e and abs(c[I['e23']] - c[I['e24']]) <= e
    if 4 in grades:
        return {'kind': 'even-versor'}
    if zero('e13', 'e14', 'e23', 'e24', 'e34'):
        return {'kind': 'rotor'}
    if zero('e12', 'e34') and on_ninf:
        return {'kind': 'translator'}
    if zero('e12', 'e13', 'e14', 'e23', 'e24'):
        return {'kind': 'dilator'}
    if zero('e34') and on_ninf:
        return {'kind': 'motor'}
    return {'kind': 'even-versor'}


def classify(x):
    c = raw(x)
    scale = largest(c)
    grades = {GRADE[i] for i, v in enumerate(c) if abs(v) > eps_grade(scale)}
    if grades <= {0}:
        return {'kind': 'scalar'}
    if grades == {1}:
        read = read_vector(c, scale)
        form = 'dual' if read['kind'] in ('circle', 'imaginary-circle', 'line') else 'direct'
        return {'form': form, **read}
    if grades == {2}:
        read = read_bivector(x, c, scale)
        if read is not None:
            return read
    if grades == {3}:
        read = read_vector(raw(dual(x)), scale)
        if read['kind'] == 'point-at-infinity':
            read = {'kind': 'line-at-infinity'}
        return {'form': 'direct', **read}
    if grades == {4}:
        return {'kind': 'pseudoscalar'}
    return read_versor(x, c, scale, grades)


def normalized(x, read):
    """Section 7: natural normalization, None when unavailable."""
    kind = read['kind']
    if kind in ('point', 'circle', 'imaginary-circle', 'flat-point', 'pair-at-infinity'):
        return x * (1 / abs(read['weight']))
    if kind == 'line':
        a, b, _ = read['equation']
        return x * (1 / math.hypot(a, b))
    return None


# ---------------------------------------------------------------------------
# Fixtures

operations = []


def op(fixture_id, source, value, note=None):
    entry = {'id': fixture_id, 'source': source, 'expected': clean(coefficients(value))}
    if note:
        entry['note'] = note
    operations.append(entry)


# Section 2: metric and constants.
op('generator-square-e1', 'e1 * e1', e1 * e1)
op('generator-square-e3', 'e3 * e3', e3 * e3)
op('generator-square-e4', 'e4 * e4', e4 * e4)
op('anticommute-e34', 'e3 * e4', e3 * e4)
op('anticommute-e43', 'e4 * e3', e4 * e3)
op('pseudoscalar', 'ps', PS)
op('pseudoscalar-square', 'ps * ps', PS * PS)
op('n0', 'n0', n0)
op('ninf', 'ninf', ninf)
op('n0-square', 'n0 * n0', n0 * n0)
op('ninf-square', 'ninf * ninf', ninf * ninf)
op('n0-inner-ninf', 'n0 | ninf', grade(n0 * ninf, 0))
op('n0-times-ninf', 'n0 * ninf', n0 * ninf)
op('n0-wedge-ninf', 'n0 ^ ninf', n0 ^ ninf)
op('ninf-times-n0', 'ninf * n0', ninf * n0)

# Section 5: duality of every canonical blade, and the double dual.
for name in BASIS:
    blade = ONE if name == 'e' else getattr(B, name)
    op(f'dual-{name}', f'!{name}', dual(blade))
op('double-dual', '!!(e1 + 2e23)', dual(dual(e1 + 2 * (e2 * e3))), 'the double dual negates: !!A = -A')

# Section 9: embedding.
for x, y in [(0, 0), (1, 2), (-3, 0.5)]:
    op(f'point-{x}-{y}', f'point({x}, {y})', point(x, y))
op('point-is-null', 'point(1, 2) * point(1, 2)', point(1, 2) * point(1, 2))
op('point-weight', '-(ninf | point(1, 2))', -grade(ninf * point(1, 2), 0))
op('point-distance', 'point(1, 2) | point(4, 6)', grade(point(1, 2) * point(4, 6), 0),
   'the inner product of two normalized points is minus half their squared distance')

# Objects built by outer products, and the constructors.
P0, P20, P02 = point(0, 0), point(2, 0), point(0, 2)
op('pair', 'point(0, 0) ^ point(1, 0)', point(0, 0) ^ point(1, 0))
op('circle-three-points', 'point(0, 0) ^ point(2, 0) ^ point(0, 2)', P0 ^ P20 ^ P02)
op('circle-centre-radius', 'circle(1, 1, sqrt(2))', circle(1, 1, math.sqrt(2)),
   'a positive multiple (1/4) of circle-three-points: same circle, same orientation')
op('circle-dual', '!(point(0, 0) ^ point(2, 0) ^ point(0, 2))', dual(P0 ^ P20 ^ P02))
op('line-two-points', 'point(0, 0) ^ point(1, 0) ^ ninf', point(0, 0) ^ point(1, 0) ^ ninf)
op('line-equation', 'line(0, 1, 0)', line(0, 1, 0), 'equal to line-two-points')
op('line-equation-general', 'line(1, 1, -2)', line(1, 1, -2))
op('line-dual', '!line(1, 1, -2)', dual(line(1, 1, -2)))
op('line-through-points', 'point(2, 0) ^ point(3, -1) ^ ninf', point(2, 0) ^ point(3, -1) ^ ninf,
   'equal to line-equation-general: line(a, b, c) = P ^ Q ^ ninf with Q = P + (b, -a)')
op('flat-point', 'point(3, -1) ^ ninf', point(3, -1) ^ ninf)
op('incidence-on-circle', 'point(2, 2) ^ circle(1, 1, sqrt(2))', point(2, 2) ^ circle(1, 1, math.sqrt(2)))
op('incidence-off-circle', 'point(0, 1) ^ circle(1, 1, sqrt(2))', point(0, 1) ^ circle(1, 1, math.sqrt(2)))

# Section 5: meets by the regressive product.
C1 = circle(0, 0, 1)
op('meet-circle-line-real', 'circle(0, 0, 1) & line(0, 1, -0.5)', regressive(C1, line(0, 1, -0.5)))
op('meet-circle-line-imaginary', 'circle(0, 0, 1) & line(0, 1, -2)', regressive(C1, line(0, 1, -2)))
op('meet-circles', 'circle(0, 0, 1) & circle(1, 0, 1)', regressive(C1, circle(1, 0, 1)))
op('meet-lines', 'line(1, 0, 0) & line(0, 1, -1)', regressive(line(1, 0, 0), line(0, 1, -1)),
   'two lines meet in a flat point and the point at infinity')

# Section 8: exponential and versors.
R = exp_bivector(-(math.pi / 4) * (e1 * e2))
op('rotor', 'exp(-pi/4 * e12)', R)
op('rotor-action', 'exp(-pi/4 * e12) >>> point(1, 0)', sandwich(R, point(1, 0)))
T = exp_bivector(-0.5 * ((3 * e1 - 1 * e2) ^ ninf))
op('translator', 'exp(-0.5 * (3e1 - e2) ^ ninf)', T)
op('translator-action', 'exp(-0.5 * (3e1 - e2) ^ ninf) >>> point(1, 2)', sandwich(T, point(1, 2)))
D = exp_bivector(0.5 * math.log(2) * (n0 ^ ninf))
op('dilator', 'exp(0.5 * log(2) * n0 ^ ninf)', D)
op('dilator-action', 'exp(0.5 * log(2) * n0 ^ ninf) >>> point(1, 2)', sandwich(D, point(1, 2)),
   'the point (2, 4) with weight 1/2')
Rp = exp_bivector(-(math.pi / 4) * grade(sandwich(exp_bivector(-0.5 * ((1 * e1) ^ ninf)), e1 * e2), 2))
op('rotation-about-point', 'exp(-pi/4 * (exp(-0.5 * e1 ^ ninf) >>> e12)) >>> point(2, 0)',
   sandwich(Rp, point(2, 0)), 'rotation by pi/2 about (1, 0): the point (1, 1)')
mixed = 0.7 * (e1 * e2) + 0.3 * (n0 ^ ninf) + 0.2 * ((e1 + 2 * e2) ^ ninf)
op('exp-general-bivector', 'exp(0.7e12 + 0.3 * n0 ^ ninf + 0.2 * (e1 + 2e2) ^ ninf)', exp_bivector(mixed),
   'the square is -0.4 - 0.42e1234: the closed form with ps as the imaginary unit')
op('inversion-dual-circle', '(n0 - 0.5 * ninf) >>> point(2, 0)', sandwich(n0 - 0.5 * ninf, point(2, 0)),
   'inversion in the unit circle: the point (0.5, 0) with weight -4')
op('inversion-direct-circle', 'circle(0, 0, 1) >>> point(2, 0)', sandwich(C1, point(2, 0)),
   'the same value: !circle(0, 0, 1) = n0 - 0.5 * ninf')
op('reflection-dual-line', '(e1 + ninf) >>> point(0, 0)', sandwich(e1 + ninf, point(0, 0)),
   'reflection in the line x = 1: the point (2, 0) with weight -1')

# Products, involutions, inverses, and norms of sections 3, 4, 6, and 7.
op('permuted-blade', 'e43', -(e3 * e4), 'a permuted blade name carries the sign of its permutation')
op('left-contraction', 'e1 << e12', e1.lc(e1 * e2))
op('left-contraction-ninf-pair', 'ninf << (point(0, 0) ^ point(1, 0))', ninf.lc(point(0, 0) ^ point(1, 0)),
   'm of section 10.1: the difference of the two points')
op('inner-vector-bivector', 'e1 | e12', grade(e1 * (e1 * e2), 1))
op('reverse', '~(1 + e1 + e12 + e123 + e1234)', ~(ONE + e1 + e1 * e2 + e1 * e2 * e3 + PS))
op('inverse-ps', 'ps**-1', PS.inv(), 'ps**-1 = -ps')
op('inverse-e4', 'e4**-1', e4.inv(), 'e4**-1 = -e4')
op('power', '(e1 + e4)**2', (e1 + e4) * (e1 + e4), 'a null vector squares to zero')
op('power-circle', 'circle(0, 0, 1)**2', circle(0, 0, 1) * circle(0, 0, 1))


def clifford_norm(x):
    return math.sqrt(abs(scalar(x * x.conjugate())))


op('norm-point', 'norm(point(1, 2))', clifford_norm(point(1, 2)) * ONE, 'a point is null: its norm is 0')
op('norm-dual-circle', 'norm(2 * (point(1, 1) - 4.5 * ninf))', clifford_norm(2 * dual_circle(1, 1, 3)) * ONE,
   'abs(w * r) = 6')
op('norm-line', 'norm(line(3, 4, -5))', clifford_norm(line(3, 4, -5)) * ONE, 'sqrt(a**2 + b**2) = 5')


# Section 10: interpretation fixtures.
interpretation = []


def interp(fixture_id, source, value, expected_kind):
    read = classify(value)
    assert read['kind'] == expected_kind, (fixture_id, read['kind'], expected_kind)
    entry = {'id': fixture_id, 'source': source}
    entry.update(clean(read))
    entry['value'] = clean(coefficients(value))
    unit = normalized(value, read)
    if unit is not None:
        entry['normalized'] = clean(coefficients(unit))
    interpretation.append(entry)


rotate30 = exp_bivector(-(math.pi / 12) * (e1 * e2))

interp('zero', '0', 0 * ONE, 'scalar')
interp('scalar', '2.5', 2.5 * ONE, 'scalar')
interp('point', 'point(1, 2)', point(1, 2), 'point')
interp('weighted-point', '2 * point(-1, 3)', 2 * point(-1, 3), 'point')
interp('negative-weight-point', '-point(1, 2)', -point(1, 2), 'point')
interp('point-at-infinity', 'ninf', ninf, 'point-at-infinity')
interp('dual-circle', 'point(1, 1) - 2 * ninf', dual_circle(1, 1, 2), 'circle')
interp('negative-dual-circle', '-(point(1, 1) - 2 * ninf)', -dual_circle(1, 1, 2), 'circle')
interp('dual-imaginary-circle', 'point(1, 1) + 2 * ninf', point(1, 1) + 2 * ninf, 'imaginary-circle')
interp('dual-line', 'e1 + e2 - 2 * ninf', dual_line(1, 1, 2), 'line')
interp('scaled-dual-line', '2 * (e1 + e2 - 2 * ninf)', 2 * dual_line(1, 1, 2), 'line')
interp('circle', 'point(0, 0) ^ point(2, 0) ^ point(0, 2)', P0 ^ P20 ^ P02, 'circle')
interp('circle-clockwise', 'point(0, 0) ^ point(0, 2) ^ point(2, 0)', P0 ^ P02 ^ P20, 'circle')
interp('circle-constructor', 'circle(1, 2, 3)', circle(1, 2, 3), 'circle')
interp('circle-negative-radius', 'circle(1, 2, -3)', circle(1, 2, -3), 'circle')
interp('circle-radius-zero', 'circle(1, 2, 0)', circle(1, 2, 0), 'point')
interp('imaginary-circle', '-((point(0, 0) + 0.5 * ninf) * ps)', -((point(0, 0) + 0.5 * ninf) * PS),
       'imaginary-circle')
interp('direct-circle-computed-centre', '-!(point(1, 2) - 4.5 * ninf)', -dual(dual_circle(1, 2, 3)), 'circle')
interp('line', 'line(1, 1, -2)', line(1, 1, -2), 'line')
interp('scaled-line', '3 * line(1, 1, -2)', 3 * line(1, 1, -2), 'line')
interp('line-at-infinity', 'ninf * ps', ninf * PS, 'line-at-infinity')
interp('point-pair', 'point(0, 0) ^ point(1, 0)', point(0, 0) ^ point(1, 0), 'point-pair')
interp('point-pair-reversed', 'point(1, 0) ^ point(0, 0)', point(1, 0) ^ point(0, 0), 'point-pair')
interp('meet-circle-line', 'circle(0, 0, 1) & line(0, 1, -0.5)', regressive(C1, line(0, 1, -0.5)), 'point-pair')
interp('imaginary-point-pair', 'circle(0, 0, 1) & line(0, 1, -2)', regressive(C1, line(0, 1, -2)),
       'imaginary-point-pair')
interp('tangent', 'circle(0, 0, 1) & circle(2, 0, 1)', regressive(C1, circle(2, 0, 1)), 'tangent')
interp('tangent-line', 'circle(0, 0, 1) & line(0, 1, -1)', regressive(C1, line(0, 1, -1)), 'tangent')
interp('flat-point', 'point(3, -1) ^ ninf', point(3, -1) ^ ninf, 'flat-point')
interp('flat-point-reversed', 'ninf ^ point(1, 2)', ninf ^ point(1, 2), 'flat-point')
interp('flat-point-origin', 'n0 ^ ninf', n0 ^ ninf, 'flat-point')
interp('meet-lines', 'line(1, 0, 0) & line(0, 1, -1)', regressive(line(1, 0, 0), line(0, 1, -1)), 'flat-point')
interp('direction', '(e1 + 2e2) ^ ninf', (e1 + 2 * e2) ^ ninf, 'direction')
interp('meet-parallel-lines', 'line(0, 1, 0) & line(0, 1, -1)', regressive(line(0, 1, 0), line(0, 1, -1)),
       'direction')
interp('concentric-circles', 'circle(1, 2, 1) & circle(1, 2, 2)', regressive(circle(1, 2, 1), circle(1, 2, 2)),
       'pair-at-infinity')
interp('pair-at-infinity-scaled', '1.5e12', 1.5 * (e1 * e2), 'pair-at-infinity')
interp('half-turn', 'exp(-pi/2 * e12)', exp_bivector(-(math.pi / 2) * (e1 * e2)), 'pair-at-infinity')
interp('pseudoscalar', 'ps', PS, 'pseudoscalar')
interp('rotor', 'exp(-pi/4 * e12)', R, 'rotor')
interp('translator', 'exp(-0.5 * (3e1 - e2) ^ ninf)', T, 'translator')
interp('dilator', 'exp(0.5 * log(2) * n0 ^ ninf)', D, 'dilator')
interp('motor', 'exp(-pi/4 * e12) * exp(-0.5 * (3e1 - e2) ^ ninf)', R * T, 'motor')
interp('even-versor', 'exp(0.7e12 + 0.3 * n0 ^ ninf + 0.2 * (e1 + 2e2) ^ ninf)', exp_bivector(mixed),
       'even-versor')
interp('odd-versor', '(e1 + ninf) * (n0 - 0.5 * ninf) * (e2 + ninf)',
       (e1 + ninf) * (n0 - 0.5 * ninf) * (e2 + ninf), 'odd-versor')
interp('not-a-blade', 'e12 + e34', e1 * e2 + e3 * e4, 'multivector')
interp('multivector', '1 + e1', ONE + e1, 'multivector')
# Section 10.3: tolerance boundaries far from the origin.
interp('far-point', 'exp(-pi/12 * e12) >>> point(1000, 0)', sandwich(rotate30, point(1000, 0)), 'point')
interp('very-far-point', 'point(100000, 0)', point(100000, 0), 'point')
interp('far-circle', 'circle(1000, 0, 500)', circle(1000, 0, 500), 'circle')
interp('small-circle-at-100', 'exp(-pi/12 * e12) >>> circle(100, 0, 0.01)', sandwich(rotate30, circle(100, 0, 0.01)),
       'circle')
interp('small-circle-at-1000', 'circle(1000, 0, 0.1)', circle(1000, 0, 0.1), 'point')


# Section 11: display. Null-frame coordinates use the exact expansion of the
# canonical blades: e3 = -n0 + 0.5 ninf, e4 = n0 + 0.5 ninf (section 2.1).
from fractions import Fraction

EXPANSION = {1: {(1,): Fraction(1)}, 2: {(2,): Fraction(1)},
             3: {(0,): Fraction(-1), (3,): Fraction(1, 2)}, 4: {(0,): Fraction(1), (3,): Fraction(1, 2)}}


def frame_wedge(a, b):
    out = {}
    for ka, va in a.items():
        for kb, vb in b.items():
            if set(ka) & set(kb):
                continue
            seq = list(ka + kb)
            sign = 1
            for i in range(len(seq)):
                for j in range(len(seq) - 1 - i):
                    if seq[j] > seq[j + 1]:
                        seq[j], seq[j + 1] = seq[j + 1], seq[j]
                        sign = -sign
            key = tuple(seq)
            out[key] = out.get(key, 0) + sign * va * vb
    return {k: v for k, v in out.items() if v != 0}


def canonical_in_frame(name):
    out = {(): Fraction(1)}
    for digit in name[1:]:
        out = frame_wedge(out, EXPANSION[int(digit)])
    return out


FRAME_ORDER = [tuple(i for i in range(4) if b[1] >> i & 1) for b in FRAME_BLADES]


def null_coordinates(x):
    c = raw(x)
    out = [0.0] * 16
    for name, coefficient in zip(BASIS, c):
        if coefficient == 0:
            continue
        for key, factor in canonical_in_frame(name).items():
            out[FRAME_ORDER.index(key)] += float(factor) * coefficient
    return out


def js_number(v):
    """The shortest round-trip format of section 11, with an uppercase E."""
    if v == 0:
        return '0'
    from decimal import Decimal
    d = Decimal(repr(abs(v))).normalize()
    sign, digits, exponent = d.as_tuple()
    digits = ''.join(map(str, digits))
    k, n = len(digits), exponent + len(digits)
    if k <= n <= 21:
        text = digits + '0' * (n - k)
    elif 0 < n <= 21:
        text = digits[:n] + '.' + digits[n:]
    elif -6 < n <= 0:
        text = '0.' + '0' * (-n) + digits
    else:
        text = digits[0] + ('.' + digits[1:] if k > 1 else '') + 'E' + str(n - 1)
    return ('-' if v < 0 else '') + text


def write_terms(pairs):
    terms = []
    for value, name in pairs:
        if value == 0:
            continue
        magnitude = abs(value)
        body = js_number(magnitude) if name == '' else (('' if magnitude == 1 else js_number(magnitude)) + name)
        if not terms:
            terms.append(('-' if value < 0 else '') + body)
        else:
            terms.append(('- ' if value < 0 else '+ ') + body)
    return ' '.join(terms) or '0'


def null_frame_text(x):
    return write_terms([(clean(v), blade_text(b[2])) for v, b in zip(null_coordinates(x), FRAME_BLADES)])


def diagonal_text(x):
    return write_terms(list(zip(clean(raw(x)), ['' if n == 'e' else n for n in BASIS])))


display = []
for source, value in [
    ('point(1, 2)', point(1, 2)),
    ('point(0, 0) ^ point(1, 0)', point(0, 0) ^ point(1, 0)),
    ('point(0, 0) ^ point(1, 0) ^ point(0, 1)', point(0, 0) ^ point(1, 0) ^ point(0, 1)),
    ('point(0, 0) ^ point(1, 0) ^ ninf', point(0, 0) ^ point(1, 0) ^ ninf),
    ('exp(-0.5 * e1 ^ ninf)', exp_bivector(-0.5 * (e1 ^ ninf))),
    ('n0 * ninf', n0 * ninf),
    ('ps', PS),
    ('e3', e3),
    ('e4', e4),
    ('exp(-pi/4 * e12)', R),
    ('exp(0.5 * log(2) * n0 ^ ninf) >>> point(1, 2)', sandwich(D, point(1, 2))),
    ('point(0.001, 0)', point(0.001, 0)),
    ('point(0.1, 0.2)', point(0.1, 0.2)),
]:
    display.append({'source': source, 'diagonal': diagonal_text(value), 'null': null_frame_text(value),
                    'value': clean(coefficients(value))})

frame = [{'blade': blade_text(b[2]) or 'e', 'value': clean(coefficients(b[3]))} for b in FRAME_BLADES]


def ts(entries):
    """One entry per line, so that a regeneration changes only the lines it must."""
    if not entries:
        return '[]'
    return '[\n' + ''.join('  ' + json.dumps(e, ensure_ascii=False) + ',\n' for e in entries) + ']'


KINDS = ['scalar', 'point', 'point-at-infinity', 'circle', 'imaginary-circle', 'line', 'line-at-infinity',
         'point-pair', 'imaginary-point-pair', 'tangent', 'flat-point', 'direction', 'pair-at-infinity',
         'pseudoscalar', 'rotor', 'translator', 'dilator', 'motor', 'even-versor', 'odd-versor', 'multivector']
assert {e['kind'] for e in interpretation} == set(KINDS), set(KINDS) ^ {e['kind'] for e in interpretation}

sys.stdout.write(f"""/**
 * Reference fixtures of the CGA(2) convention, version 1.
 *
 * Generated by `scripts/cga2-reference-fixtures.py` with Kingdon {kingdon.__version__}
 * (numpy {numpy.__version__}, sympy {sympy.__version__}, Python {platform.python_version()}),
 * an implementation independent of GAMUT and of its engine backend (CGA-006).
 * Do not edit by hand: change the specification, then regenerate.
 *
 * Coefficients follow the canonical storage order `e, e1, e2, e3, e4, e12,
 * e13, e14, e23, e24, e34, e123, e124, e134, e234, e1234`
 * (`docs/specifications/cga-conventions.md`).
 */

export const CGA2_BASIS = {json.dumps(BASIS)} as const

/** Sixteen coefficients in the order of `CGA2_BASIS`. */
export type Cga2Coefficients = readonly number[]

export type Cga2OperationFixture = Readonly<{{
  id: string
  source: string
  expected: Cga2Coefficients
  note?: string
}}>

/** The entities and versor kinds of section 10.2. */
export type Cga2Kind =
{chr(10).join(f"  | '{k}'" for k in KINDS)}

export type Cga2InterpretationFixture = Readonly<{{
  id: string
  source: string
  kind: Cga2Kind
  form?: 'direct' | 'dual'
  value: Cga2Coefficients
  /** Natural normalization (section 7); absent when unavailable. */
  normalized?: Cga2Coefficients
  position?: readonly number[]
  centre?: readonly number[]
  squaredRadius?: number
  weight?: number
  equation?: readonly number[]
  points?: readonly (readonly number[])[]
  direction?: readonly number[]
}}>

export type Cga2DisplayFixture = Readonly<{{ source: string; diagonal: string; null: string; value: Cga2Coefficients }}>

/** Section 11: the blades of the null frame, as canonical coefficients. */
export const CGA2_NULL_FRAME: readonly Readonly<{{ blade: string; value: Cga2Coefficients }}>[] = {ts(frame)}

export const CGA2_OPERATION_FIXTURES: readonly Cga2OperationFixture[] = {ts(operations)}

export const CGA2_INTERPRETATION_FIXTURES: readonly Cga2InterpretationFixture[] = {ts(interpretation)}

export const CGA2_DISPLAY_FIXTURES: readonly Cga2DisplayFixture[] = {ts(display)}
""")
