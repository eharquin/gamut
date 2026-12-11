import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createPga2Engine } from '../algebra/pgaEngine'
import { evaluateAppearanceSources } from '../application/evaluateAppearanceSources'
import { evaluateDocument } from '../application/evaluateDocument'
import { expressionDocument, type ExpressionAppearance } from '../document/expressionDocument'
import { PGA_2D_INTERPRETATION } from '../geometry/pga2Interpretation'
import { collectRenderedPrimitives } from './layout'
import { OrientedAreaGlyph, OrientedSegmentGlyph, PointMarkerGlyph, type HandleController } from './glyphs'
import { DEFAULT_STROKE_WIDTHS, strokePattern } from './stroke'

const engine = createPga2Engine()

function rendered(items: readonly (readonly [string, string])[], appearance: Readonly<Record<string, ExpressionAppearance>>, labelsVisible = true) {
  const document = {
    ...expressionDocument(items.map(([id, source]) => ({ id, source })), appearance),
    algebra: { algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 } },
  }
  const evaluated = evaluateDocument(document, { engine, interpretation: PGA_2D_INTERPRETATION })
  return collectRenderedPrimitives(
    evaluated, document.appearance, PGA_2D_INTERPRETATION,
    (source) => /^\s*([A-Za-z_]\w*)\s*=/.exec(source)?.[1] ?? null,
    evaluateAppearanceSources(document, evaluated, engine, PGA_2D_INTERPRETATION),
    labelsVisible,
  )
}

describe('rendered stroke and opacity', () => {
  it('carries the stroke style, the evaluated width and the opacity of an item', () => {
    const { rendered: [line] } = rendered(
      [['w', 'w = 3'], ['l', 'L = line(1, 1, 0)']],
      { l: { strokeStyle: 'dotted', strokeWidthSource: 'w', opacitySource: '40' } },
    )
    expect(line).toMatchObject({ strokeStyle: 'dotted', strokeWidth: 3, opacity: 0.4 })
  })

  it('keeps the kind default for an untouched or refused setting', () => {
    const { rendered: [untouched, refused] } = rendered(
      [['l', 'L = line(1, 1, 0)'], ['m', 'M = line(1, -1, 0)']],
      { m: { strokeWidthSource: 'e1', opacitySource: 'nope' } },
    )
    expect(untouched).toMatchObject({ strokeStyle: 'solid', strokeWidth: null, opacity: null })
    expect(refused).toMatchObject({ strokeWidth: null, opacity: null })
  })

  it('styles the lines of a list with their own block, not with the item stroke', () => {
    const { rendered: elements, connections } = rendered(
      [['p', 'P = [point(0, 0), point(1, 1), line(1, 0, 0)]']],
      { p: {
        strokeStyle: 'dashed', strokeWidthSource: '9', opacitySource: '50',
        orientationVisible: true,
        primitiveStyles: {
          lines: { strokeStyle: 'dotted', strokeWidthSource: '1.5', orientationVisible: false },
          points: { connection: 'open-polyline' },
        },
      } },
    )
    const line = elements.find((element) => element.primitive.kind === 'unbounded-line')
    const point = elements.find((element) => element.primitive.kind === 'point-marker')
    expect(line).toMatchObject({ strokeStyle: 'dotted', strokeWidth: 1.5, orientationVisible: false, opacity: 0.5 })
    expect(point).toMatchObject({ strokeStyle: 'solid', strokeWidth: null, opacity: 0.5 })
    expect(connections).toEqual([])
  })

  it('orients a list line like the item when the list stores no line orientation', () => {
    const { rendered: [line] } = rendered([['p', 'P = [line(1, 0, 0)]']], { p: { orientationVisible: true } })
    expect(line.orientationVisible).toBe(true)
  })

  it('starts a new line without its orientation, and a bivector-like kind with it', () => {
    const { rendered: [line] } = rendered([['l', 'L = line(1, 1, 0)']], {})
    expect(line.orientationVisible).toBe(false)
    const { rendered: [stored] } = rendered([['l', 'L = line(1, 1, 0)']], { l: { orientationVisible: true } })
    expect(stored.orientationVisible).toBe(true)
  })
})

