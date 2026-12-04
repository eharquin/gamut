/// <reference types="node" />
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import App from './App'
import { LIBRARY_OVERLAY_QUERY } from './components/LibraryPanel'
import { serializeCanonicalDocument, toCanonicalDocument, type CanonicalDocument } from './document/canonicalDocument'
import { ACTIVE_DOCUMENT_KEY } from './document/documentStorage'
import { expressionDocument } from './document/expressionDocument'
import { GIST_MANIFEST_FILE } from './document/gistLink'

const ID = 'aa5a315d61ae9438b18d'
const REVISION = '57a7f021a713b1c5a6a199b54cc514735d2d462f'

const graph = (id: string, title: string, source: string): CanonicalDocument =>
  toCanonicalDocument(expressionDocument([{ id: 'item-1', source }], {}, { id, title }), 'light')
const one = graph('step-one', 'Step one', 'A = vector(1, 0)')
const two = graph('step-two', 'Step two', 'B = vector(0, 2)')
const three = graph('step-three', 'Step three', 'C = vector(3, 3)')
const saved = graph('saved-document', 'Saved', 'Saved = vector(8, 9)')

function serveGist(files: Record<string, string>, description = '') {
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const href = String(input)
    if (!href.startsWith(`https://api.github.com/gists/${ID}`)) return new Response('{"message":"Not Found"}', { status: 404 })
    return new Response(JSON.stringify({
      id: ID,
      description,
      files: Object.fromEntries(Object.entries(files).map(([filename, content]) => [filename, { filename, content, truncated: false, size: content.length }])),
      history: [{ version: REVISION }],
    }), { status: 200 })
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

const project = () => serveGist({
  '1-one.gamut.json': serializeCanonicalDocument(one),
  '2-two.gamut.json': serializeCanonicalDocument(two),
  '3-three.gamut.json': serializeCanonicalDocument(three),
  [GIST_MANIFEST_FILE]: JSON.stringify({
    version: 1,
    title: 'Thesis figures',
    graphs: [{ file: '1-one.gamut.json' }, { file: '2-two.gamut.json', folder: ['Chapter 2'] }, { file: '3-three.gamut.json', folder: ['Chapter 2'] }],
  }),
})

const expression = () => screen.getByRole('textbox', { name: 'Expression 1' })
const libraryPanel = () => screen.getByRole('region', { name: 'Library' })

async function open(fragment: string) {
  window.history.replaceState(null, '', '/' + fragment)
  render(<App />)
  await waitFor(() => expect(screen.queryByText('Opening the shared gist…')).not.toBeInTheDocument())
}

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto)
  vi.stubEnv('MODE', 'development')
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  window.localStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('gist links in the application (#422)', () => {
  it('opens the graph of a gist in a temporary session that touches no storage', async () => {
    const fetch = serveGist({ 'figure.gamut.json': serializeCanonicalDocument(one), 'README.md': '# Notes' })
    const storage = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('Storage blocked') })
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    expect(fetch).toHaveBeenCalledWith(`https://api.github.com/gists/${ID}`, expect.objectContaining({ credentials: 'omit' }))
    fireEvent.change(expression(), { target: { value: 'A = vector(5, 0)' } })
    expect(storage).not.toHaveBeenCalled()
    expect(window.location.hash).toBe(`#gist=${ID}`)
    expect(screen.getByRole('textbox', { name: 'Open graph name' })).toHaveValue('Shared scene (temporary)')
  })

  it('reports a gist that cannot be opened and keeps the saved document', async () => {
    const source = serializeCanonicalDocument(saved)
    window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, source)
    serveGist({})
    await open('#gist=ffffffff')
    await waitFor(() => expect(screen.getByText(/GIST_NOT_FOUND/)).toBeInTheDocument())
    expect(window.localStorage.getItem(ACTIVE_DOCUMENT_KEY)).toBe(source)
  })

  it('shows the graph alone in embed mode', async () => {
    project()
    await open(`#gist=${ID}&file=2-two.gamut.json&embed=1`)
    await waitFor(() => expect(screen.getByRole('link', { name: /Open in GAMUT/ })).toBeInTheDocument())
    expect(screen.getByRole('link', { name: /Open in GAMUT/ }).getAttribute('href')).toMatch(new RegExp(`#gist=${ID}&file=2-two\\.gamut\\.json$`))
    expect(screen.queryByRole('button', { name: 'Library' })).not.toBeInTheDocument()
  })
})

