import { describe, expect, it } from 'vitest'
import { evaluateSource } from '../application/evaluateSource'
import { CGA2_INTERPRETATION_FIXTURES } from '../algebra/cga2ReferenceFixtures'
import { CGA_2D_BASIS, createCga2Engine } from '../algebra/cgaEngine'
import { ownedMultivector, type OwnedMultivector } from '../domain/multivector'
import { describePrimitive } from '../visualization/viewportDescription'
import { CGA_2D_INTERPRETATION, interpretCga2 } from './cga2Interpretation'
import { OPAQUE_INTERPRETATION } from './interpretation'

const engine = createCga2Engine()
const context = { engine, interpretation: OPAQUE_INTERPRETATION }

/** The value of a source of the language, in CGA(2). */
function valueOf(source: string): OwnedMultivector {
  const state = evaluateSource(source, context)
  if (state.status !== 'valid' || state.valueType !== 'single') throw new Error(`${source} is not one value`)
  return state.value
}

const fixture = (id: string) => CGA2_INTERPRETATION_FIXTURES.find((candidate) => candidate.id === id)!
const entityOf = (id: string) => interpretCga2(valueOf(fixture(id).source))
const primitiveOf = (id: string) =>
  CGA_2D_INTERPRETATION.toPrimitive(entityOf(id), { accessibleName: id, position: { x: 0, y: 0 } })
const close = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThan(1e-9)

