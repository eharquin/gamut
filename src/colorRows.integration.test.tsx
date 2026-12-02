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
    { id: 'color-rows', title: 'Color rows' },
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

describe('a color row in the expression panel (#381)', () => {
  it('shows its kind, its color as its swatch, and its components', () => {
    open()
    const kinds = screen.getAllByText('Color')
    expect(kinds).toHaveLength(2)
    // The kind is written in the row's own color, like its swatch.
    expect(kinds.map((kind) => kind.style.color)).toEqual(['rgb(128, 255, 102)', 'rgb(255, 128, 0)'])
    expect(screen.getByText('rgb(0.5, 1, 0.4)')).toBeInTheDocument()
    expect(swatches()).toHaveLength(2)
    expect(swatches()[0].style.backgroundColor).toBe('rgb(128, 255, 102)')
    expect(swatches()[0]).toHaveAttribute('aria-hidden', 'true')
  })

  it('recolors its swatch when a value it depends on changes', () => {
    open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 1' }), { target: { value: 't = 0' } })
    expect(swatches()[0].style.backgroundColor).toBe('rgb(0, 255, 102)')
    expect(screen.getAllByText('Color')[0].style.color).toBe('rgb(0, 255, 102)')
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
    fireEvent.click(screen.getByRole('button', { name: 'Open Color menu for O' }))
    const menu = screen.getByRole('dialog', { name: 'Color' })
    const list = menu.querySelector<HTMLElement>('.appearance-color-components')!
    expect(within(list).getByText('Red').nextElementSibling).toHaveTextContent('1')
    expect(within(list).getByText('Green').nextElementSibling).toHaveTextContent('0.5')
    const spaces = within(menu).getByRole('group', { name: 'Color space' })
    expect(within(spaces).getByRole('button', { name: 'rgb' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(spaces).getByRole('button', { name: 'hsv' }))
    expect(screen.getByRole('textbox', { name: 'Expression 3' })).toHaveValue('O = hsv(0.5236, 1, 1)')
    expect(within(screen.getByRole('dialog', { name: 'Color' }).querySelector<HTMLElement>('.appearance-color-components')!).getByText('Hue (rad)')).toBeInTheDocument()
  })

  it('renames the function of components that are expressions, keeping them', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Open Color menu for C' }))
    const menu = screen.getByRole('dialog', { name: 'Color' })
    expect(within(menu).queryByText(/Its components are expressions/)).not.toBeInTheDocument()
    const hsv = within(menu).getByRole('button', { name: 'hsv' })
    expect(hsv).toBeEnabled()
    fireEvent.click(hsv)
    expect(screen.getByRole('textbox', { name: 'Expression 2' })).toHaveValue('C = hsv(t, 1, 0.4)')
    // The components stay live: the color still follows t.
    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 1' }), { target: { value: 't = 0' } })
    expect(swatches()[0].style.backgroundColor).toBe('rgb(102, 0, 0)')
  })

  it('keeps the space of a row that names another color row, and says why', () => {
    open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 3' }), { target: { value: 'O = C' } })
    fireEvent.click(screen.getByRole('button', { name: 'Open Color menu for O' }))
    const menu = screen.getByRole('dialog', { name: 'Color' })
    expect(within(menu).getByRole('button', { name: 'hsv' })).toBeDisabled()
    expect(within(menu).getByText(/It names another color row/)).toBeInTheDocument()
  })

  it('picks the color with one slider per component, in its space, as one undo entry', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Open Color menu for O' }))
    const menu = screen.getByRole('dialog', { name: 'Color' })
    const green = within(menu).getByRole('slider', { name: 'Green' })
    expect(green).toHaveValue('0.5')
    fireEvent.change(green, { target: { value: '0.75' } })
    fireEvent.change(within(screen.getByRole('dialog', { name: 'Color' })).getByRole('slider', { name: 'Green' }), { target: { value: '0.8' } })
    expect(screen.getByRole('textbox', { name: 'Expression 3' })).toHaveValue('O = rgb(1, 0.8, 0)')
    // A gesture is one entry: one undo goes back to the color before it.
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(screen.getByRole('textbox', { name: 'Expression 3' })).toHaveValue('O = rgb(1, 0.5, 0)')
  })

  it('offers an area and the hue, saturation and value sliders in hsv, and keeps the space', () => {
    open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 3' }), { target: { value: 'O = hsv(2, 0, 0.5)' } })
    fireEvent.click(screen.getByRole('button', { name: 'Open Color menu for O' }))
    const menu = screen.getByRole('dialog', { name: 'Color' })
    expect(menu.querySelector('.color-picker-area')).not.toBeNull()
    // The hue of a grey is the one written, not the 0 read back from the color.
    expect(within(menu).getByRole('slider', { name: 'Hue (rad)' })).toHaveValue('2')
    fireEvent.change(within(menu).getByRole('slider', { name: 'Saturation' }), { target: { value: '1' } })
    expect(screen.getByRole('textbox', { name: 'Expression 3' })).toHaveValue('O = hsv(2, 1, 0.5)')
  })

  it('shows the picker of components that are expressions, disabled, and leaves them alone', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Open Color menu for C' }))
    const menu = screen.getByRole('dialog', { name: 'Color' })
    expect(within(menu).getByRole('group', { name: 'Pick the color in rgb' })).toBeDisabled()
    expect(within(menu).queryByRole('slider', { name: 'Red' })).toBeDisabled()
  })

  it('offers the palette of every object, and writes the color chosen as the row, in its space', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Open Color menu for O' }))
    const menu = () => screen.getByRole('dialog', { name: 'Color' })
    fireEvent.click(within(menu()).getByRole('button', { name: 'Red' }))
    const written = (screen.getByRole('textbox', { name: 'Expression 3' }) as HTMLInputElement).value
    expect(written).toMatch(/^O = rgb\(/)
    // The row now holds a palette color, which the palette shows as chosen.
    expect(within(menu()).getByRole('button', { name: 'Red' })).toHaveAttribute('aria-pressed', 'true')
    const shade = within(within(menu()).getByRole('group', { name: 'Red shade' })).getAllByRole('button')
      .find((button) => button.getAttribute('aria-pressed') === 'true')!
    const hex = shade.getAttribute('title')!
    const expected = (index: number) => Math.round(parseInt(hex.slice(1 + 2 * index, 3 + 2 * index), 16) / 255 * 1e4) / 1e4
    expect(written).toBe(`O = rgb(${expected(0)}, ${expected(1)}, ${expected(2)})`)

    // In hsv, the row stays in hsv.
    fireEvent.click(within(within(menu()).getByRole('group', { name: 'Color space' })).getByRole('button', { name: 'hsv' }))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Teal' }))
    expect((screen.getByRole('textbox', { name: 'Expression 3' }) as HTMLInputElement).value).toMatch(/^O = hsv\(/)
    expect(within(menu()).getByRole('button', { name: 'Teal' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('offers the hues and shades only, not the other color rows', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Open Color menu for O' }))
    const menu = screen.getByRole('dialog', { name: 'Color' })
    expect(within(menu).getByRole('group', { name: 'Hue' })).toBeInTheDocument()
    expect(within(menu).queryByRole('group', { name: 'Color rows' })).not.toBeInTheDocument()
  })

  it('disables the palette of components that are expressions', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Open Color menu for C' }))
    const menu = screen.getByRole('dialog', { name: 'Color' })
    expect(within(menu).getByRole('button', { name: 'Red' })).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'Expression 2' })).toHaveValue('C = rgb(t, 1, 0.4)')
  })
})

