"""Generate the CGA(2) reference fixtures of convention version 1.

The values come from Kingdon, an implementation independent of GAMUT and of
its engine backend (ganja.js), as CGA-006 requires. Every formula used here is
the one written in docs/specifications/cga-conventions.md; the script only
evaluates them.

Usage, from the repository root:

    python3 -m venv .venv-fixtures
    .venv-fixtures/bin/pip install kingdon==3.3.1
    .venv-fixtures/bin/python -I scripts/cga2-reference-fixtures.py > src/algebra/cga2ReferenceFixtures.ts
"""

import cmath
import json
import math

import kingdon
from kingdon import Algebra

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


# Section 10: interpretation read-outs.
def weight(v):
    return -scalar(ninf * v)


def round_vector(v):
    """Centre, squared radius and weight of a grade-1 value with a weight."""
    w = weight(v)
    c = coefficients(v)
    return (c[1] / w, c[2] / w), scalar(v * v) / (w * w), w


def pair_readout(bv):
    square = scalar(bv * bv)
    m = grade(ninf * bv, 1)
    m2 = scalar(m * m)
    centre_vector = grade(bv * ninf * bv, 1)
    cw = weight(centre_vector)
    cc = coefficients(centre_vector)
    out = {
        'centre': [cc[1] / cw, cc[2] / cw],
        'squaredRadius': square / m2,
    }
    if square > 0:
        pts = []
        for sign in (-1, 1):
            x = grade((bv + sign * math.sqrt(square)) * m, 1)
            xc = coefficients(x)
            pts.append([xc[1] / weight(x), xc[2] / weight(x)])
        out['points'] = pts
    return out


def flat_point_position(f):
    x = grade(n0 * f, 1)
    xc = coefficients(x)
    return [xc[1] / weight(x), xc[2] / weight(x)]


def clean(value):
    if isinstance(value, float):
        # Only cancellation noise is removed; every other value keeps its
        # full binary64 precision.
        return 0.0 if abs(value) < 1e-14 else value
    if isinstance(value, (list, tuple)):
        return [clean(v) for v in value]
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()}
    return value


# Null-frame coordinates (section 11): solve against the outer products of
# n0, e1, e2, ninf, in that order.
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
    if not names:
        return ''
    text = []
    euclid = [n for n in names if n in ('e1', 'e2')]
    if 'n0' in names:
        text.append('n0')
    if euclid:
        text.append('e' + ''.join(n[1] for n in euclid))
    if 'ninf' in names:
        text.append('ninf')
    return '^'.join(text)


def solve(columns, target):
    n = len(target)
    a = [[columns[j][i] for j in range(n)] + [target[i]] for i in range(n)]
    for col in range(n):
        piv = max(range(col, n), key=lambda r: abs(a[r][col]))
        a[col], a[piv] = a[piv], a[col]
        for r in range(n):
            if r != col:
                f = a[r][col] / a[col][col]
                for k in range(col, n + 1):
                    a[r][k] -= f * a[col][k]
    return [a[i][n] / a[i][i] for i in range(n)]


def number_text(v):
    if v == int(v):
        return str(int(v))
    return repr(v)


def write_terms(pairs):
    terms = []
    for value, name in pairs:
        if abs(value) < 1e-12:
            continue
        magnitude = abs(value)
        body = number_text(magnitude) if name == '' else (
            ('' if magnitude == 1 else number_text(magnitude)) + name)
        if not terms:
            terms.append(('-' if value < 0 else '') + body)
        else:
            terms.append(('- ' if value < 0 else '+ ') + body)
    return ' '.join(terms) or '0'


def null_frame_text(x):
    columns = [coefficients(b[3]) for b in FRAME_BLADES]
    coords = solve(columns, coefficients(x))
    return write_terms([(round(c, 12), blade_text(b[2])) for c, b in zip(coords, FRAME_BLADES)])


def diagonal_text(x):
    return write_terms([(round(c, 12), '' if n == 'e' else n) for c, n in zip(coefficients(x), BASIS)])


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
op('circle-centre-radius', 'circle((1, 1), sqrt(2))', circle(1, 1, math.sqrt(2)),
   'a positive multiple (1/4) of circle-three-points: same circle, same orientation')
