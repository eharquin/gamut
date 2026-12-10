import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createCga2Engine } from '../algebra/cgaEngine'
import { createBuiltinAlgebraRegistry } from '../algebra/builtinAlgebras'
import { evaluateAppearanceSources } from '../application/evaluateAppearanceSources'
import { evaluateDocument } from '../application/evaluateDocument'
import { expressionDocument, type ExpressionAppearance } from '../document/expressionDocument'
import { CGA_2D_INTERPRETATION } from '../geometry/cga2Interpretation'
import { CircleGlyph, PointPairGlyph } from './glyphs'
import { collectRenderedPrimitives, layoutCircle, listPrimitiveTypes } from './layout'
import type { CirclePrimitive, PointPairPrimitive } from './primitives'
import { labelPlacementInputs, layoutScene } from './sceneLayout'
import type { Viewport2d } from './viewport'

const engine = createCga2Engine()
const viewport: Viewport2d = { width: 400, height: 300, centerX: 0, centerY: 0, pixelsPerUnit: 50 }

function rendered(items: readonly (readonly [string, string])[], appearance: Readonly<Record<string, ExpressionAppearance>> = {}) {
  const document = {
    ...expressionDocument(items.map(([id, source]) => ({ id, source })), appearance),
    algebra: { algebraId: 'org.multivector.cga', definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 } },
  }
  const evaluated = evaluateDocument(document, { engine, interpretation: CGA_2D_INTERPRETATION })
  return collectRenderedPrimitives(
    evaluated, document.appearance, CGA_2D_INTERPRETATION,
    (source) => /^\s*([A-Za-z_]\w*)\s*=/.exec(source)?.[1] ?? null,
    evaluateAppearanceSources(document, evaluated, engine, CGA_2D_INTERPRETATION),
  )
}

const circle = (x: number, y: number, radius: number, imaginary = false): CirclePrimitive =>
  ({ kind: 'circle', centre: { x, y }, radius, imaginary, accessibleName: 'C' })

describe('CGA(2) circles and point pairs on the canvas', () => {
  it('lays a circle out in screen space, and leaves out one that does not show', () => {
    expect(layoutCircle(circle(0, 0, 1), viewport)).toMatchObject({ center: { x: 200, y: 150 }, radius: 50 })
    // Outside the viewport, and around it.
    expect(layoutCircle(circle(100, 0, 1), viewport)).toBeNull()
    expect(layoutCircle(circle(0, 0, 100), viewport)).toBeNull()
    // Crossing an edge: drawn, its label on a point of it inside the viewport.
    const crossing = layoutCircle(circle(5, 0, 2), viewport)!
    expect(crossing).not.toBeNull()
    expect(crossing.labelPoint.x).toBeGreaterThanOrEqual(0)
    expect(crossing.labelPoint.x).toBeLessThanOrEqual(viewport.width)
    expect(Math.hypot(crossing.labelPoint.x - crossing.center.x, crossing.labelPoint.y - crossing.center.y))
      .toBeCloseTo(crossing.radius, 9)
  })

  it('draws an imaginary circle dashed, and keeps a dotted style dotted', () => {
    const layout = layoutCircle(circle(0, 0, 1, true), viewport)!
    const dashed = renderToStaticMarkup(<CircleGlyph id="c" primitive={circle(0, 0, 1, true)} layout={layout} color="red" label={null} scale={1} />)
    expect(dashed).toContain('stroke-dasharray')
    expect(dashed).toContain('is-imaginary')
    const real = renderToStaticMarkup(<CircleGlyph id="c" primitive={circle(0, 0, 1)} layout={layout} color="red" label={null} scale={1} />)
    expect(real).not.toContain('stroke-dasharray')
    const dotted = renderToStaticMarkup(<CircleGlyph id="c" primitive={circle(0, 0, 1, true)} layout={layout} color="red" label={null} scale={1} strokeStyle="dotted" />)
    expect(dotted).toContain('stroke-linecap:round')
  })

  it('draws the two points of a pair, and dashed rings for an imaginary pair', () => {
    const pair = (imaginary: boolean): PointPairPrimitive =>
      ({ kind: 'point-pair', points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], imaginary, accessibleName: 'P' })
    const points = [{ x: 200, y: 150 }, { x: 250, y: 150 }] as const
    const real = renderToStaticMarkup(<PointPairGlyph primitive={pair(false)} points={points} color="red" label={null} scale={1} />)
    expect(real.match(/point-marker/g)).toHaveLength(2)
    const imaginary = renderToStaticMarkup(<PointPairGlyph primitive={pair(true)} points={points} color="red" label={null} scale={1} />)
    expect(imaginary.match(/point-pair-imaginary/g)).toHaveLength(2)
    expect(imaginary).toContain('stroke-dasharray')
    expect(renderToStaticMarkup(<PointPairGlyph primitive={pair(false)} points={points} color="red" label={null} scale={1} markerVisible={false} />))
      .not.toContain('point-marker')
  })

  it('renders each kind of a CGA(2) graph in its layer, with labels on every drawn object', () => {
    const { rendered: primitives } = rendered([
      ['a', 'A = point(-1, 0)'], ['k', 'K = circle(0, 0, 1)'], ['l', 'L = line(0, 1, -0.5)'],
      ['p', 'P = K & L'], ['i', 'I = point(1, 1) + 2 * ninf'], ['r', 'R = exp(-pi/4 * e12)'],
    ], Object.fromEntries(['a', 'k', 'l', 'p', 'i'].map((id) => [id, { labelVisible: true }])))
    const scene = layoutScene(primitives, [], viewport, 1)
    expect(scene.points.map((entry) => entry.id)).toEqual(['a'])
    expect(scene.circles.map((entry) => entry.id)).toEqual(['k', 'i'])
    expect(scene.lines.map((entry) => entry.id)).toEqual(['l'])
    expect(scene.pointPairs.map((entry) => entry.id)).toEqual(['p'])
    expect(primitives.some((entry) => entry.id === 'r')).toBe(false)
    const { requests } = labelPlacementInputs(scene, primitives, viewport, 1)
    expect(requests.map((request) => request.key).sort()).toEqual(['a', 'i', 'k', 'l', 'p'])
  })

  it('styles a circle as a line and a pair as a point', () => {
    const { rendered: [line, pair] } = rendered(
      [['k', 'K = circle(0, 0, 1)'], ['p', 'P = point(0, 0) ^ point(1, 0)']],
      { k: { strokeStyle: 'dotted', strokeWidthSource: '3' }, p: { pointStyle: 'square', pointSizeSource: '6' } },
    )
    expect(line).toMatchObject({ strokeStyle: 'dotted', strokeWidth: 3 })
    expect(pair).toMatchObject({ pointStyle: 'square', pointSize: 6 })
    expect(listPrimitiveTypes([{ primitive: line.primitive }, { primitive: pair.primitive }])).toEqual({ points: true, lines: true })
  })

  it('resolves the CGA(2) interpretation and visualizer from the built-in registry', () => {
    const registry = createBuiltinAlgebraRegistry()
    const interpretation = registry.resolveInterpretation({ interpretationId: 'org.multivector.cga-2d', interpretationVersion: 1 })
    expect(interpretation.status).toBe('resolved')
    expect(registry.resolveVisualizer('org.multivector.cga-2d')?.primitiveKinds).toEqual(
      new Set(['point-marker', 'point-pair', 'circle', 'unbounded-line']))
    // The algebra itself stays unregistered until it is complete (#495).
    expect(registry.definitions().map((definition) => definition.algebraId)).not.toContain('org.multivector.cga')
  })
})
