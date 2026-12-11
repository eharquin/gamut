import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createVga2Engine } from '../algebra/vgaEngine'
import { evaluateAppearanceSources } from '../application/evaluateAppearanceSources'
import { evaluateDocument } from '../application/evaluateDocument'
import { expressionDocument, type ExpressionAppearance, type StrokeStyle } from '../document/expressionDocument'
import { VGA_2D_INTERPRETATION } from '../geometry/vga2Interpretation'
import { OrientedSegmentGlyph, VectorListGlyph, type HandleController } from './glyphs'
import { collectRenderedPrimitives } from './layout'
import { GROUPED_LIST_MINIMUM } from './pointShapePath'
import { SceneGlyphs, type GlyphMovability } from './SceneGlyphs'
import { layoutScene, ownerOf, type SceneLayout } from './sceneLayout'
import type { Viewport2d } from './viewport'

const engine = createVga2Engine()
const viewport: Viewport2d = { width: 400, height: 300, centerX: 0, centerY: 0, pixelsPerUnit: 50 }
const controller = { hoveredKey: null, focusRingKey: null } as unknown as HandleController

function sceneOf(
  sources: readonly (readonly [string, string])[],
  appearance: Readonly<Record<string, ExpressionAppearance>> = {},
): SceneLayout {
  const document = expressionDocument(sources.map(([id, source]) => ({ id, source })), appearance)
  const evaluated = evaluateDocument(document, { engine, interpretation: VGA_2D_INTERPRETATION })
  const { rendered, connections } = collectRenderedPrimitives(
    evaluated, document.appearance, VGA_2D_INTERPRETATION,
    (source) => /^\s*([A-Za-z_]\w*)\s*=/.exec(source)?.[1] ?? null,
    evaluateAppearanceSources(document, evaluated, engine, VGA_2D_INTERPRETATION),
  )
  return layoutScene(rendered, connections, viewport, 1.5)
}

const markup = (scene: SceneLayout) => {
  const movability: GlyphMovability = {
    present: (id) => id === ownerOf(id), head: () => true, base: () => true, line: () => true, radius: () => true,
  }
  return renderToStaticMarkup(<svg><SceneGlyphs
    scene={scene} viewport={viewport} scale={1.5} placedLabel={() => null} movability={movability}
    controller={controller} selectedObjectId={null} selectedLine={null}
  /></svg>)
}

// Vectors of growing length, so that every one is long enough for an arrowhead.
const listOf = (count: number) => `V = ([0...${count - 1}] * 0.01 + 1, 1)`
const numbers = (text: string) => [...text.matchAll(/-?\d+(\.\d+)?/g)].map(([value]) => Number(value))
const hundredth = (value: number) => Math.round(value * 100) / 100

