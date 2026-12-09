import Algebra from 'ganja.js'
import { describe, expect, it } from 'vitest'
import { cga2Recipes, closeEnough, type Cga2Operations } from '../test/cga2FixtureRecipes'
import {
  CGA2_BASIS,
  CGA2_DISPLAY_FIXTURES,
  CGA2_INTERPRETATION_FIXTURES,
  CGA2_NULL_FRAME,
  CGA2_OPERATION_FIXTURES,
  type Cga2Coefficients,
  type Cga2InterpretationFixture,
  type Cga2Kind,
} from './cga2ReferenceFixtures'

/*
 * Cross-checks the fixtures, computed with Kingdon by
 * `scripts/cga2-reference-fixtures.py`, against ganja.js `Cl(3,1)`, the
 * library the engine wraps. The library is evidence, not authority: the
 * products are ganja's, and every formula of the convention (duality,
 * regressive product, sandwich, constructors, classification) is written out
 * here again from `docs/specifications/cga-conventions.md`, independently of
 * the generator and of the engine. The exponential is the power series.
 */

const Cga2 = Algebra({ p: 3, q: 1, r: 0, baseType: Float64Array })
type Value = InstanceType<typeof Cga2>
type BladeName = (typeof CGA2_BASIS)[number]

const value = (coefficients: Cga2Coefficients): Value => new Cga2(coefficients)
const blade = (name: string): Value => {
  const coefficients = new Array<number>(16).fill(0)
  coefficients[CGA2_BASIS.indexOf(name as BladeName)] = 1
  return value(coefficients)
}
const scalar = (s: number): Value => value([s, ...new Array<number>(15).fill(0)])
const coefficientsOf = (v: Value): number[] => Array.from(v as Iterable<number>)
const coefficient = (v: Value, name: BladeName): number => coefficientsOf(v)[CGA2_BASIS.indexOf(name)]

const add = (...values: Value[]): Value => values.reduce((a, b) => a.Add(b))
const scale = (s: number, v: Value): Value => v.Scale(s)
const mul = (a: Value, b: Value): Value => a.Mul(b)
const wedge = (a: Value, b: Value): Value => a.Wedge(b)
const reverse = (a: Value): Value => a.Reverse

const GRADE = CGA2_BASIS.map((name) => (name === 'e' ? 0 : name.length - 1))
const grade = (a: Value, k: number): Value => value(coefficientsOf(a).map((c, i) => (GRADE[i] === k ? c : 0)))
const scalarPart = (a: Value): number => coefficientsOf(a)[0]
const largest = (c: readonly number[]): number => c.reduce((m, x) => Math.max(m, Math.abs(x)), 0)

const [e1, e2, e3, e4, e12, e34, ps] = ['e1', 'e2', 'e3', 'e4', 'e12', 'e34', 'e1234'].map(blade)
const n0 = scale(0.5, add(e4, scale(-1, e3)))
const ninf = add(e3, e4)

// Section 5: `!A = A * ps`; `A & B = !((!A) ^ (!B))`.
const dual = (a: Value): Value => mul(a, ps)
// Section 9: constructors.
const point = (x: number, y: number): Value => add(n0, scale(x, e1), scale(y, e2), scale(0.5 * (x * x + y * y), ninf))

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

const GANJA: Cga2Operations<Value> = {
  scalar,
  blade,
  n0,
  ninf,
  ps,
  add,
  scale,
  mul,
  wedge,
  reverse,
  dual,
  regressive: (a, b) => dual(wedge(dual(a), dual(b))),
  // Section 6: `V >>> A = V * A * ~V`.
  sandwich: (v, a) => mul(mul(v, a), reverse(v)),
  exp: seriesExp,
  grade,
  inverse: (a) => scale(1 / scalarPart(mul(a, reverse(a))), reverse(a)),
  // Section 7: `sqrt(abs(<A * cliffordConjugate(A)>0))`.
  norm: (a) => {
    const conjugate = value(coefficientsOf(a).map((c, i) => (GRADE[i] === 1 || GRADE[i] === 2 ? -c : c)))
    return scalar(Math.sqrt(Math.abs(scalarPart(mul(a, conjugate)))))
  },
  point,
  circle: (x, y, r) => scale(-1, mul(add(point(x, y), scale(-0.5 * r * r, ninf)), ps)),
  line: (a, b, c) => scale(-1, mul(add(scale(a, e1), scale(b, e2), scale(-c, ninf)), ps)),
}
const { operations, interpretations, displays } = cga2Recipes(GANJA)

function expectClose(actual: readonly number[], expected: readonly number[], label: string, widen = 1) {
  expect(closeEnough(actual, expected, widen), label).toBeNull()
}

// Section 10, written again from the specification.
type Reading = Omit<Cga2InterpretationFixture, 'id' | 'source' | 'value' | 'normalized'>

const weightOf = (s: Value): number => -scalarPart(mul(ninf, s))

