import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import App from './App'
import { HOLD_TO_CONFIRM_MS } from './hooks/useHoldToConfirm'
import { parseCanonicalDocument, serializeCanonicalDocument, toCanonicalDocument } from './document/canonicalDocument'
import { ACTIVE_DOCUMENT_KEY } from './document/documentStorage'
import { expressionDocument, type ExpressionDocument } from './document/expressionDocument'

beforeEach(() => {
  // Browser storage is read outside the test mode only.
  vi.stubEnv('MODE', 'development')
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  window.localStorage.clear()
})

function open(document: ExpressionDocument) {
  window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(toCanonicalDocument(document, 'light')))
  render(<App />)
}

const flat = () => expressionDocument(
  ['A = 1', 'B = 2', 'C = A + B'].map((source, index) => ({ id: `item-${index + 1}`, source })),
  {},
  { id: 'folders', title: 'Folders' },
)

const editorOf = (value: string) => screen.getAllByRole<HTMLInputElement>('textbox', { name: /^Expression \d+$/ })
  .find((element) => element.value === value)!
const handleFor = (value: string) => within(editorOf(value).closest('.expression-item') as HTMLElement)
  .getByRole('button', { name: /^Reorder / })
const visibleSources = () => screen.getAllByRole<HTMLInputElement>('textbox', { name: /^Expression \d+$/ })
  .filter((element) => !element.closest('[hidden]'))
  .map((element) => element.value)
/** The hold that deletes folder `name` with what it holds, in its appearance menu, which it opens if needed. */
function holdToDelete(name: string, contents: string) {
  if (!screen.queryByRole('dialog', { name: `Folder ${name}` })) {
    fireEvent.click(screen.getByRole('button', { name: `Open appearance menu for folder ${name}` }))
  }
  return within(screen.getByRole('dialog', { name: `Folder ${name}` }))
    .getByRole('button', { name: `Hold to delete folder ${name} and its ${contents}` })
}
const folderButton = (name: string) => screen.getByRole('button', { name: new RegExp(`^Folder ${name}, level`) })
const stored = () => parseCanonicalDocument(window.localStorage.getItem(ACTIVE_DOCUMENT_KEY)!)

/** Opens the add menu of the toolbar and chooses one of its items. */
function openAddMenuItem(name: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  fireEvent.click(screen.getByRole('menuitem', { name }))
}