describe('a list of colors in the expression panel (#415)', () => {
  function openList() {
    const document = expressionDocument(
      [
        { id: 'a', source: 'C0 = rgb(1, 0, 0)' },
        { id: 'b', source: 'C1 = rgb(0, 0, 1)' },
        { id: 'l', source: 'colors = [C0, C1]' },
      ],
      {},
      { id: 'color-lists', title: 'Color lists' },
    )
    window.localStorage.setItem(ACTIVE_DOCUMENT_KEY, serializeCanonicalDocument(toCanonicalDocument(document, 'light')))
    vi.stubEnv('MODE', 'development')
    render(<App />)
  }

  it('shows its kind, its colors as a strip of swatches, and its value', () => {
    openList()
    expect(screen.getByText('Colors (2)')).toBeInTheDocument()
    expect(screen.getByText('[rgb(1, 0, 0), rgb(0, 0, 1)]')).toBeInTheDocument()
    const strip = document.querySelector<HTMLElement>('.appearance-swatch-fill.is-color-list')!
    expect(strip.style.backgroundImage).toContain('linear-gradient')
  })

  it('follows a color it names, and lists its colors in its menu', () => {
    openList()
    fireEvent.change(screen.getByRole('textbox', { name: 'Expression 1' }), { target: { value: 'C0 = rgb(0, 1, 0)' } })
    expect(screen.getByText('[rgb(0, 1, 0), rgb(0, 0, 1)]')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open Colors (2) menu for colors' }))
    const list = document.querySelector<HTMLElement>('.appearance-color-list')!
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['rgb(0, 1, 0)', 'rgb(0, 0, 1)'])
  })
})
