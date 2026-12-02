import { describe, expect, it } from 'vitest'
import { colorFrom, cssColor, inspectColor, type OwnedColor } from './color'

const rgb = (result: ReturnType<typeof colorFrom>): readonly number[] => {
  if (!result.ok) throw new Error(result.message)
  return [result.color.red, result.color.green, result.color.blue]
}
const close = (actual: readonly number[], expected: readonly number[]) =>
  actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index], 12))

describe('colour values (#381)', () => {
  it('takes red, green and blue from 0 to 1 as they are', () => {
    expect(rgb(colorFrom('colorrgb', [1, 0.5, 0]))).toEqual([1, 0.5, 0])
    expect(rgb(colorFrom('colorrgb', [-0, 0, 0]))).toEqual([0, 0, 0])
    expect(Object.is(rgb(colorFrom('colorrgb', [-0, 0, 0]))[0], 0)).toBe(true)
  })

  it('reads a hue in radians, around the colour wheel', () => {
    const tau = 2 * Math.PI
    close(rgb(colorFrom('colorhsv', [0, 1, 1])), [1, 0, 0])
    close(rgb(colorFrom('colorhsv', [tau / 3, 1, 1])), [0, 1, 0])
    close(rgb(colorFrom('colorhsv', [2 * tau / 3, 1, 1])), [0, 0, 1])
    close(rgb(colorFrom('colorhsv', [tau / 6, 1, 1])), [1, 1, 0])
    close(rgb(colorFrom('colorhsv', [0, 0, 0.25])), [0.25, 0.25, 0.25])
    close(rgb(colorFrom('colorhsl', [0, 1, 0.5])), [1, 0, 0])
    close(rgb(colorFrom('colorhsl', [tau / 2, 1, 0.25])), [0, 0.5, 0.5])
    close(rgb(colorFrom('colorhsl', [1, 0.3, 1])), [1, 1, 1])
  })

  it('wraps the hue modulo one turn, either way', () => {
    const tau = 2 * Math.PI
    close(rgb(colorFrom('colorhsv', [tau + tau / 3, 1, 1])), rgb(colorFrom('colorhsv', [tau / 3, 1, 1])))
    close(rgb(colorFrom('colorhsv', [-tau / 3, 1, 1])), rgb(colorFrom('colorhsv', [2 * tau / 3, 1, 1])))
    close(rgb(colorFrom('colorhsl', [-5 * tau, 1, 0.5])), [1, 0, 0])
  })

  it('refuses a component outside 0 to 1, naming it, and reminds of 255 for colorrgb', () => {
    expect(colorFrom('colorrgb', [255, 0, 0])).toEqual({
      ok: false, component: 0,
      message: 'Colour components range from 0 to 1, but this one is 255: divide by 255 for a component written from 0 to 255.',
    })
    expect(colorFrom('colorrgb', [0, -0.1, 0])).toEqual({
      ok: false, component: 1, message: 'Colour components range from 0 to 1, but this one is -0.1.',
    })
    expect(colorFrom('colorhsv', [100, 1.5, 1])).toEqual({
      ok: false, component: 1, message: 'Colour components range from 0 to 1, but this one is 1.5.',
    })
    expect(colorFrom('colorhsl', [0, 1, 2])).toMatchObject({ ok: false, component: 2 })
    expect(colorFrom('colorhsv', [Number.NaN, 1, 1])).toEqual({
      ok: false, component: 0, message: 'A colour component must be finite.',
    })
  })

  it('is written rgb(r, g, b) on the 0 to 1 scale, and given to CSS on 0 to 255', () => {
    const color: OwnedColor = { kind: 'color', red: 1, green: 0.5, blue: 0 }
    expect(inspectColor(color)).toBe('rgb(1, 0.5, 0)')
    expect(inspectColor(color, (value) => value.toFixed(2))).toBe('rgb(1.00, 0.50, 0.00)')
    expect(cssColor(color)).toBe('rgb(255 128 0)')
  })
})
