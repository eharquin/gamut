// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPga2Engine } from '../src/algebra/pgaEngine'
import { createVga2Engine } from '../src/algebra/vgaEngine'
import { evaluateDocument, type EvaluatedDocumentItem } from '../src/application/evaluateDocument'
import { expressionDocument } from '../src/document/expressionDocument'
import { ElementIdentity, identityKey } from '../src/domain/languageValue'
import { SHIPPED_EXAMPLES } from '../src/examples'
import { PGA_2D_INTERPRETATION } from '../src/geometry/pga2Interpretation'
import { VGA_2D_INTERPRETATION } from '../src/geometry/vga2Interpretation'
import { BENCH_GRAPHS } from './graphDefinitions'
import { loadGraph, type LoadedGraph } from './pipeline'

// The column path of `map` (#393) can be switched off, to compare it with
// the evaluation per element that it replaces.
const state = vi.hoisted(() => ({ enabled: true, used: 0 }))
vi.mock('../src/evaluation/columnMap', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/evaluation/columnMap')>()
  return {
    ...original,
    columnMap: (request: Parameters<typeof original.columnMap>[0]) => {
      if (!state.enabled) return null
      const result = original.columnMap(request)
      if (result) state.used += 1
      return result
    },
  }
})

afterEach(() => {
  state.enabled = true
})

const GRAPHS = fileURLToPath(new URL('./graphs/', import.meta.url))

/** Every value, diagnostic, identity and lineage, as exact text. */
const exact = (items: readonly EvaluatedDocumentItem[]): string =>
  JSON.stringify(items, (key, value: unknown) => {
    if (key === 'basis') return undefined
    if (value instanceof ElementIdentity) return identityKey(value)
    return value
  })

/** The evaluation with the column path, the one without, and how often it was used. */
function bothWays(document: LoadedGraph['document'], context: Parameters<typeof evaluateDocument>[1]) {
  state.used = 0
  state.enabled = true
  const columns = exact(evaluateDocument(document, context))
  const used = state.used
  state.enabled = false
  const perElement = exact(evaluateDocument(document, context))
  state.enabled = true
  return { columns, perElement, used }
}

