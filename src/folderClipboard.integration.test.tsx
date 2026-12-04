import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { parseCanonicalDocument, serializeCanonicalDocument, toCanonicalDocument } from './document/canonicalDocument'
import { ACTIVE_DOCUMENT_KEY } from './document/documentStorage'
import { expressionDocument, type ExpressionDocument } from './document/expressionDocument'
import { folderClipboardData, folderFragmentDocument, fragmentSources, serializeFolderFragment } from './document/folderFragment'

/** What the page wrote to the clipboard, by format. */
let written: Record<string, string> | null = null

class TestClipboardItem {
  readonly items: Record<string, Blob>
  constructor(items: Record<string, Blob>) { this.items = items }
  get types() { return Object.keys(this.items) }
  async getType(type: string) { return this.items[type] }
}

function stubClipboard(read?: () => Promise<TestClipboardItem[]>) {
  vi.stubGlobal('ClipboardItem', TestClipboardItem)
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      write: vi.fn(async (items: TestClipboardItem[]) => {
        written = Object.fromEntries(await Promise.all(Object.entries(items[0].items).map(async ([type, blob]) => [type, await blob.text()])))
      }),
      ...(read ? { read: vi.fn(read) } : {}),
    },
  })
}

beforeEach(() => {
  // Browser storage is read outside the test mode only.
  vi.stubEnv('MODE', 'development')
  written = null
  stubClipboard()
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'clipboard')
  window.localStorage.clear()
})

function open(document: ExpressionDocument) {
  window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(toCanonicalDocument(document, 'light')))
  render(<App />)
}

/** A graph with folder Sums holding S and folder Sums/Parts holding T, which uses A from outside. */
const source = () => ({
  ...expressionDocument([
    { id: 'item-1', source: 'A = 1' },
    { id: 'item-2', source: 'S = 2', folder: ['Sums'] },
    { id: 'item-3', source: 'T = A + S', folder: ['Sums', 'Parts'] },
    { id: 'item-4', kind: 'annotation' as const, source: 'A *note*', folder: ['Sums', 'Parts'] },
  ], { 'item-2': { style: 'teal-3' } }, { id: 'source', title: 'Source' }),
  folders: [{ path: ['Sums'], collapsed: false }, { path: ['Sums', 'Parts'], collapsed: true }],
})

const target = () => expressionDocument(
  [{ id: 'item-1', source: 'B = 5' }, { id: 'item-2', source: 'C = B + 1' }],
  {},
  { id: 'target', title: 'Target' },
)

const editorOf = (value: string) => screen.getAllByRole<HTMLInputElement>('textbox', { name: /^Expression \d+$/ })
  .find((element) => element.value === value)!
const sources = () => screen.getAllByRole<HTMLInputElement>('textbox', { name: /^Expression \d+$/ }).map((element) => element.value)
const handleFor = (value: string) => within(editorOf(value).closest('.expression-item') as HTMLElement)
  .getByRole('button', { name: /^Reorder / })
const folderButton = (name: string) => screen.getByRole('button', { name: new RegExp(`^Folder ${name}, level`) })
const stored = () => parseCanonicalDocument(window.localStorage.getItem(ACTIVE_DOCUMENT_KEY)!)
const notice = () => document.querySelector('.copy-notice')?.textContent ?? ''

function paste(element: HTMLElement, data: Record<string, string>) {
  fireEvent.paste(element, { clipboardData: { getData: (type: string) => data[type] ?? '', types: Object.keys(data) } })
}

/** The clipboard formats of folder `path` of a document, as Copy folder writes them. */
function clipboardOf(document: ExpressionDocument, path: string[]) {
  const fragment = folderFragmentDocument(document, path)!
  const { text, html } = folderClipboardData(serializeFolderFragment(toCanonicalDocument(fragment, 'light')), fragmentSources(fragment))
  return { 'text/plain': text, 'text/html': html }
}

