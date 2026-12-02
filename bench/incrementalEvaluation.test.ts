// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { evaluateDocument, evaluateDocumentItem, type EvaluatedDocumentItem } from '../src/application/evaluateDocument'
import { ElementIdentity, identityKey } from '../src/domain/languageValue'
import { SHIPPED_EXAMPLES } from '../src/examples'
import { declaredName } from '../src/language/declaredName'
import { BENCH_GRAPHS } from './graphDefinitions'
import { loadGraph, withSource, type LoadedGraph } from './pipeline'

const GRAPHS = fileURLToPath(new URL('./graphs/', import.meta.url))

/**
 * An evaluation as exact text: every value, diagnostic, interpretation,
 * position and identity (by its key), with nothing rounded.
 */
const exact = (items: readonly EvaluatedDocumentItem[]): string =>
  JSON.stringify(items, (key, value: unknown) => {
    if (key === 'basis') return undefined
    if (value instanceof ElementIdentity) return identityKey(value)
    return value
  })

/**
 * Evaluates each document after the previous one, reusing its results, and
 * checks each against a full evaluation (#392).
 */
function expectIncrementalAsFull(graph: LoadedGraph, documents: readonly LoadedGraph['document'][]) {
  const context = { engine: graph.engine, interpretation: graph.interpretation }
  let previous: readonly EvaluatedDocumentItem[] | undefined
  documents.forEach((document, step) => {
    const incremental = evaluateDocument(document, context, previous)
    expect(exact(incremental), `step ${step}`).toBe(exact(evaluateDocument(document, context)))
    previous = incremental
  })
}

describe('evaluation that reuses the previous one (#392)', () => {
  it.each(BENCH_GRAPHS.map((definition) => [definition.name, definition] as const))(
    'bench graph %s, along its gesture and back, evaluates as in full',
    (name, { gesture }) => {
      const graph = loadGraph(readFileSync(join(GRAPHS, `${name}.gamut.json`), 'utf8'))
      const frames = [0, 1, gesture.frames.length - 1]
        .map((index) => withSource(graph.document, gesture.row, gesture.frames[index]))
      expectIncrementalAsFull(graph, [graph.document, ...frames, graph.document])
    },
    120_000,
  )

  it.each(SHIPPED_EXAMPLES.map(({ id, source }) => [id, source] as const))(
    'example %s, unchanged and with each row edited in turn, evaluates as in full',
    (_, source) => {
      const graph = loadGraph(source)
      const edited = graph.document.items.flatMap((item, index) => {
        if (item.kind === 'annotation') return []
        const items = graph.document.items.slice()
        items[index] = { ...item, source: `${item.source} + 0` }
        return [{ ...graph.document, items }]
      })
      expectIncrementalAsFull(graph, [graph.document, graph.document, ...edited.flatMap((document) => [document, graph.document])])
    },
    120_000,
  )

  // Every positioned row of a graph, anchored in turn to the position and the
  // head of other rows, including those that depend on it and so close a
  // cycle (#395). Bench graphs try a sample, examples every pair.
  const anchorMatrix = (graph: LoadedGraph, limit: number) => {
    const context = { engine: graph.engine, interpretation: graph.interpretation }
    const current = evaluateDocument(graph.document, context)
    const positioned = current.filter(({ evaluation }) =>
      evaluation?.status === 'valid' && evaluation.valueType === 'single' &&
      graph.interpretation.supportsPosition(evaluation.entity))
    const named = current.flatMap(({ item }) => {
      const name = item.kind === 'annotation' ? null : declaredName(item.source)
      return name ? [name] : []
    })
    const codes: string[] = []
    for (const { item } of positioned.slice(0, limit)) {
      for (const name of named.slice(-limit * 2)) {
        for (const property of ['position', 'head'] as const) {
          const proposed = {
            ...graph.document,
            items: graph.document.items.map((entry) => entry.id === item.id
              ? { ...entry, positionSource: `${name}.${property}` }
              : entry),
          }
          const full = evaluateDocument(proposed, context).find((result) => result.item.id === item.id) ?? null
          expect(exact([evaluateDocumentItem(proposed, context, item.id, current)!]), `${item.source} at ${name}.${property}`)
            .toBe(exact([full!]))
          const position = full?.positionEvaluation
          codes.push(position?.status === 'invalid' ? position.diagnostic.code : String(position?.status))
        }
      }
    }
    return codes
  }

  it.each(BENCH_GRAPHS.map(({ name }) => [name] as const))(
    'bench graph %s validates anchor candidates of a single row as a full evaluation does',
    (name) => {
      const graph = loadGraph(readFileSync(join(GRAPHS, `${name}.gamut.json`), 'utf8'))
      anchorMatrix(graph, name === 'pga-point-lists' ? 1 : 3)
    },
    300_000,
  )

  it('validates every anchor candidate of the shipped examples as a full evaluation does', () => {
    const codes = SHIPPED_EXAMPLES.flatMap(({ source }) => anchorMatrix(loadGraph(source), 100))
    // The matrix holds valid anchors and cycles through a position and a head.
    expect(codes.length).toBeGreaterThan(100)
    expect(codes).toContain('valid')
    expect(codes).toContain('LANG_DEPENDENCY_CYCLE')
  }, 300_000)
})
