import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { serializeCanonicalDocument, toCanonicalDocument } from './document/canonicalDocument'
import { ACTIVE_DOCUMENT_KEY } from './document/documentStorage'
import { expressionDocument } from './document/expressionDocument'

// t, a color row from t, and E, a vector drawn in that color once chosen (#416).
function open() {
  const document = expressionDocument(
    [
      { id: 't', source: 't = 0.5' },
      { id: 'c', source: 'C = rgb(t, 1, 0.4)' },
      { id: 'e', source: 'E = e1 + e2' },
    ],
    {},
    { id: 'color-row-appearance', title: 'Color row appearance' },
  )
  window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(toCanonicalDocument(document, 'light')))
  vi.stubEnv('MODE', 'development')
  render(<App />)
}

/** The color E is drawn in, from the group around its marker. */
const drawn = () => (screen.getByLabelText('E').closest('g[style]') as HTMLElement).style.color
const row = (name: string) => screen.getByRole('textbox', { name }).closest('.expression-item') as HTMLElement

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  window.localStorage.clear()
})

describe('an object colored by a color row (#416)', () => {
  it('takes the color of the row chosen in its menu, which a slider then changes', () => {
    open()
    const before = drawn()
    fireEvent.click(screen.getByRole('button', { name: 'Open Vector menu for E' }))
    const menu = screen.getByRole('dialog', { name: 'Vector' })
    fireEvent.click(within(menu).getByRole('button', { name: 'Use the color of row C' }))
    expect(within(menu).getByRole('button', { name: 'Use the color of row C' })).toHaveAttribute('aria-pressed', 'true')
    expect(drawn()).toBe('rgb(128, 255, 102)')
    expect(drawn()).not.toBe(before)
    fireEvent.keyDown(document, { key: 'Escape' })

    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 1' }), { target: { value: 't = 0' } })
    expect(drawn()).toBe('rgb(0, 255, 102)')

    // Renaming the color row keeps it: the appearance refers to its identity.
    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 2' }), { target: { value: 'D = rgb(t, 1, 0.4)' } })
    expect(drawn()).toBe('rgb(0, 255, 102)')
  })

  it('falls back to its style with a diagnostic when the row is deleted, and returns with undo', () => {
    open()
    const before = drawn()
    fireEvent.click(screen.getByRole('button', { name: 'Open Vector menu for E' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Vector' })).getByRole('button', { name: 'Use the color of row C' }))
    fireEvent.keyDown(document, { key: 'Escape' })

    fireEvent.click(screen.getByRole('button', { name: 'Delete expression 2' }))
    expect(drawn()).toBe(before)
    expect(within(row('Expression 2')).getByText('Its color row no longer exists: the style is used.')).toHaveAttribute('role', 'status')

    fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
    expect(drawn()).toBe('rgb(128, 255, 102)')
  })

  it('goes back to a shade of its style when one is chosen', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Open Vector menu for E' }))
    const menu = screen.getByRole('dialog', { name: 'Vector' })
    fireEvent.click(within(menu).getByRole('button', { name: 'Use the color of row C' }))
    const shade = within(menu).getAllByRole('button', { name: /^Use color / })[0]
    fireEvent.click(shade)
    expect(shade).toHaveAttribute('aria-pressed', 'true')
    expect(within(menu).getByRole('button', { name: 'Use the color of row C' })).toHaveAttribute('aria-pressed', 'false')
    expect(drawn()).not.toBe('rgb(128, 255, 102)')
  })
})

describe('a list colored by a list of colors (#415)', () => {
  function openLists() {
    const document = expressionDocument(
      [
        { id: 'k', source: 'K = rgb([1, 0], 0, [0, 1])' },
        { id: 'p', source: 'P = [e1, e2]' },
        { id: 'a', source: 'A = e1 + e2' },
      ],
      {},
      { id: 'color-lists', title: 'Color lists' },
    )
    window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(toCanonicalDocument(document, 'light')))
    vi.stubEnv('MODE', 'development')
    render(<App />)
  }
  const drawnColor = (name: string) => (screen.getByLabelText(name).closest('g[style]') as HTMLElement).style.color

  it('is offered to a list, which takes one color per element, and not to one object', () => {
    openLists()
    fireEvent.click(screen.getByRole('button', { name: 'Open Vector menu for A' }))
    expect(within(screen.getByRole('dialog', { name: 'Vector' })).queryByRole('button', { name: 'Use the color of row K' }))
      .not.toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })

    fireEvent.click(screen.getByRole('button', { name: /^Open List \(2\) menu for P/ }))
    const menu = screen.getByRole('dialog')
    fireEvent.click(within(menu).getByRole('button', { name: 'Use the color of row K' }))
    expect(drawnColor('P[0]')).toBe('rgb(255, 0, 0)')
    expect(drawnColor('P[1]')).toBe('rgb(0, 0, 255)')
    // Its swatch shows its colors, as a strip across it.
    const swatch = row('Expression 2').querySelector<HTMLElement>('.appearance-swatch-fill')!
    expect(swatch.style.backgroundImage).toContain('linear-gradient')
    expect(swatch.style.backgroundImage).toBe('linear-gradient(to right, rgb(255, 0, 0) 0% 50%, rgb(0, 0, 255) 50% 100%)')
    expect(swatch).not.toHaveClass('is-color-list')
  })

  it('gives the style back, and says why, for another length', () => {
    openLists()
    fireEvent.click(screen.getByRole('button', { name: /^Open List \(2\) menu for P/ }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Use the color of row K' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 1' }), { target: { value: 'K = rgb([1, 0, 0], 0, 0)' } })
    expect(within(row('Expression 2')).getByText('Its color row has 3 colors for 2 elements: the style is used.')).toBeInTheDocument()
    expect(drawnColor('P[0]')).not.toBe('rgb(255, 0, 0)')
    // Its swatch shows its style again.
    const swatch = row('Expression 2').querySelector<HTMLElement>('.appearance-swatch-fill')!
    expect(swatch.style.backgroundImage).toBe('')
  })
})