describe('stroke patterns', () => {
  it('scales dashes and round dots with the drawn width', () => {
    expect(strokePattern('solid', 2)).toEqual({})
    expect(strokePattern('dashed', 2)).toEqual({ strokeDasharray: '8 6' })
    expect(strokePattern('dashed', 4)).toEqual({ strokeDasharray: '16 12' })
    expect(strokePattern('dotted', 3)).toEqual({ strokeDasharray: '0 6', strokeLinecap: 'round' })
  })

  it('centres a dash or a dot on the anchor, so that a wider stroke scales the pattern around it', () => {
    // A dash runs over [-2w, 2w] around the anchor at 30 along the path, whatever the width.
    expect(strokePattern('dashed', 2, 30)).toEqual({ strokeDasharray: '8 6', strokeDashoffset: -26 })
    expect(strokePattern('dashed', 5, 30)).toEqual({ strokeDasharray: '20 15', strokeDashoffset: -20 })
    expect(strokePattern('dotted', 3, 30)).toEqual({ strokeDasharray: '0 6', strokeLinecap: 'round', strokeDashoffset: -30 })
  })

  it('names the kind defaults drawn before version 7', () => {
    expect(DEFAULT_STROKE_WIDTHS.line * 1.5).toBe(3.75)
    expect(DEFAULT_STROKE_WIDTHS.segment * 1.5).toBeCloseTo(4)
    expect(DEFAULT_STROKE_WIDTHS.outline * 1.5).toBe(3)
  })
})

const controller: HandleController = {
  hoveredKey: null, focusRingKey: null,
  hover() {}, unhover() {}, focus() {}, blur() {}, pointerDown() {}, keyDown() {},
}
const segment = {
  start: { x: 0, y: 0 }, end: { x: 100, y: 0 }, shaftEnd: { x: 88, y: 0 }, arrowPoints: '100,0 88,7 88,-7',
  arrowHead: [{ x: 100, y: 0 }, { x: 88, y: 7 }, { x: 88, y: -7 }],
} as const
const vector = (props: Partial<Parameters<typeof OrientedSegmentGlyph>[0]> = {}) => renderToStaticMarkup(<svg>
  <OrientedSegmentGlyph id="v" primitive={{ kind: 'oriented-segment', start: { x: 0, y: 0 }, end: { x: 2, y: 0 }, accessibleName: 'V' }}
    layout={segment} color="#E8A000" label={null} scale={1.5} itemPresent={false} headMovable={false}
    baseMovable={false} controller={controller} {...props} />
</svg>)

