import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { serializeCanonicalDocument, toCanonicalDocument } from './document/canonicalDocument'
import { ACTIVE_DOCUMENT_KEY } from './document/documentStorage'
import { expressionDocument } from './document/expressionDocument'

function open(valuesVisible = true) {
  const document = expressionDocument(
    [{ id: 't', source: 't = 0.5' }, { id: 'c', source: 'C = colorrgb(t, 1, 0.4)' }],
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

const swatches = () => [...document.querySelectorAll<HTMLElement>('.color-swatch')]

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  window.localStorage.clear()
})

describe('a colour row in the expression panel (#381)', () => {
  it('shows its kind, a swatch of its colour and its components', () => {
    open()
    expect(screen.getByText('Colour')).toBeInTheDocument()
    expect(screen.getByText('rgb(0.5, 1, 0.4)')).toBeInTheDocument()
    expect(swatches()).toHaveLength(1)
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
    expect(swatches()).toHaveLength(1)
    expect(screen.queryByText('rgb(0.5, 1, 0.4)')).not.toBeInTheDocument()
  })

  it('reports a component out of range under the row', () => {
    open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 2' }), { target: { value: 'C = colorrgb(255, 1, 0.4)' } })
    expect(screen.getByText('LANG_COLOR_COMPONENT')).toBeInTheDocument()
    expect(swatches()).toHaveLength(0)
  })
})
