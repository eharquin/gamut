import { describe, expect, it } from 'vitest'
import { CGA_DEFINITION } from '../algebra/cgaDefinition'
import { createCga2Engine } from '../algebra/cgaEngine'
import { PGA_DEFINITION } from '../algebra/pgaDefinition'
import { createPga2Engine } from '../algebra/pgaEngine'
import { VGA_DEFINITION } from '../algebra/vgaDefinition'
import { createVga2Engine } from '../algebra/vgaEngine'
import { fromCanonicalDocument } from '../document/canonicalDocument'
import { expressionDocument } from '../document/expressionDocument'
import { readExamples } from '../examples'
import { CGA_2D_INTERPRETATION } from '../geometry/cga2Interpretation'
import type { AnyInterpretation } from '../geometry/interpretation'
import { PGA_2D_INTERPRETATION } from '../geometry/pga2Interpretation'
import { VGA_2D_INTERPRETATION } from '../geometry/vga2Interpretation'
import { algebraSwitchQuestion, expressionsBrokenBySwitch, usesOuterOrRegressive } from './algebraSwitch'
import { evaluateDocument } from './evaluateDocument'
import type { EvaluationContext } from './evaluateSource'

const CGA: EvaluationContext = { engine: createCga2Engine(), interpretation: CGA_2D_INTERPRETATION as unknown as AnyInterpretation }
const PGA: EvaluationContext = { engine: createPga2Engine(), interpretation: PGA_2D_INTERPRETATION as unknown as AnyInterpretation }
const VGA: EvaluationContext = { engine: createVga2Engine(), interpretation: VGA_2D_INTERPRETATION as unknown as AnyInterpretation }

/** Each row's state read in `context`: its kind and read-out, or its diagnostic. */
function read(sources: readonly string[], context: EvaluationContext) {
  const document = expressionDocument(sources.map((source, index) => ({ id: `r${index}`, source })))
  return evaluateDocument(document, context).map(({ evaluation }) => evaluation)
}
const diagnostics = (sources: readonly string[], context: EvaluationContext) =>
  read(sources, context).map((state) => (state?.status === 'invalid' ? state.diagnostic : null))

