// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { serializeCanonicalDocument, toCanonicalDocument } from '../src/document/canonicalDocument'
import { BENCH_GRAPHS, graphManifest } from './graphDefinitions'
import { evaluate, loadGraph, withSource } from './pipeline'

const GRAPHS = fileURLToPath(new URL('./graphs/', import.meta.url))

// The benchmark measures the committed files, so they must be what the
// definitions generate, and every row must evaluate: a graph that silently
// fails part way measures less than it claims.
describe('the performance baseline graphs (#367)', () => {
  it('are committed as generated, with nothing else in bench/graphs/', () => {
    expect(readdirSync(GRAPHS).sort()).toEqual(
      [...BENCH_GRAPHS.map(({ name }) => `${name}.gamut.json`), 'manifest.json'].sort())
    for (const { name, document } of BENCH_GRAPHS) {
      expect(readFileSync(join(GRAPHS, `${name}.gamut.json`), 'utf8'), `${name}: run npm run bench:graphs`)
        .toBe(`${serializeCanonicalDocument(toCanonicalDocument(document, 'system'))}\n`)
    }
    expect(JSON.parse(readFileSync(join(GRAPHS, 'manifest.json'), 'utf8'))).toEqual(graphManifest())
  })

  it.each(BENCH_GRAPHS.map((graph) => [graph.name, graph] as const))('%s evaluates every row, at rest and at the last gesture frame', (_, { name, gesture }) => {
    const graph = loadGraph(readFileSync(join(GRAPHS, `${name}.gamut.json`), 'utf8'))
    const moved = withSource(graph.document, gesture.row, gesture.frames[gesture.frames.length - 1])
    for (const document of [graph.document, moved]) {
      const failures = evaluate(graph, document).flatMap(({ item, evaluation }) =>
        evaluation?.status === 'invalid' ? [`${item.source}: ${evaluation.diagnostic.message}`] : [])
      expect(failures).toEqual([])
    }
  }, 30_000)
})