describe('expression folders (DOC-013, A11Y-011)', () => {
  it('creates and names a folder, then moves a row into and out of it by keyboard', async () => {
    open(flat())
    openAddMenuItem('New folder')
    const name = screen.getByRole('textbox', { name: 'Name of folder New folder' })
    expect(name).toHaveFocus()
    fireEvent.change(name, { target: { value: '  Sums  ' } })
    fireEvent.keyDown(name, { key: 'Enter' })
    expect(folderButton('Sums')).toHaveAttribute('aria-expanded', 'true')
    // Enter goes on to write in the folder: a new row in it takes the focus.
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 1 row')
    await waitFor(() => expect(editorOf('')).toHaveFocus())
    expect(editorOf('').closest('.folder-member')).toHaveStyle({ '--folder-depth': '1' })
    fireEvent.keyDown(editorOf(''), { key: 'Backspace' })
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 0 rows')

    // C is the last row: Alt+Down enters the empty folder after it.
    handleFor('C = A + B').focus()
    fireEvent.keyDown(handleFor('C = A + B'), { key: 'ArrowDown', altKey: true })
    expect(screen.getByText('Moved C to position 1 of 1 in folder Sums.')).toBeInTheDocument()
    expect(handleFor('C = A + B')).toHaveFocus()
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 1 row')
    await waitFor(() => expect(stored().items[2].folder).toEqual(['Sums']))
    // The value is unchanged: folders never change evaluation.
    expect(within(editorOf('C = A + B').closest('.expression-item') as HTMLElement).getByText('3')).toBeInTheDocument()

    // Alt+Up from the first row of the folder leaves it, before the folder.
    fireEvent.keyDown(handleFor('C = A + B'), { key: 'ArrowUp', altKey: true })
    expect(screen.getByText('Moved C to position 3 of 4.')).toBeInTheDocument()
    expect(handleFor('C = A + B')).toHaveFocus()

    // Undo restores the row in the folder; undo again removes it from there.
    fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 1 row')
  })

  it('collapses a folder without a history entry and hides its rows', async () => {
    open({
      ...flat(),
      items: flat().items.map((item, index) => index > 0 ? { ...item, folder: ['Sums'] } : item),
      folders: [{ path: ['Sums'], collapsed: false }],
    })
    expect(visibleSources()).toEqual(['A = 1', 'B = 2', 'C = A + B'])
    const undo = screen.getByRole('button', { name: 'Undo document change' })
    expect(undo).toBeDisabled()
    fireEvent.click(folderButton('Sums'))
    expect(folderButton('Sums')).toHaveAttribute('aria-expanded', 'false')
    expect(visibleSources()).toEqual(['A = 1'])
    expect(undo).toBeDisabled()
    await waitFor(() => expect(stored().folders).toEqual([{ path: ['Sums'], collapsed: true, overwrite: [], appearance: null, before: null }]))

    // Plain arrows skip the hidden rows.
    fireEvent.click(folderButton('Sums'))
    expect(visibleSources()).toEqual(['A = 1', 'B = 2', 'C = A + B'])
  })

  it('refuses an empty or duplicate name, and removing a folder keeps its rows', () => {
    open({
      ...flat(),
      items: flat().items.map((item, index) => index === 1 ? { ...item, folder: ['Sums'] } : item),
      folders: [{ path: ['Sums'], collapsed: false }, { path: ['Other'], collapsed: false }],
    })
    fireEvent.click(screen.getByRole('button', { name: 'Rename folder Sums' }))
    const name = screen.getByRole('textbox', { name: 'Name of folder Sums' })
    fireEvent.change(name, { target: { value: '   ' } })
    fireEvent.keyDown(name, { key: 'Enter' })
    expect(screen.getByRole('alert')).toHaveTextContent('A folder name cannot be empty.')
    fireEvent.change(name, { target: { value: 'Other' } })
    fireEvent.keyDown(name, { key: 'Enter' })
    expect(screen.getByRole('alert')).toHaveTextContent('A folder named “Other” already exists here.')
    fireEvent.keyDown(name, { key: 'Escape' })
    expect(folderButton('Sums')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Remove folder Sums' }))
    expect(screen.queryByRole('button', { name: /^Folder Sums/ })).not.toBeInTheDocument()
    expect(visibleSources()).toEqual(['A = 1', 'B = 2', 'C = A + B'])
    fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
    expect(folderButton('Sums')).toBeInTheDocument()
  })

  it('deletes a folder with its subfolders and rows after a hold, in one undo step (#364)', () => {
    const start = {
      ...flat(),
      items: [
        ...flat().items.map((item, index) => index === 0 ? item : { ...item, folder: index === 1 ? ['Sums'] : ['Sums', 'Inner'] }),
        { id: 'item-4', source: 'D = 4' },
      ],
      folders: [{ path: ['Sums'], collapsed: false }, { path: ['Sums', 'Inner'], collapsed: false }],
    }
    vi.useFakeTimers()
    try {
      open(start)
      const hold = holdToDelete('Sums', '2 rows')
      // Released early, nothing is deleted.
      fireEvent.pointerDown(hold)
      act(() => void vi.advanceTimersByTime(HOLD_TO_CONFIRM_MS / 2))
      fireEvent.pointerUp(hold)
      act(() => void vi.advanceTimersByTime(HOLD_TO_CONFIRM_MS))
      expect(visibleSources()).toEqual(['A = 1', 'B = 2', 'C = A + B', 'D = 4'])

      // The keyboard holds with Enter, like the clear control.
      hold.focus()
      fireEvent.keyDown(hold, { key: 'Enter' })
      act(() => void vi.advanceTimersByTime(HOLD_TO_CONFIRM_MS))
      fireEvent.keyUp(window, { key: 'Enter' })
      expect(visibleSources()).toEqual(['A = 1', 'D = 4'])
      expect(screen.queryByRole('button', { name: /^Folder (Sums|Inner)/ })).not.toBeInTheDocument()
      expect(screen.getByText('Folder Sums deleted with 2 rows. Ctrl+Z to undo.')).toBeInTheDocument()
      act(() => void vi.runOnlyPendingTimers())
      expect(editorOf('D = 4')).toHaveFocus()

      // One undo restores the folders, the rows and their order; redo deletes them again.
      fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
      expect(visibleSources()).toEqual(['A = 1', 'B = 2', 'C = A + B', 'D = 4'])
      expect(folderButton('Inner')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Redo document change' }))
      expect(visibleSources()).toEqual(['A = 1', 'D = 4'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('stops a playing slider of a folder it deletes, and focuses the row before when none follows', () => {
    const slider = { mode: 'slider', minimumSource: '0', maximumSource: '10', stepSource: '1', animation: { mode: 'loop', direction: 'forward', durationSeconds: 1 } } as const
    vi.useFakeTimers()
    try {
      open({
        ...flat(),
        items: flat().items.map((item, index) => index === 0 ? item : { ...item, folder: ['Sums'], ...(index === 1 ? { control: slider } : {}) }),
        folders: [{ path: ['Sums'], collapsed: false }],
      })
      fireEvent.click(within(editorOf('B = 2').closest('.expression-item') as HTMLElement)
        .getByRole('button', { name: 'Play scalar animation' }))
      expect(screen.getAllByRole('button', { name: 'Pause scalar animation' }).length).toBeGreaterThan(0)
      fireEvent.pointerDown(holdToDelete('Sums', '2 rows'))
      act(() => void vi.advanceTimersByTime(HOLD_TO_CONFIRM_MS))
      expect(visibleSources()).toEqual(['A = 1'])
      act(() => void vi.runOnlyPendingTimers())
      expect(editorOf('A = 1')).toHaveFocus()
      // The deletion is one step: playback left no value change behind it.
      fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
      expect(visibleSources()).toEqual(['A = 1', 'B = 2', 'C = A + B'])
      expect(screen.queryAllByRole('button', { name: 'Pause scalar animation' })).toHaveLength(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('stops a slider playing outside the folder, so that Escape cannot bring the folder back', () => {
    const slider = { mode: 'slider', minimumSource: '0', maximumSource: '10', stepSource: '1', animation: { mode: 'loop', direction: 'forward', durationSeconds: 1 } } as const
    vi.useFakeTimers()
    try {
      open({
        ...flat(),
        items: flat().items.map((item, index) => index === 0 ? { ...item, control: slider } : { ...item, folder: ['Sums'] }),
        folders: [{ path: ['Sums'], collapsed: false }],
      })
      fireEvent.click(within(editorOf('A = 1').closest('.expression-item') as HTMLElement)
        .getByRole('button', { name: 'Play scalar animation' }))
      fireEvent.pointerDown(holdToDelete('Sums', '2 rows'))
      act(() => void vi.advanceTimersByTime(HOLD_TO_CONFIRM_MS))
      expect(screen.queryAllByRole('button', { name: 'Pause scalar animation' })).toHaveLength(0)
      expect(visibleSources()).toEqual(['A = 1'])
      // Escape cancels a playing slider: nothing plays, so the deletion stays.
      fireEvent.keyDown(window, { key: 'Escape' })
      act(() => void vi.runOnlyPendingTimers())
      expect(visibleSources()).toEqual(['A = 1'])
      // The deletion is its own step.
      fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
      expect(visibleSources()).toEqual(['A = 1', 'B = 2', 'C = A + B'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('stops every slider playing inside the folder, in one undo step', () => {
    const slider = { mode: 'slider', minimumSource: '0', maximumSource: '10', stepSource: '1', animation: { mode: 'loop', direction: 'forward', durationSeconds: 1 } } as const
    vi.useFakeTimers()
    try {
      open({
        ...expressionDocument(['A = 1', 'B = 2', 'C = 3'].map((source, index) => ({ id: `item-${index + 1}`, source })), {}, { id: 'folders', title: 'Folders' }),
        items: ['A = 1', 'B = 2', 'C = 3'].map((source, index) => ({ id: `item-${index + 1}`, source, ...(index === 0 ? {} : { folder: ['Sliders'], control: slider }) })),
        folders: [{ path: ['Sliders'], collapsed: false }],
      })
      for (const source of ['B = 2', 'C = 3']) {
        fireEvent.click(within(editorOf(source).closest('.expression-item') as HTMLElement)
          .getByRole('button', { name: 'Play scalar animation' }))
      }
      expect(screen.getAllByRole('button', { name: 'Pause scalar animation' }).length).toBeGreaterThanOrEqual(2)
      fireEvent.pointerDown(holdToDelete('Sliders', '2 rows'))
      act(() => void vi.advanceTimersByTime(HOLD_TO_CONFIRM_MS))
      act(() => void vi.runOnlyPendingTimers())
      expect(visibleSources()).toEqual(['A = 1'])
      expect(screen.queryAllByRole('button', { name: 'Pause scalar animation' })).toHaveLength(0)
      expect(screen.queryByText(/animation stopped because/)).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
      expect(visibleSources()).toEqual(['A = 1', 'B = 2', 'C = 3'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('deletes a folder with its rows from its menu only, after a hold', () => {
    open({
      ...expressionDocument([
        { id: 'a', source: 'A = vector(1, 0)' },
        { id: 'b', source: 'B = vector(0, 1)', folder: ['Basis'] },
      ], {}, { id: 'folders', title: 'Folders' }),
      folders: [{ path: ['Basis'], collapsed: false }],
    })
    // Only in the menu: the row offers no hold of its own.
    expect(within(folderButton('Basis').closest('.folder-row') as HTMLElement).queryByRole('button', { name: /^Hold to delete/ })).toBeNull()
    vi.useFakeTimers()
    try {
      const hold = holdToDelete('Basis', '1 row')
      expect(hold).toHaveTextContent('Delete folder')
      // Released early, nothing is deleted.
      fireEvent.pointerDown(hold)
      act(() => void vi.advanceTimersByTime(HOLD_TO_CONFIRM_MS / 2))
      expect(hold).toHaveClass('is-holding')
      fireEvent.pointerUp(hold)
      act(() => void vi.advanceTimersByTime(HOLD_TO_CONFIRM_MS))
      expect(folderButton('Basis')).toBeInTheDocument()

      fireEvent.pointerDown(hold)
      act(() => void vi.advanceTimersByTime(HOLD_TO_CONFIRM_MS))
      expect(screen.queryByRole('button', { name: /^Folder Basis/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('dialog', { name: 'Folder Basis' })).not.toBeInTheDocument()
      expect(screen.getByText('Folder Basis deleted with 1 row. Ctrl+Z to undo.')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
      expect(folderButton('Basis')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('lets a key held past the confirmation act on nothing until it is released', () => {
    vi.useFakeTimers()
    try {
      open({
        ...flat(),
        items: [...flat().items.map((item, index) => index === 0 ? item : { ...item, folder: ['Sums'] }), { id: 'item-4', source: 'D = 4' }],
        folders: [{ path: ['Sums'], collapsed: false }],
      })
      const hold = holdToDelete('Sums', '2 rows')
      hold.focus()
      fireEvent.keyDown(hold, { key: 'Enter' })
      act(() => void vi.advanceTimersByTime(HOLD_TO_CONFIRM_MS))
      act(() => void vi.runOnlyPendingTimers())
      expect(editorOf('D = 4')).toHaveFocus()
      // The key repeats into the row that took focus, and adds no row.
      fireEvent.keyDown(editorOf('D = 4'), { key: 'Enter', repeat: true })
      fireEvent.keyDown(editorOf('D = 4'), { key: 'Enter', repeat: true })
      expect(visibleSources()).toEqual(['A = 1', 'D = 4'])
      fireEvent.keyUp(editorOf('D = 4'), { key: 'Enter' })
      // Once released, Enter works again.
      fireEvent.keyDown(editorOf('D = 4'), { key: 'Enter' })
      expect(visibleSources()).toEqual(['A = 1', 'D = 4', ''])
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows what a folder holds in its appearance menu, not on its row (#490)', () => {
    const document = flat()
    open({
      ...document,
      items: document.items.map((item, index) => index === 0 ? item : { ...item, folder: index === 1 ? ['Sums'] : ['Sums', 'Inner'] }),
      folders: [{ path: ['Sums'], collapsed: false }, { path: ['Sums', 'Inner'], collapsed: false }, { path: ['Empty'], collapsed: false }],
    })
    expect(window.document.querySelector('.folder-count')).toBeNull()
    // The accessible name keeps the count.
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 2 rows')
    fireEvent.click(screen.getByRole('button', { name: 'Open appearance menu for folder Sums' }))
    expect(within(screen.getByRole('dialog', { name: 'Folder Sums' })).getByText('2 rows, 1 folder')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Close Folder Sums menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open appearance menu for folder Empty' }))
    expect(within(screen.getByRole('dialog', { name: 'Folder Empty' })).getByText('Empty')).toBeInTheDocument()
  })

  it('leaves one empty, focused expression row when a folder takes the last ones with it (#475)', () => {
    vi.useFakeTimers()
    try {
      open({ ...flat(), items: flat().items.map((item) => ({ ...item, folder: ['Sums'] })), folders: [{ path: ['Sums'], collapsed: false }] })
      const hold = holdToDelete('Sums', '3 rows')
      hold.focus()
      fireEvent.keyDown(hold, { key: 'Enter' })
      act(() => void vi.advanceTimersByTime(HOLD_TO_CONFIRM_MS))
      fireEvent.keyUp(window, { key: 'Enter' })
      act(() => void vi.runOnlyPendingTimers())
      expect(visibleSources()).toEqual([''])
      expect(editorOf('')).toHaveFocus()
      // One undo restores the folder and its rows, without the empty row.
      fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
      expect(visibleSources()).toEqual(['A = 1', 'B = 2', 'C = A + B'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('offers no deletion with contents for an empty folder', () => {
    open({ ...flat(), folders: [{ path: ['Empty'], collapsed: false }] })
    expect(screen.getByRole('button', { name: 'Remove folder Empty' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open appearance menu for folder Empty' }))
    expect(within(screen.getByRole('dialog', { name: 'Folder Empty' })).queryByRole('button', { name: /^Hold to delete/ })).toBeNull()
  })

  it('refuses a name over the limit and keeps the name field open', () => {
    open({ ...flat(), folders: [{ path: ['Sums'], collapsed: false }] })
    fireEvent.click(screen.getByRole('button', { name: 'Rename folder Sums' }))
    const name = screen.getByRole('textbox', { name: 'Name of folder Sums' })
    fireEvent.change(name, { target: { value: 'x'.repeat(200) } })
    fireEvent.keyDown(name, { key: 'Enter' })
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText(/^Folder renamed to/)).not.toBeInTheDocument()
    fireEvent.keyDown(name, { key: 'Escape' })
    expect(folderButton('Sums')).toBeInTheDocument()
  })

  it('does not move focus later when a row cannot move', () => {
    open(flat())
    editorOf('A = 1').focus()
    fireEvent.keyDown(editorOf('A = 1'), { key: 'ArrowUp', altKey: true })
    expect(screen.getByText('A cannot move up.')).toBeInTheDocument()
    editorOf('C = A + B').focus()
    fireEvent.change(editorOf('C = A + B'), { target: { value: 'C = A + B + 1' } })
    expect(editorOf('C = A + B + 1')).toHaveFocus()
  })

  it('lets a document that holds only folders be cleared', () => {
    open({ ...flat(), items: [], folders: [{ path: ['Sums'], collapsed: false }] })
    expect(screen.getByRole('button', { name: /clear/i })).toBeEnabled()
  })

  it('edits the name of a folder by clicking it, and toggles it by its chevron only', () => {
    open({ ...flat(), folders: [{ path: ['Sums'], collapsed: false }] })
    expect(screen.queryByText('✎')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('Sums'))
    const name = screen.getByRole('textbox', { name: 'Name of folder Sums' })
    expect(name).toHaveFocus()
    expect(folderButton('Sums')).toHaveAttribute('aria-expanded', 'true')
    fireEvent.change(name, { target: { value: 'Totals' } })
    fireEvent.keyDown(name, { key: 'Enter' })
    expect(folderButton('Totals')).toBeInTheDocument()
  })

  it('moves a folder with its rows by its handle, without entering another folder', () => {
    open({
      ...flat(),
      items: flat().items.map((item, index) => index === 0 ? { ...item, folder: ['Sums'] } : item),
      folders: [{ path: ['Sums'], collapsed: false }, { path: ['Other'], collapsed: false }],
    })
    const handle = (name: string) => screen.getByRole('button', { name: `Reorder folder ${name}. Alt plus arrow keys to move.` })
    fireEvent.keyDown(handle('Sums'), { key: 'ArrowDown', altKey: true })
    expect(screen.getByText('Moved folder Sums to position 2 of 4.')).toBeInTheDocument()
    expect(visibleSources()).toEqual(['B = 2', 'A = 1', 'C = A + B'])
    // The value of a row is unchanged by the move of its folder.
    expect(within(editorOf('C = A + B').closest('.expression-item') as HTMLElement).getByText('3')).toBeInTheDocument()
    fireEvent.keyDown(handle('Sums'), { key: 'End', altKey: true })
    expect(visibleSources()).toEqual(['B = 2', 'C = A + B', 'A = 1'])
    // The folder next to it is passed, not entered: every folder stays at the top level.
    fireEvent.keyDown(handle('Sums'), { key: 'ArrowDown', altKey: true })
    expect(visibleSources()).toEqual(['B = 2', 'C = A + B', 'A = 1'])
    expect(screen.getByRole('button', { name: /^Folder Other, level 1/ }).compareDocumentPosition(screen.getByRole('button', { name: /^Folder Sums, level 1/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.keyDown(handle('Sums'), { key: 'ArrowDown', altKey: true })
    expect(screen.getByText('Folder Sums cannot move down.')).toBeInTheDocument()
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 1 row')
    expect(folderButton('Other')).toHaveAccessibleName('Folder Other, level 1, 0 rows')
    fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
    fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
    expect(visibleSources()).toEqual(['B = 2', 'A = 1', 'C = A + B'])
  })

  it('drops a row after a last folder that is collapsed, marked under that folder', () => {
    open({
      ...flat(),
      items: flat().items.map((item, index) => index === 2 ? { ...item, folder: ['Sums'] } : item),
      folders: [{ path: ['Sums'], collapsed: true }],
    })
    const header = folderButton('Sums').closest('.folder-row') as HTMLElement
    const rows = screen.getAllByRole('textbox', { name: /^Expression \d+$/ })
      .map((element) => element.closest('.expression-item') as HTMLElement)
    rows.forEach((row, index) => {
      row.getBoundingClientRect = () => (row.closest('[hidden]')
        ? { top: 0, bottom: 0, height: 0 } : { top: index * 40, bottom: 40 + index * 40, height: 40 }) as DOMRect
    })
    header.getBoundingClientRect = () => ({ top: 80, bottom: 110, height: 30 }) as DOMRect
    fireEvent.pointerDown(handleFor('A = 1'), { pointerId: 1 })
    // A collapsed folder's header has three zones: before, into, and after it,
    // which a full panel leaves as the only way past a last folder.
    fireEvent.pointerMove(window, { clientY: 84 })
    expect(header).toHaveClass('drop-before')
    fireEvent.pointerMove(window, { clientY: 95 })
    expect(header).toHaveClass('drop-into')
    fireEvent.pointerMove(window, { clientY: 107 })
    expect(header).toHaveClass('drop-after')
    expect(document.querySelector('.drop-end-marker')).toBeNull()
    // Below the collapsed folder, the mark is under it, at the end of the list,
    // not on the row hidden in the folder.
    fireEvent.pointerMove(window, { clientY: 130 })
    const marker = document.querySelector('.drop-end-marker')
    expect(marker).not.toBeNull()
    let shown = marker!.previousElementSibling
    while (shown?.hasAttribute('hidden')) shown = shown.previousElementSibling
    expect(shown).toContainElement(header)
    expect(document.querySelector('.drop-before, .drop-after, .drop-into')).toBeNull()
    fireEvent.pointerUp(window, { pointerId: 1 })
    expect(document.querySelector('.drop-end-marker')).toBeNull()
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 1 row')
    expect(visibleSources()).toEqual(['B = 2', 'A = 1'])
    expect(stored().items.map(({ source }) => source)).toEqual(['B = 2', 'C = A + B', 'A = 1'])
  })

  it('drops a row after a collapsed folder from the bottom of its header', () => {
    open({
      ...flat(),
      items: flat().items.map((item, index) => index === 2 ? { ...item, folder: ['Sums'] } : item),
      folders: [{ path: ['Sums'], collapsed: true }],
    })
    const header = folderButton('Sums').closest('.folder-row') as HTMLElement
    screen.getAllByRole('textbox', { name: /^Expression \d+$/ })
      .map((element) => element.closest('.expression-item') as HTMLElement)
      .forEach((row, index) => {
        row.getBoundingClientRect = () => (row.closest('[hidden]')
          ? { top: 0, bottom: 0, height: 0 } : { top: index * 40, bottom: 40 + index * 40, height: 40 }) as DOMRect
      })
    header.getBoundingClientRect = () => ({ top: 80, bottom: 110, height: 30 }) as DOMRect
    fireEvent.pointerDown(handleFor('A = 1'), { pointerId: 1 })
    fireEvent.pointerMove(window, { clientY: 107 })
    fireEvent.pointerUp(window, { pointerId: 1 })
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 1 row')
    expect(stored().items.map(({ source }) => source)).toEqual(['B = 2', 'C = A + B', 'A = 1'])
  })

  it('drops a dragged folder before another folder, never into it', () => {
    open({
      ...flat(),
      items: flat().items.map((item, index) => index === 0 ? { ...item, folder: ['Sums'] } : item),
      folders: [{ path: ['Sums'], collapsed: false }, { path: ['Other'], collapsed: false }],
    })
    const header = (name: string) => folderButton(name).closest('.folder-row') as HTMLElement
    header('Sums').getBoundingClientRect = () => ({ top: 0, bottom: 30, height: 30 }) as DOMRect
    screen.getAllByRole('textbox', { name: /^Expression \d+$/ }).forEach((element, index) => {
      (element.closest('.expression-item') as HTMLElement).getBoundingClientRect = () => ({ top: 30 + index * 40, bottom: 70 + index * 40, height: 40 }) as DOMRect
    })
    header('Other').getBoundingClientRect = () => ({ top: 150, bottom: 180, height: 30 }) as DOMRect
    fireEvent.pointerDown(screen.getByRole('button', { name: /^Reorder folder Sums/ }), { pointerId: 1 })
    // Over its own row, a folder has no target.
    fireEvent.pointerMove(window, { clientY: 40 })
    expect(document.querySelector('.drop-before, .drop-after, .drop-into')).toBeNull()
    fireEvent.pointerMove(window, { clientY: 175 })
    expect(header('Other')).toHaveClass('drop-before')
    expect(header('Other')).not.toHaveClass('drop-into')
    fireEvent.pointerUp(window, { pointerId: 1 })
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 1 row')
    expect(visibleSources()).toEqual(['B = 2', 'C = A + B', 'A = 1'])
  })

  it('scrolls the panel while a row is held near its top, so that the last row reaches the first place', () => {
    open(flat())
    const rows = ['A = 1', 'B = 2', 'C = A + B'].map((value) => editorOf(value).closest('.expression-item') as HTMLElement)
    // The panel shows 100 px, scrolled down by 100: the first rows are above it.
    let panel = rows[0].parentElement as HTMLElement
    while (!rows.every((row) => panel.contains(row))) panel = panel.parentElement as HTMLElement
    let scrollTop = 100
    panel.style.overflowY = 'auto'
    Object.defineProperty(panel, 'scrollHeight', { configurable: true, value: 400 })
    Object.defineProperty(panel, 'clientHeight', { configurable: true, value: 100 })
    Object.defineProperty(panel, 'scrollTop', {
      configurable: true, get: () => scrollTop, set: (value: number) => { scrollTop = Math.max(0, Math.min(300, value)) },
    })
    panel.getBoundingClientRect = () => ({ top: 0, bottom: 100, height: 100 }) as DOMRect
    rows.forEach((row, index) => {
      row.getBoundingClientRect = () => ({ top: index * 40 - scrollTop + 60, bottom: index * 40 - scrollTop + 100, height: 40 }) as DOMRect
    })
    const frames: FrameRequestCallback[] = []
    const request = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => frames.push(callback))
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
    try {
      fireEvent.pointerDown(handleFor('C = A + B'), { pointerId: 1, clientY: 90 })
      // Held at the top edge, the drag scrolls up every frame until the panel is at its top.
      fireEvent.pointerMove(window, { clientY: 2 })
      act(() => {
        for (let frame = 0; frame < 20 && frames.length > 0; frame += 1) frames.shift()!(frame * 16)
      })
      expect(scrollTop).toBe(0)
      expect(frames).toHaveLength(0)
      expect(rows[0]).toHaveClass('drop-before')
      fireEvent.pointerUp(window, { pointerId: 1 })
      expect(visibleSources()).toEqual(['C = A + B', 'A = 1', 'B = 2'])
    } finally {
      request.mockRestore()
      cancel.mockRestore()
    }
  })

  it('turns a row into a folder when a slash is typed first, where the row is, and back with Backspace', async () => {
    open(flat())
    fireEvent.change(editorOf('B = 2'), { target: { value: '/Sums' } })
    // The folder is named by what follows the slash, and its name is open for editing.
    const name = screen.getByRole('textbox', { name: 'Name of folder Sums' })
    expect(name).toHaveFocus()
    expect(name).toHaveValue('Sums')
    // The row became the folder: it holds no row, and shows where the row was.
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 0 rows')
    expect(visibleSources()).toEqual(['A = 1', 'C = A + B'])
    expect(folderButton('Sums').compareDocumentPosition(editorOf('C = A + B')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('Row turned into the folder Sums.')).toBeInTheDocument()

    // Backspace at the start of the name turns the folder back into a row, with the name as its text.
    ;(name as HTMLInputElement).setSelectionRange(0, 0)
    fireEvent.keyDown(name, { key: 'Backspace' })
    expect(screen.queryByRole('button', { name: /^Folder / })).not.toBeInTheDocument()
    expect(visibleSources()).toEqual(['A = 1', 'Sums', 'C = A + B'])
    await waitFor(() => expect(editorOf('Sums')).toHaveFocus())
    expect(editorOf('Sums').selectionStart).toBe(0)
    // Backspace elsewhere in the name only edits it.
    fireEvent.change(editorOf('Sums'), { target: { value: '/Totals' } })
    const totals = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name of folder Totals' })
    totals.setSelectionRange(3, 3)
    fireEvent.keyDown(totals, { key: 'Backspace' })
    expect(folderButton('Totals')).toBeInTheDocument()

    // Enter validates the name and opens the first row of the folder.
    fireEvent.keyDown(totals, { key: 'Enter' })
    expect(folderButton('Totals')).toHaveAccessibleName('Folder Totals, level 1, 1 row')
    await waitFor(() => expect(editorOf('')).toHaveFocus())
    // Undo takes back the new row, then the folder, then the row turned back.
    fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
    expect(folderButton('Totals')).toHaveAccessibleName('Folder Totals, level 1, 0 rows')
    fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
    expect(visibleSources()).toEqual(['A = 1', 'Sums', 'C = A + B'])
    // A slash elsewhere is a division.
    fireEvent.change(editorOf('Sums'), { target: { value: 'B = 2 / 1' } })
    expect(screen.queryByRole('button', { name: /^Folder / })).not.toBeInTheDocument()
  })

  it('makes the folder of a slash at the top level, after the folder the row was in', () => {
    open({
      ...flat(),
      items: flat().items.map((item, index) => index < 2 ? { ...item, folder: ['Sums'] } : item),
      folders: [{ path: ['Sums'], collapsed: false }],
    })
    fireEvent.change(editorOf('A = 1'), { target: { value: '/' } })
    expect(screen.getByRole('textbox', { name: 'Name of folder New folder' })).toHaveFocus()
    expect(folderButton('New folder')).toHaveAccessibleName('Folder New folder, level 1, 0 rows')
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 1 row')
    expect(folderButton('Sums').compareDocumentPosition(folderButton('New folder')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(folderButton('New folder').compareDocumentPosition(editorOf('C = A + B')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // A name already taken gets a suffix.
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Name of folder New folder' }), { key: 'Escape' })
    fireEvent.change(editorOf('C = A + B'), { target: { value: '/Sums' } })
    expect(screen.getByRole('textbox', { name: 'Name of folder Sums 2' })).toBeInTheDocument()
  })

  it('fills the indent of the rows of a folder', () => {
    open({
      ...flat(),
      items: flat().items.map((item, index) => index === 1 ? { ...item, folder: ['Sums'] } : item),
      folders: [{ path: ['Sums'], collapsed: false }],
    })
    expect(editorOf('B = 2').closest('.folder-member')).toHaveStyle({ '--folder-depth': '1' })
    expect(editorOf('A = 1').closest('.folder-member')).not.toHaveStyle({ '--folder-depth': '1' })
  })

  it('hides the rows of a folder with its eye, and overwrites their appearance from its menu', () => {
    open({
      ...expressionDocument([
        { id: 'a', source: 'A = vector(1, 0)' },
        { id: 'b', source: 'B = vector(0, 1)', folder: ['Basis'] },
      ], { a: { style: 'green-4' }, b: { style: 'red-4' } }, { id: 'folders', title: 'Folders' }),
      folders: [{ path: ['Basis'], collapsed: false }],
    })
    const description = () => screen.getByRole('img', { name: /Two-dimensional VGA viewport/ }).textContent ?? ''
    expect(description()).toMatch(/B runs/)
    fireEvent.click(screen.getByRole('button', { name: 'Hide folder Basis' }))
    expect(description()).not.toMatch(/B runs/)
    expect(description()).toMatch(/A runs/)
    // The row keeps its own eye: showing the folder brings it back.
    expect(screen.getByRole('button', { name: 'Hide B' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show folder Basis' }))
    expect(description()).toMatch(/B runs/)

    const swatch = (name: string) => (screen.getByRole('textbox', { name }).closest('.expression-item') as HTMLElement)
      .querySelector<HTMLElement>('.appearance-swatch-fill')!.style.backgroundColor
    const before = swatch('Expression 2')
    fireEvent.click(screen.getByRole('button', { name: 'Open appearance menu for folder Basis' }))
    const menu = screen.getByRole('dialog', { name: 'Folder Basis' })
    // The menu shows the kinds the folder holds, and no label.
    expect(within(menu).getByRole('button', { name: 'Vectors' })).toBeInTheDocument()
    expect(within(menu).queryByText('Label')).not.toBeInTheDocument()
    fireEvent.click(within(menu).getByRole('button', { name: 'Purple' }))
    // Off by default: the row keeps its own color.
    expect(swatch('Expression 2')).toBe(before)
    fireEvent.click(within(menu).getByRole('checkbox', { name: 'Overwrite appearance' }))
    expect(swatch('Expression 2')).not.toBe(before)
    expect(screen.getByText('Appearance set by the folder Basis')).toBeInTheDocument()
    // Overwriting, the swatch is no longer faint, and stays in view without hover.
    const folderSwatch = screen.getByRole('button', { name: 'Open appearance menu for folder Basis' })
    expect(folderSwatch).not.toHaveClass('is-inactive')
    const styles = readFileSync(`${import.meta.dirname}/App.css`, 'utf8')
    expect(styles).toMatch(/\.folder-actions:has\([^)]*\.folder-swatch:not\(\.is-inactive\)\) \{\s*opacity: 1;/)
    // The other actions hide, though without specificity, so that hovering the row shows them all again.
    expect(styles).toContain(`:where(.folder-actions:has(.folder-visibility[aria-pressed='false'], .folder-swatch:not(.is-inactive)))
    > :where(:not(.folder-visibility[aria-pressed='false'], .folder-swatch:not(.is-inactive))) {
    visibility: hidden;`)
    expect(styles).toMatch(/\.folder-row:hover \.folder-actions > \*,\s*\.folder-row:focus-within \.folder-actions > \* \{\s*visibility: visible;/)
    // The row outside the folder is unchanged.
    expect(screen.getByRole('button', { name: /^Open .* menu for A$/ })).toBeInTheDocument()
    // One undo turns the overwrite off and gives the row its color back.
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
    expect(swatch('Expression 2')).toBe(before)
  })

  it('keeps the focus in a field of the folder menu while it is typed in (#476)', () => {
    open({
      ...expressionDocument([{ id: 'a', source: 'A = vector(1, 0)', folder: ['Basis'] }], {}, { id: 'folders', title: 'Folders' }),
      folders: [{ path: ['Basis'], collapsed: false }],
    })
    fireEvent.click(screen.getByRole('button', { name: 'Open appearance menu for folder Basis' }))
    const menu = screen.getByRole('dialog', { name: 'Folder Basis' })
    // The menu opens with the focus on Visible; a field then keeps it, character after character.
    expect(within(menu).getByRole('switch', { name: 'Visible' })).toHaveFocus()
    const opacity = within(menu).getByRole('textbox', { name: 'Opacity' })
    opacity.focus()
    for (const value of ['5', '50']) {
      fireEvent.change(opacity, { target: { value } })
      expect(opacity).toHaveFocus()
    }
    expect(opacity).toHaveValue('50')
  })

  it('overwrites one section of the rows at a time, the master switch mixed meanwhile (#376)', () => {
    open({
      ...expressionDocument([
        { id: 'a', source: 'A = vector(1, 0)', folder: ['Basis'] },
        { id: 'b', source: 'B = 2', folder: ['Basis'] },
      ], { a: { style: 'green-4', strokeStyle: 'dashed' }, b: { style: 'red-4' } }, { id: 'folders', title: 'Folders' }),
      folders: [{ path: ['Basis'], collapsed: false }],
    })
    const swatch = (name: string) => (screen.getByRole('textbox', { name }).closest('.expression-item') as HTMLElement)
      .querySelector<HTMLElement>('.appearance-swatch-fill')!.style.backgroundColor
    const before = swatch('Expression 1')
    fireEvent.click(screen.getByRole('button', { name: 'Open appearance menu for folder Basis' }))
    let menu = screen.getByRole('dialog', { name: 'Folder Basis' })
    const master = () => within(screen.getByRole('dialog', { name: 'Folder Basis' })).getByRole<HTMLInputElement>('checkbox', { name: 'Overwrite appearance' })
    fireEvent.click(within(menu).getByRole('button', { name: 'Purple' }))
    // Color only: every row takes the folder's color, and the master switch is mixed.
    fireEvent.click(within(menu).getByRole('switch', { name: 'Overwrite Color' }))
    expect(swatch('Expression 1')).not.toBe(before)
    expect(swatch('Expression 2')).toBe(swatch('Expression 1'))
    expect(master().indeterminate).toBe(true)
    expect(master()).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Open appearance menu for folder Basis' })).not.toHaveClass('is-inactive')
    fireEvent.keyDown(document, { key: 'Escape' })

    // The vector keeps its menu: its color is the folder's, disabled, its style its own.
    fireEvent.click(screen.getByRole('button', { name: /^Open .* menu for A$/ }))
    const rowMenu = screen.getByRole('dialog', { name: 'Vector' })
    expect(within(rowMenu).getByText('Set by the folder Basis')).toBeInTheDocument()
    expect(within(rowMenu).getByRole('button', { name: 'Purple' })).toBeDisabled()
    expect(within(within(rowMenu).getByRole('group', { name: 'Stroke style' })).getByRole('button', { name: 'Dashed' }))
      .toHaveAttribute('aria-pressed', 'true')
    expect(within(rowMenu).getByRole('button', { name: 'Dashed' })).toBeEnabled()
    fireEvent.keyDown(document, { key: 'Escape' })

    // The scalar keeps its menu too, its color set by the folder.
    fireEvent.click(screen.getByRole('button', { name: /^Open .* menu for B$/ }))
    const scalarMenu = screen.getAllByRole('dialog').at(-1)!
    expect(within(scalarMenu).getByRole('group', { name: 'Set by the folder Basis' })).toBeDisabled()
    expect(within(scalarMenu).getByRole('button', { name: 'Purple' })).toBeDisabled()
    fireEvent.keyDown(document, { key: 'Escape' })

    // Vectors too: every section shown is on, which is every section, so neither row has a menu of its own.
    fireEvent.click(screen.getByRole('button', { name: 'Open appearance menu for folder Basis' }))
    menu = screen.getByRole('dialog', { name: 'Folder Basis' })
    fireEvent.click(within(menu).getByRole('switch', { name: 'Overwrite Vectors' }))
    expect(screen.getAllByText('Appearance set by the folder Basis')).toHaveLength(2)
    // Every section shown overwrites: the master switch is on; off, it clears them all.
    expect(master()).toBeChecked()
    expect(master().indeterminate).toBe(false)
    fireEvent.click(master())
    expect(within(menu).getByRole('switch', { name: 'Overwrite Color' })).not.toBeChecked()
    expect(swatch('Expression 1')).toBe(before)
    expect(screen.getByRole('button', { name: 'Open appearance menu for folder Basis' })).toHaveClass('is-inactive')
    // On, it ticks them all.
    fireEvent.click(master())
    expect(within(menu).getByRole('switch', { name: 'Overwrite Color' })).toBeChecked()
    expect(within(menu).getByRole('switch', { name: 'Overwrite Vectors' })).toBeChecked()
  })

  it('keeps the master switch and the stored sections in step, sections the menu does not show included (#376)', async () => {
    open({
      ...expressionDocument([
        { id: 'a', source: 'A = vector(1, 0)', folder: ['Basis'] },
        { id: 'l', source: 'L = [vector(1, 1), vector(2, 0)]', folder: ['Basis'] },
      ], {}, { id: 'folders', title: 'Folders' }),
      folders: [{ path: ['Basis'], collapsed: false }],
    })
    const sections = () => stored().folders[0].overwrite
    fireEvent.click(screen.getByRole('button', { name: 'Open appearance menu for folder Basis' }))
    const menu = screen.getByRole('dialog', { name: 'Folder Basis' })
    const master = () => within(menu).getByRole<HTMLInputElement>('checkbox', { name: 'Overwrite appearance' })
    // Turning on every section shown, one by one, is the master switch: every section, the list's styles included.
    fireEvent.click(within(menu).getByRole('switch', { name: 'Overwrite Color' }))
    await waitFor(() => expect(sections()).toEqual(['color']))
    fireEvent.click(within(menu).getByRole('switch', { name: 'Overwrite Vectors' }))
    expect(master()).toBeChecked()
    await waitFor(() => expect(sections()).toEqual(['color', 'point', 'ideal-point', 'vector', 'line', 'bivector']))
    expect(screen.getAllByText('Appearance set by the folder Basis')).toHaveLength(2)
    // One section off clears the sections not shown, and the master is mixed.
    fireEvent.click(within(menu).getByRole('switch', { name: 'Overwrite Vectors' }))
    await waitFor(() => expect(sections()).toEqual(['color']))
    expect(master().indeterminate).toBe(true)
    // Clicked while mixed, the master turns every section on.
    fireEvent.click(master())
    await waitFor(() => expect(sections()).toEqual(['color', 'point', 'ideal-point', 'vector', 'line', 'bivector']))
    // The last section shown turned off leaves the folder overwriting nothing.
    fireEvent.click(within(menu).getByRole('switch', { name: 'Overwrite Vectors' }))
    fireEvent.click(within(menu).getByRole('switch', { name: 'Overwrite Color' }))
    await waitFor(() => expect(sections()).toEqual([]))
    expect(screen.getByRole('button', { name: 'Open appearance menu for folder Basis' })).toHaveClass('is-inactive')
  })

  it('renders bold, code, and mathematics in a folder name, and edits the name as written', async () => {
    open({ ...flat(), folders: [{ path: ['Rotor **R** $R_\\theta$'], collapsed: false }] })
    expect(screen.getByRole('button', { name: /^Folder Rotor R R_\\theta, level 1/ })).toBeInTheDocument()
    const nameButton = screen.getByRole('button', { name: 'Rename folder Rotor R R_\\theta' })
    expect(within(nameButton).getByText('R', { selector: 'strong' })).toBeInTheDocument()
    await waitFor(() => expect(nameButton.querySelector('.katex')).not.toBeNull())
    // A folder name holds no link: a click on it edits the name.
    cleanup()
    window.localStorage.clear()
    open({ ...flat(), folders: [{ path: ['See [x](https://example.org)'], collapsed: false }] })
    expect(document.querySelector('.folder-name a')).toBeNull()
    cleanup()
    window.localStorage.clear()
    open({ ...flat(), folders: [{ path: ['Rotor **R** $R_\\theta$'], collapsed: false }] })
    fireEvent.click(screen.getByRole('button', { name: 'Rename folder Rotor R R_\\theta' }))
    expect(screen.getByRole('textbox', { name: 'Name of folder Rotor R R_\\theta' })).toHaveValue('Rotor **R** $R_\\theta$')
  })

  it('drops a dragged row into a folder', () => {
    open({ ...flat(), folders: [{ path: ['Sums'], collapsed: true }] })
    const rows = screen.getAllByRole('textbox', { name: /^Expression \d+$/ })
      .map((element) => element.closest('.expression-item') as HTMLElement)
    rows.forEach((row, index) => {
      row.getBoundingClientRect = () => ({ top: index * 40, bottom: index * 40 + 40, height: 40 }) as DOMRect
    })
    const header = folderButton('Sums').closest('.folder-row') as HTMLElement
    header.getBoundingClientRect = () => ({ top: 120, bottom: 150, height: 30 }) as DOMRect
    fireEvent.pointerDown(handleFor('A = 1'), { pointerId: 1 })
    // The middle of a collapsed folder's header; its bottom quarter is after it.
    fireEvent.pointerMove(window, { clientY: 135 })
    expect(header).toHaveClass('drop-into')
    fireEvent.pointerUp(window, { pointerId: 1 })
    // Moving into a collapsed folder expands it, so the moved row stays visible.
    expect(folderButton('Sums')).toHaveAttribute('aria-expanded', 'true')
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 1 row')
    expect(screen.getByText('Moved A to position 1 of 1 in folder Sums.')).toBeInTheDocument()
  })

  it('inserts a new row in the folder of the row where Enter was pressed', () => {
    open({
      ...flat(),
      items: flat().items.map((item, index) => index === 2 ? { ...item, folder: ['Sums'] } : item),
      folders: [{ path: ['Sums'], collapsed: false }],
    })
    fireEvent.keyDown(editorOf('C = A + B'), { key: 'Enter' })
    expect(folderButton('Sums')).toHaveAccessibleName('Folder Sums, level 1, 2 rows')
  })
})
