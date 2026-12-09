import Algebra from 'ganja.js'
import { describe, expect, it } from 'vitest'
import { evaluateDocument } from '../application/evaluateDocument'
import { evaluateSource } from '../application/evaluateSource'
import { expressionDocument } from '../document/expressionDocument'
import { ownedMultivector, type OwnedMultivector } from '../domain/multivector'
import { OPAQUE_INTERPRETATION } from '../geometry/interpretation'
import { cga2Recipes, closeEnough } from '../test/cga2FixtureRecipes'
import { AlgebraOperationError } from './algebraEngine'
import { classifyCga2 } from './cga2Classification'
import {
  CGA2_BASIS,
  CGA2_DISPLAY_FIXTURES,
  CGA2_INTERPRETATION_FIXTURES,
  CGA2_NULL_FRAME,
  CGA2_OPERATION_FIXTURES,
} from './cga2ReferenceFixtures'
import { CGA_DEFINITION } from './cgaDefinition'
import { CGA_2D_BASIS, createCga2Engine } from './cgaEngine'
import { createAlgebraRegistry } from './registry'

const engine = createCga2Engine()
const owned = (coefficients: readonly number[]) => ownedMultivector(coefficients, CGA_2D_BASIS)
const unit = (index: number) => owned(CGA_2D_BASIS.blades.map((_, position) => (position === index ? 1 : 0)))

const recipes = cga2Recipes<OwnedMultivector>({
  scalar: (value) => engine.scalar(value),
  blade: (name) => engine.basisBlade(name),
  n0: engine.constants!.get('n0')!,
  ninf: engine.constants!.get('ninf')!,
  ps: engine.pseudoscalar(),
  add: (...values) => values.reduce((left, right) => engine.add(left, right)),
  scale: (factor, value) => engine.multiply(engine.scalar(factor), value),
  mul: engine.multiply,
  wedge: engine.outer,
  reverse: engine.reverse,
  dual: engine.dual,
  regressive: engine.regressive,
  sandwich: engine.sandwich,
  exp: engine.exp,
  grade: engine.grade,
  inverse: engine.inverse,
  norm: engine.norm,
  point: (x, y) => engine.call('point', [engine.scalar(x), engine.scalar(y)]),
  circle: (x, y, r) => engine.call('circle', [engine.scalar(x), engine.scalar(y), engine.scalar(r)]),
  line: (a, b, c) => engine.call('line', [engine.scalar(a), engine.scalar(b), engine.scalar(c)]),
})

const expectClose = (actual: readonly number[], expected: readonly number[], label: string, widen = 1) =>
  expect(closeEnough(actual, expected, widen), label).toBeNull()
const largest = (values: readonly number[]) => Math.max(0, ...values.map(Math.abs))
const failure = (run: () => unknown): string | undefined => {
  try {
    run()
  } catch (error) {
    if (error instanceof AlgebraOperationError) return error.code
    throw error
  }
  return undefined
}

/** A deterministic pseudo-random value, so a failure can be replayed. */
function randomValue(seed: number, grades?: readonly number[]): OwnedMultivector {
  let state = seed
  const next = () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648 * 4 - 2
  }
  return owned(CGA_2D_BASIS.blades.map((blade) => (grades === undefined || grades.includes(blade.grade) ? next() : 0)))
}

