// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { evaluateDocument, type EvaluatedDocumentItem } from '../src/application/evaluateDocument'
import { ElementIdentity, identityKey } from '../src/domain/languageValue'
import { SHIPPED_EXAMPLES } from '../src/examples'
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
})