function readVector(s: Value, size: number): Reading {
  const w = weightOf(s)
  if (Math.abs(w) > 1e-10 + 1e-12 * size) {
    const centre = [coefficient(s, 'e1') / w, coefficient(s, 'e2') / w]
    const r2 = scalarPart(mul(s, s)) / (w * w)
    const k = size / Math.abs(w)
    if (Math.abs(r2) <= 1e-10 + 1e-13 * k * k) return { kind: 'point', position: centre, weight: w }
    return { kind: r2 > 0 ? 'circle' : 'imaginary-circle', centre, squaredRadius: r2, weight: w }
  }
  const [a, b] = [coefficient(s, 'e1'), coefficient(s, 'e2')]
  // The ninf coordinate d of a e1 + b e2 + d ninf is -(n0 | s).
  const d = -scalarPart(mul(n0, s))
  if (Math.hypot(a, b) > 1e-10 + 1e-12 * size) return { kind: 'line', equation: [a, b, -d] }
  return { kind: 'point-at-infinity' }
}

function readBivector(b: Value, size: number): Reading | undefined {
  const zero = 1e-10 + 1e-12 * size
  if (Math.abs(coefficient(wedge(b, b), 'e1234')) > 1e-10 + 1e-12 * size * size) return undefined
  if (largest(coefficientsOf(wedge(b, ninf))) <= zero) {
    const s = grade(mul(n0, b), 1)
    const w = weightOf(s)
    if (Math.abs(w) > zero) {
      return { kind: 'flat-point', position: [coefficient(s, 'e1') / w, coefficient(s, 'e2') / w], weight: w }
    }
    // (x e1 + y e2) ^ ninf: x and y are the coefficients on e13 and e23.
    return { kind: 'direction', direction: [coefficient(b, 'e13'), coefficient(b, 'e23')] }
  }
  const m = grade(mul(ninf, b), 1)
  if (largest(coefficientsOf(m)) <= zero) {
    // a e12 + (p e1 + q e2) ^ ninf, about (-q / a, p / a).
    const a = coefficient(b, 'e12')
    return { kind: 'pair-at-infinity', centre: [-coefficient(b, 'e23') / a, coefficient(b, 'e13') / a], weight: a }
  }
  const square = scalarPart(mul(b, b))
  const m2 = scalarPart(mul(m, m))
  const r2 = square / m2
  const k = size / Math.sqrt(Math.abs(m2))
  const c = grade(mul(mul(b, ninf), b), 1)
  const centre = [coefficient(c, 'e1') / weightOf(c), coefficient(c, 'e2') / weightOf(c)]
  if (Math.abs(r2) <= 1e-10 + 1e-13 * k * k) return { kind: 'tangent', centre, squaredRadius: 0 }
  if (r2 < 0) return { kind: 'imaginary-point-pair', centre, squaredRadius: r2 }
  const points = [-1, 1].map((sign) => {
    const p = grade(mul(add(b, scalar(sign * Math.sqrt(square))), m), 1)
    return [coefficient(p, 'e1') / weightOf(p), coefficient(p, 'e2') / weightOf(p)]
  })
  return { kind: 'point-pair', centre, squaredRadius: r2, points }
}

function readVersor(v: Value, grades: Set<number>, size: number): Cga2Kind {
  const product = coefficientsOf(mul(v, reverse(v)))
  const tolerance = 1e-10 + 1e-6
  if (Math.abs(Math.abs(product[0]) - 1) > tolerance || largest(product.slice(1)) > tolerance) return 'multivector'
  if ([...grades].every((g) => g % 2 === 1)) return 'odd-versor'
  if (![...grades].every((g) => g % 2 === 0)) return 'multivector'
  if (grades.has(4)) return 'even-versor'
  // Split the grade-2 part on e12, n0 ^ ninf, and the rest, which must lie
  // in the plane of e1 ^ ninf and e2 ^ ninf.
  const zero = 1e-10 + 1e-12 * size
  const part = grade(v, 2)
  const rotation = Math.abs(coefficient(part, 'e12')) > zero
  const dilation = Math.abs(coefficient(part, 'e34')) > zero
  const rest = add(part, scale(-coefficient(part, 'e12'), e12), scale(-coefficient(part, 'e34'), e34))
  const translation = largest(coefficientsOf(rest)) > zero
  if (translation && largest(coefficientsOf(wedge(rest, ninf))) > zero) return 'even-versor'
  if (dilation) return rotation || translation ? 'even-versor' : 'dilator'
  if (rotation) return translation ? 'motor' : 'rotor'
  return 'translator'
}

function classify(v: Value): Reading {
  const c = coefficientsOf(v)
  const size = largest(c)
  const grades = new Set(c.flatMap((x, i) => (Math.abs(x) > 1e-10 + 1e-12 * size ? [GRADE[i]] : [])))
  const only = (g: number) => grades.size === 1 && grades.has(g)
  if (grades.size === 0 || only(0)) return { kind: 'scalar' }
  if (only(1)) {
    const read = readVector(v, size)
    return { form: ['circle', 'imaginary-circle', 'line'].includes(read.kind) ? 'dual' : 'direct', ...read }
  }
  if (only(2)) {
    const read = readBivector(v, size)
    if (read) return read
  }
  if (only(3)) {
    const read = readVector(dual(v), size)
    return { form: 'direct', ...(read.kind === 'point-at-infinity' ? { kind: 'line-at-infinity' } : read) }
  }
  if (only(4)) return { kind: 'pseudoscalar' }
  return { kind: readVersor(v, grades, size) }
}