describe('CGA(2) interpretation', () => {
  it('reads every interpretation fixture as its kind and form, through the language', () => {
    for (const { id, source, kind, form } of CGA2_INTERPRETATION_FIXTURES) {
      const entity = interpretCga2(valueOf(source))
      expect(entity.kind, id).toBe(kind)
      expect(entity.form, id).toBe(form)
    }
  })

  it('describes the kind, and the form of a circle or line read from a vector', () => {
    expect(CGA_2D_INTERPRETATION.describe(entityOf('dual-circle'))).toBe('Circle (dual form)')
    expect(CGA_2D_INTERPRETATION.describe(entityOf('circle'))).toBe('Circle')
    expect(CGA_2D_INTERPRETATION.describe(entityOf('dual-imaginary-circle'))).toBe('Imaginary circle (dual form)')
    expect(CGA_2D_INTERPRETATION.describe(entityOf('imaginary-point-pair'))).toBe('Imaginary point pair')
    expect(CGA_2D_INTERPRETATION.describe(entityOf('point'))).toBe('Point')
    expect(CGA_2D_INTERPRETATION.describe(entityOf('half-turn'))).toBe('Pair at infinity')
    expect(CGA_2D_INTERPRETATION.describe(entityOf('multivector'))).toBe('Mixed multivector')
  })

  it('reads out positions, centres, radii, weights, equations and points (CGA-INT-005)', () => {
    const detail = (id: string) => CGA_2D_INTERPRETATION.detail(entityOf(id))
    expect(detail('point')).toBe('at (1, 2)')
    expect(detail('weighted-point')).toBe('at (-1, 3), weight 2')
    expect(detail('negative-weight-point')).toBe('at (1, 2), weight -1')
    expect(detail('circle')).toBe('centre (1, 1), radius 1.41421, weight 4')
    expect(detail('circle-clockwise')).toBe('centre (1, 1), radius 1.41421, weight -4')
    expect(detail('circle-constructor')).toBe('centre (1, 2), radius 3')
    expect(detail('imaginary-circle')).toBe('centre (0, 0), r² = -1')
    expect(detail('imaginary-point-pair')).toBe('centre (0, 2), r² = -3')
    expect(detail('point-pair')).toBe('(0, 0) and (1, 0)')
    expect(detail('line')).toBe('x + y - 2 = 0')
    expect(detail('scaled-line')).toBe('3x + 3y - 6 = 0')
    expect(detail('flat-point-reversed')).toBe('at (1, 2), weight -1')
    expect(detail('direction')).toBe('direction (1, 2)')
    expect(detail('concentric-circles')).toMatch(/^about \(1, 2\)/)
    expect(detail('point-at-infinity')).toBeNull()
  })

  it('draws points, pairs, circles and lines, and reports the other kinds as text (CGA-VIZ-001, 002)', () => {
    const drawn = new Map<string, string>()
    for (const { id, kind } of CGA2_INTERPRETATION_FIXTURES) {
      const entity = entityOf(id)
      const primitive = CGA_2D_INTERPRETATION.toPrimitive(entity, { accessibleName: id, position: { x: 0, y: 0 } })
      const support = CGA_2D_INTERPRETATION.visualization(entity).status
      expect(support === 'available', id).toBe(primitive !== null)
      if (primitive) drawn.set(kind, primitive.kind)
      else expect(support, id).toBe(kind === 'scalar' ? 'non-spatial' : 'unsupported')
    }
    expect(Object.fromEntries(drawn)).toEqual({
      'point': 'point-marker',
      'flat-point': 'point-marker',
      'tangent': 'point-marker',
      'circle': 'circle',
      'imaginary-circle': 'circle',
      'line': 'unbounded-line',
      'point-pair': 'point-pair',
      'imaginary-point-pair': 'point-pair',
    })
  })

  it('draws an imaginary circle dashed at its real radius, about its centre', () => {
    const real = primitiveOf('circle-constructor')
    expect(real).toMatchObject({ kind: 'circle', centre: { x: 1, y: 2 }, imaginary: false })
    if (real?.kind === 'circle') close(real.radius, 3)
    const imaginary = primitiveOf('dual-imaginary-circle')
    expect(imaginary).toMatchObject({ kind: 'circle', imaginary: true })
    if (imaginary?.kind === 'circle') {
      close(imaginary.centre.x, 1)
      close(imaginary.centre.y, 1)
      close(imaginary.radius, Math.sqrt(-fixture('dual-imaginary-circle').squaredRadius!))
    }
  })

  it('draws the points of a pair, and those of an imaginary pair along its line at the real radius', () => {
    const real = primitiveOf('meet-circle-line')
    expect(real).toMatchObject({ kind: 'point-pair', imaginary: false })
    if (real?.kind === 'point-pair') {
      const expected = fixture('meet-circle-line').points!
      real.points.forEach((point, index) => {
        close(point.x, expected[index][0])
        close(point.y, expected[index][1])
      })
    }
    // The line y = 2 misses the unit circle: the imaginary pair lies on it,
    // about (0, 2), at sqrt(3) on either side.
    const imaginary = primitiveOf('imaginary-point-pair')
    expect(imaginary).toMatchObject({ kind: 'point-pair', imaginary: true })
    if (imaginary?.kind === 'point-pair') {
      expect(imaginary.points.map((point) => Math.abs(point.x))).toEqual([Math.sqrt(3), Math.sqrt(3)].map((x) => expect.closeTo(x, 9)))
      imaginary.points.forEach((point) => close(point.y, 2))
      expect(Math.sign(imaginary.points[0].x)).toBe(-Math.sign(imaginary.points[1].x))
    }
  })

  it('draws a line from its equation, a far point where it is', () => {
    const line = primitiveOf('line')
    expect(line).toMatchObject({ kind: 'unbounded-line' })
    if (line?.kind === 'unbounded-line') {
      close(line.point.x + line.point.y, 2)
      close(line.normal.x * line.direction.x + line.normal.y * line.direction.y, 0)
    }
    const far = primitiveOf('very-far-point')
    expect(far).toMatchObject({ kind: 'point-marker', point: { x: 100000, y: 0 } })
  })

  it('describes drawn primitives for assistive technology', () => {
    const format = (value: number) => Number(value.toPrecision(6)).toString()
    expect(describePrimitive(primitiveOf('circle-constructor')!, format))
      .toBe('circle-constructor is a circle centred at 1, 2 with radius 3.')
    expect(describePrimitive(primitiveOf('imaginary-point-pair')!, format))
      .toMatch(/^imaginary-point-pair is an imaginary point pair, drawn dashed at -?1\.73205, 2 and -?1\.73205, 2\.$/)
  })

  it('takes a point as a position, and writes one back', () => {
    const point = valueOf('point(1, 2)')
    expect(CGA_2D_INTERPRETATION.isPositionValue(point)).toBe(true)
    expect(CGA_2D_INTERPRETATION.isPositionValue(valueOf('2 * point(1, 2)'))).toBe(true)
    expect(CGA_2D_INTERPRETATION.isPositionValue(valueOf('circle(1, 2, 3)'))).toBe(false)
    expect(CGA_2D_INTERPRETATION.isPositionValue(valueOf('point(1, 1) - 2 * ninf'))).toBe(false)
    expect(CGA_2D_INTERPRETATION.positionOf(valueOf('2 * point(1, 2)'))).toEqual({ x: 1, y: 2 })
    const written = CGA_2D_INTERPRETATION.positionValue({ x: 3, y: -4 }, CGA_2D_BASIS)
    expect(written.coefficients).toEqual(valueOf('point(3, -4)').coefficients)
    expect(CGA_2D_INTERPRETATION.supportsPosition(interpretCga2(point))).toBe(false)
  })

  it('names objects by family and drags points by their literal', () => {
    expect(CGA_2D_INTERPRETATION.defaultName(entityOf('circle'), 0)).toBe('Circle 1')
    expect(CGA_2D_INTERPRETATION.defaultName(entityOf('point-pair'), 1)).toBe('Pair 2')
    expect(CGA_2D_INTERPRETATION.defaultName(entityOf('rotor'), 2)).toBe('Object 3')
    expect(CGA_2D_INTERPRETATION.literalEdit(entityOf('point'))).toEqual({ constructor: 'point', arity: 2 })
    expect(CGA_2D_INTERPRETATION.literalEdit(entityOf('circle-constructor')))
      .toEqual({ constructor: 'circle', arity: 2, kept: 1, radiusArgument: 2 })
    expect(CGA_2D_INTERPRETATION.literalEdit(entityOf('line'))).toEqual({ constructor: 'line', arity: 3 })
    expect(CGA_2D_INTERPRETATION.literalEdit(entityOf('point-pair'))).toBeNull()
  })

  it('marks as residue only the coefficients read as zero', () => {
    const noisy = valueOf('exp(-pi/4 * e12) >>> point(1, 0)')
    const residue = CGA_2D_INTERPRETATION.residue(noisy)
    expect(residue[1]).toBe(true)
    expect(residue.filter(Boolean)).toHaveLength(1)
    expect(interpretCga2(noisy)).toMatchObject({ kind: 'point', approximated: true })
    expect(interpretCga2(valueOf('point(0, 1)')).approximated).toBe(false)
    expect(CGA_2D_INTERPRETATION.residue(ownedMultivector(new Array(16).fill(0), CGA_2D_BASIS)).some(Boolean)).toBe(false)
  })
})
