import { describe, expect, it } from 'vitest'
import { evaluateDocument } from '../application/evaluateDocument'
import { evaluateSource, type EvaluationState } from '../application/evaluateSource'
import { expressionDocument } from '../document/expressionDocument'
import { OPAQUE_INTERPRETATION } from '../geometry/interpretation'
import { MAX_REFERENCE_EXAMPLES } from '../language/expressionReference'
import { parseDocumentExpression, parseExpression } from '../language/parseExpression'
import { tokenize } from '../language/tokenize'
import { closeEnough } from '../test/cga2FixtureRecipes'
import { registeredSymbols, type AlgebraEngine } from './algebraEngine'
import {
  CGA2_DISPLAY_FIXTURES,
  CGA2_INTERPRETATION_FIXTURES,
  CGA2_NULL_FRAME,
  CGA2_OPERATION_FIXTURES,
} from './cga2ReferenceFixtures'
import { CGA_DEFINITION } from './cgaDefinition'
import { createCga2Engine } from './cgaEngine'
import { createPga2Engine } from './pgaEngine'

const cga = createCga2Engine()
const symbols = registeredSymbols(cga)
const context = (engine: AlgebraEngine) => ({ engine, interpretation: OPAQUE_INTERPRETATION })
const evaluate = (source: string, engine: AlgebraEngine = cga) => evaluateSource(source, context(engine))
const inspect = (state: EvaluationState | null) =>
  state?.status === 'valid' ? state.inspection : state?.status === 'invalid' ? state.diagnostic.code : state?.status

/** Evaluates rows as one document, and returns each row's inspection or diagnostic code. */
function evaluateRows(sources: readonly string[], engine: AlgebraEngine = cga) {
  const document = expressionDocument(sources.map((source, index) => ({ id: `row-${index}`, source })))
  return evaluateDocument(document, context(engine)).map((item) => inspect(item.evaluation))
}

const nullFrameValue = (blade: string) => CGA2_NULL_FRAME.find((entry) => entry.blade === blade)!.value

describe('CGA(2) registered symbols', () => {
  it('registers n0 and ninf, and nothing in the other algebras', () => {
    expect([...symbols]).toEqual(['n0', 'ninf'])
    expect(registeredSymbols(cga)).toBe(symbols)
    expect(registeredSymbols(createPga2Engine()).size).toBe(0)
  })

  it('reads n0 and ninf as one token each, before ordinary names', () => {
    const tokens = tokenize('2.5ninf + n0 - ninf2', symbols)
    expect(tokens.ok && tokens.tokens.map((token) => `${token.kind}:${token.text}`)).toEqual([
      'number:2.5', 'symbol:ninf', 'plus:+', 'symbol:n0', 'minus:-', 'identifier:ninf2', 'end:',
    ])
    const plain = tokenize('n0 + ninf')
    expect(plain.ok && plain.tokens.map((token) => token.kind)).toEqual(['identifier', 'plus', 'identifier', 'end'])
  })

  it('gives n0 and ninf the values of the convention', () => {
    for (const name of ['n0', 'ninf']) {
      const state = evaluate(name)
      expect(state.status === 'valid' && state.valueType === 'single' && state.value.coefficients).toEqual(nullFrameValue(name))
    }
    expect(inspect(evaluate('n0 * n0'))).toBe('0')
    expect(inspect(evaluate('ninf * ninf'))).toBe('0')
    expect(inspect(evaluate('n0 | ninf'))).toBe('-1')
  })

  it('distinguishes n0 ^ ninf from n0 * ninf = -1 + n0 ^ ninf', () => {
    expect(inspect(evaluate('n0 ^ ninf'))).toBe('-e34')
    expect(inspect(evaluate('n0 * ninf'))).toBe('-1 - e34')
    expect(inspect(evaluate('n0 * ninf - (-1 + n0 ^ ninf)'))).toBe('0')
  })

  it('multiplies a number written before a symbol, as before a blade', () => {
    const parsed = parseExpression('2.5ninf', symbols)
    expect(parsed.ok && parsed.expression).toMatchObject({
      kind: 'binary-expression', operator: '*', implicit: true, right: { kind: 'symbol', name: 'ninf' },
    })
    expect(inspect(evaluate('n0 + e1 + 2e2 + 2.5ninf'))).toBe(inspect(evaluate('point(1, 2)')))
  })

  it('reserves n0 and ninf against every declaration', () => {
    for (const source of ['n0 = 1', 'ninf(x) = x', 'f(n0) = n0', 'g(x, ninf) = x']) {
      const parsed = parseDocumentExpression(source, symbols)
      expect(parsed.ok ? null : parsed.diagnostic.code, source).toBe('LANG_RESERVED_NAME')
    }
    // A row that uses the declared name is refused too, rather than take the constant silently (#502).
    expect(evaluateRows(['n0 = e1', 'n0 + e2'])).toEqual(['LANG_RESERVED_NAME', 'LANG_RESERVED_NAME'])
    expect(evaluateRows(['n0 + e2'])).toEqual(['e2 - 0.5e3 + 0.5e4'])
  })

  it('refuses a name that juxtaposes symbols and blades, and suggests the outer product', () => {
    const cases: Record<string, string> = {
      n0e1: 'n0 ^ e1',
      e1n0: 'e1 ^ n0',
      n0ninf: 'n0 ^ ninf',
      e12ninf: 'e12 ^ ninf',
      n0e1ninf: 'n0 ^ e1 ^ ninf',
    }
    for (const [name, suggestion] of Object.entries(cases)) {
      const state = evaluate(`2 * ${name}`)
      expect(state.status, name).toBe('invalid')
      if (state.status !== 'invalid') continue
      expect(state.diagnostic.code, name).toBe('LANG_COMPOUND_SYMBOL')
      expect(state.diagnostic.message, name).toContain(`as in ${suggestion}.`)
      expect(state.diagnostic.span, name).toEqual({ start: 4, end: 4 + name.length })
    }
    // Names that only start like a symbol stay ordinary names.
    expect(evaluateRows(['ninf2 = 2', 'n0x = 3', 'ninf2 + n0x'])).toEqual(['2', '3', '5'])
  })

  it('keeps n0 and ninf ordinary names in PGA(2), where documents may declare them', () => {
    const pga = createPga2Engine()
    expect(evaluateRows(['n0 = e1', 'ninf = 2', 'n0 * ninf', 'n0e1 = 3'], pga)).toEqual(['e1', '2', '2e1', '3'])
    expect(inspect(evaluate('n0', pga))).toBe('LANG_UNDEFINED_NAME')
  })
})