describe('gist projects in the application (#428)', () => {
  it('opens the first graph and lists the project in the library, in the order and folders of its manifest', async () => {
    project()
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    expect(screen.getByText(/Opened “Thesis figures”, a shared project of 3 graphs/)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Open graph name' })).toHaveValue('Step one (temporary)')
    // The library is open at once, on the Project section.
    expect(screen.getByRole('button', { name: 'Library' })).toHaveAttribute('aria-expanded', 'true')
    expect(within(libraryPanel()).getByRole('tab', { name: 'Project' })).toHaveAttribute('aria-selected', 'true')
    const section = within(libraryPanel()).getByRole('tabpanel', { name: 'Project' })
    expect(within(section).getAllByRole('button', { name: /from the project$/ }).map((button) => button.getAttribute('aria-label')))
      .toEqual(['Open Step one from the project', 'Open Step two from the project', 'Open Step three from the project'])
    expect(within(section).getByText('Chapter 2')).toBeInTheDocument()
    expect(within(section).getByRole('button', { name: 'Open Step one from the project' })).toHaveAttribute('aria-current', 'true')
    expect(within(section).getByDisplayValue(`http://localhost:3000/#gist=${ID}.${REVISION}`)).toBeInTheDocument()
  })

  it('moves between the graphs of the project without writing storage, and names the open one in the address', async () => {
    project()
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    // An unchanged graph is left without confirmation.
    fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Open Step two from the project' }))
    expect(expression()).toHaveValue('B = vector(0, 2)')
    expect(window.location.hash).toBe(`#gist=${ID}&file=2-two.gamut.json`)
    // The docked panel stays open, on the graph now open.
    expect(within(libraryPanel()).getByRole('button', { name: 'Open Step two from the project' })).toHaveAttribute('aria-current', 'true')
    // A changed one is left without asking, and its changes are discarded.
    fireEvent.change(expression(), { target: { value: 'B = vector(0, 7)' } })
    fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Open Step three from the project' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(expression()).toHaveValue('C = vector(3, 3)')
    fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Open Step two from the project' }))
    expect(expression()).toHaveValue('B = vector(0, 2)')
    expect(screen.getByRole('textbox', { name: 'Open graph name' })).toHaveValue('Step two (temporary)')
    expect(writes).not.toHaveBeenCalled()
  })

  it('still asks before leaving a saved graph with changes for a graph of the project', async () => {
    project()
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    fireEvent.click(screen.getByRole('button', { name: 'Save (unsaved changes)' }))
    fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Open graph name' })).toHaveValue('Step one'))
    fireEvent.change(expression(), { target: { value: 'A = vector(4, 0)' } })
    fireEvent.click(screen.getByRole('button', { name: 'Library' }))
    fireEvent.click(within(libraryPanel()).getByRole('tab', { name: 'Project' }))
    fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Open Step two from the project' }))
    expect(within(libraryPanel()).getByRole('alertdialog')).toHaveTextContent('Discard them?')
    expect(expression()).toHaveValue('A = vector(4, 0)')
  })

  it('draws the thumbnails of the project while the page is idle, so that the library shows them at once', async () => {
    project()
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    // Three idle periods, one drawing each.
    await new Promise((resolve) => setTimeout(resolve, 400))
    const section = within(libraryPanel()).getByRole('tabpanel', { name: 'Project' })
    const drawings = [...section.querySelectorAll('svg.scene-thumbnail')]
    expect(drawings).toHaveLength(3)
    for (const drawing of drawings) {
      expect(drawing).not.toHaveAttribute('data-pending')
      expect(drawing.querySelectorAll('line, polygon').length).toBeGreaterThan(0)
    }
  })

  it('leaves the library closed below 720 px, where it would cover the graph', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === LIBRARY_OVERLAY_QUERY, media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }))
    project()
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    expect(screen.queryByRole('region', { name: 'Library' })).not.toBeInTheDocument()
    expect(screen.getByText(/Library › Project lists them/)).toBeInTheDocument()
  })

  it('leaves the library closed for a gist of one graph', async () => {
    serveGist({ 'figure.gamut.json': serializeCanonicalDocument(one) })
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    expect(screen.queryByRole('region', { name: 'Library' })).not.toBeInTheDocument()
  })

  it('opens the graph a link names', async () => {
    project()
    await open(`#gist=${ID}&file=3-three.gamut.json`)
    await waitFor(() => expect(expression()).toHaveValue('C = vector(3, 3)'))
  })

  it('saves the whole project into a new folder of My library, overwriting nothing', async () => {
    const source = serializeCanonicalDocument(saved)
    window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, source)
    project()
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Save project to my library' }))
    fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Save project to my library' }))
    const index = JSON.parse(window.localStorage.getItem('gamut.library.v1')!) as { entries: { id: string; name: string; folder: string[] }[] }
    expect(index.entries.map((entry) => [entry.name, entry.folder ?? []])).toEqual([
      ['Saved', []],
      ['Step one', ['Thesis figures']],
      ['Step two', ['Thesis figures', 'Chapter 2']],
      ['Step three', ['Thesis figures', 'Chapter 2']],
      ['Step one', ['Thesis figures 2']],
      ['Step two', ['Thesis figures 2', 'Chapter 2']],
      ['Step three', ['Thesis figures 2', 'Chapter 2']],
    ])
    expect(new Set(index.entries.map((entry) => entry.id)).size).toBe(7)
    // The open graph stays temporary, and the active document is untouched.
    expect(window.localStorage.getItem(ACTIVE_DOCUMENT_KEY)).toBe(source)
    expect(window.location.hash).toBe(`#gist=${ID}`)
  })

  it('lists a graph that cannot be opened, and opens the others', async () => {
    serveGist({ 'a.gamut.json': serializeCanonicalDocument(one), 'b.gamut.json': '[]' }, 'Lecture')
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    expect(screen.getByText(/1 file could not be opened/)).toBeInTheDocument()
    expect(within(libraryPanel()).getByRole('tabpanel', { name: 'Project' })).toHaveTextContent(/b\.gamut\.json — DOCUMENT_/)
  })
})
