import { describe, expect, it } from 'vitest'
import { colorFrom, type OwnedColor } from '../domain/color'
import { colorRowSource } from './colorSpace'

const orange: OwnedColor = { kind: 'color', red: 1, green: 0.5, blue: 0 }

describe('rewriting a colour row in another space (#381)', () => {
  it('writes the components in the space chosen, keeping the declaration', () => {
    const written = colorRowSource('C = rgb(1, 0.5, 0)')
    if (written.kind !== 'numbers') throw new Error('expected numbers')
    expect(written.space).toBe('rgb')
    expect(written.rewrite('hsv', orange, 4)).toBe('C = hsv(0.5236, 1, 1)')
    expect(written.rewrite('hsl', orange, 4)).toBe('C = hsl(0.5236, 1, 0.5)')
    expect(written.rewrite('rgb', orange, 4)).toBe('C = rgb(1, 0.5, 0)')
  })

  it('reads the numbers as written, and writes others in the same space for the picker', () => {
    const written = colorRowSource('C = hsv(-1, 0, 0.25)')
    if (written.kind !== 'numbers') throw new Error('expected numbers')
    // The hue of a grey is kept as written, not read back from the colour.
    expect(written.components).toEqual([-1, 0, 0.25])
    expect(written.write([-1, 0.123456, 1], 4)).toBe('C = hsv(-1, 0.1235, 1)')
    expect(written.write([6.283185, 1, -0], 2)).toBe('C = hsv(6.28, 1, 0)')
  })

  it('keeps the colour, to the display rounding', () => {
    const written = colorRowSource('hsl(-1, 0.3, 0.7)')
    if (written.kind !== 'numbers') throw new Error('expected numbers')
    const color = colorFrom('hsl', [-1, 0.3, 0.7])
    if (!color.ok) throw new Error(color.message)
    const rewritten = written.rewrite('rgb', color.color, 4)
    expect(rewritten).toMatch(/^rgb\(/)
    const components = rewritten.slice(4, -1).split(', ').map(Number)
    expect(components[0]).toBeCloseTo(color.color.red, 4)
    expect(components[1]).toBeCloseTo(color.color.green, 4)
    expect(components[2]).toBeCloseTo(color.color.blue, 4)
  })

  it('renames the function of components that are expressions, keeping them as written', () => {
    const written = colorRowSource('C = rgb(1, t, 1 - t)')
    if (written.kind !== 'expressions') throw new Error('expected expressions')
    expect(written.space).toBe('rgb')
    expect(written.rename('hsv')).toBe('C = hsv(1, t, 1 - t)')
    expect(written.rename('hsl')).toBe('C = hsl(1, t, 1 - t)')
    expect(colorRowSource('  hsl( a , 0.5,b)').kind).toBe('expressions')
    const spaced = colorRowSource('  hsl( a , 0.5,b)')
    if (spaced.kind !== 'expressions') throw new Error('expected expressions')
    expect(spaced.rename('rgb')).toBe('  rgb( a , 0.5,b)')
  })

  it('rewrites nothing that is not a colour call', () => {
    expect(colorRowSource('D = C')).toEqual({ kind: 'other' })
    expect(colorRowSource('f(x) = rgb(x, 0, 0)')).toEqual({ kind: 'other' })
    expect(colorRowSource('rgb(1, 0')).toEqual({ kind: 'other' })
  })
})