describe('the vectors of a long list, as two paths (#600)', () => {
  it('draws a list of plain vectors as one named group of a shaft path and a head path', () => {
    const count = GROUPED_LIST_MINIMUM + 15
    const html = markup(sceneOf([['a', 'A = (1, -1)'], ['v', listOf(count)]]))
    const groups = [...html.matchAll(/<g [^>]*role="img"[^>]*aria-label="V, (\d+) vectors"[^>]*>(.*?)<\/g>/g)]
    expect(groups).toHaveLength(1)
    expect(Number(groups[0][1])).toBe(count)
    const shafts = /<path class="vector vector-list-shafts"[^>]*d="([^"]*)"/.exec(groups[0][2])![1]
    const heads = /<path class="vector-arrowhead"[^>]*d="([^"]*)"/.exec(groups[0][2])![1]
    expect(shafts.match(/M/g)).toHaveLength(count)
    expect(heads.match(/M/g)).toHaveLength(count)
    expect(html).not.toContain('aria-label="V[0]"')
    // The free vector keeps its own glyph and handles.
    expect(html).toContain('aria-label="A"')
    expect(html).toContain('aria-label="Move head of A"')
  })

  it('gives every subpath the geometry of the vector drawn on its own, to a hundredth of a pixel', () => {
    const scene = sceneOf([['v', listOf(GROUPED_LIST_MINIMUM)]])
    const html = markup(scene)
    const shafts = /class="vector vector-list-shafts"[^>]*d="([^"]*)"/.exec(html)![1]
    const heads = /class="vector-arrowhead"[^>]*d="([^"]*)"/.exec(html)![1]
    expect(numbers(shafts)).toEqual(scene.vectors.flatMap(({ layout }) =>
      [layout.start.x, layout.start.y, layout.shaftEnd.x, layout.shaftEnd.y].map(hundredth)))
    expect(numbers(heads)).toEqual(scene.vectors.flatMap(({ layout }) =>
      numbers(layout.arrowPoints!).map(hundredth)))
  })

  it.each(['solid', 'dashed', 'dotted'] as const)('strokes the shafts as a separate %s shaft, with a set width and size', (strokeStyle: StrokeStyle) => {
    const layout = sceneOf([['v', listOf(GROUPED_LIST_MINIMUM)]]).vectors[0].layout
    const settings = { strokeStyle, strokeWidth: 6, pointSize: 7 }
    const alone = renderToStaticMarkup(<svg><OrientedSegmentGlyph id="v" primitive={{ kind: 'oriented-segment', start: { x: 0, y: 0 }, end: { x: 1, y: 1 }, accessibleName: 'V' }}
      layout={layout} color="red" label={null} scale={1.5} itemPresent={false} headMovable={false} baseMovable={false}
      controller={controller} {...settings} /></svg>)
    const grouped = renderToStaticMarkup(<svg><VectorListGlyph id="v" segments={[layout]} color="red" scale={1.5}
      accessibleName="V, 1 vectors" {...settings} /></svg>)
    const shaftStyle = (html: string) => /class="vector[^"]*"[^>]*?(stroke-width="[^"]*")[^>]*?(style="[^"]*")?\s*(aria|\/)/.exec(html)!.slice(1, 3)
    expect(shaftStyle(grouped)).toEqual(shaftStyle(alone))
    // The set width reaches the style; a pattern adds its dashes.
    expect(shaftStyle(grouped)[1]).toContain('stroke-width')
    if (strokeStyle !== 'solid') expect(shaftStyle(grouped)[1]).toContain('stroke-dasharray')
  })

  it('sizes the shafts and the heads of a list by the point size of its points block, as each vector alone', () => {
    const scene = sceneOf([['s', 's = 9'], ['v', listOf(GROUPED_LIST_MINIMUM)]], {
      v: { primitiveStyles: { points: { pointSizeSource: 's' } } } as unknown as ExpressionAppearance,
    })
    const { layout, pointSize } = scene.vectors[0]
    expect(pointSize).toBe(9)
    const alone = renderToStaticMarkup(<svg><OrientedSegmentGlyph id="v" primitive={{ kind: 'oriented-segment', start: { x: 0, y: 0 }, end: { x: 1, y: 1 }, accessibleName: 'V' }}
      layout={layout} color="red" label={null} scale={1.5} itemPresent={false} headMovable={false} baseMovable={false}
      controller={controller} pointSize={pointSize} /></svg>)
    const html = markup(scene)
    const style = (text: string) => /class="vector[^"]*"[^>]*?style="([^"]*)"/.exec(text)![1]
    expect(style(html)).toBe(style(alone))
    const heads = /class="vector-arrowhead"[^>]*d="([^"]*)"/.exec(html)![1]
    expect(numbers(heads)).toEqual(scene.vectors.flatMap(({ layout: each }) => numbers(each.arrowPoints!).map(hundredth)))
  })

  it('draws no head path for a list of vectors too short for an arrowhead', () => {
    const html = markup(sceneOf([['v', `V = ([0...${GROUPED_LIST_MINIMUM - 1}] * 0.0001 + 0.01, 0)`]]))
    const shafts = /class="vector vector-list-shafts"[^>]*d="([^"]*)"/.exec(html)![1]
    expect(shafts.match(/M/g)).toHaveLength(GROUPED_LIST_MINIMUM)
    expect(html).not.toContain('vector-arrowhead')
  })

  it('leaves out a vector whose coordinates overflow, and draws the ones after it', () => {
    const layout = sceneOf([['v', listOf(GROUPED_LIST_MINIMUM)]]).vectors[0].layout
    const overflowing = { ...layout, shaftEnd: { x: 1e307, y: layout.shaftEnd.y } }
    const html = renderToStaticMarkup(<svg><VectorListGlyph id="v" segments={[layout, overflowing, layout]}
      color="red" scale={1.5} accessibleName="V, 3 vectors" /></svg>)
    const shafts = /class="vector vector-list-shafts"[^>]*d="([^"]*)"/.exec(html)![1]
    const heads = /class="vector-arrowhead"[^>]*d="([^"]*)"/.exec(html)![1]
    expect(shafts).not.toMatch(/Infinity|NaN/)
    expect(heads).not.toMatch(/Infinity|NaN/)
    expect(shafts.match(/M/g)).toHaveLength(2)
    expect(heads.match(/M/g)).toHaveLength(2)
    // So does a list whose values overflow once drawn.
    const scene = markup(sceneOf([['v', `V = (([0...${GROUPED_LIST_MINIMUM - 1}] - 5) * exp(700), 1)`]]))
    expect(scene).not.toMatch(/d="[^"]*(Infinity|NaN)/)
  })

  it('draws one group per color of a list colored element by element (#415)', () => {
    const count = GROUPED_LIST_MINIMUM * 2
    const html = markup(sceneOf([
      ['i', `i = [0...${count - 1}]`],
      ['k', `K = rgb(if(i < ${count / 2}, 1, 0), 0, if(i < ${count / 2}, 0, 1))`],
      ['v', listOf(count)],
    ], { v: { colorItemId: 'k' } }))
    const groups = [...html.matchAll(/<g style="color:([^"]*)" role="img" aria-label="V, (\d+) vectors"/g)]
    expect(groups.map(([, color, size]) => [color, Number(size)])).toEqual([
      ['rgb(255 0 0)', count / 2], ['rgb(0 0 255)', count / 2],
    ])
  })

  it('keeps a glyph and an accessible name per vector in a shorter list', () => {
    const html = markup(sceneOf([['v', listOf(GROUPED_LIST_MINIMUM - 1)]]))
    expect(html).not.toContain('vector-list-shafts')
    expect(html).toContain('aria-label="V[0]"')
  })

  it('keeps separate vectors for a translucent list, whose overlaps darken', () => {
    const scene = sceneOf([['v', listOf(GROUPED_LIST_MINIMUM + 1)]])
    const translucent = { ...scene, vectors: scene.vectors.map((vector) => ({ ...vector, opacity: 0.5 })) }
    expect(markup(translucent)).not.toContain('vector-list-shafts')
  })

  it('draws the list where its first vector was, among the other vectors', () => {
    const html = markup(sceneOf([
      ['a', 'A = (1, -1)'],
      ['v', listOf(GROUPED_LIST_MINIMUM)],
      ['b', 'B = (2, -1)'],
    ]))
    const order = [...html.matchAll(/aria-label="(A|B|V, \d+ vectors)"/g)].map(([, name]) => name)
    expect(order.filter((name, index) => order.indexOf(name) === index))
      .toEqual(['A', `V, ${GROUPED_LIST_MINIMUM} vectors`, 'B'])
  })
})