describe('stroked glyphs', () => {
  it('draw an untouched vector with the stylesheet stroke only', () => {
    expect(vector()).not.toMatch(/stroke-dasharray|opacity/)
    expect(vector()).toContain('<g style="color:#E8A000">')
  })

  it('draw a set width scaled by the object scale, with dashes scaled by the drawn width', () => {
    const markup = vector({ strokeStyle: 'dashed', strokeWidth: 2, opacity: 0.25 })
    expect(markup).toContain('style="stroke-width:3;stroke-dasharray:12 9"')
    expect(markup).toContain('<g style="color:#E8A000"><g opacity="0.25">')
  })

  it('fade the drawn marks only, never the handles or the keyboard focus ring', () => {
    const focused = { ...controller, focusRingKey: 'v:head' }
    const markup = vector({ opacity: 0, headMovable: true, itemPresent: true, baseMovable: true, label: { text: 'V', x: 108, y: -8 }, controller: focused })
    const faded = markup.split('<g opacity="0">').slice(1).map((part) => part.slice(0, part.indexOf('</g>'))).join('')
    expect(faded).toContain('class="vector"')
    expect(faded).toContain('class="object-label"')
    for (const handle of ['manipulation-focus-ring', 'vector-head-target', 'manipulation-base-contour'])
      expect(faded).not.toContain(handle)
    expect(markup).toContain('manipulation-focus-ring')
  })

  it('size a vector as a point: its anchor is the point of that size, and its shaft and head grow with it', () => {
    const host = (markup: string) => Object.assign(document.createElement('div'), { innerHTML: markup })
    const sized = host(vector({ pointSize: 9, itemPresent: true, baseMovable: true }))
    const dot = point({ pointSize: 9 })
    for (const selector of ['.manipulation-base-point', '.point-outer', '.manipulation-base-contour'])
      expect(sized.querySelector(selector)!.getAttribute('r')).toBe(dot.querySelector(selector)!.getAttribute('r'))
    // Twice the default size: twice the default 4 px shaft.
    expect(Number((sized.querySelector('line.vector') as SVGLineElement).style.strokeWidth)).toBeCloseTo(8)
    // A width saved before sizes existed still sizes the vector by its shaft.
    const legacy = host(vector({ strokeWidth: 2, itemPresent: true }))
    expect(Number(legacy.querySelector('.manipulation-base-point')!.getAttribute('r'))).toBeCloseTo(4.5 * 1.5 * 0.75)
  })

  it('dot the default shaft without changing its width', () => {
    expect(vector({ strokeStyle: 'dotted' })).toContain('style="stroke-dasharray:0 8;stroke-linecap:round"')
  })

  it('stroke a bivector outline only while the outline is shown', () => {
    const area = (borderVisible: boolean) => renderToStaticMarkup(<svg><OrientedAreaGlyph
      id="b" primitive={{ kind: 'oriented-area', shape: { kind: 'loop', center: { x: 0, y: 0 } }, area: 1, orientation: 'counterclockwise', accessibleName: 'B', accessibleDescription: 'B' } as never}
      layout={{ path: 'M 0 0 L 1 1 Z', labelPoint: { x: 0, y: 0 }, orientationCenter: { x: 0, y: 0 }, base: { x: 0, y: 0 } }}
      color="#C30A3A" label={null} scale={1.5} borderVisible={borderVisible} orientationVisible={false}
      itemPresent={false} baseMovable={false} controller={controller} strokeStyle="dashed" strokeWidth={1} /></svg>)
    expect(area(false)).not.toContain('stroke-dasharray')
    expect(area(true)).toContain('stroke-width:1.5;stroke-dasharray:6 4.5')
  })
})

describe('point styles and sizes (#222)', () => {
  it('carries the point style and size of an item, and those of the points block to a list', () => {
    const { rendered: elements, connections } = rendered(
      [['s', 's = 6'], ['a', 'A = point(1, 1)'], ['p', 'P = [point(0, 0), point(2, 1), point(1, 3)]']],
      {
        a: { pointStyle: 'ring', pointSizeSource: 's' },
        p: { pointStyle: 'cross', pointSizeSource: '9', primitiveStyles: { points: {
          pointStyle: 'diamond', pointSizeSource: '3', connection: 'closed-loop', strokeStyle: 'dashed', strokeWidthSource: 's / 2',
        } } },
      },
    )
    expect(elements[0]).toMatchObject({ pointStyle: 'ring', pointSize: 6 })
    expect(elements.slice(1).map(({ pointStyle, pointSize }) => [pointStyle, pointSize]))
      .toEqual([['diamond', 3], ['diamond', 3], ['diamond', 3]])
    expect(connections[0]).toMatchObject({ strokeStyle: 'dashed', strokeWidth: 3 })
  })

  it('draws the points, the border and the fill of a list independently', () => {
    const triangle = 'P = [point(0, 0), point(2, 1), point(1, 3)]'
    const draw = (points: Record<string, unknown>) =>
      rendered([['p', triangle], ['o', 'o = 50']], { p: { primitiveStyles: { points } } })
    // A fill alone, at its default opacity, with no border and no points.
    const fillOnly = draw({ visible: false, connection: 'none', fill: true })
    expect(fillOnly.connections).toHaveLength(1)
    expect(fillOnly.connections[0]).toMatchObject({ id: 'p', segments: [], fillOpacity: 0.2 })
    expect(fillOnly.connections[0].fill!.map(({ x, y }) => [x + 0, y + 0])).toEqual([[0, 0], [2, 1], [1, 3]])
    expect(fillOnly.rendered.every((element) => element.markerVisible === false)).toBe(true)
    // An open border with a fill: the fill still closes the polygon.
    const open = draw({ connection: 'open-polyline', fill: true, fillOpacitySource: 'o' })
    expect(open.connections[0].segments).toHaveLength(2)
    expect(open.connections[0]).toMatchObject({ fillOpacity: 0.5 })
    // Points hidden without border or fill: nothing but the list's name.
    const nothing = draw({ visible: false, connection: 'none', fill: false })
    expect(nothing.connections).toEqual([])
    expect(nothing.rendered.every((element) => element.markerVisible === false)).toBe(true)
    // A list too short to fill draws no fill.
    expect(rendered([['q', 'Q = [point(0, 0), point(2, 1)]']], { q: { primitiveStyles: { points: { fill: true } } } }).connections).toEqual([])
  })

  it('keeps the default dot and size when nothing is set', () => {
    const { rendered: [point], connections } = rendered(
      [['p', 'P = [point(0, 0), point(2, 1)]']], { p: { primitiveStyles: { points: { connection: 'open-polyline' } } } })
    expect(point).toMatchObject({ pointStyle: 'dot', pointSize: null })
    expect(connections[0]).toMatchObject({ strokeStyle: 'solid', strokeWidth: null })
  })
})