describe('CGA(2) engine against the convention reference fixtures', () => {
  it('uses the canonical basis of the convention, with ps, n0 and ninf', () => {
    expect(engine.basis.blades.map((blade) => blade.name)).toEqual([...CGA2_BASIS])
    expect(engine.pseudoscalar().coefficients).toEqual(unit(15).coefficients)
    expect(engine.constants?.get('n0')?.coefficients).toEqual([0, 0, 0, -0.5, 0.5, ...new Array(11).fill(0)])
    expect(engine.constants?.get('ninf')?.coefficients).toEqual([0, 0, 0, 1, 1, ...new Array(11).fill(0)])
  })

  it('multiplies as ganja.js does, blade by blade and on dense values', () => {
    const Cga2 = Algebra({ p: 3, q: 1, r: 0, baseType: Float64Array })
    const backend = (value: OwnedMultivector) => new Cga2(value.coefficients)
    for (let seed = 1; seed <= 20; seed += 1) {
      const [left, right] = [randomValue(seed), randomValue(seed + 100)]
      const expected = Array.from(backend(left).Mul(backend(right)) as Iterable<number>)
      expectClose(engine.multiply(left, right).coefficients, expected, `product ${seed}`)
      const outer = Array.from(backend(left).Wedge(backend(right)) as Iterable<number>)
      expectClose(engine.outer(left, right).coefficients, outer, `outer ${seed}`)
    }
  })

  it('replays every operation fixture', () => {
    expect(CGA2_OPERATION_FIXTURES.map((fixture) => fixture.id).sort()).toEqual(Object.keys(recipes.operations).sort())
    for (const fixture of CGA2_OPERATION_FIXTURES) {
      expectClose(recipes.operations[fixture.id]().coefficients, fixture.expected, fixture.id)
    }
  })

  it('replays every interpretation value, and classifies and reads it by section 10', () => {
    for (const fixture of CGA2_INTERPRETATION_FIXTURES) {
      const value = recipes.interpretations[fixture.id]()
      expectClose(value.coefficients, fixture.value, fixture.id)
      const reading = classifyCga2(value.coefficients)
      expect(reading.kind, fixture.id).toBe(fixture.kind)
      expect(reading.form, fixture.id).toBe(fixture.form)
      // Section 10.3: read-outs divide by a weight found by cancellation.
      const widen = Math.max(1, largest(fixture.value))
      for (const key of ['position', 'centre', 'squaredRadius', 'weight', 'equation', 'points', 'direction'] as const) {
        expect(reading[key] === undefined, `${fixture.id}.${key}`).toBe(fixture[key] === undefined)
        if (reading[key] === undefined || fixture[key] === undefined) continue
        const bound = key === 'squaredRadius' ? widen * widen : widen
        expectClose([reading[key]].flat(2) as number[], [fixture[key]].flat(2) as number[], `${fixture.id}.${key}`, bound)
      }
      const normalized = engine.normalize(value)
      if (fixture.normalized === undefined) {
        expect(normalized.status, fixture.id).toBe('unavailable')
      } else {
        expect(normalized.status, fixture.id).toBe('normalized')
        expectClose(normalized.value.coefficients, fixture.normalized, `${fixture.id}.normalized`, widen)
      }
    }
  })

  it('replays every display value and declares the null and diagonal frames of section 11', () => {
    for (const fixture of CGA2_DISPLAY_FIXTURES) {
      expectClose(recipes.displays[fixture.source]().coefficients, fixture.value, fixture.source)
    }
    const frames = CGA_DEFINITION.displayFrames!
    expect(frames.defaultId).toBe('null')
    expect(frames.frames.map((frame) => frame.id)).toEqual(['null', 'diagonal'])
    const nullFrame = frames.frames[0]
    expect(nullFrame.vectors.map((vector) => vector.symbol)).toEqual(['n0', 'e1', 'e2', 'ninf'])
    expect(nullFrame.blades.map((blade) => blade.text)).toEqual(CGA2_NULL_FRAME.map((blade) => blade.blade))
    nullFrame.blades.forEach((blade, index) => expectClose(blade.value, CGA2_NULL_FRAME[index].value, blade.text))
    const diagonal = frames.frames[1]
    expect(diagonal.blades.map((blade) => blade.text)).toEqual([...CGA2_BASIS])
  })
})

describe('CGA(2) engine operations', () => {
  it('takes the exponential of every bivector in closed form, as the power series', () => {
    const series = (value: OwnedMultivector) => {
      let sum = engine.scalar(1)
      let term = engine.scalar(1)
      for (let k = 1; k < 60; k += 1) {
        term = engine.multiply(engine.scalar(1 / k), engine.multiply(term, value))
        sum = engine.add(sum, term)
      }
      return sum
    }
    for (let seed = 1; seed <= 30; seed += 1) {
      const bivector = randomValue(seed, [2])
      expectClose(engine.exp(bivector).coefficients, series(bivector).coefficients, `exp ${seed}`, 1e3)
    }
    // The square is scalar: the VGA closed forms, exactly.
    expect(engine.exp(engine.scalar(1)).coefficients[0]).toBe(Math.E)
    expect(engine.exp(engine.basisBlade('e34')).coefficients[0]).toBe(Math.cosh(1))
  })

  it('refuses what convention version 1 does not define', () => {
    const e1 = engine.basisBlade('e1')
    expect(failure(() => engine.exp(engine.add(e1, engine.basisBlade('e23'))))).toBe('ALG_UNSUPPORTED_DOMAIN')
    expect(failure(() => engine.scalarFunction('log', [engine.basisBlade('e12')]))).toBe('ALG_UNSUPPORTED_DOMAIN')
    expect(failure(() => engine.scalarFunction('sqrt', [engine.exp(engine.basisBlade('e12'))]))).toBe('ALG_UNSUPPORTED_DOMAIN')
    expect(engine.scalarFunction('sqrt', [engine.scalar(4)]).coefficients[0]).toBe(2)
    expect(failure(() => engine.call('line', [engine.scalar(0), engine.scalar(0), engine.scalar(1)]))).toBe('ALG_DOMAIN')
    expect(failure(() => engine.inverse(engine.constants!.get('ninf')!))).toBe('ALG_SINGULAR')
    expect(failure(() => engine.call('point', [e1, engine.scalar(0)]))).toBe('ALG_DOMAIN')
    expect(engine.idealNorm).toBeUndefined()
  })

  it('normalizes by the norm only when asked, and never by an ideal norm', () => {
    const point = engine.call('point', [engine.scalar(1), engine.scalar(2)])
    const doubled = engine.multiply(engine.scalar(-2), point)
    expect(engine.normalize(doubled, 'euclidean').status).toBe('unavailable')
    expect(engine.normalize(doubled, 'ideal').status).toBe('unavailable')
    const natural = engine.normalize(doubled)
    expect(natural.status).toBe('normalized')
    // The sign of the weight is kept (CGA-INT-006).
    expectClose(natural.value.coefficients, engine.negate(point).coefficients, 'natural')
    const line = engine.call('line', [engine.scalar(3), engine.scalar(4), engine.scalar(-5)])
    expect(engine.normalize(line, 'euclidean').status).toBe('normalized')
  })
})