describe('CGA(2) language against the reference fixtures', () => {
  // The left contraction `<<` is still planned (language §1), and the
  // scalar blade `e` is a property name only, in every algebra.
  const UNWRITABLE = new Set(['dual-e', 'left-contraction', 'left-contraction-ninf-pair'])

  it('evaluates the source of every fixture to its value', () => {
    const fixtures = [
      ...CGA2_OPERATION_FIXTURES.map((fixture) => ({ id: fixture.id, source: fixture.source, value: fixture.expected })),
      ...CGA2_INTERPRETATION_FIXTURES.map((fixture) => ({ id: fixture.id, source: fixture.source, value: fixture.value })),
      ...CGA2_DISPLAY_FIXTURES.map((fixture) => ({ id: fixture.source, source: fixture.source, value: fixture.value })),
    ]
    expect(fixtures.filter((fixture) => UNWRITABLE.has(fixture.id))).toHaveLength(UNWRITABLE.size)
    for (const fixture of fixtures.filter((candidate) => !UNWRITABLE.has(candidate.id))) {
      const state = evaluate(fixture.source)
      expect(state.status === 'invalid' ? state.diagnostic.message : state.status, fixture.id).toBe('valid')
      if (state.status !== 'valid' || state.valueType !== 'single') continue
      expect(closeEnough(state.value.coefficients, fixture.value), `${fixture.id}: ${fixture.source}`).toBeNull()
    }
  })

  it('reads the null-frame text of every display fixture back as its value', () => {
    for (const fixture of CGA2_DISPLAY_FIXTURES) {
      const state = evaluate(fixture.null)
      expect(state.status, fixture.null).toBe('valid')
      if (state.status !== 'valid' || state.valueType !== 'single') continue
      expect(closeEnough(state.value.coefficients, fixture.value), fixture.null).toBeNull()
    }
  })

  it('checks the arguments of the constructors', () => {
    expect(inspect(evaluate('line(0, 0, 1)'))).toBe('ALG_DOMAIN')
    expect(inspect(evaluate('point(e1, 0)'))).toBe('ALG_DOMAIN')
    expect(inspect(evaluate('circle(0, ninf, 1)'))).toBe('ALG_DOMAIN')
    expect(inspect(evaluate('circle(1, 2)'))).toBe('LANG_ARITY')
    expect(inspect(evaluate('point(1, 2, 1)'))).toBe('LANG_ARITY')
    expect(inspect(evaluate('(1, 2, 3)'))).toBe('LANG_ARITY')
    expect(inspect(evaluate('ipoint(1, 2)'))).toBe('LANG_UNSUPPORTED_FUNCTION')
    // Constructors broadcast over lists (language §11).
    expect(inspect(evaluate('circle([1, 2], 0, 1)')))
      .toBe(`[${inspect(evaluate('circle(1, 0, 1)'))}, ${inspect(evaluate('circle(2, 0, 1)'))}]`)
  })
})

describe('CGA(2) expression reference', () => {
  it('keeps every entry to one short line and at most two examples, ending with normalization', () => {
    for (const section of [...CGA_DEFINITION.generalReference, ...CGA_DEFINITION.expressionReference]) {
      for (const entry of section.entries) {
        expect(entry.examples.length, entry.syntax).toBeLessThanOrEqual(MAX_REFERENCE_EXAMPLES)
        expect(entry.meaning, entry.syntax).not.toMatch(/;/)
        expect(entry.meaning.length, entry.syntax).toBeLessThanOrEqual(90)
      }
    }
    expect(CGA_DEFINITION.algebraReference.at(-1)).toMatchObject({ name: 'Normalization', syntax: 'norm button' })
    const syntax = CGA_DEFINITION.expressionReference.flatMap((section) => section.entries.map((entry) => entry.syntax))
    expect(syntax).toEqual(expect.arrayContaining(['n0, ninf', 'n0 ^ ninf, n0 * ninf', 'point(x, y), (x, y)', 'circle(x, y, r)', 'line(a, b, c)']))
  })
})