/** Section 7: natural normalization, undefined when unavailable. */
function normalize(v: Value, read: Reading): Value | undefined {
  if (read.weight !== undefined) return scale(1 / Math.abs(read.weight), v)
  if (read.kind === 'line' && read.equation) return scale(1 / Math.hypot(read.equation[0], read.equation[1]), v)
  return undefined
}

const READ_OUTS = ['position', 'centre', 'squaredRadius', 'weight', 'equation', 'points', 'direction'] as const
const numbers = (x: unknown): number[] => [x].flat(2) as number[]

/** Reads a display text of section 11 back as a value. */
function readDisplay(text: string, bladeOf: (name: string) => Value): Value {
  const terms = text.replace(/ - /g, ' + -').split(' + ')
  return add(
    ...terms.map((term) => {
      const match = /^(-?)((?:\d+\.?\d*|\.\d+)(?:E-?\d+)?)?(.*)$/.exec(term)
      if (!match) throw new Error(`unreadable term ${term}`)
      const [, sign, number, name] = match
      const factor = (sign ? -1 : 1) * (number === undefined ? 1 : Number(number))
      return name === '' ? scalar(factor) : scale(factor, bladeOf(name))
    }),
  )
}

const nullBlade = (name: string): Value => {
  const entry = CGA2_NULL_FRAME.find((frame) => frame.blade === name)
  if (!entry) throw new Error(`no null-frame blade ${name}`)
  return value(entry.value)
}

describe('CGA(2) reference fixtures, convention version 1', () => {
  it('shares the canonical basis order with ganja.js', () => {
    expect(Cga2.describe().basis).toEqual(['1', ...CGA2_BASIS.slice(1)])
  })

  it('computes every operation fixture with the products of ganja.js', () => {
    expect(CGA2_OPERATION_FIXTURES.map((f) => f.id).sort()).toEqual(Object.keys(operations).sort())
    for (const fixture of CGA2_OPERATION_FIXTURES) {
      expectClose(coefficientsOf(operations[fixture.id]()), fixture.expected, fixture.id)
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

  it('computes every interpretation value with the products of ganja.js', () => {
    expect(CGA2_INTERPRETATION_FIXTURES.map((f) => f.id).sort()).toEqual(Object.keys(interpretations).sort())
    for (const fixture of CGA2_INTERPRETATION_FIXTURES) {
      expectClose(coefficientsOf(interpretations[fixture.id]()), fixture.value, fixture.id)
    }
  })

  it('classifies and reads every interpretation fixture by the rules of section 10', () => {
    for (const fixture of CGA2_INTERPRETATION_FIXTURES) {
      const v = interpretations[fixture.id]()
      const read = classify(v)
      // Section 10.3: a read-out divides by a weight found by cancellation
      // between coefficients as large as the value's largest one, and a
      // squared radius cancels terms of the size of its square.
      const widen = Math.max(1, largest(fixture.value))
      expect(read.kind, fixture.id).toBe(fixture.kind)
      expect(read.form, fixture.id).toBe(fixture.form)
      for (const key of READ_OUTS) {
        expect(read[key] === undefined, `${fixture.id}.${key}`).toBe(fixture[key] === undefined)
        if (read[key] !== undefined && fixture[key] !== undefined) {
          const bound = key === 'squaredRadius' ? widen * widen : widen
          expectClose(numbers(read[key]), numbers(fixture[key]), `${fixture.id}.${key}`, bound)
        }
      }
      const unit = normalize(v, read)
      expect(unit === undefined, `${fixture.id}.normalized`).toBe(fixture.normalized === undefined)
      if (unit && fixture.normalized) {
        expectClose(coefficientsOf(unit), fixture.normalized, `${fixture.id}.normalized`, widen)
      }
    }
  })

  it('covers every entity and versor kind of section 10.2', () => {
    expect(new Set(CGA2_INTERPRETATION_FIXTURES.map((f) => f.kind)).size).toBe(21)
  })

  it('reads every display text back as the value of its source', () => {
    expect(CGA2_DISPLAY_FIXTURES.map((f) => f.source).sort()).toEqual(Object.keys(displays).sort())
    for (const fixture of CGA2_DISPLAY_FIXTURES) {
      expectClose(coefficientsOf(displays[fixture.source]()), fixture.value, fixture.source)
      expectClose(coefficientsOf(readDisplay(fixture.diagonal, blade)), fixture.value, `${fixture.source}, diagonal`)
      expectClose(coefficientsOf(readDisplay(fixture.null, nullBlade)), fixture.value, `${fixture.source}, null`)
      expect(fixture.null, fixture.source).not.toMatch(/e\d*[34]/)
      expect(fixture.diagonal, fixture.source).not.toMatch(/n0|ninf/)
    }
  })
})
