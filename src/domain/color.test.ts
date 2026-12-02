import { describe, expect, it } from 'vitest'
import { colorComponents, colorFrom, colorFromHex, cssColor, inspectColor, sameDisplayedColor, type OwnedColor } from './color'

const rgb = (result: ReturnType<typeof colorFrom>): readonly number[] => {
  if (!result.ok) throw new Error(result.message)
  return [result.color.red, result.color.green, result.color.blue]
}
const close = (actual: readonly number[], expected: readonly number[]) =>
  actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index], 12))

describe('colour values (#381)', () => {
  it('takes red, green and blue from 0 to 1 as they are', () => {
    expect(rgb(colorFrom('rgb', [1, 0.5, 0]))).toEqual([1, 0.5, 0])
    expect(rgb(colorFrom('rgb', [-0, 0, 0]))).toEqual([0, 0, 0])
    expect(Object.is(rgb(colorFrom('rgb', [-0, 0, 0]))[0], 0)).toBe(true)
  })

  it('reads a hue in radians, around the colour wheel', () => {
    const tau = 2 * Math.PI
    close(rgb(colorFrom('hsv', [0, 1, 1])), [1, 0, 0])
    close(rgb(colorFrom('hsv', [tau / 3, 1, 1])), [0, 1, 0])
    close(rgb(colorFrom('hsv', [2 * tau / 3, 1, 1])), [0, 0, 1])
    close(rgb(colorFrom('hsv', [tau / 6, 1, 1])), [1, 1, 0])
    close(rgb(colorFrom('hsv', [0, 0, 0.25])), [0.25, 0.25, 0.25])
    close(rgb(colorFrom('hsl', [0, 1, 0.5])), [1, 0, 0])
    close(rgb(colorFrom('hsl', [tau / 2, 1, 0.25])), [0, 0.5, 0.5])
    close(rgb(colorFrom('hsl', [1, 0.3, 1])), [1, 1, 1])
  })

  it('wraps the hue modulo one turn, either way', () => {
    const tau = 2 * Math.PI
    close(rgb(colorFrom('hsv', [tau + tau / 3, 1, 1])), rgb(colorFrom('hsv', [tau / 3, 1, 1])))
    close(rgb(colorFrom('hsv', [-tau / 3, 1, 1])), rgb(colorFrom('hsv', [2 * tau / 3, 1, 1])))
    close(rgb(colorFrom('hsl', [-5 * tau, 1, 0.5])), [1, 0, 0])
  })

  it('refuses a component outside 0 to 1, naming it, and reminds of 255 for rgb', () => {
    expect(colorFrom('rgb', [255, 0, 0])).toEqual({
      ok: false, component: 0,
      message: 'Color components range from 0 to 1, but this one is 255: divide by 255 for a component written from 0 to 255.',
    })
    expect(colorFrom('rgb', [0, -0.1, 0])).toEqual({
      ok: false, component: 1, message: 'Color components range from 0 to 1, but this one is -0.1.',
    })
    expect(colorFrom('hsv', [100, 1.5, 1])).toEqual({
      ok: false, component: 1, message: 'Color components range from 0 to 1, but this one is 1.5.',
    })
    expect(colorFrom('hsl', [0, 1, 2])).toMatchObject({ ok: false, component: 2 })
    expect(colorFrom('hsv', [Number.NaN, 1, 1])).toEqual({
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

describe('the components of a colour in a space (#381)', () => {
  const colors: readonly OwnedColor[] = [
    { kind: 'color', red: 1, green: 0.5, blue: 0 },
    { kind: 'color', red: 0.2, green: 0.4, blue: 0.9 },
    { kind: 'color', red: 0.3, green: 0.3, blue: 0.3 },
    { kind: 'color', red: 0, green: 0, blue: 0 },
    { kind: 'color', red: 1, green: 1, blue: 1 },
    { kind: 'color', red: 0.9, green: 0.1, blue: 0.6 },
  ]

  it.each(['hsv', 'hsl'] as const)('builds the colour back from its %s components, with the hue from 0 to 2π', (space) => {
    for (const color of colors) {
      const components = colorComponents(color, space)
      expect(components[0]).toBeGreaterThanOrEqual(0)
      expect(components[0]).toBeLessThan(2 * Math.PI)
      components.slice(1).forEach((component) => {
        expect(component).toBeGreaterThanOrEqual(0)
        expect(component).toBeLessThanOrEqual(1)
      })
      close(rgb(colorFrom(space, components)), [color.red, color.green, color.blue])
    }
  })

  it('gives red, green and blue as they are', () => {
    expect(colorComponents(colors[0], 'rgb')).toEqual([1, 0.5, 0])
  })

  it('reads a palette hexadecimal, and compares colours as they show (#381)', () => {
    expect(colorFromHex('#ff8000')).toEqual({ kind: 'color', red: 1, green: 128 / 255, blue: 0 })
    expect(colorFromHex('#F80')).toEqual(colorFromHex('#ff8800'))
    expect(colorFromHex('ff8000')).toBeNull()
    expect(colorFromHex('#ff80')).toBeNull()
    const orange = colorFromHex('#ff8000')!
    expect(sameDisplayedColor(orange, { kind: 'color', red: 1, green: 0.501, blue: 0.001 })).toBe(true)
    expect(sameDisplayedColor(orange, { kind: 'color', red: 1, green: 0.6, blue: 0 })).toBe(false)
  })
})
