import Algebra from 'ganja.js'
import { describe, expect, it } from 'vitest'
import {
  CGA2_BASIS,
  CGA2_DISPLAY_FIXTURES,
  CGA2_INTERPRETATION_FIXTURES,
  CGA2_NULL_FRAME,
  CGA2_OPERATION_FIXTURES,
  type Cga2Coefficients,
} from './cga2ReferenceFixtures'

/*
 * Cross-checks the fixtures, computed with Kingdon by
 * `scripts/cga2-reference-fixtures.py`, against ganja.js `Cl(3,1)`, the
 * library the future engine is expected to wrap. The library is evidence, not
 * authority: the products are ganja's, and every formula of the convention
 * (duality, regressive product, sandwich, constructors) is written out here
 * from `docs/specifications/cga-conventions.md`. The exponential is checked
 * against the power series.
 */

const Cga2 = Algebra({ p: 3, q: 1, r: 0, baseType: Float64Array })
type Value = InstanceType<typeof Cga2>

const value = (coefficients: Cga2Coefficients): Value => new Cga2(coefficients)
const blade = (name: (typeof CGA2_BASIS)[number]): Value => {
  const coefficients = new Array<number>(16).fill(0)
  coefficients[CGA2_BASIS.indexOf(name)] = 1
  return value(coefficients)
}
const scalar = (s: number): Value => value([s, ...new Array<number>(15).fill(0)])
const coefficientsOf = (v: Value): number[] => Array.from(v as Iterable<number>)

const add = (...values: Value[]): Value => values.reduce((a, b) => a.Add(b))
const scale = (s: number, v: Value): Value => v.Scale(s)
const mul = (a: Value, b: Value): Value => a.Mul(b)
const wedge = (a: Value, b: Value): Value => a.Wedge(b)
const reverse = (a: Value): Value => a.Reverse

const [e1, e2, e3, e4, e12, ps] = (['e1', 'e2', 'e3', 'e4', 'e12', 'e1234'] as const).map(blade)
const n0 = scale(0.5, add(e4, scale(-1, e3)))
const ninf = add(e3, e4)

// Section 5: `!A = A * ps`; `A & B = !((!A) ^ (!B))`.
const dual = (a: Value): Value => mul(a, ps)
const regressive = (a: Value, b: Value): Value => dual(wedge(dual(a), dual(b)))
// Section 6: `V >>> A = V * A * ~V`.
const sandwich = (v: Value, a: Value): Value => mul(mul(v, a), reverse(v))
// Section 9: constructors.
const point = (x: number, y: number): Value =>
  add(n0, scale(x, e1), scale(y, e2), scale(0.5 * (x * x + y * y), ninf))
const circle = (x: number, y: number, r: number): Value =>
  scale(-1, mul(add(point(x, y), scale(-0.5 * r * r, ninf)), ps))
const line = (a: number, b: number, c: number): Value =>
  scale(-1, mul(add(scale(a, e1), scale(b, e2), scale(-c, ninf)), ps))
const grade0 = (a: Value): Value => scalar(coefficientsOf(a)[0])

/** The power series of section 8, to measure the closed form against. */
function seriesExp(x: Value): Value {
  let sum = scalar(1)
  let term = scalar(1)
  for (let k = 1; k < 60; k += 1) {
    term = scale(1 / k, mul(term, x))
    sum = add(sum, term)
  }
  return sum
}

const bivector = (...terms: [number, Value][]): Value => add(...terms.map(([s, v]) => scale(s, v)))
const unitCircle = circle(0, 0, 1)

