import { CGA2_BASIS } from '../algebra/cga2ReferenceFixtures'

/*
 * How each CGA(2) reference fixture is computed, written once over the
 * operations of the convention. The fixture test runs these recipes on
 * ganja.js with the formulas written out, and the engine's conformance suite
 * runs them on the engine, so that both answer the same questions.
 */

/** The operations a recipe uses, for a value type `V`. */
export type Cga2Operations<V> = Readonly<{
  scalar(value: number): V
  blade(name: string): V
  n0: V
  ninf: V
  ps: V
  add(...values: V[]): V
  scale(factor: number, value: V): V
  mul(left: V, right: V): V
  wedge(left: V, right: V): V
  reverse(value: V): V
  dual(value: V): V
  regressive(left: V, right: V): V
  sandwich(versor: V, value: V): V
  exp(value: V): V
  grade(value: V, k: number): V
  inverse(value: V): V
  norm(value: V): V
  point(x: number, y: number): V
  circle(x: number, y: number, r: number): V
  line(a: number, b: number, c: number): V
}>

export type Cga2Recipes<V> = Readonly<{
  operations: Readonly<Record<string, () => V>>
  interpretations: Readonly<Record<string, () => V>>
  displays: Readonly<Record<string, () => V>>
}>

export function cga2Recipes<V>(algebra: Cga2Operations<V>): Cga2Recipes<V> {
  const { scalar, blade, n0, ninf, ps, add, scale, mul, wedge, reverse, dual, regressive, sandwich, exp, grade } =
    algebra
  const { inverse, norm, point, circle, line } = algebra
  const [e1, e2, e3, e4, e12, e34] = ['e1', 'e2', 'e3', 'e4', 'e12', 'e34'].map(blade)
  // Section 4, for a vector `a` and a blade `b` of grade k.
  const contract = (a: V, b: V, k: number) => grade(mul(a, b), k - 1)
  const dualCircle = (x: number, y: number, r: number) => add(point(x, y), scale(-0.5 * r * r, ninf))
  const dualLine = (a: number, b: number, c: number) => add(scale(a, e1), scale(b, e2), scale(-c, ninf))
  const unitCircle = circle(0, 0, 1)
  const rotor = exp(scale(-Math.PI / 4, e12))
  const translator = exp(scale(-0.5, wedge(add(scale(3, e1), scale(-1, e2)), ninf)))
  const dilator = exp(scale(0.5 * Math.log(2), wedge(n0, ninf)))
  const rotate30 = exp(scale(-Math.PI / 12, e12))
  const general = add(scale(0.7, e12), scale(0.3, wedge(n0, ninf)), scale(0.2, wedge(add(e1, scale(2, e2)), ninf)))
  const [p00, p20, p02] = [point(0, 0), point(2, 0), point(0, 2)]

  const operations: Record<string, () => V> = {
    'generator-square-e1': () => mul(e1, e1),
    'generator-square-e3': () => mul(e3, e3),
    'generator-square-e4': () => mul(e4, e4),
    'anticommute-e34': () => mul(e3, e4),
    'anticommute-e43': () => mul(e4, e3),
    pseudoscalar: () => ps,
    'pseudoscalar-square': () => mul(ps, ps),
    n0: () => n0,
    ninf: () => ninf,
    'n0-square': () => mul(n0, n0),
    'ninf-square': () => mul(ninf, ninf),
    'n0-inner-ninf': () => grade(mul(n0, ninf), 0),
    'n0-times-ninf': () => mul(n0, ninf),
    'n0-wedge-ninf': () => wedge(n0, ninf),
    'ninf-times-n0': () => mul(ninf, n0),
    ...Object.fromEntries(CGA2_BASIS.map((name) => [`dual-${name}`, () => dual(blade(name))])),
    'double-dual': () => dual(dual(add(e1, scale(2, mul(e2, e3))))),
    'point-0-0': () => point(0, 0),
    'point-1-2': () => point(1, 2),
    'point--3-0.5': () => point(-3, 0.5),
    'point-is-null': () => mul(point(1, 2), point(1, 2)),
    'point-weight': () => scale(-1, grade(mul(ninf, point(1, 2)), 0)),
    'point-distance': () => grade(mul(point(1, 2), point(4, 6)), 0),
    pair: () => wedge(point(0, 0), point(1, 0)),
    'circle-three-points': () => wedge(wedge(p00, p20), p02),
    'circle-centre-radius': () => circle(1, 1, Math.SQRT2),
    'circle-dual': () => dual(wedge(wedge(p00, p20), p02)),
    'line-two-points': () => wedge(wedge(point(0, 0), point(1, 0)), ninf),
    'line-equation': () => line(0, 1, 0),
    'line-equation-general': () => line(1, 1, -2),
    'line-dual': () => dual(line(1, 1, -2)),
    'line-through-points': () => wedge(wedge(point(2, 0), point(3, -1)), ninf),
    'flat-point': () => wedge(point(3, -1), ninf),
    'incidence-on-circle': () => wedge(point(2, 2), circle(1, 1, Math.SQRT2)),
    'incidence-off-circle': () => wedge(point(0, 1), circle(1, 1, Math.SQRT2)),
    'meet-circle-line-real': () => regressive(unitCircle, line(0, 1, -0.5)),
    'meet-circle-line-imaginary': () => regressive(unitCircle, line(0, 1, -2)),
    'meet-circles': () => regressive(unitCircle, circle(1, 0, 1)),
    'meet-lines': () => regressive(line(1, 0, 0), line(0, 1, -1)),
    rotor: () => rotor,
    'rotor-action': () => sandwich(rotor, point(1, 0)),
    translator: () => translator,
    'translator-action': () => sandwich(translator, point(1, 2)),
    dilator: () => dilator,
    'dilator-action': () => sandwich(dilator, point(1, 2)),
    // The source `exp(-pi/4 * (T >>> e12))`, without any grade projection.
    'rotation-about-point': () =>
      sandwich(exp(scale(-Math.PI / 4, sandwich(exp(scale(-0.5, wedge(e1, ninf))), e12))), point(2, 0)),
    'exp-general-bivector': () => exp(general),
    'inversion-dual-circle': () => sandwich(add(n0, scale(-0.5, ninf)), point(2, 0)),
    'inversion-direct-circle': () => sandwich(unitCircle, point(2, 0)),
    'reflection-dual-line': () => sandwich(add(e1, ninf), point(0, 0)),
    'permuted-blade': () => mul(e4, e3),
    'left-contraction': () => contract(e1, e12, 2),
    'left-contraction-ninf-pair': () => contract(ninf, wedge(point(0, 0), point(1, 0)), 2),
    'inner-vector-bivector': () => grade(mul(e1, e12), 1),
    reverse: () => reverse(add(scalar(1), e1, e12, blade('e123'), ps)),
    'inverse-ps': () => inverse(ps),
    'inverse-e4': () => inverse(e4),
    power: () => mul(add(e1, e4), add(e1, e4)),
    'power-circle': () => mul(unitCircle, unitCircle),
    'norm-point': () => norm(point(1, 2)),
    'norm-dual-circle': () => norm(scale(2, dualCircle(1, 1, 3))),
    'norm-line': () => norm(line(3, 4, -5)),
  }

  const interpretations: Record<string, () => V> = {
    zero: () => scalar(0),
    scalar: () => scalar(2.5),
    point: () => point(1, 2),
    'weighted-point': () => scale(2, point(-1, 3)),
    'negative-weight-point': () => scale(-1, point(1, 2)),
    'point-at-infinity': () => ninf,
    'dual-circle': () => dualCircle(1, 1, 2),
    'negative-dual-circle': () => scale(-1, dualCircle(1, 1, 2)),
    'dual-imaginary-circle': () => add(point(1, 1), scale(2, ninf)),
    'dual-line': () => dualLine(1, 1, 2),
    'scaled-dual-line': () => scale(2, dualLine(1, 1, 2)),
    circle: () => wedge(wedge(p00, p20), p02),
    'circle-clockwise': () => wedge(wedge(p00, p02), p20),
    'circle-constructor': () => circle(1, 2, 3),
    'circle-negative-radius': () => circle(1, 2, -3),
    'circle-radius-zero': () => circle(1, 2, 0),
    'imaginary-circle': () => scale(-1, mul(add(point(0, 0), scale(0.5, ninf)), ps)),
    'direct-circle-computed-centre': () => scale(-1, dual(dualCircle(1, 2, 3))),
    line: () => line(1, 1, -2),
    'scaled-line': () => scale(3, line(1, 1, -2)),
    'line-at-infinity': () => mul(ninf, ps),
    'point-pair': () => wedge(point(0, 0), point(1, 0)),
    'point-pair-reversed': () => wedge(point(1, 0), point(0, 0)),
    'meet-circle-line': () => regressive(unitCircle, line(0, 1, -0.5)),
    'imaginary-point-pair': () => regressive(unitCircle, line(0, 1, -2)),
    tangent: () => regressive(unitCircle, circle(2, 0, 1)),
    'tangent-line': () => regressive(unitCircle, line(0, 1, -1)),
    'flat-point': () => wedge(point(3, -1), ninf),
    'flat-point-reversed': () => wedge(ninf, point(1, 2)),
    'flat-point-origin': () => wedge(n0, ninf),
    'meet-lines': () => regressive(line(1, 0, 0), line(0, 1, -1)),
    direction: () => wedge(add(e1, scale(2, e2)), ninf),
    'meet-parallel-lines': () => regressive(line(0, 1, 0), line(0, 1, -1)),
    'concentric-circles': () => regressive(circle(1, 2, 1), circle(1, 2, 2)),
    'pair-at-infinity-scaled': () => scale(1.5, e12),
    'half-turn': () => exp(scale(-Math.PI / 2, e12)),
    pseudoscalar: () => ps,
    rotor: () => rotor,
    translator: () => translator,
    dilator: () => dilator,
    motor: () => mul(rotor, translator),
    'even-versor': () => exp(general),
    'odd-versor': () => mul(mul(add(e1, ninf), add(n0, scale(-0.5, ninf))), add(e2, ninf)),
    'not-a-blade': () => add(e12, e34),
    multivector: () => add(scalar(1), e1),
    'far-point': () => sandwich(rotate30, point(1000, 0)),
    'very-far-point': () => point(100000, 0),
    'far-circle': () => circle(1000, 0, 500),
    'small-circle-at-100': () => sandwich(rotate30, circle(100, 0, 0.01)),
    'small-circle-at-1000': () => circle(1000, 0, 0.1),
  }

  const displays: Record<string, () => V> = {
    'point(1, 2)': () => point(1, 2),
    'point(0, 0) ^ point(1, 0)': () => wedge(point(0, 0), point(1, 0)),
    'point(0, 0) ^ point(1, 0) ^ point(0, 1)': () => wedge(wedge(point(0, 0), point(1, 0)), point(0, 1)),
    'point(0, 0) ^ point(1, 0) ^ ninf': () => wedge(wedge(point(0, 0), point(1, 0)), ninf),
    'exp(-0.5 * e1 ^ ninf)': () => exp(scale(-0.5, wedge(e1, ninf))),
    'n0 * ninf': () => mul(n0, ninf),
    ps: () => ps,
    e3: () => e3,
    e4: () => e4,
    'exp(-pi/4 * e12)': () => rotor,
    'exp(0.5 * log(2) * n0 ^ ninf) >>> point(1, 2)': () => sandwich(dilator, point(1, 2)),
    'point(0.001, 0)': () => point(0.001, 0),
    'point(0.1, 0.2)': () => point(0.1, 0.2),
  }

  return { operations, interpretations, displays }
}

const BOUND = 64 * Number.EPSILON

/**
 * The comparison of CGA convention section 12 (VGA section 10), coefficient
 * by coefficient; `widen` scales it for read-outs (section 10.3). A value
 * built by several products of large coefficients, such as a point 1000 units
 * from the origin, cancels terms of the size of its largest coefficient, so
 * its bound may also be taken relative to that coefficient.
 */
export function closeEnough(actual: readonly number[], expected: readonly number[], widen = 1): string | null {
  if (actual.length !== expected.length) return `${actual.length} coefficients against ${expected.length}`
  const size = Math.max(...actual.map(Math.abs), ...expected.map(Math.abs), 0)
  for (let index = 0; index < expected.length; index += 1) {
    const [a, e] = [actual[index], expected[index]]
    const gap = Math.abs(a - e) / widen
    if (gap > BOUND + BOUND * Math.max(Math.abs(a), Math.abs(e)) && gap > BOUND + BOUND * size) {
      return `[${index}]: ${a} against ${e}`
    }
  }
  return null
}
