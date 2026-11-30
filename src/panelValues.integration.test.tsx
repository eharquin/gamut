import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { serializeCanonicalDocument, toCanonicalDocument } from './document/canonicalDocument'
import { ACTIVE_DOCUMENT_KEY } from './document/documentStorage'
import { expressionDocument } from './document/expressionDocument'

// Counts the values the panel formats, through the real function.
const formatted = vi.hoisted(() => ({ count: 0 }))
vi.mock('./presentation/formatNumber', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./presentation/formatNumber')>()
  return {
    ...actual,
    formatDisplayValue: (...args: Parameters<typeof actual.formatDisplayValue>) => {
      formatted.count += 1
      return actual.formatDisplayValue(...args)
    },
  }
})

function store(valuesVisible: boolean) {
  const document = expressionDocument(
    [{ id: 'v', source: 'v = 2e1 - e2' }, { id: 'L', source: 'L = [e1, 2e2, 3e1]' }],
    {},
    { id: 'panel-values', title: 'Panel values' },
  )
  window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(toCanonicalDocument({
    ...document,
    view: { ...document.view, display: { ...document.view.display, valuesVisible } },
  }, 'light')))
  vi.stubEnv('MODE', 'development')
}

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  window.localStorage.clear()
})

describe('the panel formats only the values it shows (#390)', () => {
  it('formats nothing while values are hidden', () => {
    store(false)
    formatted.count = 0
    render(<App />)
    expect(screen.getAllByText('Value hidden').length).toBeGreaterThan(0)
    expect(formatted.count).toBe(0)
  })

  it('formats shown values, and none once the panel is collapsed', () => {
    store(true)
    render(<App />)
    expect(document.querySelectorAll('.expression-feedback output').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Collapse expression panel' }))
    formatted.count = 0
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(formatted.count).toBe(0)
  })

  it('gives a long value its title on hover only', () => {
    const document = expressionDocument(
      [{ id: 'L', source: 'L = [0...80] * e1' }],
      {},
      { id: 'long-value', title: 'Long value' },
    )
    window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(toCanonicalDocument(document, 'light')))
    vi.stubEnv('MODE', 'development')
    render(<App />)
    const output = window.document.querySelector('.expression-feedback output') as HTMLOutputElement
    expect(output.textContent!.length).toBeGreaterThan(200)
    expect(output).not.toHaveAttribute('title')
    fireEvent.pointerEnter(output)
    expect(output).toHaveAttribute('title', output.textContent)
  })
})
