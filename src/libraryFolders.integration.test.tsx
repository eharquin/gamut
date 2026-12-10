import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { revealActions } from './test/libraryActions'
import { serializeCanonicalDocument, toCanonicalDocument } from './document/canonicalDocument'
import { LIBRARY_FOLDERS_KEY, LIBRARY_INDEX_KEY, libraryDocumentKey } from './document/documentLibrary'
import { expressionDocument } from './document/expressionDocument'
import { encodeSceneFragment } from './document/sceneLink'
import { LIBRARY_COLLAPSED_FOLDERS_KEY } from './hooks/useLibraryFolderCollapse'

beforeEach(() => {
  // Browser storage is used outside the test mode only.
  vi.stubEnv('MODE', 'development')
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  window.localStorage.clear()
  window.history.replaceState(null, '', '/')
})

const panel = () => screen.getByRole('region', { name: 'Library' })
const openLibrary = () => {
  if (!screen.queryByRole('region', { name: 'Library' })) fireEvent.click(screen.getByRole('button', { name: 'Library' }))
  return panel()
}
const saveAs = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: /^Save( \(unsaved changes\))?$/ }))
  const field = screen.getByRole('textbox', { name: 'Open graph name' })
  fireEvent.change(field, { target: { value: name } })
  fireEvent.keyDown(field, { key: 'Enter' })
}
const index = () => JSON.parse(window.localStorage.getItem(LIBRARY_INDEX_KEY)!) as { version: number; entries: { name: string; folder?: string[] }[] }
const folderButton = (name: string) => within(panel()).getByRole('button', { name: new RegExp(`^Folder ${name}, level`) })
const createFolder = (name: string, inside?: string) => {
  fireEvent.click(within(panel()).getByRole('button', { name: inside ? `Add folder in ${inside}` : 'Add folder' }))
  const field = within(panel()).getByRole('textbox', { name: /^Name of folder / })
  fireEvent.change(field, { target: { value: name } })
  fireEvent.keyDown(field, { key: 'Enter' })
}

