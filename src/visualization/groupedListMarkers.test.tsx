import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createPga2Engine } from '../algebra/pgaEngine'
import { evaluateDocument } from '../application/evaluateDocument'
import { expressionDocument, type ExpressionAppearance, type PointStyle } from '../document/expressionDocument'
import { PGA_2D_INTERPRETATION } from '../geometry/pga2Interpretation'
import type { HandleController } from './glyphs'
import { collectRenderedPrimitives } from './layout'
import { PointShape } from './PointShape'
import { GROUPED_POINT_LIST_MINIMUM, pointShapePath } from './pointShapePath'
import { SceneGlyphs, type GlyphMovability } from './SceneGlyphs'
import { layoutScene, ownerOf, type SceneLayout } from './sceneLayout'
import type { Viewport2d } from './viewport'

const engine = createPga2Engine()
const viewport: Viewport2d = { width: 400, height: 300, centerX: 0, centerY: 0, pixelsPerUnit: 50 }

function sceneOf(
  sources: readonly (readonly [string, string])[],
  appearance: Readonly<Record<string, ExpressionAppearance>> = {},
): SceneLayout {
  const document = {
    ...expressionDocument(sources.map(([id, source]) => ({ id, source })), appearance),
    algebra: { algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 } },
  }
  const evaluated = evaluateDocument(document, { engine, interpretation: PGA_2D_INTERPRETATION })
  const { rendered, connections } = collectRenderedPrimitives(
    evaluated, document.appearance, PGA_2D_INTERPRETATION,
    (source) => /^\s*([A-Za-z_]\w*)\s*=/.exec(source)?.[1] ?? null,
  )
  return layoutScene(rendered, connections, viewport, 1.5)
}

const markup = (scene: SceneLayout) => {
  const movability: GlyphMovability = {
    present: (id) => id === ownerOf(id), head: () => true, base: () => true, line: () => true, radius: () => true,
  }
  return renderToStaticMarkup(<svg><SceneGlyphs
    scene={scene} viewport={viewport} scale={1.5} placedLabel={() => null} movability={movability}
    controller={{ hoveredKey: null, focusRingKey: null } as unknown as HandleController}
    selectedObjectId={null} selectedLine={null}
  /></svg>)
}

const listOf = (count: number) => `S = point([0...${count - 1}] * 0.01, 0)`
const numbers = (text: string) => [...text.matchAll(/-?\d+(\.\d+)?/g)].map(([value]) => Number(value))

describe('the markers of a long point list, as one path (#394)', () => {
  it('draws a list of plain markers as one named path, one subpath per point', () => {
    const count = GROUPED_POINT_LIST_MINIMUM + 15
    const html = markup(sceneOf([['a', 'A = point(1, 1)'], ['s', listOf(count)]]))
    const paths = [...html.matchAll(/<path[^>]*class="point-marker point-list-markers"[^>]*>/g)]
    expect(paths).toHaveLength(1)
    expect(paths[0][0]).toContain(`aria-label="S, ${count} points"`)
    expect(paths[0][0].match(/M/g)).toHaveLength(count)
    expect(html).not.toContain('aria-label="S[0]"')
    // The free point keeps its own marker and handle.
    expect(html).toContain('aria-label="A"')
  })

  it('draws one path per color of a list colored element by element (#415)', () => {
    const count = GROUPED_POINT_LIST_MINIMUM * 2
    const html = markup(sceneOf([
      ['i', `i = [0...${count - 1}]`],
      ['k', `K = rgb(if(i < ${count / 2}, 1, 0), 0, if(i < ${count / 2}, 0, 1))`],
      ['s', listOf(count)],
    ], { s: { colorItemId: 'k' } }))
    // Each path sits in a group that gives it its color.
    const groups = [...html.matchAll(/<g style="color:([^"]*)"><path[^>]*class="point-marker point-list-markers"[^>]*d="([^"]*)"/g)]
    expect(groups.map(([, color, d]) => [color, d.match(/M/g)?.length])).toEqual([
      ['rgb(255 0 0)', count / 2], ['rgb(0 0 255)', count / 2],
    ])
  })

  it('keeps a node and an accessible name per point in a shorter list', () => {
    const html = markup(sceneOf([['s', listOf(GROUPED_POINT_LIST_MINIMUM - 1)]]))
    expect(html).not.toContain('point-list-markers')
    expect(html).toContain('aria-label="S[0]"')
  })

  it('keeps separate markers for a translucent list, whose overlaps darken', () => {
    const scene = sceneOf([['s', listOf(GROUPED_POINT_LIST_MINIMUM + 1)]])
    const translucent = { ...scene, points: scene.points.map((point) => ({ ...point, opacity: 0.5 })) }
    expect(markup(translucent)).not.toContain('point-list-markers')
  })

  it('draws nothing for a list whose markers are hidden', () => {
    const scene = sceneOf([['s', listOf(GROUPED_POINT_LIST_MINIMUM + 1)]])
    const hidden = { ...scene, points: scene.points.map((point) => ({ ...point, markerVisible: false })) }
    const html = markup(hidden)
    expect(html).not.toContain('point-list-markers')
    expect(html).not.toContain('point-marker')
  })

  it('draws the list where its first point was, among the other points', () => {
    const html = markup(sceneOf([
      ['a', 'A = point(1, 1)'],
      ['s', listOf(GROUPED_POINT_LIST_MINIMUM)],
      ['b', 'B = point(2, 1)'],
    ]))
    const order = [...html.matchAll(/aria-label="(A|B|S, \d+ points)"/g)].map(([, name]) => name)
    expect(order.filter((name, index) => order.indexOf(name) === index))
      .toEqual(['A', `S, ${GROUPED_POINT_LIST_MINIMUM} points`, 'B'])
  })
})

describe('the path of one point shape (#394)', () => {
  const [x, y, r] = [12.5, -3.25, 4.5]
  const shape = (pointStyle: PointStyle) => renderToStaticMarkup(<svg><PointShape pointStyle={pointStyle} x={x} y={y} radius={r} /></svg>)

  it.each(['diamond', 'cross', 'plus'] as const)('gives a %s the corners of PointShape', (pointStyle) => {
    const d = /d="([^"]+)"/.exec(shape(pointStyle))![1]
    expect(numbers(pointShapePath(pointStyle, x, y, r))).toEqual(numbers(d).map((value) => Math.round(value * 100) / 100))
  })

  it('gives a square the rectangle of PointShape', () => {
    expect(numbers(pointShapePath('square', x, y, r))).toEqual([x - r, y - r, x + r, y + r, x - r])
    expect(shape('square')).toContain(`x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}"`)
  })

  it.each(['dot', 'ring'] as const)('gives a %s the circle of PointShape, as two arcs', (pointStyle) => {
    expect(pointShapePath(pointStyle, x, y, r)).toBe(`M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`)
    expect(shape(pointStyle)).toContain(`cx="${x}" cy="${y}" r="${r}"`)
  })
})