op('circle-dual', '!(point(0, 0) ^ point(2, 0) ^ point(0, 2))', dual(P0 ^ P20 ^ P02))
op('line-two-points', 'point(0, 0) ^ point(1, 0) ^ ninf', point(0, 0) ^ point(1, 0) ^ ninf)
op('line-equation', 'line(0, 1, 0)', line(0, 1, 0), 'equal to line-two-points')
op('line-equation-general', 'line(1, 1, -2)', line(1, 1, -2))
op('line-dual', '!line(1, 1, -2)', dual(line(1, 1, -2)))
op('line-through-points', 'point(2, 0) ^ point(3, -1) ^ ninf', point(2, 0) ^ point(3, -1) ^ ninf,
   'equal to line-equation-general: line(a, b, c) = P ^ Q ^ ninf with Q = P + (b, -a)')
op('flat-point', 'point(3, -1) ^ ninf', point(3, -1) ^ ninf)
op('incidence-on-circle', 'point(2, 2) ^ circle((1, 1), sqrt(2))', point(2, 2) ^ circle(1, 1, math.sqrt(2)))
op('incidence-off-circle', 'point(0, 1) ^ circle((1, 1), sqrt(2))', point(0, 1) ^ circle(1, 1, math.sqrt(2)))

# Section 5: meets by the regressive product.
C1 = circle(0, 0, 1)
op('meet-circle-line-real', 'circle((0, 0), 1) & line(0, 1, -0.5)', regressive(C1, line(0, 1, -0.5)))
op('meet-circle-line-imaginary', 'circle((0, 0), 1) & line(0, 1, -2)', regressive(C1, line(0, 1, -2)))
op('meet-circles', 'circle((0, 0), 1) & circle((1, 0), 1)', regressive(C1, circle(1, 0, 1)))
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
op('inversion-direct-circle', 'circle((0, 0), 1) >>> point(2, 0)', sandwich(C1, point(2, 0)),
   'the same value: circle((0, 0), 1) is the dual of n0 - 0.5 * ninf, with ~C = -C')
op('reflection-dual-line', '(e1 + ninf) >>> point(0, 0)', sandwich(e1 + ninf, point(0, 0)),
   'reflection in the line x = 1: the point (2, 0) with weight -1')

# Section 10: interpretation.
interpretation = []


def interp(fixture_id, source, value, kind, **readout):
    entry = {'id': fixture_id, 'source': source, 'kind': kind}
    entry.update(clean(readout))
    entry['value'] = clean(coefficients(value))
    interpretation.append(entry)


v = point(1, 2)
c, r2, w = round_vector(v)
interp('point', 'point(1, 2)', v, 'point', form='direct', position=c, weight=w)
v = 2 * point(-1, 3)
c, r2, w = round_vector(v)
interp('weighted-point', '2 * point(-1, 3)', v, 'point', form='direct', position=c, weight=w)
v = -point(1, 2)
c, r2, w = round_vector(v)
interp('negative-weight-point', '-point(1, 2)', v, 'point', form='direct', position=c, weight=w)
interp('point-at-infinity', 'ninf', ninf, 'point-at-infinity')
v = dual_circle(1, 1, 2)
c, r2, w = round_vector(v)
interp('dual-circle', 'point(1, 1) - 2 * ninf', v, 'circle', form='dual', centre=c, squaredRadius=r2, weight=w)
v = point(1, 1) + 2 * ninf
c, r2, w = round_vector(v)
interp('dual-imaginary-circle', 'point(1, 1) + 2 * ninf', v, 'imaginary-circle', form='dual', centre=c,
       squaredRadius=r2, weight=w)
interp('dual-line', 'e1 + e2 - 2 * ninf', dual_line(1, 1, 2), 'line', form='dual', equation=[1, 1, 2])
v = P0 ^ P20 ^ P02
c, r2, w = round_vector(dual(v))
interp('circle', 'point(0, 0) ^ point(2, 0) ^ point(0, 2)', v, 'circle', form='direct', centre=c,
       squaredRadius=r2, weight=w)
v = P0 ^ P02 ^ P20
c, r2, w = round_vector(dual(v))
interp('circle-clockwise', 'point(0, 0) ^ point(0, 2) ^ point(2, 0)', v, 'circle', form='direct', centre=c,
       squaredRadius=r2, weight=w)
v = -((point(0, 0) + 0.5 * ninf) * PS)
c, r2, w = round_vector(dual(v))
interp('imaginary-circle', '-((point(0, 0) + 0.5 * ninf) * ps)', v, 'imaginary-circle', form='direct',
       centre=c, squaredRadius=r2, weight=w)
