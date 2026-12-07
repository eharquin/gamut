import { describe, expect, it } from 'vitest'
import { LOGO_ALPHA, logoG } from '../presentation/logoGeometry'

describe('the G of the logo', () => {
  const ends = (alpha: number) => { const points = logoG(alpha); return [points[0], points.at(-1)!] }

  it('runs from the end of its opening to the bar, around the ellipse', () => {
    const [start, end] = ends(LOGO_ALPHA)
    expect(start[0]).toBeCloseTo(0.4 + 0.345 * Math.cos(LOGO_ALPHA))
    expect(start[1]).toBeCloseTo(0.5 + 0.515 * Math.sin(LOGO_ALPHA))
    expect(end[0]).toBeCloseTo(0.745)
    expect(end[1]).toBeCloseTo(0.5)
    // The negative weight traces the long arc, by the left side of the ellipse.
    expect(Math.min(...logoG(LOGO_ALPHA).map(([x]) => x))).toBeCloseTo(0.055, 3)
  })

  it('stays finite where its control point goes to infinity, and closes to a point at tau', () => {
    for (const alpha of [Math.PI, Math.PI - 1e-12, 2 * Math.PI]) {
      expect(logoG(alpha).flat().every(Number.isFinite)).toBe(true)
    }
    const closed = logoG(2 * Math.PI)
    for (const [x, y] of closed) {
      expect(x).toBeCloseTo(0.745)
      expect(y).toBeCloseTo(0.5)
    }
  })
})