describe('copying a folder into another graph (#366)', () => {
  it('copies a folder with its rows, then pastes it after the focused row of another graph in one undo step', async () => {
    open(source())
    expect(screen.queryByRole('button', { name: 'Copy folder Sums' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open appearance menu for folder Sums' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Folder Sums' })).getByRole('button', { name: 'Copy folder' }))
    await waitFor(() => expect(notice()).toBe(
      'Folder Sums copied with 3 rows. Paste it into any graph with Ctrl+V or ⌘V in the expression panel.'))
    expect(written?.['text/plain']).toBe('S = 2\nT = A + S\n"A *note*')
    const clipboard = { ...written! }
    cleanup()

    open(target())
    paste(handleFor('B = 5'), clipboard)
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 3 rows')
    // Parts stays collapsed, so T is not shown.
    expect(sources()).toEqual(['B = 5', 'S = 2', 'C = B + 1'])
    await waitFor(() => expect(notice()).toBe('Folder Sums pasted with 3 rows; 1 row references a name not in this graph.'))
    await waitFor(() => expect(folderButton('Sums')).toHaveFocus())
    // The subfolder keeps its collapsed state, and the rows their appearance.
    expect(folderButton('Parts')).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => {
      const document = stored()
      expect(document.items.map(({ folder }) => folder ?? [])).toEqual([[], ['Sums'], ['Sums', 'Parts'], ['Sums', 'Parts'], []])
      expect(document.appearance[document.items[1].id].style).toBe('teal-3')
      expect(new Set(document.items.map(({ id }) => id)).size).toBe(5)
    })

    // Pasting again beside it renames the copy.
    paste(handleFor('C = B + 1'), clipboard)
    expect(folderButton('Sums 2')).toHaveAccessibleName('Folder Sums 2, level 1, 3 rows')

    fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
    expect(screen.queryByRole('button', { name: /^Folder Sums 2, level/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
    expect(screen.queryByRole('button', { name: /^Folder Sums, level/ })).toBeNull()
    expect(sources()).toEqual(['B = 5', 'C = B + 1'])
  })

  it('pastes after a focused folder, beside it, and leaves a paste into a source editor to the editor', () => {
    open(source())
    const clipboard = clipboardOf(source(), ['Sums', 'Parts'])
    paste(folderButton('Sums'), clipboard)
    // Beside Sums, at the top level, where no folder is named Parts.
    expect(screen.getByRole('button', { name: 'Folder Parts, level 1, 2 rows' })).toHaveAttribute('aria-expanded', 'false')
    // From a row inside a folder, the paste goes after that folder: folders stay at the top level.
    paste(handleFor('S = 2'), clipboard)
    expect(screen.getByRole('button', { name: 'Folder Parts 2, level 1, 2 rows' })).toBeInTheDocument()
    const order = screen.getAllByRole('button', { name: /^Folder .*, level/ }).map((element) => element.getAttribute('aria-label') ?? element.textContent)
    expect(order.map((label) => /^Folder (.*), level (\d)/.exec(label ?? '')?.slice(1).join('@'))).toEqual(['Sums@1', 'Parts@2', 'Parts 2@1', 'Parts@1'])

    // In an editor the plain text is pasted, one row per line (#336).
    const editor = editorOf('A = 1')
    editor.setSelectionRange(5, 5)
    paste(editor, clipboard)
    expect(sources()[0]).toBe('A = 1T = A + S')
    expect(screen.queryByRole('button', { name: /^Folder Parts 3, level/ })).toBeNull()
  })

  it('warns when the folder was copied from another algebra, and refuses an invalid fragment', async () => {
    const pga: ExpressionDocument = {
      ...expressionDocument([{ id: 'item-1', source: 'P = point(1, 2)', folder: ['Points'] }]),
      algebra: { algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: {} },
      interpretation: { interpretationId: 'org.multivector.pga-2d', interpretationVersion: 1 },
      folders: [{ path: ['Points'], collapsed: false }],
    }
    open(target())
    paste(handleFor('C = B + 1'), clipboardOf(pga, ['Points']))
    expect(folderButton('Points')).toBeInTheDocument()
    await waitFor(() => expect(notice()).toMatch(/^Folder Points pasted with 1 row.* Copied from PGA · 2D; some rows may not evaluate in VGA · 2D\.$/))

    const before = sources()
    paste(handleFor('B = 5'), { 'text/html': '<pre data-gamut-fragment="e30=">{}</pre>' })
    expect(notice()).toBe('The copied rows cannot be pasted. FRAGMENT_SHAPE: The fragment version is missing or unknown.')
    expect(sources()).toEqual(before)
    // Clipboard HTML without a fragment is not a folder paste.
    paste(handleFor('B = 5'), { 'text/html': '<p>Hello</p>', 'text/plain': 'Hello' })
    expect(sources()).toEqual(before)
  })

  it('refuses a paste that would exceed the folder limit, changing nothing', () => {
    // 255 folders: the two of Sums would make 257. The row limit is covered by folderFragment.test.ts.
    open({ ...target(), folders: Array.from({ length: 255 }, (_, index) => ({ path: [`F${index}`], collapsed: true })) })
    paste(handleFor('B = 5'), clipboardOf(source(), ['Sums']))
    expect(notice()).toBe('The paste would make more than 256 folders; nothing was changed.')
    expect(screen.queryByRole('button', { name: /^Folder Sums, level/ })).toBeNull()
  })

  it('pastes from the add menu at the end of the graph, or says how to paste when the clipboard cannot be read', async () => {
    const clipboard = clipboardOf(source(), ['Sums'])
    stubClipboard(async () => [new TestClipboardItem({
      'text/plain': new Blob([clipboard['text/plain']]),
      'text/html': new Blob([clipboard['text/html']]),
    })])
    open(target())
    fireEvent.click(screen.getByRole('button', { name: 'More to add' }))
    await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' })) })
    await waitFor(() => expect(folderButton('Sums')).toBeInTheDocument())
    expect(sources()).toEqual(['B = 5', 'C = B + 1', 'S = 2'])
    cleanup()

    stubClipboard()
    open(target())
    fireEvent.click(screen.getByRole('button', { name: 'More to add' }))
    await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' })) })
    await waitFor(() => expect(notice()).toBe(
      'This browser does not let GAMUT read the clipboard. Press Ctrl+V or ⌘V in the expression panel to paste a folder or an expression.'))
  })
})

describe('copying an expression with its appearance (#465)', () => {
  /** A graph with a color row C and a vector P colored by it, with a style and a label. */
  const styled = () => expressionDocument(
    [{ id: 'item-1', source: 'C = rgb(1, 0, 0)' }, { id: 'item-2', source: 'P = vector(1, 2)' }],
    { 'item-2': { style: 'teal-3', label: 'Pivot', colorItemId: 'item-1' } },
    { id: 'styled', title: 'Styled' },
  )

  it('copies an expression from its menu and pastes it, with its appearance, into another graph', async () => {
    open(styled())
    fireEvent.click(screen.getByRole('button', { name: 'Open Vector menu for Pivot' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Vector' })).getByRole('button', { name: 'Copy expression' }))
    await waitFor(() => expect(notice()).toBe(
      'Expression copied with its appearance. Paste it into any graph with Ctrl+V or ⌘V in the expression panel.'))
    expect(written?.['text/plain']).toBe('P = vector(1, 2)')
    const clipboard = { ...written! }
    cleanup()

    open(target())
    paste(handleFor('B = 5'), clipboard)
    expect(sources()).toEqual(['B = 5', 'P = vector(1, 2)', 'C = B + 1'])
    await waitFor(() => expect(notice()).toBe('Expression pasted.'))
    await waitFor(() => {
      const document = stored()
      const pasted = document.items[1]
      expect(pasted.id).not.toBe('item-2')
      expect(document.appearance[pasted.id]).toMatchObject({ style: 'teal-3', label: 'Pivot', colorItemId: null })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
    expect(sources()).toEqual(['B = 5', 'C = B + 1'])
  })

  it('keeps the color row when pasted into the same graph, and reports the duplicate name', async () => {
    open(styled())
    fireEvent.click(screen.getByRole('button', { name: 'Open Vector menu for Pivot' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Vector' })).getByRole('button', { name: 'Copy expression' }))
    await waitFor(() => expect(written).not.toBeNull())
    fireEvent.keyDown(document, { key: 'Escape' })
    paste(handleFor('P = vector(1, 2)'), { ...written! })
    expect(sources()).toEqual(['C = rgb(1, 0, 0)', 'P = vector(1, 2)', 'P = vector(1, 2)'])
    await waitFor(() => expect(notice()).toBe('Expression pasted; 1 row declares a name already declared in this graph.'))
    await waitFor(() => {
      const document = stored()
      expect(document.appearance[document.items[2].id].colorItemId).toBe('item-1')
    })
  })
})
