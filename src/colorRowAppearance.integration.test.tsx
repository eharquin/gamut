import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { serializeCanonicalDocument, toCanonicalDocument } from './document/canonicalDocument'
import { ACTIVE_DOCUMENT_KEY } from './document/documentStorage'
import { expressionDocument } from './document/expressionDocument'

// t, a colour row from t, and E, a vector drawn in that colour once chosen (#416).
function open() {
  const document = expressionDocument(
    [
      { id: 't', source: 't = 0.5' },
      { id: 'c', source: 'C = colorrgb(t, 1, 0.4)' },
      { id: 'e', source: 'E = e1 + e2' },
    ],
    {},
    { id: 'colour-row-appearance', title: 'Colour row appearance' },
  )
  window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(toCanonicalDocument(document, 'light')))
  vi.stubEnv('MODE', 'development')
  render(<App />)
}

/** The colour E is drawn in, from the group around its marker. */
const drawn = () => (screen.getByLabelText('E').closest('g[style]') as HTMLElement).style.color
const row = (name: string) => screen.getByRole('textbox', { name }).closest('.expression-item') as HTMLElement

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  window.localStorage.clear()
})

describe('an object coloured by a colour row (#416)', () => {
  it('takes the colour of the row chosen in its menu, which a slider then changes', () => {
    open()
    const before = drawn()
    fireEvent.click(screen.getByRole('button', { name: 'Open Vector menu for E' }))
    const menu = screen.getByRole('dialog', { name: 'Vector' })
    fireEvent.click(within(menu).getByRole('button', { name: 'Use the colour of row C' }))
    expect(within(menu).getByRole('button', { name: 'Use the colour of row C' })).toHaveAttribute('aria-pressed', 'true')
    expect(drawn()).toBe('rgb(128, 255, 102)')
    expect(drawn()).not.toBe(before)
    fireEvent.keyDown(document, { key: 'Escape' })

    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 1' }), { target: { value: 't = 0' } })
    expect(drawn()).toBe('rgb(0, 255, 102)')

    // Renaming the colour row keeps it: the appearance refers to its identity.
    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 2' }), { target: { value: 'D = colorrgb(t, 1, 0.4)' } })
    expect(drawn()).toBe('rgb(0, 255, 102)')
  })

  it('falls back to its style with a diagnostic when the row is deleted, and returns with undo', () => {
    open()
    const before = drawn()
    fireEvent.click(screen.getByRole('button', { name: 'Open Vector menu for E' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Vector' })).getByRole('button', { name: 'Use the colour of row C' }))
    fireEvent.keyDown(document, { key: 'Escape' })

    fireEvent.click(screen.getByRole('button', { name: 'Delete expression 2' }))
    expect(drawn()).toBe(before)
    expect(within(row('Expression 2')).getByText('Its colour row no longer exists: the style is used.')).toHaveAttribute('role', 'status')

    fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
    expect(drawn()).toBe('rgb(128, 255, 102)')
  })

  it('goes back to a shade of its style when one is chosen', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Open Vector menu for E' }))
    const menu = screen.getByRole('dialog', { name: 'Vector' })
    fireEvent.click(within(menu).getByRole('button', { name: 'Use the colour of row C' }))
    const shade = within(menu).getAllByRole('button', { name: /^Use color / })[0]
    fireEvent.click(shade)
    expect(shade).toHaveAttribute('aria-pressed', 'true')
    expect(within(menu).getByRole('button', { name: 'Use the colour of row C' })).toHaveAttribute('aria-pressed', 'false')
    expect(drawn()).not.toBe('rgb(128, 255, 102)')
  })
})
