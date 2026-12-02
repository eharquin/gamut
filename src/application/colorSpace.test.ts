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

  it('refuses to convert components that are expressions, and anything that is not a colour call', () => {
    expect(colorRowSource('C = rgb(t, 1, 0.4)')).toEqual({ kind: 'expressions', space: 'rgb' })
    expect(colorRowSource('D = C')).toEqual({ kind: 'other' })
    expect(colorRowSource('f(x) = rgb(x, 0, 0)')).toEqual({ kind: 'other' })
    expect(colorRowSource('rgb(1, 0')).toEqual({ kind: 'other' })
  })
})
