// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { frame, loadGraph, savedRevision, withSource } from './pipeline'

describe('the headless frame (#367)', () => {
  it('checks the unsaved changes of a library graph, as useLibrarySession does on every change', () => {
    const graph = loadGraph(readFileSync(new URL('./graphs/pga-dependency-chain.gamut.json', import.meta.url), 'utf8'))
    const saved = savedRevision(graph)
    expect(frame(graph, graph.document, saved).unsavedChanges).toBe(false)
    expect(frame(graph, withSource(graph.document, 'P0', 'P0 = point(-2.5, 0.25)'), saved).unsavedChanges).toBe(true)
  })
})