describe('map on columns (#393)', () => {
  it.each(BENCH_GRAPHS.map(({ name }) => [name] as const))('evaluates bench graph %s exactly as per element', (name) => {
    const graph = loadGraph(readFileSync(join(GRAPHS, `${name}.gamut.json`), 'utf8'))
    const { columns, perElement } = bothWays(graph.document, { engine: graph.engine, interpretation: graph.interpretation })
    expect(columns).toBe(perElement)
  }, 120_000)

  it('is used for the maps of pga-point-lists that compute numbers and points', () => {
    const graph = loadGraph(readFileSync(join(GRAPHS, 'pga-point-lists.gamut.json'), 'utf8'))
    expect(bothWays(graph.document, { engine: graph.engine, interpretation: graph.interpretation }).used).toBe(2)
  }, 120_000)

  it.each(SHIPPED_EXAMPLES.map(({ id, source }) => [id, source] as const))('evaluates example %s exactly as per element', (_, source) => {
    const graph = loadGraph(source)
    const { columns, perElement } = bothWays(graph.document, { engine: graph.engine, interpretation: graph.interpretation })
    expect(columns).toBe(perElement)
  })

  // Bodies drawn at random from the arithmetic the column path accepts, and
  // some it refuses, over numbers chosen to meet signed zeros, divisions by
  // zero, domain errors, overflow and rounding (seeded, so reproducible).
  const random = (() => {
    let seed = 0x9e3779b9
    return () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 2 ** 32
    }
  })()
  const pick = <T,>(choices: readonly T[]) => choices[Math.floor(random() * choices.length)]
  const LEAVES = ['s', 's', 't', 'a', 'z', '0', '1', '2.5', '-3', '1E+300', '1E-300', 'pi', 'tau']
  const UNARY = ['-', 'sin', 'cos', 'sqrt', 'log', 'abs', 'sign', 'atan', 'tanh', 'asin', 'exp']
  const BINARY = ['+', '-', '*', '/', 'min', 'max', 'atan2', '^', '%']
  const expression = (depth: number): string => {
    if (depth === 0 || random() < 0.25) return pick(LEAVES)
    if (random() < 0.4) {
      const operator = pick(UNARY)
      return operator === '-' ? `-(${expression(depth - 1)})` : `${operator}(${expression(depth - 1)})`
    }
    const operator = pick(BINARY)
    const [left, right] = [expression(depth - 1), expression(depth - 1)]
    return /^[a-z]/.test(operator) ? `${operator}(${left}, ${right})` : `(${left}) ${operator} (${right})`
  }
  const LISTS = ['[0...20] * 0.25 - 2', '[0...20] * -1E+200', '[-2, -0, 0, 1E-310, 3]', '[0...7]']

  const cases = Array.from({ length: 300 }, (_, index) => {
    const body = expression(4)
    const top = pick(['', '', 'point', 'tuple', 'vector'])
    const wrapped = top === 'point' ? `point(${body}, ${expression(2)})`
      : top === 'tuple' ? `(${body}, ${expression(2)})`
        : top === 'vector' ? `${body} * e1 + e2`
          : body
    return [index, wrapped, pick(LISTS)] as const
  })

  it.each(cases)('random body %i, %s, over %s, in PGA and VGA, evaluates exactly as per element', (_, body, list) => {
    for (const [engine, interpretation, algebra] of [
      [createPga2Engine(), PGA_2D_INTERPRETATION, { algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 } }],
      [createVga2Engine(), VGA_2D_INTERPRETATION, null],
    ] as const) {
      const document = {
        ...expressionDocument([
          { id: 'a', source: 'a = 0.5' },
          { id: 'z', source: 'z = 0' },
          { id: 'L', source: `L = ${list}` },
          { id: 'f', source: `f(s, t) = ${body}` },
          { id: 'M', source: 'M = map(f, L, L * 2)' },
        ]),
        ...(algebra ? { algebra } : {}),
      }
      const { columns, perElement } = bothWays(document, { engine, interpretation })
      expect(columns).toBe(perElement)
    }
  })

  // Bodies the column path accepts, over lists without zero, so that it is
  // used for every one of them: its successful results are compared too.
  const SAFE_LEAVES = ['s', 't', 'a', '1', '2.5', '-3', 'pi', 'tau']
  const SAFE_UNARY = ['-', 'sin', 'cos', 'atan', 'tanh', 'abs']
  const SAFE_BINARY = ['+', '-', '*', 'min', 'max']
  const safe = (depth: number): string => {
    if (depth === 0 || random() < 0.2) return pick(SAFE_LEAVES)
    if (random() < 0.35) {
      const operator = pick(SAFE_UNARY)
      return operator === '-' ? `-(${safe(depth - 1)})` : `${operator}(${safe(depth - 1)})`
    }
    // A division by a cosine plus three is never by zero.
    if (random() < 0.15) return `(${safe(depth - 1)}) / (cos(${safe(depth - 1)}) + 3)`
    const operator = pick(SAFE_BINARY)
    const [left, right] = [safe(depth - 1), safe(depth - 1)]
    return /^[a-z]/.test(operator) ? `${operator}(${left}, ${right})` : `(${left}) ${operator} (${right})`
  }
  const safeCases = Array.from({ length: 150 }, (_, index) => {
    const top = pick(['', 'point', 'tuple'])
    const body = safe(5)
    const wrapped = top === 'point' ? `point(${body}, ${safe(3)})` : top === 'tuple' ? `(${body}, ${safe(3)})` : body
    return [index, wrapped, pick(['[1...40] * 0.137', '[1...40] * -2.3E+5', '[1, 1E-300, 3.5, 1E+200]'])] as const
  })

  it.each(safeCases)('well-behaved body %i, %s, over %s, takes the column path and evaluates exactly as per element', (_, body, list) => {
    for (const [engine, interpretation, algebra] of [
      [createPga2Engine(), PGA_2D_INTERPRETATION, { algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 } }],
      [createVga2Engine(), VGA_2D_INTERPRETATION, null],
    ] as const) {
      const document = {
        ...expressionDocument([
          { id: 'a', source: 'a = 0.5' },
          { id: 'L', source: `L = ${list}` },
          { id: 'f', source: `f(s, t) = ${body}` },
          { id: 'M', source: 'M = map(f, L, L * 2)' },
        ]),
        ...(algebra ? { algebra } : {}),
      }
      const { columns, perElement, used } = bothWays(document, { engine, interpretation })
      expect(columns).toBe(perElement)
      // VGA has no point constructor, and a body that is only a name gives
      // the argument itself: both are left to the evaluation per element.
      const accepted = (algebra || !body.startsWith('point')) && !['s', 't', 'a'].includes(body)
      expect(used, accepted ? 'the column path was not used' : 'the column path was used').toBe(accepted ? 1 : 0)
    }
  })
})
