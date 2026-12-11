import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { defaultStyleForKind } from './components/appearancePalette'
import { serializeCanonicalDocument, toCanonicalDocument } from './document/canonicalDocument'
import { ACTIVE_DOCUMENT_KEY } from './document/documentStorage'
import { expressionDocument } from './document/expressionDocument'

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

function panelStyle(style: 'lines' | 'text') {
  fireEvent.click(screen.getByRole('button', { name: 'Panel options' }))
  fireEvent.change(screen.getByRole('combobox', { name: 'Panel style' }), { target: { value: style } })
  fireEvent.keyDown(document, { key: 'Escape' })
}

const field = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Graph as text' })
const undo = () => fireEvent.click(screen.getByRole('button', { name: 'Undo document change' }))
const sources = () => screen.getAllByRole<HTMLInputElement>('textbox', { name: /^(Expression|Comment) \d+$/ }).map((element) => element.value)

const TEXT = [
  '@algebra: VGA',
  '',
  'V = vector(1, 2)',
  '  strokeStyle: dotted',
  '  labelVisible: true',
  'W = vector(2, 1)',
].join('\n')

describe('the Text style of the expression panel (#491)', () => {
  it('shows the whole graph as text, and applies an edit as one history step', () => {
    open()
    panelStyle('text')
    expect(field()).toHaveValue(TEXT)
    // No help paragraph is shown; the field is still described (#544).
    expect(field()).toHaveAccessibleDescription('Applied on leaving the field or with Ctrl+Enter; Escape restores the graph.')
    expect(screen.queryByText(/One row per line/)).toBeNull()

    fireEvent.change(field(), { target: { value: TEXT.replace('  labelVisible: true', '  folder: Curves/G\\/H') + '\nU = V + W\n" A note' } })
    fireEvent.keyDown(field(), { key: 'Enter', ctrlKey: true })
    expect(field()).toHaveValue([
      '@algebra: VGA',
      '',
      'V = vector(1, 2)',
      '  strokeStyle: dotted',
      '  folder: Curves/G\\/H',
      'W = vector(2, 1)',
      'U = V + W',
      '" A note',
    ].join('\n'))

    // The other styles show the same graph.
    panelStyle('lines')
    expect(sources()).toEqual(['V = vector(1, 2)', 'W = vector(2, 1)', 'U = V + W', ' A note'])
    expect(screen.getByRole('button', { name: /^Folder Curves, level 1/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Folder G\/H, level 2/ })).toBeInTheDocument()

    undo()
    expect(sources()).toEqual(['V = vector(1, 2)', 'W = vector(2, 1)'])
    expect(screen.queryByRole('button', { name: /^Folder Curves/ })).not.toBeInTheDocument()
    panelStyle('text')
    expect(field()).toHaveValue(TEXT)
  })

  it('shows no setting line for rows read back from a graph with their defaults (#594)', () => {
    const document = expressionDocument(
      [
        { id: 't', source: 't = 0.1', control: { mode: 'slider', minimumSource: '', maximumSource: '', stepSource: '', animation: null } },
        { id: 'v', source: 'V = vector(1, 2)' },
        { id: 's', source: 's = 3' },
      ],
      {},
      { id: 'defaults', title: 'Defaults' },
    )
    window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(toCanonicalDocument(document, 'light', {
      t: defaultStyleForKind('Scalar'), v: defaultStyleForKind('Vector'), s: defaultStyleForKind('Scalar'),
    })))
    render(<App />)
    panelStyle('text')
    expect(field().value).not.toContain('primitiveStyles')
    expect(field().value).not.toContain('orientationVisible')
  })

  it('keeps the orientation of a list of lines in the text, read back from a graph (#594)', () => {
    const pga = (orientation: boolean) => toCanonicalDocument({
      ...expressionDocument(
        [{ id: 'l', source: 'L = [line(1, 0, 0), line(0, 1, 0)]' }, { id: 'p', source: 'P = point(1, 2)' }],
        { l: { primitiveStyles: { lines: { orientationVisible: orientation } } } },
        { id: 'lines', title: 'Lines' },
      ),
      algebra: { algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: {} },
      interpretation: { interpretationId: 'org.multivector.pga-2d', interpretationVersion: 1 },
    }, 'light', undefined, { l: { item: true, lines: orientation }, p: { item: true, lines: false } })
    window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(pga(true)))
    render(<App />)
    panelStyle('text')
    expect(field().value.split('\n').filter((line) => line.includes('orientationVisible')))
      .toEqual(['  primitiveStyles.lines.orientationVisible: true'])
    cleanup()
    window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(pga(false)))
    render(<App />)
    panelStyle('text')
    expect(field().value).not.toContain('orientationVisible')
  })

  it('lists each invalid line with its message and changes nothing', () => {
    open()
    panelStyle('text')
    fireEvent.change(field(), { target: { value: TEXT.replace('dotted', 'wavy') + '\n@zoom: 2' } })
    fireEvent.blur(field())
    const refused = screen.getByRole('alert')
    expect(refused).toHaveTextContent('Line 4 “strokeStyle” is one of solid, dashed, dotted.')
    expect(refused).toHaveTextContent('Line 7 Unknown graph setting “@zoom”.')
    expect(field()).toHaveAttribute('aria-invalid', 'true')
    // The line numbers, one for each line, mark the lines to correct.
    const numbers = [...document.querySelectorAll('.graph-text-gutter > span')]
    expect(numbers.map((number) => number.textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7'])
    expect(numbers.filter((number) => number.classList.contains('is-error')).map((number) => number.textContent)).toEqual(['4', '7'])
    expect(screen.getByRole('button', { name: 'Undo document change' })).toBeDisabled()

    // A line's button selects it in the field.
    fireEvent.click(within(refused).getByRole('button', { name: 'Line 4' }))
    expect(field()).toHaveFocus()
    expect(field().value.slice(field().selectionStart, field().selectionEnd)).toBe('  strokeStyle: wavy')

    // Escape restores the text of the graph.
    fireEvent.keyDown(field(), { key: 'Escape' })
    expect(field()).toHaveValue(TEXT)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('lists the rows in error at their lines', () => {
    open()
    panelStyle('text')
    fireEvent.change(field(), { target: { value: TEXT + '\nB = x + 1' } })
    fireEvent.keyDown(field(), { key: 'Enter', metaKey: true })
    const rows = screen.getByRole('list', { name: 'Rows in error' })
    expect(rows).toHaveTextContent('Line 7')
    expect(rows).toHaveTextContent('“x”')
  })

  it('applies a valid draft when the panel goes back to another style', () => {
    open()
    panelStyle('text')
    fireEvent.change(field(), { target: { value: TEXT.replace('W = vector(2, 1)', 'W = vector(3, 1)') } })
    panelStyle('lines')
    expect(sources()).toEqual(['V = vector(1, 2)', 'W = vector(3, 1)'])
  })
})