v = line(1, 1, -2)
dl = coefficients(dual(v))
interp('line', 'line(1, 1, -2)', v, 'line', form='direct', equation=[dl[1], dl[2], -(dl[3] + dl[4]) / 2])
v = point(0, 0) ^ point(1, 0)
interp('point-pair', 'point(0, 0) ^ point(1, 0)', v, 'point-pair', **pair_readout(v))
v = regressive(C1, line(0, 1, -2))
interp('imaginary-point-pair', 'circle((0, 0), 1) & line(0, 1, -2)', v, 'imaginary-point-pair', **pair_readout(v))
v = regressive(C1, circle(2, 0, 1))
interp('tangent', 'circle((0, 0), 1) & circle((2, 0), 1)', v, 'tangent', **{k: x for k, x in pair_readout(v).items() if k != 'points'})
interp('line-at-infinity', 'ninf * ps', ninf * PS, 'line-at-infinity')
v = point(3, -1) ^ ninf
interp('flat-point', 'point(3, -1) ^ ninf', v, 'flat-point', position=flat_point_position(v))
v = (e1 + 2 * e2) ^ ninf
interp('direction', '(e1 + 2e2) ^ ninf', v, 'direction', direction=[1, 2])
interp('rotor', 'exp(-pi/4 * e12)', R, 'rotor')
interp('translator', 'exp(-0.5 * (3e1 - e2) ^ ninf)', T, 'translator')
interp('dilator', 'exp(0.5 * log(2) * n0 ^ ninf)', D, 'dilator')
interp('motor', 'exp(-pi/4 * e12) * exp(-0.5 * (3e1 - e2) ^ ninf)', R * T, 'motor')
interp('even-versor', 'exp(0.7e12 + 0.3 * n0 ^ ninf + 0.2 * (e1 + 2e2) ^ ninf)', exp_bivector(mixed), 'even-versor')
odd = (e1 + ninf) * (n0 - 0.5 * ninf) * (e2 + ninf)
interp('odd-versor', '(e1 + ninf) * (n0 - 0.5 * ninf) * (e2 + ninf)', odd, 'odd-versor')
interp('half-turn', 'e12', e1 * e2, 'rotor')
interp('pseudoscalar', 'ps', PS, 'pseudoscalar')
interp('multivector', '1 + e1', ONE + e1, 'multivector')

# Section 11: display in the null frame.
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
]:
    display.append({'source': source, 'diagonal': diagonal_text(value), 'null': null_frame_text(value)})

frame = [{'blade': blade_text(b[2]) or 'e', 'value': clean(coefficients(b[3]))} for b in FRAME_BLADES]


def ts(value):
    return json.dumps(value, ensure_ascii=False)


print(f"""/**
 * Reference fixtures of the CGA(2) convention, version 1.
 *
 * Generated by `scripts/cga2-reference-fixtures.py` with Kingdon {kingdon.__version__},
 * an implementation independent of GAMUT and of its engine backend (CGA-006).
 * Do not edit by hand: change the specification, then regenerate.
 *
 * Coefficients follow the canonical storage order `e, e1, e2, e3, e4, e12,
 * e13, e14, e23, e24, e34, e123, e124, e134, e234, e1234`
 * (`docs/specifications/cga-conventions.md`).
 */

export const CGA2_BASIS = {ts(BASIS)} as const

export type Cga2Coefficients = readonly number[]

export type Cga2OperationFixture = Readonly<{{
  id: string
  source: string
  expected: Cga2Coefficients
  note?: string
}}>

export type Cga2InterpretationFixture = Readonly<{{
  id: string
  source: string
  kind: string
  form?: 'direct' | 'dual'
  value: Cga2Coefficients
  position?: readonly number[]
  centre?: readonly number[]
  squaredRadius?: number
  weight?: number
  equation?: readonly number[]
  points?: readonly (readonly number[])[]
  direction?: readonly number[]
}}>

export type Cga2DisplayFixture = Readonly<{{ source: string; diagonal: string; null: string }}>

/** Section 11: the blades of the null frame, as canonical coefficients. */
export const CGA2_NULL_FRAME: readonly Readonly<{{ blade: string; value: Cga2Coefficients }}>[] = {ts(frame)}

export const CGA2_OPERATION_FIXTURES: readonly Cga2OperationFixture[] = {ts(operations)}

export const CGA2_INTERPRETATION_FIXTURES: readonly Cga2InterpretationFixture[] = {ts(interpretation)}

export const CGA2_DISPLAY_FIXTURES: readonly Cga2DisplayFixture[] = {ts(display)}
""")