const point = (props: Partial<Parameters<typeof PointMarkerGlyph>[0]> = {}) => {
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(<svg><PointMarkerGlyph id="a"
    primitive={{ kind: 'point-marker', point: { x: 0, y: 0 }, accessibleName: 'A' } as never}
    point={{ x: 50, y: 40 }} color="#1482C8" label={null} scale={1.5} itemPresent movable
    controller={controller} {...props} /></svg>)
  return host
}

describe('point glyphs', () => {
  it('draw a dot with the contour disk as its outer shape, as before', () => {
    const host = point()
    expect(host.querySelector('.point-outer')).toBeNull()
    expect(host.querySelector('.manipulation-base-contour')).not.toHaveClass('is-shaped')
    expect(host.querySelector('.manipulation-base-contour')).toHaveAttribute('r', '15')
    expect(host.querySelector('circle.manipulation-base-point')).toHaveAttribute('r', '6.75')
  })

  it('give every other style an outer shape of its own form, 10 / 4.5 times the core', () => {
    const host = point({ pointStyle: 'square', pointSize: 6 })
    const outer = host.querySelector('rect.point-outer')!
    const core = host.querySelector('rect.manipulation-base-point')!
    expect(Number(core.getAttribute('width'))).toBe(18)
    expect(Number(outer.getAttribute('width'))).toBeCloseTo(40)
    expect(host.querySelector('rect.point-marker')).toHaveAttribute('width', '18')
    // The contour stays the hit target, transparent.
    expect(host.querySelector('circle.manipulation-base-contour')).toHaveClass('is-shaped')
    expect(Number(host.querySelector('circle.manipulation-base-contour')!.getAttribute('r'))).toBeCloseTo(20)
  })

  it('stroke ring, cross and plus in proportion to their size, so that the stroke grows with them', () => {
    const ring = point({ pointStyle: 'ring' }).querySelector('circle.manipulation-base-point') as SVGCircleElement
    expect(ring.style.fill).toBe('none')
    expect(Number(ring.style.strokeWidth)).toBeCloseTo(6.75 * 0.45)
    const cross = point({ pointStyle: 'cross', pointSize: 2 }).querySelector('path.manipulation-base-point') as SVGPathElement
    expect(Number(cross.style.strokeWidth)).toBeCloseTo(3 * 0.62)
    expect(point({ pointStyle: 'plus' }).querySelector('path.point-outer')).not.toBeNull()
  })

  it('keep a usable hit target and a focus ring outside the outer shape at any size', () => {
    const radius = (host: HTMLElement, selector: string) => Number(host.querySelector(selector)!.getAttribute('r'))
    const focused = { ...controller, focusRingKey: 'a:base' }
    // A tiny point keeps the default 10 px hit disk (15 at scale 1.5), with its outer shape drawn apart.
    const tiny = point({ pointSize: 1, controller: focused })
    expect(radius(tiny, '.manipulation-base-contour')).toBe(15)
    expect(tiny.querySelector('circle.point-outer')).not.toBeNull()
    expect(radius(tiny, '.manipulation-focus-ring')).toBe(21)
    // Diamond tips reach 1.3 times the outer radius; the hit target and the ring cover them.
    const large = point({ pointStyle: 'diamond', pointSize: 10, controller: focused })
    const outer = 10 * 1.5 * (10 / 4.5)
    expect(radius(large, '.manipulation-base-contour')).toBeCloseTo(outer * 1.3)
    expect(radius(large, '.manipulation-focus-ring')).toBeCloseTo(outer * 1.3 + 6)
  })

  it('fade the drawn point with its opacity, keeping the focusable contour out of the faded group', () => {
    const dot = point({ opacity: 0.3 })
    expect(dot.querySelector('g[opacity="0.3"] .manipulation-base-point')).not.toBeNull()
    expect(dot.querySelector('g[opacity="0.3"] .manipulation-base-contour')).toBeNull()
    expect((dot.querySelector('.manipulation-base-contour') as SVGCircleElement).style.fillOpacity).toBe('0.06')
    const square = point({ pointStyle: 'square', pointSize: 6, opacity: 0.3 })
    expect(square.querySelector('g[opacity="0.3"] .point-outer')).not.toBeNull()
  })

  it('grow the core of any style on hover, through the hovered class', () => {
    const host = point({ pointStyle: 'diamond', controller: { ...controller, hoveredKey: 'a:base' } })
    expect(host.querySelector('path.manipulation-base-point')).toHaveClass('is-hovered')
  })

  it('grow the marker with the core, so that a ring leaves no small ring inside the grown one', () => {
    const hovered = point({ pointStyle: 'ring', controller: { ...controller, hoveredKey: 'a:base' } })
    expect(hovered.querySelector('circle.point-marker')).toHaveClass('is-hovered')
    expect(point({ pointStyle: 'ring' }).querySelector('circle.point-marker')).not.toHaveClass('is-hovered')
  })
})

