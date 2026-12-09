/// <reference types="node" />
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import App from './App'
import { LIBRARY_OVERLAY_QUERY } from './components/LibraryPanel'
import { LIBRARY_INDEX_KEY, libraryDocumentKey } from './document/documentLibrary'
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
/** Saves the project from the three-dot menu beside its title. */
const saveProject = () => {
  fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Project actions' }))
  fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Save project to my library' }))
}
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
    // The section is not filtered by algebra and gives no links to copy.
    expect(within(libraryPanel()).queryByRole('group', { name: 'Filter by algebra' })).toBeNull()
    expect(within(section).queryByText('Links to this project')).toBeNull()
    expect(section).toHaveTextContent('You are in read-only mode for this project.')
  })

  it('names the project at the centre of the header, over the open graph, and marks the canvas read-only', async () => {
    project()
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    const title = screen.getByRole('button', { name: 'Project Thesis figures. Show its graphs' })
    expect(title).toHaveTextContent('Thesis figures')
    expect(title.parentElement).toContainElement(screen.getByRole('textbox', { name: 'Open graph name' }))
    expect(document.querySelector('.canvas-read-only')).toHaveTextContent('Read-only')
    fireEvent.click(within(libraryPanel()).getByRole('tab', { name: 'My graphs' }))
    fireEvent.click(title)
    expect(within(libraryPanel()).getByRole('tab', { name: 'Project' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Close library' }))
    fireEvent.click(title)
    expect(within(libraryPanel()).getByRole('tab', { name: 'Project' })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows no project in the header for a gist of one graph', async () => {
    serveGist({ 'figure.gamut.json': serializeCanonicalDocument(one) })
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    expect(screen.queryByRole('button', { name: /^Project / })).toBeNull()
    expect(document.querySelector('.canvas-read-only')).toBeNull()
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
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Open graph name' }), { key: 'Enter' })
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Open graph name' })).toHaveValue('Step one'))
    fireEvent.change(expression(), { target: { value: 'A = vector(4, 0)' } })
    // The panel the project opened stays open after the save.
    fireEvent.click(within(libraryPanel()).getByRole('tab', { name: 'Project' }))
    fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Open Step two from the project' }))
    expect(screen.getByRole('alertdialog', { name: 'Unsaved changes' })).toHaveTextContent('Discard them?')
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

  it('saves the whole project into a new folder of My graphs, overwriting nothing', async () => {
    const source = serializeCanonicalDocument(saved)
    window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, source)
    project()
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    const save = () => saveProject()
    save()
    fireEvent.click(within(libraryPanel()).getByRole('tab', { name: 'Project' }))
    save()
    const index = JSON.parse(window.localStorage.getItem(LIBRARY_INDEX_KEY)!) as { entries: { id: string; name: string; folder: string[] }[] }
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
  })

  it('keeps the changes of the open graph when the project is saved, and goes on from My graphs', async () => {
    project()
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    fireEvent.change(expression(), { target: { value: 'A = vector(5, 0)' } })
    saveProject()
    const index = JSON.parse(window.localStorage.getItem(LIBRARY_INDEX_KEY)!) as { entries: { id: string; name: string }[] }
    const first = index.entries.find((entry) => entry.name === 'Step one')!
    expect(window.localStorage.getItem(libraryDocumentKey(first.id))).toContain('A = vector(5, 0)')
    // The open graph is the library copy now: no longer temporary, nor of the project.
    expect(window.location.hash).toBe('')
    expect(within(libraryPanel()).getByRole('tab', { name: 'My graphs' })).toHaveAttribute('aria-selected', 'true')
    expect(within(libraryPanel()).queryByText(/Import library is unavailable/)).toBeNull()
    expect(screen.queryByRole('button', { name: /^Project / })).toBeNull()
    expect(document.querySelector('.canvas-read-only')).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Open graph name' })).toHaveValue('Step one')
  })

  it('lists a graph that cannot be opened, and opens the others', async () => {
    serveGist({ 'a.gamut.json': serializeCanonicalDocument(one), 'b.gamut.json': '[]' }, 'Lecture')
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    expect(screen.getByText(/1 file could not be opened/)).toBeInTheDocument()
    expect(within(libraryPanel()).getByRole('tabpanel', { name: 'Project' })).toHaveTextContent(/b\.gamut\.json — DOCUMENT_/)
  })
})

describe('editing a gist project as its owner (#460)', () => {
  const TOKEN = 'github_pat_11OWNER0123456789_secret'
  const OTHER = 'github_pat_11OTHER0123456789_secret'

  /** A gist on a fake GitHub that keeps its files and revisions, and only lets its owner write. */
  function serveEditableGist(files: Record<string, string>) {
    const state = { files: { ...files }, revision: REVISION, count: 0 }
    const writes: Record<string, unknown>[] = []
    const gist = () => ({
      id: ID,
      description: '',
      owner: { login: 'Owner' },
      files: Object.fromEntries(Object.entries(state.files).map(([filename, content]) => [filename, { filename, content, truncated: false, size: content.length }])),
      history: [{ version: state.revision }],
    })
    const fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const href = String(input)
      const authorization = (init.headers as Record<string, string> | undefined)?.Authorization
      const login = authorization === `Bearer ${TOKEN}` ? 'owner' : authorization === `Bearer ${OTHER}` ? 'someone' : null
      if (href === 'https://api.github.com/user') return login ? new Response(JSON.stringify({ login })) : new Response('{}', { status: 401 })
      if (href === `https://api.github.com/gists/${ID}/commits?per_page=1`) return new Response(JSON.stringify([{ version: state.revision }]))
      if (href === `https://api.github.com/gists/${ID}` && init.method === 'PATCH') {
        if (login !== 'owner') return new Response('{}', { status: 404 })
        const body = JSON.parse(String(init.body)) as { files: Record<string, { content: string } | null> }
        writes.push(body.files)
        for (const [name, file] of Object.entries(body.files)) {
          if (file === null) delete state.files[name]
          else state.files[name] = file.content
        }
        state.count += 1
        state.revision = String(state.count).padStart(40, 'c')
        return new Response(JSON.stringify(gist()))
      }
      if (href.startsWith(`https://api.github.com/gists/${ID}`)) return new Response(JSON.stringify(gist()))
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetch)
    return { state, writes, fetch }
  }
  const editableProject = () => serveEditableGist({
    '1-one.gamut.json': serializeCanonicalDocument(one),
    '2-two.gamut.json': serializeCanonicalDocument(two),
  })
  const projectSection = () => within(libraryPanel()).getByRole('tabpanel', { name: 'Project' })

  async function giveToken(token: string) {
    fireEvent.click(within(projectSection()).getByRole('button', { name: 'Edit this project…' }))
    fireEvent.change(within(projectSection()).getByLabelText('GitHub token'), { target: { value: token } })
    fireEvent.click(within(projectSection()).getByRole('button', { name: 'Use token' }))
  }

  afterEach(() => window.sessionStorage.clear())

  it('stays read-only without a token, and offers editing only on a link with edit=1', async () => {
    const { writes } = editableProject()
    await open(`#gist=${ID}`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    expect(within(projectSection()).queryByRole('button', { name: 'Edit this project…' })).toBeNull()
    cleanup()
    await open(`#gist=${ID}&edit=1`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    expect(within(projectSection()).getByRole('button', { name: 'Edit this project…' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Open graph name' })).toHaveValue('Step one (temporary)')
    // Opening another graph of the project keeps edit=1 in the address, so a reload still offers editing (#477).
    fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Open Step two from the project' }))
    expect(window.location.hash).toBe(`#gist=${ID}&file=2-two.gamut.json&edit=1`)
    expect(writes).toEqual([])
  })

  it('lets the owner save the open graph to the gist, and nothing else is stored', async () => {
    const { state, writes } = editableProject()
    await open(`#gist=${ID}&edit=1`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    const localWrites = vi.spyOn(Storage.prototype, 'setItem')
    await giveToken(TOKEN)
    await waitFor(() => expect(projectSection()).toHaveTextContent(/edit it as owner/))
    expect(document.querySelector('.canvas-read-only')).toBeNull()
    // The token is kept for the tab only, and nowhere else.
    expect(localWrites.mock.calls.filter(([key]) => key !== 'gamut.github.token.v1')).toEqual([])
    expect(window.sessionStorage.getItem('gamut.github.token.v1')).toBe(TOKEN)
    expect(window.localStorage.getItem('gamut.github.token.v1')).toBeNull()
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Open graph name' })).toHaveValue('Step one'))

    fireEvent.change(expression(), { target: { value: 'A = vector(6, 0)' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save (unsaved changes)' }))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(Object.keys(writes[0])).toEqual(['1-one.gamut.json'])
    expect(state.files['1-one.gamut.json']).toContain('A = vector(6, 0)')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument())
    expect(localWrites.mock.calls.filter(([key]) => key !== 'gamut.github.token.v1')).toEqual([])
    expect(window.location.href).not.toContain(TOKEN)
    expect(document.body.textContent).not.toContain(TOKEN)
  })

  it('asks before leaving a changed graph of an editable project', async () => {
    editableProject()
    window.sessionStorage.setItem('gamut.github.token.v1', TOKEN)
    await open(`#gist=${ID}`)
    await waitFor(() => expect(projectSection()).toHaveTextContent(/edit it as owner/))
    fireEvent.change(expression(), { target: { value: 'A = vector(6, 0)' } })
    fireEvent.click(within(projectSection()).getByRole('button', { name: 'Open Step two from the project' }))
    expect(screen.getByRole('alertdialog', { name: 'Unsaved changes' })).toHaveTextContent('not saved to the gist')
    expect(expression()).toHaveValue('A = vector(6, 0)')
  })

  it('renames, adds and removes graphs, each in one write', async () => {
    const { state, writes } = editableProject()
    window.sessionStorage.setItem('gamut.github.token.v1', TOKEN)
    await open(`#gist=${ID}`)
    await waitFor(() => expect(projectSection()).toHaveTextContent(/edit it as owner/))

    fireEvent.click(within(projectSection()).getByRole('button', { name: 'Actions for Step two' }))
    fireEvent.click(within(projectSection()).getByRole('button', { name: 'Rename Step two' }))
    fireEvent.change(within(libraryPanel()).getByLabelText('New name for Step two'), { target: { value: 'Second step' } })
    fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Rename' }))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(Object.keys(writes[0])).toEqual(['2-two.gamut.json'])
    expect(state.files['2-two.gamut.json']).toContain('"title":"Second step"')

    fireEvent.click(within(projectSection()).getByRole('button', { name: 'New graph' }))
    fireEvent.change(within(libraryPanel()).getByLabelText('New graph name'), { target: { value: 'Third step' } })
    fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(writes).toHaveLength(2))
    expect(Object.keys(writes[1])).toEqual(['third-step.gamut.json'])
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Open graph name' })).toHaveValue('Third step'))
    expect(window.location.hash).toBe(`#gist=${ID}&file=third-step.gamut.json`)

    fireEvent.click(within(projectSection()).getByRole('button', { name: 'Actions for Step one' }))
    fireEvent.click(within(projectSection()).getByRole('button', { name: 'Remove Step one from the gist' }))
    fireEvent.click(within(libraryPanel()).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(writes).toHaveLength(3))
    expect(writes[2]).toEqual({ '1-one.gamut.json': null })
    expect(Object.keys(state.files).sort()).toEqual(['2-two.gamut.json', 'third-step.gamut.json'])
  })

  it('writes nothing when the gist changed elsewhere, until Overwrite', async () => {
    const { state, writes } = editableProject()
    window.sessionStorage.setItem('gamut.github.token.v1', TOKEN)
    await open(`#gist=${ID}`)
    await waitFor(() => expect(projectSection()).toHaveTextContent(/edit it as owner/))
    state.revision = 'd'.repeat(40)
    fireEvent.change(expression(), { target: { value: 'A = vector(6, 0)' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save (unsaved changes)' }))
    await waitFor(() => expect(projectSection()).toHaveTextContent(/GIST_CONFLICT/))
    expect(writes).toEqual([])
    fireEvent.click(within(projectSection()).getByRole('button', { name: 'Overwrite' }))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(state.files['1-one.gamut.json']).toContain('A = vector(6, 0)')
  })

  it('keeps the project read-only for another account, and for a pinned link', async () => {
    const { fetch } = editableProject()
    await open(`#gist=${ID}&edit=1`)
    await waitFor(() => expect(expression()).toHaveValue('A = vector(1, 0)'))
    await giveToken(OTHER)
    await waitFor(() => expect(projectSection()).toHaveTextContent(/GIST_NOT_OWNER/))
    expect(within(projectSection()).queryByRole('button', { name: 'New graph' })).not.toBeInTheDocument()
    cleanup()

    fetch.mockClear()
    window.sessionStorage.setItem('gamut.github.token.v1', TOKEN)
    await open(`#gist=${ID}.${REVISION}`)
    await waitFor(() => expect(projectSection()).toHaveTextContent(/pinned to one revision/))
    expect(fetch.mock.calls.map(([input]) => String(input))).not.toContain('https://api.github.com/user')
    expect(within(projectSection()).queryByRole('button', { name: 'New graph' })).not.toBeInTheDocument()
  })

  it('forgets a token GitHub refuses', async () => {
    editableProject()
    window.localStorage.setItem('gamut.github.token.v1', 'github_pat_revoked')
    await open(`#gist=${ID}`)
    await waitFor(() => expect(projectSection()).toHaveTextContent(/GIST_TOKEN_INVALID/))
    expect(window.localStorage.getItem('gamut.github.token.v1')).toBeNull()
    expect(document.body.textContent).not.toContain('github_pat_revoked')
  })
})