const COMPUTED: Record<string, () => Value> = {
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
  'n0-inner-ninf': () => grade0(mul(n0, ninf)),
  'n0-times-ninf': () => mul(n0, ninf),
  'n0-wedge-ninf': () => wedge(n0, ninf),
  'ninf-times-n0': () => mul(ninf, n0),
  ...Object.fromEntries(CGA2_BASIS.map((name) => [`dual-${name}`, () => dual(blade(name))])),
  'double-dual': () => dual(dual(add(e1, scale(2, mul(e2, e3))))),
  'point-0-0': () => point(0, 0),
  'point-1-2': () => point(1, 2),
  'point--3-0.5': () => point(-3, 0.5),
  'point-is-null': () => mul(point(1, 2), point(1, 2)),
  'point-weight': () => scale(-1, grade0(mul(ninf, point(1, 2)))),
  'point-distance': () => grade0(mul(point(1, 2), point(4, 6))),
  pair: () => wedge(point(0, 0), point(1, 0)),
  'circle-three-points': () => wedge(wedge(point(0, 0), point(2, 0)), point(0, 2)),
  'circle-centre-radius': () => circle(1, 1, Math.SQRT2),
  'circle-dual': () => dual(wedge(wedge(point(0, 0), point(2, 0)), point(0, 2))),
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
  rotor: () => seriesExp(scale(-Math.PI / 4, e12)),
  'rotor-action': () => sandwich(seriesExp(scale(-Math.PI / 4, e12)), point(1, 0)),
  translator: () => seriesExp(scale(-0.5, wedge(add(scale(3, e1), scale(-1, e2)), ninf))),
  'translator-action': () =>
    sandwich(seriesExp(scale(-0.5, wedge(add(scale(3, e1), scale(-1, e2)), ninf))), point(1, 2)),
  dilator: () => seriesExp(scale(0.5 * Math.log(2), wedge(n0, ninf))),
  'dilator-action': () => sandwich(seriesExp(scale(0.5 * Math.log(2), wedge(n0, ninf))), point(1, 2)),
  'rotation-about-point': () => {
    const shift = seriesExp(scale(-0.5, wedge(e1, ninf)))
    const centred = sandwich(shift, e12)
    const bivectorPart = value(coefficientsOf(centred).map((c, i) => (i >= 5 && i <= 10 ? c : 0)))
    return sandwich(seriesExp(scale(-Math.PI / 4, bivectorPart)), point(2, 0))
  },
  'exp-general-bivector': () =>
    seriesExp(bivector([0.7, e12], [0.3, wedge(n0, ninf)], [0.2, wedge(add(e1, scale(2, e2)), ninf)])),
  'inversion-dual-circle': () => sandwich(add(n0, scale(-0.5, ninf)), point(2, 0)),
  'inversion-direct-circle': () => sandwich(unitCircle, point(2, 0)),
  'reflection-dual-line': () => sandwich(add(e1, ninf), point(0, 0)),
}

const expectClose = (actual: readonly number[], expected: Cga2Coefficients, label: string) => {
  expected.forEach((coefficient, index) => {
    expect(actual[index], `${label}: ${CGA2_BASIS[index]}`).toBeCloseTo(coefficient, 10)
  })
}

describe('CGA(2) reference fixtures, convention version 1', () => {
  it('shares the canonical basis order with ganja.js', () => {
    expect(Cga2.describe().basis).toEqual(['1', ...CGA2_BASIS.slice(1)])
  })

  it('computes every operation fixture with the products of ganja.js', () => {
    const missing = CGA2_OPERATION_FIXTURES.filter((fixture) => !(fixture.id in COMPUTED))
    expect(missing.map((fixture) => fixture.id)).toEqual([])
    for (const fixture of CGA2_OPERATION_FIXTURES) {
      expectClose(coefficientsOf(COMPUTED[fixture.id]()), fixture.expected, fixture.id)
    }
  })

  it('builds the null frame from n0, e1, e2 and ninf by outer products', () => {
    const factors: Record<string, Value> = { n0, e1, e2, ninf }
    for (const { blade: text, value: expected } of CGA2_NULL_FRAME) {
      const names = text === 'e' ? [] : text.split('^').flatMap((part) => (part === 'e12' ? ['e1', 'e2'] : [part]))
      const built = names.reduce<Value>((acc, name) => wedge(acc, factors[name]), scalar(1))
      expectClose(coefficientsOf(built), expected, text)
    }
  })

  it('keeps each interpretation value equal to its operation fixture where both exist', () => {
    const bySource = new Map(CGA2_OPERATION_FIXTURES.map((fixture) => [fixture.source, fixture.expected]))
    for (const fixture of CGA2_INTERPRETATION_FIXTURES) {
      const expected = bySource.get(fixture.source)
      if (expected) expectClose(fixture.value, expected, fixture.id)
    }
  })

  it('writes the display fixtures with the frame symbols only', () => {
    for (const fixture of CGA2_DISPLAY_FIXTURES) {
      expect(fixture.null).not.toMatch(/e[34]/)
      expect(fixture.diagonal).not.toMatch(/n0|ninf/)
    }
  })
})
