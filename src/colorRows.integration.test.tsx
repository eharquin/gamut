import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { serializeCanonicalDocument, toCanonicalDocument } from './document/canonicalDocument'
import { ACTIVE_DOCUMENT_KEY } from './document/documentStorage'
import { expressionDocument } from './document/expressionDocument'

function open(valuesVisible = true) {
  const document = expressionDocument(
    [{ id: 't', source: 't = 0.5' }, { id: 'c', source: 'C = rgb(t, 1, 0.4)' }, { id: 'o', source: 'O = rgb(1, 0.5, 0)' }],
    {},
    { id: 'colour-rows', title: 'Colour rows' },
  )
  window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(toCanonicalDocument({
    ...document,
    view: { ...document.view, display: { ...document.view.display, valuesVisible } },
  }, 'light')))
  vi.stubEnv('MODE', 'development')
  render(<App />)
}

const swatches = () => [...document.querySelectorAll<HTMLElement>('.appearance-swatch-fill.is-color-value')]

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  window.localStorage.clear()
})

describe('a colour row in the expression panel (#381)', () => {
  it('shows its kind, its colour as its swatch, and its components', () => {
    open()
    expect(screen.getAllByText('Colour')).toHaveLength(2)
    expect(screen.getByText('rgb(0.5, 1, 0.4)')).toBeInTheDocument()
    expect(swatches()).toHaveLength(2)
    expect(swatches()[0].style.backgroundColor).toBe('rgb(128, 255, 102)')
    expect(swatches()[0]).toHaveAttribute('aria-hidden', 'true')
  })

  it('recolours its swatch when a value it depends on changes', () => {
    open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 1' }), { target: { value: 't = 0' } })
    expect(swatches()[0].style.backgroundColor).toBe('rgb(0, 255, 102)')
    expect(screen.getByText('rgb(0, 1, 0.4)')).toBeInTheDocument()
  })

  it('keeps the swatch while values are hidden', () => {
    open(false)
    expect(swatches()).toHaveLength(2)
    expect(screen.queryByText('rgb(0.5, 1, 0.4)')).not.toBeInTheDocument()
  })

  it('reports a component out of range under the row', () => {
    open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 2' }), { target: { value: 'C = rgb(255, 1, 0.4)' } })
    expect(screen.getByText('LANG_COLOR_COMPONENT')).toBeInTheDocument()
    expect(swatches()).toHaveLength(1)
  })

  it('shows its components in its menu, and rewrites it in another space when they are numbers', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Open Colour menu for O' }))
    const menu = screen.getByRole('dialog', { name: 'Colour' })
    expect(within(menu).getByText('Red').nextElementSibling).toHaveTextContent('1')
    expect(within(menu).getByText('Green').nextElementSibling).toHaveTextContent('0.5')
    const spaces = within(menu).getByRole('group', { name: 'Colour space' })
    expect(within(spaces).getByRole('button', { name: 'rgb' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(spaces).getByRole('button', { name: 'hsv' }))
    expect(screen.getByRole('textbox', { name: 'Expression 3' })).toHaveValue('O = hsv(0.5236, 1, 1)')
    expect(within(screen.getByRole('dialog', { name: 'Colour' })).getByText('Hue (rad)')).toBeInTheDocument()
  })

  it('keeps the space of components that are expressions, and says why', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Open Colour menu for C' }))
    const menu = screen.getByRole('dialog', { name: 'Colour' })
    expect(within(menu).getByRole('button', { name: 'hsv' })).toBeDisabled()
    expect(within(menu).getByText(/Its components are expressions/)).toBeInTheDocument()
  })
})