describe('label settings (#226)', () => {
  it('carries the evaluated placement settings of an item', () => {
    const { rendered: [point] } = rendered([['a', 'A = point(1, 1)']], { a: {
      labelVisible: true, labelAnchor: 'left', labelAngleSource: '0.5', labelSizeSource: '18', labelDistanceSource: '99',
    } })
    expect(point.label).toBe('A')
    expect(point.labelSettings).toEqual({ anchor: 'left', angle: 0.5, size: 18, distance: 99 })
  })

  it('takes the label angle in radians, any angle, brought into (−π, π]', () => {
    const angle = (labelAngleSource: string) =>
      rendered([['a', 'A = point(1, 1)']], { a: { labelVisible: true, labelAngleSource } }).rendered[0].labelSettings.angle
    expect(angle('pi / 4')).toBeCloseTo(Math.PI / 4)
    expect(angle('2 * pi + 0.5')).toBeCloseTo(0.5)
    expect(angle('-0.5 - 4 * pi')).toBeCloseTo(-0.5)
    expect(angle('3 * pi')).toBeCloseTo(Math.PI)
    expect(angle('-pi')).toBeCloseTo(Math.PI)
    // A version 11 angle of 30°, as the migration rewrites it.
    expect(angle('30 * pi / 180')).toBeCloseTo(Math.PI / 6)
  })

  it('draws only the label of an object set to label only, while its label is shown', () => {
    const { rendered: [only, hiddenLabel] } = rendered(
      [['a', 'A = point(1, 1)'], ['b', 'B = point(2, 2)']],
      { a: { labelVisible: true, labelOnly: true, opacitySource: '70' }, b: { labelVisible: false, labelOnly: true } },
    )
    // The object is drawn at no opacity, so its handle stays; the label keeps the object's opacity.
    expect(only).toMatchObject({ opacity: 0, labelOpacity: 0.7, label: 'A' })
    // Without its label, the object is drawn as usual.
    expect(hiddenLabel).toMatchObject({ opacity: null, label: null })
  })

  it('draws no label and no object as its label only while the Labels setting is off', () => {
    const { rendered: [only] } = rendered([['a', 'A = point(1, 1)']], { a: { labelVisible: true, labelOnly: true } }, false)
    expect(only).toMatchObject({ label: null, opacity: null })
  })

  it('fades the label apart from the marks', () => {
    const host = point({ opacity: 0, labelOpacity: 0.5, label: { text: 'A', x: 58, y: 32 } })
    expect(host.querySelector('g[opacity="0"] .manipulation-base-point')).not.toBeNull()
    expect(host.querySelector('g[opacity="0.5"] .object-label')).toHaveTextContent('A')
  })

  it('places a new label automatically, and draws no label for the elements of a list', () => {
    const { rendered: [point, ...elements] } = rendered(
      [['a', 'A = point(1, 1)'], ['p', 'P = [point(0, 0), line(1, 0, 0)]']],
      { a: { labelVisible: true }, p: { labelVisible: true } },
    )
    expect(point.labelSettings.anchor).toBe('auto')
    expect(elements.map((element) => element.label)).toEqual([null, null])
    expect(elements.map((element) => element.primitive.accessibleName)).toEqual(['P[0]', 'P[1]'])
  })
})