/** A literal point: `point(x, y)` or a coordinate pair, named or not. */
const LITERAL_POINT = /^\s*(?:[A-Za-z_]\w*\s*=\s*)?(?:point\s*\(|\()\s*-?[\d.]+\s*,\s*-?[\d.]+\s*\)\s*$/

describe('switching a graph to CGA(2) and back (#502)', () => {
  it('keeps every literal point of the VGA(2) and PGA(2) examples at its place in CGA(2)', () => {
    let checked = 0
    for (const example of readExamples().examples.filter(({ algebraId }) => algebraId !== CGA_DEFINITION.algebraId)) {
      const { document } = fromCanonicalDocument(example.document, { visualizerAvailable: () => true })
      const source = example.algebraId === PGA_DEFINITION.algebraId ? PGA : VGA
      const before = evaluateDocument(document, source)
      const after = evaluateDocument(document, CGA)
      before.forEach(({ item, evaluation }, index) => {
        if (item.kind === 'annotation' || !LITERAL_POINT.test(item.source) || evaluation?.status !== 'valid' ||
          evaluation.valueType !== 'single') return
        const reading = after[index].evaluation
        expect(reading?.status, `${example.id}: ${item.source}`).toBe('valid')
        if (reading?.status !== 'valid' || reading.valueType !== 'single') return
        expect(reading.entity.kind, `${example.id}: ${item.source}`).toBe('point')
        const position = CGA.interpretation.positionOf(reading.value)
        const expected = source === PGA
          ? PGA.interpretation.positionOf(evaluation.value)
          : { x: evaluation.value.coefficients[1], y: evaluation.value.coefficients[2] }
        expect(position.x, item.source).toBeCloseTo(expected.x, 12)
        expect(position.y, item.source).toBeCloseTo(expected.y, 12)
        checked += 1
      })
      // Every other row is valid, or shows a diagnostic.
      after.forEach(({ item, evaluation }) => {
        if (evaluation?.status === 'invalid') expect(evaluation.diagnostic.message, `${example.id}: ${item.source}`).not.toBe('')
      })
    }
    expect(checked).toBeGreaterThan(10)
  })

  it('names the symbols the target algebra does not have, so that none changes meaning silently', () => {
    const fromPga = diagnostics(['O = e0', 'I = ipoint(1, 2)', 'P = point(1, 2)', 'Q = (1, 2)'], CGA)
    expect(fromPga[0]).toMatchObject({ code: 'ALG_UNKNOWN_BLADE', message: expect.stringContaining('“e0”') })
    expect(fromPga[1]).toMatchObject({ code: 'LANG_UNSUPPORTED_FUNCTION', message: expect.stringContaining('“ipoint”') })
    expect(fromPga.slice(2)).toEqual([null, null])
    for (const back of [PGA, VGA]) {
      const fromCga = diagnostics(['A = e3', 'B = e4', 'C = n0', 'D = ninf', 'K = circle(0, 0, 1)'], back)
      expect(fromCga.map((diagnostic) => diagnostic?.message)).toEqual([
        expect.stringContaining('“e3”'), expect.stringContaining('“e4”'),
        expect.stringContaining('“n0”'), expect.stringContaining('“ninf”'), expect.stringContaining('“circle”'),
      ])
    }
  })

  it('refuses a declared n0 or ninf in CGA(2), and the rows that use it, naming the conflict', () => {
    const sources = ['n0 = point(1, 2)', 'L = n0 & point(3, 4)', 'ninf(x) = x', 'M = 2 * point(0, 1)']
    const states = diagnostics(sources, CGA)
    expect(states[0]).toMatchObject({ code: 'LANG_RESERVED_NAME', message: expect.stringContaining('“n0”') })
    // Without the declaration's value, `n0` would silently be the origin.
    expect(states[1]).toMatchObject({
      code: 'LANG_RESERVED_NAME',
      message: '“n0” is declared in this graph, but it is a constant of the active algebra: rename the declaration.',
      span: { start: 4, end: 6 },
    })
    expect(states[2]).toMatchObject({ code: 'LANG_RESERVED_NAME', message: expect.stringContaining('“ninf”') })
    expect(states[3]).toBeNull()
    // The same graph in PGA(2) is valid: n0 is an ordinary name there.
    expect(diagnostics(sources.slice(0, 2), PGA)).toEqual([null, null])
    // Without the declaration, n0 is the constant of CGA(2).
    expect(diagnostics(['L = n0 & point(3, 4)'], CGA)).toEqual([null])
  })

  it('counts the expressions a switch breaks, and says that ^ and & swap roles between PGA(2) and CGA(2)', () => {
    const items = expressionDocument([
      { id: 'a', source: 'A = point(0, 0)' }, { id: 'b', source: 'B = point(1, 0)' },
      { id: 'l', source: 'L = A & B' }, { id: 'o', source: 'O = e0' },
    ]).items
    const current = evaluateDocument({ items, view: { positionEnabled: true } }, PGA)
    const broken = expressionsBrokenBySwitch(items, current, true, CGA)
    expect(broken.map((item) => item.id)).toEqual(['o'])
    const question = algebraSwitchQuestion({
      broken, from: 'PGA', to: 'CGA', savedAs: null,
      outerProducts: { from: PGA_DEFINITION.outerProduct!, to: CGA_DEFINITION.outerProduct! },
    })!
    expect(question).toContain('In PGA, ^ intersects and & joins; in CGA, ^ joins and & intersects')
    expect(question).toContain('1 expression is not valid in CGA')
    expect(question).toMatch(/Switch to CGA anyway\? One undo switches back\.$/)
    // Back, the roles swap the other way; with no ^ or & in the graph, nothing is said.
    expect(algebraSwitchQuestion({ broken: [], from: 'CGA', to: 'PGA', savedAs: null, outerProducts: { from: 'join', to: 'meet' } }))
      .toContain('In CGA, ^ joins and & intersects; in PGA, ^ intersects and & joins')
    expect(algebraSwitchQuestion({ broken: [], from: 'PGA', to: 'CGA', savedAs: null, outerProducts: null })).toBeNull()
    expect(usesOuterOrRegressive(items)).toBe(true)
    expect(usesOuterOrRegressive(items.slice(0, 2))).toBe(false)
    // VGA(2) declares no reading of ^ between geometric objects.
    expect(VGA_DEFINITION.outerProduct).toBeUndefined()
  })
})
