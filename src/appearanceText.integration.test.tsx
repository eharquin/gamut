import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { serializeCanonicalDocument, toCanonicalDocument } from './document/canonicalDocument'
import { ACTIVE_DOCUMENT_KEY } from './document/documentStorage'
import { expressionDocument } from './document/expressionDocument'
import { defaultStyleForKind } from './components/appearancePalette'

beforeEach(() => {
  // Browser storage is read outside the test mode only.
  vi.stubEnv('MODE', 'development')
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  window.localStorage.clear()
})

function open() {
  const document = expressionDocument(
    [{ id: 'v', source: 'V = vector(1, 2)' }, { id: 'w', source: 'W = vector(2, 1)' }],
    { v: { labelVisible: true, strokeStyle: 'dotted' } },
    { id: 'text', title: 'Text' },
  )
  // Saved as the editor saves it, with the color of each object's kind.
  const style = defaultStyleForKind('Vector')
  window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(toCanonicalDocument(document, 'light', { v: style, w: style })))
  render(<App />)
}

const menuOf = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: `Open Vector menu for ${name}` }))
  return within(screen.getByRole('dialog', { name: 'Vector' }))
}
/** Turns the menu to text, which it may already be: the mode is kept from one menu to the next. */
const asText = (menu: ReturnType<typeof within>) => {
  const toggle = menu.getByRole('switch', { name: 'Edit as text' })
  if (toggle.getAttribute('aria-checked') !== 'true') fireEvent.click(toggle)
}
const close = () => fireEvent.keyDown(document, { key: 'Escape' })
const undo = () => fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
const folderButton = (name: string) => screen.queryByRole('button', { name: new RegExp(`^Folder ${name}, level`) })

describe('the raw text mode of the Appearance menu (#491)', () => {
  it('shows the settings that differ from their defaults, and applies an edit as one history step', () => {
    open()
    let menu = menuOf('V')
    asText(menu)
    const field = menu.getByRole('textbox', { name: 'Appearance as text' })
    expect(field).toHaveValue('strokeStyle: dotted\nlabelVisible: true')

    fireEvent.change(field, { target: { value: 'strokeStyle: dashed\nlabelVisible: true\nfolder: Curves/G\\/H' } })
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true })
    expect(field).toHaveValue('strokeStyle: dashed\nlabelVisible: true\nfolder: Curves/G\\/H')
    expect(folderButton('Curves')).toBeInTheDocument()
    expect(folderButton('G/H')).toBeInTheDocument()

    // The controls show the same settings.
    fireEvent.click(menu.getByRole('switch', { name: 'Edit as text' }))
    expect(menu.getByRole('switch', { name: 'Show label' })).toBeChecked()
    expect(menu.getByRole('button', { name: 'Dashed' })).toHaveAttribute('aria-pressed', 'true')
    close()

    undo()
    expect(folderButton('Curves')).not.toBeInTheDocument()
    menu = menuOf('V')
    expect(menu.getByRole('button', { name: 'Dotted' })).toHaveAttribute('aria-pressed', 'true')
    close()
  })

  it('marks an invalid line with its message and changes nothing', () => {
    open()
    const menu = menuOf('W')
    asText(menu)
    const field = menu.getByRole('textbox', { name: 'Appearance as text' })
    expect(field).toHaveValue('')
    fireEvent.change(field, { target: { value: 'pointStyle: ring\nstrokeStyle: wavy' } })
    fireEvent.blur(field)
    expect(menu.getByRole('alert')).toHaveTextContent('Line 2: “strokeStyle” is one of solid, dashed, dotted.')
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('button', { name: 'Undo document change' })).toBeDisabled()

    // Escape restores the stored text, a second Escape closes the menu.
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(field).toHaveValue('')
    expect(menu.queryByRole('alert')).not.toBeInTheDocument()
    close()
    expect(screen.queryByRole('dialog', { name: 'Vector' })).not.toBeInTheDocument()
  })

  it('applies a valid text when the menu closes, and opens the next menu as text', () => {
    open()
    let menu = menuOf('W')
    asText(menu)
    fireEvent.change(menu.getByRole('textbox', { name: 'Appearance as text' }), { target: { value: 'visible: false' } })
    close()
    expect(screen.getByRole('button', { name: /Show expression 2|Show W/ })).toBeInTheDocument()

    menu = menuOf('V')
    expect(menu.getByRole('switch', { name: 'Edit as text' })).toBeChecked()
    expect(menu.getByRole('textbox', { name: 'Appearance as text' })).toBeInTheDocument()
    close()
  })
})
