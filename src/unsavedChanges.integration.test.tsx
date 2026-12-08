import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import App from './App'
import { serializeCanonicalDocument, toCanonicalDocument } from './document/canonicalDocument'
import { LIBRARY_OPEN_KEY, saveToLibrary } from './document/documentLibrary'
import { ACTIVE_DOCUMENT_KEY } from './document/documentStorage'
import { expressionDocument } from './document/expressionDocument'

// Counts the comparable serializations the session asks for, through the real function.
const serializations = vi.hoisted(() => ({ count: 0 }))
vi.mock('./document/documentLibrary', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./document/documentLibrary')>()
  return {
    ...actual,
    comparableSource: (...args: Parameters<typeof actual.comparableSource>) => {
      serializations.count += 1
      return actual.comparableSource(...args)
    },
  }
})

const graph = toCanonicalDocument(expressionDocument([
  { id: 'a', source: 'A = vector(1, 2)' },
], {}, { id: 'stored-graph', title: 'Stored graph' }), 'light')

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto)
  vi.stubEnv('MODE', 'development')
  saveToLibrary(window.localStorage, graph, 'Stored graph', { boundId: null, createId: () => graph.id })
  window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(graph))
  window.localStorage.setItem(LIBRARY_OPEN_KEY, graph.id)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  window.localStorage.clear()
})

describe('the unsaved-changes check of a library graph (#386)', () => {
  it('serializes nothing while only the view changes, and still sees an edit', async () => {
    render(<App />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument())
    const before = serializations.count
    const canvas = screen.getByRole('img', { name: /Two-dimensional VGA viewport/ })
    for (let step = 0; step < 5; step += 1) fireEvent.wheel(canvas, { deltaY: step % 2 ? 200 : -200, clientX: 320, clientY: 240 })
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(serializations.count).toBe(before)
    // A view change is not a change to save.
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()

    act(() => {
      fireEvent.change(screen.getByRole('textbox', { name: 'Expression 1' }), { target: { value: 'A = vector(3, 2)' } })
    })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save (unsaved changes)' })).toBeInTheDocument())
  })
})

describe('a graph stored without an expression row (#475)', () => {
  it('opens with one empty expression row, and is not marked as changed', async () => {
    const empty = toCanonicalDocument(expressionDocument([], {}, { id: 'empty-graph', title: 'Empty graph' }), 'light')
    window.localStorage.clear()
    saveToLibrary(window.localStorage, empty, 'Empty graph', { boundId: null, createId: () => empty.id })
    window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(empty))
    window.localStorage.setItem(LIBRARY_OPEN_KEY, empty.id)
    render(<App />)
    const rows = screen.getAllByRole('textbox', { name: /^Expression \d+$/ })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveValue('')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument())
  })
})