describe('lists of lists made by map (#360)', () => {
  // Two triangles, one per element of the list: nothing may join them.
  const triangles = [
    ['t', 'tri(P) = [P, P + ipoint(1, 0), P + ipoint(0, 1)]'],
    ['b', 'B = map(tri, [point(0, 0), point(5, 5)])'],
  ] as const
  const draw = (points: Record<string, unknown>) =>
    rendered(triangles.map(([id, source]) => [id, source] as [string, string]), { b: { primitiveStyles: { points } } })
  const ends = (connection: { segments: readonly unknown[] }) => connection.segments.map((segment) => {
    const { start, end } = segment as { start: { x: number; y: number }; end: { x: number; y: number } }
    return [[start.x + 0, start.y + 0], [end.x + 0, end.y + 0]]
  })

  it('draws each inner list as its own polyline, open or closed', () => {
    const open = draw({ connection: 'open-polyline' })
    expect(open.connections.map(({ id }) => id)).toEqual(['b:0', 'b:1'])
    expect(ends(open.connections[0])).toEqual([[[0, 0], [1, 0]], [[1, 0], [0, 1]]])
    expect(ends(open.connections[1])).toEqual([[[5, 5], [6, 5]], [[6, 5], [5, 6]]])
    const closed = draw({ connection: 'closed-loop' })
    expect(closed.connections.map((connection) => connection.segments.length)).toEqual([3, 3])
    // No segment joins the last point of one triangle to the first of the next.
    const all = closed.connections.flatMap(ends)
    expect(all.some(([from, to]) => (from[0] < 4) !== (to[0] < 4))).toBe(false)
  })

  it('fills each inner list separately, and names elements by both indices', () => {
    const filled = draw({ connection: 'none', fill: true })
    expect(filled.connections.map(({ fill }) => fill!.map(({ x, y }) => [x + 0, y + 0]))).toEqual([
      [[0, 0], [1, 0], [0, 1]],
      [[5, 5], [6, 5], [5, 6]],
    ])
    expect(filled.rendered.map((element) => element.primitive.accessibleName))
      .toEqual(['B[0][0]', 'B[0][1]', 'B[0][2]', 'B[1][0]', 'B[1][1]', 'B[1][2]'])
  })

  it('links no inner list that the rendering limit cuts short', () => {
    // 21 circles of 73 points: 1,533 elements, of which 1,000 are drawn.
    const circles = rendered([
      ['c', 'circle(P) = exp(-0.5 * [0...72] * tau / 72 * P) >>> (P + ipoint(1, 0))'],
      ['m', 'M = map(circle, point([0...20] * 3, 0))'],
    ], { m: { primitiveStyles: { points: { connection: 'closed-loop', fill: true } } } })
    // 13 circles are whole; the 14th, drawn in part, is not linked or filled.
    expect(circles.connections.map(({ id }) => id)).toEqual(Array.from({ length: 13 }, (_, i) => `m:${i}`))
    expect(circles.connections.every((connection) => connection.segments.length === 73)).toBe(true)
  })
})