describe('library folders (STORE-016, A11Y-011)', () => {
  it('creates, nests, and renames folders, and moves a graph by its menu', async () => {
    render(<App />)
    saveAs('Rotation talk')
    openLibrary()
    createFolder('Talks')
    expect(folderButton('Talks')).toHaveAccessibleName('Folder Talks, level 1, 0 graphs')
    createFolder('2026', 'Talks')
    expect(folderButton('2026')).toHaveAccessibleName('Folder 2026, level 2, 0 graphs')
    expect(JSON.parse(window.localStorage.getItem(LIBRARY_FOLDERS_KEY)!)).toEqual({ version: 1, folders: [['Talks'], ['Talks', '2026']] })

    revealActions(panel(), 'Actions for Rotation talk')
    const move = within(panel()).getByRole('combobox', { name: 'Move Rotation talk to folder' })
    fireEvent.change(move, { target: { value: JSON.stringify(['Talks', '2026']) } })
    expect(index().entries[0].folder).toEqual(['Talks', '2026'])
    expect(index().version).toBe(1)
    expect(folderButton('Talks')).toHaveAccessibleName('Folder Talks, level 1, 1 graph')
    expect(within(panel()).getByText('Moved Rotation talk to folder Talks › 2026.')).toBeInTheDocument()
    await waitFor(() => expect(within(panel()).getByRole('combobox', { name: 'Move Rotation talk to folder' })).toHaveFocus())

    fireEvent.click(within(panel()).getByRole('button', { name: 'Rename folder Talks' }))
    const field = within(panel()).getByRole('textbox', { name: 'Name of folder Talks' })
    fireEvent.change(field, { target: { value: 'Lectures/2026' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(index().entries[0].folder).toEqual(['Lectures/2026', '2026'])
  })

  it('remembers collapsed folders per browser', () => {
    render(<App />)
    saveAs('Rotation talk')
    openLibrary()
    createFolder('Talks')
    revealActions(panel(), 'Actions for Rotation talk')
    fireEvent.change(within(panel()).getByRole('combobox', { name: 'Move Rotation talk to folder' }),
      { target: { value: JSON.stringify(['Talks']) } })
    fireEvent.click(folderButton('Talks'))
    expect(folderButton('Talks')).toHaveAttribute('aria-expanded', 'false')
    expect(within(panel()).queryByRole('button', { name: 'Open Rotation talk' })).not.toBeInTheDocument()
    expect(within(panel()).getByRole('button', { name: 'Open Rotation talk', hidden: true }).closest('li')).not.toBeVisible()
    expect(JSON.parse(window.localStorage.getItem(LIBRARY_COLLAPSED_FOLDERS_KEY)!).mine).toEqual([JSON.stringify(['Talks'])])
    cleanup()
    render(<App />)
    openLibrary()
    expect(folderButton('Talks')).toHaveAttribute('aria-expanded', 'false')
  })

  it('keeps focus on a renamed folder, with its collapsed state, and forgets it once deleted', async () => {
    render(<App />)
    openLibrary()
    createFolder('Talks')
    await waitFor(() => expect(folderButton('Talks')).toHaveFocus())
    fireEvent.click(folderButton('Talks'))
    fireEvent.click(within(panel()).getByRole('button', { name: 'Rename folder Talks' }))
    const field = within(panel()).getByRole('textbox', { name: 'Name of folder Talks' })
    fireEvent.change(field, { target: { value: 'Lectures' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(folderButton('Lectures')).toHaveAttribute('aria-expanded', 'false')
    expect(JSON.parse(window.localStorage.getItem(LIBRARY_COLLAPSED_FOLDERS_KEY)!).mine).toEqual([JSON.stringify(['Lectures'])])
    // The × deletes the folder with its graphs, so it says so (#519).
    expect(within(panel()).getByRole('button', { name: 'Delete folder Lectures' })).toHaveAttribute('title', 'Delete the folder and its graphs')
    fireEvent.click(within(panel()).getByRole('button', { name: 'Delete folder Lectures' }))
    expect(within(panel()).getByText('Folder Lectures deleted.')).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem(LIBRARY_COLLAPSED_FOLDERS_KEY)!).mine).toEqual([])
  })

  it('shows a new folder while an algebra filter is active', () => {
    render(<App />)
    saveAs('Rotation talk')
    openLibrary()
    const filters = within(within(panel()).getByRole('group', { name: 'Filter by algebra' })).getAllByRole('button')
    fireEvent.click(filters[filters.length - 1])
    createFolder('Talks')
    expect(folderButton('Talks')).toBeInTheDocument()
  })

  it('opens every collapsed folder above a graph moved into a subfolder', () => {
    render(<App />)
    saveAs('Rotation talk')
    openLibrary()
    createFolder('Talks')
    createFolder('2026', 'Talks')
    fireEvent.click(folderButton('Talks'))
    revealActions(panel(), 'Actions for Rotation talk')
    fireEvent.change(within(panel()).getByRole('combobox', { name: 'Move Rotation talk to folder' }),
      { target: { value: JSON.stringify(['Talks', '2026']) } })
    expect(folderButton('Talks')).toHaveAttribute('aria-expanded', 'true')
    expect(within(panel()).getByRole('button', { name: 'Open Rotation talk' })).toBeVisible()
  })

  it('follows a folder created in another tab', () => {
    render(<App />)
    openLibrary()
    window.localStorage.setItem(LIBRARY_FOLDERS_KEY, JSON.stringify({ version: 1, folders: [['Elsewhere']] }))
    fireEvent(window, new StorageEvent('storage', { key: LIBRARY_FOLDERS_KEY }))
    expect(folderButton('Elsewhere')).toBeInTheDocument()
  })

  it('deletes a non-empty folder after a confirmation that states how many graphs', () => {
    render(<App />)
    saveAs('One')
    openLibrary()
    revealActions(panel(), 'More library actions')
    fireEvent.click(within(panel()).getByRole('button', { name: 'Save as new graph…' }))
    fireEvent.change(within(panel()).getByRole('textbox', { name: 'Graph name' }), { target: { value: 'Two' } })
    fireEvent.click(within(panel()).getByRole('button', { name: 'Save' }))
    openLibrary()
    createFolder('Old')
    for (const name of ['One', 'Two']) {
      revealActions(panel(), `Actions for ${name}`)
      fireEvent.change(within(panel()).getByRole('combobox', { name: `Move ${name} to folder` }),
        { target: { value: JSON.stringify(['Old']) } })
    }
    fireEvent.click(within(panel()).getByRole('button', { name: 'Delete folder Old' }))
    const confirm = within(panel()).getByRole('alertdialog', { name: 'Confirm' })
    expect(confirm).toHaveTextContent('Delete the folder “Old” with its subfolders and the 2 graphs it contains?')
    // It is asked under the folder's row (#542).
    expect(confirm.closest('li')).toBe(within(panel()).getByRole('button', { name: 'Delete folder Old' }).closest('li'))
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect(index().entries).toHaveLength(2)
    fireEvent.click(within(panel()).getByRole('button', { name: 'Delete folder Old' }))
    fireEvent.click(within(panel()).getByRole('button', { name: 'Delete folder and 2 graphs' }))
    expect(index().entries).toHaveLength(0)
    expect(within(panel()).queryByRole('button', { name: /^Folder Old/ })).not.toBeInTheDocument()
  })

  it('shows Examples in a read-only folder tree and adds an example under its folder path', () => {
    render(<App />)
    openLibrary()
    fireEvent.click(within(panel()).getByRole('tab', { name: 'Examples' }))
    const examples = within(panel()).getByRole('list', { name: 'Examples' })
    expect(within(examples).getByRole('button', { name: /^Folder VGA\(2\), level 1, 3 graphs$/ })).toBeInTheDocument()
    expect(within(examples).getAllByRole('button', { name: /^Folder Basics, level 2, / })).toHaveLength(3)
    expect(within(examples).getByRole('button', { name: /^Folder CGA\(2\), level 1, 7 graphs$/ })).toBeInTheDocument()
    expect(within(examples).queryByRole('button', { name: /^(Rename|Remove) folder/ })).not.toBeInTheDocument()
    fireEvent.click(within(examples).getByRole('button', { name: 'Add PGA 2D Triangle Example to my library' }))
    expect(index().entries.find((entry) => entry.name === 'PGA 2D Triangle Example')?.folder).toEqual(['PGA(2)'])
    fireEvent.click(within(examples).getByRole('button', { name: "Add Euler's line to my library" }))
    expect(index().entries.find((entry) => entry.name === "Euler's line")?.folder).toEqual(['PGA(2)', 'Constructions'])
  })

  it('shows every graph and example as a card with a drawing of its scene', async () => {
    render(<App />)
    saveAs('Rotation talk')
    openLibrary()
    const card = within(panel()).getByRole('button', { name: 'Open Rotation talk' })
    const drawing = card.querySelector('svg.scene-thumbnail')!
    expect(drawing).toHaveAttribute('aria-hidden', 'true')
    // The panel opens before the drawings, which follow.
    expect(drawing).toHaveAttribute('data-pending', 'true')
    // The default document draws its vectors.
    await waitFor(() => expect(drawing.querySelectorAll('line, polygon').length).toBeGreaterThan(2))
    expect(drawing).not.toHaveAttribute('data-pending')
    fireEvent.click(within(panel()).getByRole('tab', { name: 'Examples' }))
    const examples = within(panel()).getByRole('list', { name: 'Examples' })
    const cards = within(examples).getAllByRole('button', { name: /^Open example / })
    expect(cards.length).toBeGreaterThan(1)
    for (const each of cards) expect(each.querySelector('svg.scene-thumbnail')).not.toBeNull()
    await waitFor(() => expect(within(examples).getByRole('button', { name: 'Open example PGA 2D Triangle Example' }).querySelectorAll('circle').length).toBeGreaterThanOrEqual(3))
    // A drawing is made once: the library reopens with it.
    fireEvent.click(screen.getByRole('button', { name: 'Library' }))
    openLibrary()
    fireEvent.click(within(panel()).getByRole('tab', { name: 'My graphs' }))
    expect(within(panel()).getByRole('button', { name: 'Open Rotation talk' }).querySelector('svg.scene-thumbnail')!.querySelectorAll('line, polygon').length).toBeGreaterThan(2)
  })

  it('paints each drawing in its graph\'s theme, not in the interface\'s (#568)', () => {
    render(<App />)
    saveAs('Rotation talk')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Theme' }), { target: { value: 'dark' } })
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    fireEvent.keyDown(document, { key: 'Escape' })
    const drawing = () => within(openLibrary()).getByRole('button', { name: 'Open Rotation talk' }).querySelector('svg.scene-thumbnail')!
    // Saved in the light theme, the graph is drawn light in the dark interface.
    expect(drawing()).toHaveClass('is-light')
    // The examples are light.
    fireEvent.click(within(panel()).getByRole('tab', { name: 'Examples' }))
    const examples = within(panel()).getByRole('list', { name: 'Examples' })
    for (const card of within(examples).getAllByRole('button', { name: /^Open example / }))
      expect(card.querySelector('svg.scene-thumbnail')).toHaveClass('is-light')
    fireEvent.click(within(panel()).getByRole('tab', { name: 'My graphs' }))
    // Saved again in the dark theme, it is drawn dark.
    fireEvent.click(screen.getByRole('button', { name: /^Save( \(unsaved changes\))?$/ }))
    expect(drawing()).toHaveClass('is-dark')
  })

  it('moves a graph by drag and drop onto a folder', () => {
    render(<App />)
    saveAs('Rotation talk')
    openLibrary()
    createFolder('Talks')
    const graphRow = within(panel()).getByRole('button', { name: 'Open Rotation talk' }).closest('li')!
    fireEvent.dragStart(graphRow)
    const folderRow = folderButton('Talks').closest('li')!
    fireEvent.dragOver(folderRow)
    fireEvent.drop(folderRow)
    expect(index().entries[0].folder).toEqual(['Talks'])
    // Dropping on the list moves it back to the root.
    fireEvent.dragStart(within(panel()).getByRole('button', { name: 'Open Rotation talk' }).closest('li')!)
    fireEvent.drop(within(panel()).getByRole('list', { name: 'Saved graphs' }))
    expect(index().entries[0].folder).toBeUndefined()
  })

  it('does not write the collapsed state in a temporary shared-scene session', async () => {
    const stored = { id: 'stored', name: 'Stored', algebraId: 'org.multivector.vga', createdAt: '2026-11-12T10:00:00.000Z', updatedAt: '2026-11-12T10:00:00.000Z', folder: ['Talks'] }
    window.localStorage.setItem(LIBRARY_INDEX_KEY, JSON.stringify({ version: 1, entries: [stored] }))
    window.localStorage.setItem(libraryDocumentKey('stored'), serializeCanonicalDocument(toCanonicalDocument(
      expressionDocument([{ id: 'item-1', source: 'S = 1' }], {}, { id: 'stored', title: 'Stored' }), 'light')))
    const shared = toCanonicalDocument(expressionDocument([{ id: 'item-1', source: 'Shared = vector(3, 4)' }], {}, { id: 'shared', title: 'A shared scene' }), 'light')
    window.history.replaceState(null, '', '/' + await encodeSceneFragment(shared))
    render(<App />)
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Expression 1' })).toHaveValue('Shared = vector(3, 4)'))
    openLibrary()
    fireEvent.click(folderButton('Talks'))
    expect(folderButton('Talks')).toHaveAttribute('aria-expanded', 'false')
    expect(window.localStorage.getItem(LIBRARY_COLLAPSED_FOLDERS_KEY)).toBeNull()
  })
})