describe('CGA(2) definition', () => {
  const registry = createAlgebraRegistry()
  registry.register(CGA_DEFINITION)
  const cga = (parameters: Record<string, unknown>) => ({
    algebraId: 'org.multivector.cga', definitionVersion: 1, conventionVersion: 1, parameters,
  })

  it('accepts dimension 2 only, by default, and no other parameter (CGA-001)', () => {
    const resolution = registry.resolve(cga({}))
    expect(resolution.status).toBe('resolved')
    if (resolution.status === 'resolved') expect(resolution.parameters).toEqual({ dimension: 2 })
    for (const dimension of [1, 3, '2', 2.5]) {
      expect(registry.resolve(cga({ dimension }))).toMatchObject({ status: 'unavailable', code: 'ALG_INVALID_PARAMETERS' })
    }
    expect(registry.resolve(cga({ dimension: 2, signature: [3, 1, 0] })))
      .toMatchObject({ status: 'unavailable', code: 'ALG_INVALID_PARAMETERS' })
  })

  it('describes the algebra from the engine, so the tables match the products', () => {
    const info = CGA_DEFINITION.info({ dimension: 2 })
    expect(info.signature).toBe('ℝ(3,1,0)')
    expect(info.blades[0]).toBe('1')
    expect(info.bladeSquares.slice(0, 5)).toEqual(['+1', '+1', '+1', '+1', '−1'])
    expect(info.bladeSquares[15]).toBe('−1')
    expect(info.cayley[3][4]).toBe('e34')
    expect(info.cayley[4][3]).toBe('−e34')
    expect(info.cayley[15][15]).toBe('−1')
  })

  it('evaluates through the language, without a geometry interpretation (CGA-005)', () => {
    const context = { engine: CGA_DEFINITION.createEngine({ dimension: 2 }, 1), interpretation: OPAQUE_INTERPRETATION }
    const inspect = (source: string) => {
      const result = evaluateSource(source, context)
      return result.status === 'valid' && result.valueType === 'single' ? result.inspection : result
    }
    expect(inspect('(1, 2)')).toBe('e1 + 2e2 + 2e3 + 3e4')
    expect(inspect('point(1, 2) | point(4, 6)')).toBe('-12.5')
    expect(inspect('point(1, 2) * point(1, 2)')).toBe('0')
    expect(inspect('ps * ps')).toBe('-1')
    expect(inspect('e43')).toBe('-e34')
    expect(evaluateSource('(1, 2, 3)', context)).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_ARITY' } })
    expect(evaluateSource('circle(1, 2)', context)).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_ARITY' } })
    expect(evaluateSource('ipoint(1, 2)', context))
      .toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_UNSUPPORTED_FUNCTION' } })
    expect(evaluateSource('1 / point(1, 2)', context)).toMatchObject({ status: 'invalid', diagnostic: { code: 'ALG_SINGULAR' } })
  })

  it('evaluates every example of its expression reference as documented', () => {
    const resolution = registry.resolve(cga({}))
    if (resolution.status !== 'resolved') throw new Error('unresolved')
    const sections = [...CGA_DEFINITION.generalReference, ...CGA_DEFINITION.expressionReference]
    const entries = [
      ...sections.flatMap((section) => section.entries),
      ...CGA_DEFINITION.algebraReference.flatMap((topic) => (topic.examples ? [{ syntax: topic.name, examples: topic.examples }] : [])),
    ]
    for (const entry of entries) {
      const document = {
        ...expressionDocument(entry.examples.map((example, index) => ({
          id: `example-${index}`,
          source: example.source,
          ...(example.positionSource === undefined ? {} : { positionSource: example.positionSource }),
        }))),
        algebra: cga({ dimension: 2 }),
      }
      const evaluated = evaluateDocument(document, { engine: resolution.engine, interpretation: OPAQUE_INTERPRETATION })
      entry.examples.forEach((example, index) => {
        const state = evaluated[index].evaluation
        // A function declaration has no value: it evaluates to its signature (#340).
        expect(['valid', 'function'], `${entry.syntax}: ${example.source}`).toContain(state?.status)
        if (example.inspection === undefined || state?.status !== 'valid') return
        expect(state.inspection, `${entry.syntax}: ${example.source}`).toBe(example.inspection)
      })
    }
  })
})