describe('a list colored element by element (#415)', () => {
  const red = 'rgb(255 0 0)', green = 'rgb(0 255 0)', blue = 'rgb(0 0 255)'
  const points = ['p', 'P = point([0, 1, 2, 3], [0, 0, 0, 0])'] as const
  const fourColors = ['k', 'K = rgb([1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 1])'] as const

  it('colors each element, each link with the color of its first element, one path per run', () => {
    const { rendered: elements, connections } = rendered(
      [fourColors, points],
      { p: { colorItemId: 'k', primitiveStyles: { points: { connection: 'open-polyline' } } } },
    )
    expect(elements.map((element) => element.color)).toEqual([red, green, blue, blue])
    // Links 0 → 1, 1 → 2 and 2 → 3: the last two are blue, one path.
    expect(connections.map(({ id, color, segments }) => [id, color, segments.length])).toEqual([
      ['p:run-0', red, 1], ['p:run-1', green, 1], ['p:run-2', blue, 1],
    ])
    const closed = rendered(
      [fourColors, points],
      { p: { colorItemId: 'k', primitiveStyles: { points: { connection: 'closed-loop' } } } },
    ).connections
    // The closing link starts from the last element, blue, and joins its run.
    expect(closed.map(({ id, color, segments }) => [id, color, segments.length])).toEqual([
      ['p:run-0', red, 1], ['p:run-1', green, 1], ['p:run-2', blue, 2],
    ])
  })

  it('keeps the style for the fill', () => {
    const { connections } = rendered(
      [fourColors, ['p', 'P = point([0, 1, 1, 0], [0, 0, 1, 1])']],
      { p: { colorItemId: 'k', style: 'yellow-4', primitiveStyles: { points: { connection: 'closed-loop', fill: true } } } },
    )
    const fill = connections.find((connection) => connection.id === 'p:fill')!
    expect(fill.fill).toHaveLength(4)
    expect(fill.segments).toEqual([])
    expect(fill.color).not.toBe(red)
    expect(connections.filter((connection) => connection.fill === null)).toHaveLength(3)
  })

  it('colors every element with a list of one color', () => {
    const { rendered: elements, connections } = rendered(
      [['k', 'K = [rgb(1, 0, 0)]'], points],
      { p: { colorItemId: 'k', primitiveStyles: { points: { connection: 'open-polyline' } } } },
    )
    expect(new Set(elements.map((element) => element.color))).toEqual(new Set([red]))
    expect(connections.map(({ id, color }) => [id, color])).toEqual([['p', red]])
  })

  it('gives the style back for more colors than elements', () => {
    const style = rendered([points], {}).rendered[0].color
    const { rendered: elements } = rendered(
      [['k', 'K = rgb([1, 0, 0, 0, 1], [0, 1, 0, 0, 1], [0, 0, 1, 1, 1])'], points],
      { p: { colorItemId: 'k' } },
    )
    expect(new Set(elements.map((element) => element.color))).toEqual(new Set([style]))
  })

  it('spreads fewer colors along the elements as a gradient', () => {
    const { rendered: elements } = rendered(
      [['k', 'K = [rgb(1, 0, 0), rgb(0, 0, 1)]'], points],
      { p: { colorItemId: 'k' } },
    )
    expect(elements.map((element) => element.color)).toEqual([red, 'rgb(170 0 85)', 'rgb(85 0 170)', blue])
  })

  it('draws a long list in 64 runs of colors, one path each', () => {
    const { connections } = rendered(
      [['k', 'K = [rgb(1, 0, 0), rgb(0, 0, 1)]'], ['p', 'P = point([0...999], 0)']],
      { p: { colorItemId: 'k', primitiveStyles: { points: { connection: 'open-polyline' } } } },
    )
    expect(connections).toHaveLength(64)
  })

  it('pairs the colors with every element of a list of lists, in order', () => {
    const { rendered: elements, connections } = rendered(
      [fourColors, ['f', 'f(y) = point([0, 1], [y, y])'], ['q', 'Q = map(f, [0, 1])']],
      { q: { colorItemId: 'k', primitiveStyles: { points: { connection: 'open-polyline' } } } },
    )
    expect(elements.map((element) => element.color)).toEqual([red, green, blue, blue])
    // Each inner list links its own elements: element 0 for the first, element 2 for the second.
    expect(connections.map(({ id, color }) => [id, color])).toEqual([['q:0:run-0', red], ['q:1:run-0', blue]])
  })
})
