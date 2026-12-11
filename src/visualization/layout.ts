import { colorRowLookup } from '../application/colorRows'
import type { EvaluatedDocumentItem } from '../application/evaluateDocument'
import type { ExpressionAppearance, PointListDisplay, PointStyle, StrokeStyle } from '../document/expressionDocument'
import { DEFAULT_APPEARANCE_SOURCES, type ItemAppearanceSources } from '../application/evaluateAppearanceSources'
import { resolveItemAppearance } from '../components/appearancePalette'
import { appearanceKind, type AnyInterpretation, type InterpretedEntity } from '../geometry/interpretation'
import type { Point2d } from '../geometry/interpretation'
import {
  limitRenderedListElements,
  type CirclePrimitive,
  type IdealPointPrimitive,
  type OrientedAreaPrimitive,
  type OrientedSegmentPrimitive,
  type UnboundedLinePrimitive,
  type VisualizationPrimitive,
} from './primitives'
import { toScreen, type Viewport2d } from './viewport'
import { DEFAULT_FILL_OPACITY } from './stroke'
import type { LabelSettings } from './labels'

/** One primitive selected for rendering, with its resolved appearance. */
export type RenderedPrimitive = Readonly<{
  id: string
  /** The item this primitive draws: itself, or the list holding this element (#391). */
  ownerId: string
  entity: InterpretedEntity
  primitive: VisualizationPrimitive
  color: string
  label: string | null
  borderVisible: boolean
  orientationVisible: boolean
  bivectorShape: 'from-vectors' | 'disk' | 'square'
  idealPointDisplay: 'vector' | 'ideal' | 'both'
  /** False only for the finite and ideal points of a connected list drawn as links alone. */
  markerVisible: boolean
  strokeStyle: StrokeStyle
  /** Stroke width in reference pixels, or `null` for the kind default. */
  strokeWidth: number | null
  /** Opacity from 0 to 1 applied to fill and stroke together, or `null` when unset. */
  opacity: number | null
  /** Opacity of the label: the object's, kept when the object is drawn as its label only. */
  labelOpacity: number | null
  pointStyle: PointStyle
  /** Point core radius in reference pixels, or `null` for the kind default. */
  pointSize: number | null
  labelSettings: LabelSettings
}>

/**
 * One vertex of a connected point list: a finite point, or an ideal point
 * (a direction at infinity) given by its unit direction.
 */
export type PointListVertex =
  | Readonly<{ kind: 'finite'; point: Point2d }>
  | Readonly<{ kind: 'ideal'; direction: Point2d }>

/**
 * The join of two consecutive vertices: a segment between two finite points,
 * or the ray from a finite point towards an ideal point's direction. Two ideal
 * points join along the line at infinity and draw nothing.
 */
export type PointListLink =
  | Readonly<{ kind: 'segment'; start: Point2d; end: Point2d }>
  | Readonly<{ kind: 'ray'; origin: Point2d; direction: Point2d }>

/** The links joining the points of one list item, in list order. */
export type RenderedPointListConnection = Readonly<{
  id: string
  color: string
  opacity: number | null
  strokeStyle: StrokeStyle
  strokeWidth: number | null
  segments: readonly PointListLink[]
  /**
   * The polygon a filled list fills, its finite points in order; null when the
   * list is not filled, or holds an ideal point or fewer than three points.
   */
  fill: readonly Point2d[] | null
  /** The fill's share of the list's color, from 0 to 1. */
  fillOpacity: number
}>


const finitePoint = (point: Point2d) => Number.isFinite(point.x) && Number.isFinite(point.y)

/**
 * The vertices of a list whose elements are all finite or ideal points, in
 * evaluated list order, or `null` when the list is empty, holds no finite
 * point, or holds any other entity. Only such lists offer connected displays.
 */
/** Primitive kinds a list styles as points, and as lines. */
const POINT_PRIMITIVES: ReadonlySet<string> = new Set(['point-marker', 'ideal-point', 'point-pair'])
const LINE_PRIMITIVES: ReadonlySet<string> = new Set(['unbounded-line', 'line-at-infinity', 'circle'])

/** Which primitive types a list holds, so that each gets its own appearance section. */
export function listPrimitiveTypes(
  elements: readonly Readonly<{ primitive: VisualizationPrimitive | null }>[],
): Readonly<{ points: boolean; lines: boolean }> {
  return {
    points: elements.some(({ primitive }) => primitive !== null && POINT_PRIMITIVES.has(primitive.kind)),
    lines: elements.some(({ primitive }) => primitive !== null && LINE_PRIMITIVES.has(primitive.kind)),
  }
}

export function pointListVertices(
  elements: readonly Readonly<{ primitive: VisualizationPrimitive | null }>[],
): readonly PointListVertex[] | null {
  const vertices: PointListVertex[] = []
  for (const { primitive } of elements) {
    if (primitive?.kind === 'point-marker' && finitePoint(primitive.point))
      vertices.push({ kind: 'finite', point: primitive.point })
    else if (primitive?.kind === 'ideal-point' && finitePoint(primitive.direction))
      vertices.push({ kind: 'ideal', direction: primitive.direction })
    else return null
  }
  return vertices.some((vertex) => vertex.kind === 'finite') ? vertices : null
}

function joinVertices(from: PointListVertex, to: PointListVertex): PointListLink | null {
  if (from.kind === 'finite' && to.kind === 'finite')
    return { kind: 'segment', start: from.point, end: to.point }
  if (from.kind === 'finite' && to.kind === 'ideal')
    return { kind: 'ray', origin: from.point, direction: to.direction }
  if (from.kind === 'ideal' && to.kind === 'finite')
    return { kind: 'ray', origin: to.point, direction: from.direction }
  return null
}

/**
 * Joins consecutive vertices: `n - 1` links for an open polyline, plus the
 * last-to-first link for a closed loop of at least three points, so that
 * two points never draw the same link twice. A finite point and an ideal
 * point join as the ray from the finite point in the ideal direction; two
 * ideal points draw nothing. Repeated finite points give zero-length
 * segments, which remain valid geometry.
 */
export function pointListSegments(
  vertices: readonly PointListVertex[],
  display: PointListDisplay,
): readonly PointListLink[] {
  return pointListLinks(vertices, display).map(({ link }) => link)
}

/**
 * The links of `pointListSegments`, each with the index of the vertex it
 * starts from, which gives it its color in a list colored element by element
 * (#415): the link from `i` to `i + 1`, and the closing link from the last.
 */
export function pointListLinks(
  vertices: readonly PointListVertex[],
  display: PointListDisplay,
): readonly Readonly<{ link: PointListLink; from: number }>[] {
  if (display === 'none') return []
  const pairs = vertices.slice(1).map((end, index) => [index, vertices[index], end] as const)
  if (display === 'closed-loop' && vertices.length >= 3)
    pairs.push([vertices.length - 1, vertices[vertices.length - 1], vertices[0]])
  return pairs.flatMap(([from, start, end]) => {
    const link = joinVertices(start, end)
    return link ? [{ link, from }] : []
  })
}

/**
 * The screen point where a ray from `origin` (screen space) along the screen
 * direction `(dx, dy)` leaves the viewport, or `null` when the ray misses it.
 */
function rayExit(
  origin: Point2d,
  dx: number,
  dy: number,
  viewport: Viewport2d,
): Readonly<{ start: Point2d; end: Point2d }> | null {
  let tMin = 0
  let tMax = Infinity
  for (const [p, q] of [
    [-dx, origin.x], [dx, viewport.width - origin.x],
    [-dy, origin.y], [dy, viewport.height - origin.y],
  ]) {
    if (p === 0) {
      if (q < 0) return null
      continue
    }
    const t = q / p
    if (p < 0) tMin = Math.max(tMin, t)
    else tMax = Math.min(tMax, t)
  }
  if (!Number.isFinite(tMax) || tMin > tMax) return null
  return {
    start: { x: origin.x + tMin * dx, y: origin.y + tMin * dy },
    end: { x: origin.x + tMax * dx, y: origin.y + tMax * dy },
  }
}

/**
 * The polygon a filled point list fills: its vertices in order, when there are
 * at least three and all are finite, since an ideal point bounds no area. The
 * polygon is closed whatever the border, which may be open or absent.
 */
export function pointListFill(
  vertices: readonly PointListVertex[],
  filled: boolean,
): readonly Point2d[] | null {
  if (!filled || vertices.length < 3) return null
  const points: Point2d[] = []
  for (const vertex of vertices) {
    if (vertex.kind !== 'finite') return null
    points.push(vertex.point)
  }
  return points
}

/** Screen-space path of a filled point list's polygon. */
export function layoutPointListFill(points: readonly Point2d[], viewport: Viewport2d): string {
  return points.map((point, index) => {
    const screen = toScreen(viewport, point)
    return `${index === 0 ? 'M' : 'L'} ${screen.x} ${screen.y}`
  }).join(' ') + ' Z'
}

/**
 * Screen-space path drawing every link of a point-list connection; rays are
 * clipped to the viewport and omitted when they do not cross it.
 */
export function layoutPointListConnection(
  segments: RenderedPointListConnection['segments'],
  viewport: Viewport2d,
): string {
  return segments.flatMap((link) => {
    if (link.kind === 'segment') {
      const from = toScreen(viewport, link.start)
      const to = toScreen(viewport, link.end)
      return [`M ${from.x} ${from.y} L ${to.x} ${to.y}`]
    }
    const origin = toScreen(viewport, link.origin)
    const along = toScreen(viewport, {
      x: link.origin.x + link.direction.x,
      y: link.origin.y + link.direction.y,
    })
    const clipped = rayExit(origin, along.x - origin.x, along.y - origin.y, viewport)
    return clipped
      ? [`M ${clipped.start.x} ${clipped.start.y} L ${clipped.end.x} ${clipped.end.y}`]
      : []
  }).join(' ')
}

/**
 * Selects the visible primitives of every valid item in document order,
 * applying appearance, label, and list-truncation rules. List elements get
 * composite identifiers `itemId:elementId`. Connected point lists also yield
 * their segments, joining only the rendered prefix of a truncated list, and
 * may hide their markers to show the segments alone.
 */
export function collectRenderedPrimitives(
  evaluatedItems: readonly EvaluatedDocumentItem[],
  appearance: Readonly<Record<string, ExpressionAppearance | undefined>>,
  interpretation: AnyInterpretation,
  declaredName: (source: string) => string | null,
  appearanceSources: ReadonlyMap<string, ItemAppearanceSources> = new Map(),
  /** The graph's Labels setting: off, no label is drawn and no object is drawn as its label only. */
  labelsVisible = true,
): Readonly<{
  rendered: readonly RenderedPrimitive[]
  connections: readonly RenderedPointListConnection[]
  omitted: number
}> {
  const connections: RenderedPointListConnection[] = []
  // An object may take its color from a color row (#416).
  const colorRows = colorRowLookup(evaluatedItems)
  const rendered = evaluatedItems.flatMap((evaluated): RenderedPrimitive[] => {
    // A color row, or a row of colors, draws nothing (#381, #415).
    if (evaluated.evaluation?.status !== 'valid' || evaluated.evaluation.valueType === 'color' ||
        evaluated.evaluation.valueType === 'colors') return []
    const kind = evaluated.evaluation.valueType === 'list'
      ? `List (${evaluated.evaluation.value.elements.length})`
      : appearanceKind(interpretation, evaluated.evaluation.entity)
    const {
      visible, color, elementColors, labelVisible: ownLabelVisible, displayLabel, borderVisible, orientationVisible, bivectorShape,
      idealPointDisplay, pointListDisplay, pointMarkersVisible, pointListFilled, linesVisible, strokeStyle,
      lineStrokeStyle, linesOrientationVisible, pointStyle, listPointStyle, connectionStrokeStyle, labelAnchor, labelOnly: ownLabelOnly,
    } = resolveItemAppearance(
      appearance[evaluated.item.id],
      kind,
      declaredName(evaluated.item.source),
      colorRows,
      // A list pairs a list of colors with its elements, a list of lists with all of them in order (#415).
      evaluated.evaluation.valueType === 'list' ? evaluated.evaluation.value.elements.length : undefined,
    )
    if (!visible) return []
    const labelVisible = labelsVisible && ownLabelVisible
    const labelOnly = labelsVisible && ownLabelOnly
    const sources = appearanceSources.get(evaluated.item.id) ?? DEFAULT_APPEARANCE_SOURCES
    const opacity = sources.opacity.value === null ? null : sources.opacity.value / 100
    const labelSettings: LabelSettings = {
      anchor: labelAnchor,
      angle: sources.labelAngle.value,
      size: sources.labelSize.value,
      distance: sources.labelDistance.value,
    }
    // A label with `${…}` insertions shows their values.
    const baseLabel = sources.label?.text ?? displayLabel
    if (evaluated.evaluation.valueType === 'list') {
      // Each drawn element keeps its index in the list, which picks its color (#415).
      const elements = limitRenderedListElements(
        evaluated.evaluation.elements.flatMap((element, index) => element.primitive ? [{ element, index }] : []),
      ).visible
      // Eligibility is decided on the whole list, so that a mixed list whose
      // other entities have no primitive is never connected.
      // A list of points only draws its points, its border and its fill
      // independently; a list holding other entities always draws its points.
      const vertices = pointListVertices(evaluated.evaluation.elements)
      const shownVertices = vertices?.slice(0, elements.length) ?? null
      // A list of lists (#360) draws each inner list as its own point list:
      // nothing joins two inner lists, and each has its own border and fill.
      const listGroups = evaluated.evaluation.value.groups
      const groups = listGroups ?? [evaluated.evaluation.value.elements.length]
      let start = 0
      groups.forEach((length, group) => {
        // A flat list links its rendered prefix. An inner list cut short by
        // the rendering limit is not linked: its closing link and fill would
        // not be those of its shape.
        const own = shownVertices && (!listGroups || start + length <= shownVertices.length)
          ? shownVertices.slice(start, start + length)
          : null
        const first = start
        start += length
        const fill = own ? pointListFill(own, pointListFilled) : null
        const id = listGroups ? `${evaluated.item.id}:${group}` : evaluated.item.id
        const connection = (
          suffix: string,
          runColor: string,
          segments: readonly PointListLink[],
          runFill: readonly Point2d[] | null,
        ): RenderedPointListConnection => ({
          id: id + suffix,
          color: runColor, opacity, segments, fill: runFill,
          fillOpacity: (sources.points.fillOpacity.value ?? DEFAULT_FILL_OPACITY) / 100,
          strokeStyle: connectionStrokeStyle, strokeWidth: sources.points.strokeWidth.value,
        })
        if (!elementColors) {
          const segments = own ? pointListSegments(own, pointListDisplay) : []
          if (segments.length > 0 || fill) connections.push(connection('', color, segments, fill))
          return
        }
        // Colored element by element (#415): the link from element i takes its
        // color, and each run of one color is one path; the fill keeps the style.
        if (fill) connections.push(connection(':fill', color, [], fill))
        const runs: { color: string; segments: PointListLink[] }[] = []
        for (const { link, from } of own ? pointListLinks(own, pointListDisplay) : []) {
          const linkColor = elementColors[first + from] ?? color
          const last = runs[runs.length - 1]
          if (last && last.color === linkColor) last.segments.push(link)
          else runs.push({ color: linkColor, segments: [link] })
        }
        runs.forEach((run, index) => connections.push(connection(`:run-${index}`, run.color, run.segments, null)))
      })
      const markerVisible = vertices === null || pointMarkersVisible
      // Hidden lines are skipped in place, so the other elements keep their index.
      // Each primitive type has its own style: lines take the list's line
      // style, and no other element inherits the item's stroke.
      return elements.flatMap(({ element, index }, elementIndex) => {
        if (!element.primitive) return []
        const line = LINE_PRIMITIVES.has(element.primitive.kind)
        if (line && !linesVisible) return []
        return [{
            id: `${evaluated.item.id}:${elementIndex}`,
            ownerId: evaluated.item.id,
            entity: element.entity,
            primitive: element.primitive,
            color: elementColors?.[index] ?? color,
            borderVisible,
            orientationVisible: line ? linesOrientationVisible : orientationVisible,
            bivectorShape,
            idealPointDisplay,
            markerVisible,
            strokeStyle: line ? lineStrokeStyle : 'solid' as const,
            strokeWidth: line ? sources.lines.strokeWidth.value : null,
            opacity,
            labelOpacity: opacity,
            pointStyle: listPointStyle,
            pointSize: sources.points.pointSize.value,
            labelSettings,
            // A list has no label; its elements keep their accessible names.
            label: null,
          }]
      })
    }
    return evaluated.evaluation.primitive
      ? [{
          id: evaluated.item.id,
          ownerId: evaluated.item.id,
          entity: evaluated.evaluation.entity,
          primitive: evaluated.evaluation.primitive,
          color,
          borderVisible,
          orientationVisible,
          bivectorShape,
          idealPointDisplay,
          markerVisible: true,
          strokeStyle,
          strokeWidth: sources.strokeWidth.value,
          opacity: labelOnly ? 0 : opacity,
          labelOpacity: opacity,
          pointStyle,
          pointSize: sources.pointSize.value,
          labelSettings,
          label: labelVisible ? (baseLabel ?? evaluated.evaluation.primitive.accessibleName) : null,
        }]
      : []
  })
  const omitted = evaluatedItems.reduce((total, evaluated) => {
    if (evaluated.evaluation?.status !== 'valid' ||
        evaluated.evaluation.valueType !== 'list') return total
    return total + limitRenderedListElements(
      evaluated.evaluation.elements.filter((element) => element.primitive),
    ).omitted
  }, 0)
  return { rendered, connections, omitted }
}

export type SegmentLayout = Readonly<{
  start: Point2d
  end: Point2d
  shaftEnd: Point2d
  arrowPoints: string | null
  /** The arrowhead's tip and two barbs, or null when the vector is too short for one. */
  arrowHead: readonly [Point2d, Point2d, Point2d] | null
}>

/** Screen-space geometry of an oriented segment: shaft inset and arrowhead. */
export function layoutOrientedSegment(
  primitive: OrientedSegmentPrimitive,
  viewport: Viewport2d,
  objectRenderScale: number,
): SegmentLayout {
  const start = toScreen(viewport, primitive.start)
  const end = toScreen(viewport, primitive.end)
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  const angle = Math.atan2(dy, dx)
  const headLength = Math.min(14 * objectRenderScale, length * 0.35)
  const headAngle = Math.PI / 6
  const arrowVisible = length > 8
  const shaftInset = arrowVisible ? headLength * Math.cos(headAngle) : 0
  const shaftEnd = length > 0
    ? { x: end.x - shaftInset * dx / length, y: end.y - shaftInset * dy / length }
    : end
  const arrowHead = arrowVisible ? [
    end,
    { x: end.x - headLength * Math.cos(angle - headAngle), y: end.y - headLength * Math.sin(angle - headAngle) },
    { x: end.x - headLength * Math.cos(angle + headAngle), y: end.y - headLength * Math.sin(angle + headAngle) },
  ] as const : null
  return {
    start,
    end,
    shaftEnd,
    arrowPoints: arrowHead && arrowHead.map(({ x, y }) => `${x},${y}`).join(' '),
    arrowHead,
  }
}

export type AreaLayout = Readonly<{
  path: string
  labelPoint: Point2d
  orientationCenter: Point2d
  base: Point2d
}>

/** Screen-space geometry of an oriented area under the selected shape. */
export function layoutOrientedArea(
  primitive: OrientedAreaPrimitive,
  viewport: Viewport2d,
  bivectorShape: RenderedPrimitive['bivectorShape'],
): AreaLayout {
  const mathematicalBase = primitive.shape.kind === 'loop'
    ? primitive.shape.center
    : primitive.shape.vertices[0]
  const base = toScreen(viewport, mathematicalBase)
  if (bivectorShape === 'from-vectors' && primitive.shape.kind === 'parallelogram') {
    const points = primitive.shape.vertices.map((point) => toScreen(viewport, point))
    return {
      base,
      orientationCenter: {
        x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
        y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
      },
      path: `${points.map((point, index) =>
        `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')} Z`,
      labelPoint: points[2],
    }
  }
  const center = base
  if (bivectorShape === 'square') {
    const side = Math.sqrt(primitive.area) * viewport.pixelsPerUnit
    const half = side / 2
    return {
      base,
      orientationCenter: center,
      path: `M ${center.x - half} ${center.y - half} H ${center.x + half} V ${center.y + half} H ${center.x - half} Z`,
      labelPoint: { x: center.x + half, y: center.y - half },
    }
  }
  const radius = Math.sqrt(primitive.area / Math.PI) * viewport.pixelsPerUnit
  const sweep = primitive.orientation === 'counterclockwise' ? 1 : 0
  return {
    base,
    orientationCenter: center,
    path: `M ${center.x + radius} ${center.y} ` +
      `A ${radius} ${radius} 0 1 ${sweep} ${center.x - radius} ${center.y} ` +
      `A ${radius} ${radius} 0 1 ${sweep} ${center.x + radius} ${center.y} Z`,
    labelPoint: { x: center.x + radius, y: center.y - radius },
  }
}

export type LineLayout = Readonly<{
  /** The clipped segment in screen space, or `null` when the line misses the viewport. */
  start: Point2d
  end: Point2d
  labelPoint: Point2d
  /** The foot of the perpendicular from the origin, where the handle would sit. */
  foot: Point2d
}> | null

/** Clips an unbounded line to the viewport rectangle (Liang–Barsky on the screen segment). */
export function layoutUnboundedLine(
  primitive: UnboundedLinePrimitive,
  viewport: Viewport2d,
): LineLayout {
  const foot = toScreen(viewport, primitive.point)
  const along = toScreen(viewport, {
    x: primitive.point.x + primitive.direction.x,
    y: primitive.point.y + primitive.direction.y,
  })
  const dx = along.x - foot.x
  const dy = along.y - foot.y
  let tMin = -Infinity
  let tMax = Infinity
  for (const [p, q] of [
    [-dx, foot.x], [dx, viewport.width - foot.x],
    [-dy, foot.y], [dy, viewport.height - foot.y],
  ]) {
    if (p === 0) {
      if (q < 0) return null
      continue
    }
    const t = q / p
    if (p < 0) tMin = Math.max(tMin, t)
    else tMax = Math.min(tMax, t)
  }
  if (!Number.isFinite(tMin) || !Number.isFinite(tMax) || tMin > tMax) return null
  const start = { x: foot.x + tMin * dx, y: foot.y + tMin * dy }
  const end = { x: foot.x + tMax * dx, y: foot.y + tMax * dy }
  return {
    start,
    end,
    labelPoint: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
    foot,
  }
}

export type CircleLayout = Readonly<{
  center: Point2d
  radius: number
  /** Where the label of the circle attaches: a point of it inside the viewport. */
  labelPoint: Point2d
}>

/**
 * A circle in screen space, or `null` when none of it shows: it lies outside
 * the viewport, or the viewport lies inside it.
 */
export function layoutCircle(primitive: CirclePrimitive, viewport: Viewport2d): CircleLayout | null {
  const center = toScreen(viewport, primitive.centre)
  const radius = primitive.radius * viewport.pixelsPerUnit
  if (!Number.isFinite(center.x) || !Number.isFinite(center.y) || !Number.isFinite(radius)) return null
  const nearX = Math.min(Math.max(center.x, 0), viewport.width)
  const nearY = Math.min(Math.max(center.y, 0), viewport.height)
  const farX = Math.max(center.x, viewport.width - center.x)
  const farY = Math.max(center.y, viewport.height - center.y)
  if (Math.hypot(center.x - nearX, center.y - nearY) > radius || Math.hypot(farX, farY) < radius) return null
  const inside = (point: Point2d) =>
    point.x >= 0 && point.x <= viewport.width && point.y >= 0 && point.y <= viewport.height
  // At the top right, as other labels are, when that point shows; else the
  // point of the circle nearest the middle of the viewport.
  const topRight = { x: center.x + radius * Math.SQRT1_2, y: center.y - radius * Math.SQRT1_2 }
  const middle = { x: viewport.width / 2, y: viewport.height / 2 }
  const away = Math.hypot(middle.x - center.x, middle.y - center.y)
  const nearest = away === 0
    ? topRight
    : { x: center.x + radius * (middle.x - center.x) / away, y: center.y + radius * (middle.y - center.y) / away }
  return { center, radius, labelPoint: inside(topRight) ? topRight : nearest }
}

export type InfinityLayout = Readonly<{ center: Point2d; radiusX: number; radiusY: number }>

/**
 * The line at infinity drawn as the ellipse inscribed in the viewport, inset
 * so that markers on it stay fully visible; a square viewport gives a circle.
 */
export function layoutLineAtInfinity(viewport: Viewport2d, objectRenderScale: number): InfinityLayout {
  const inset = 18 * objectRenderScale
  return {
    center: { x: viewport.width / 2, y: viewport.height / 2 },
    radiusX: Math.max(1, viewport.width / 2 - inset),
    radiusY: Math.max(1, viewport.height / 2 - inset),
  }
}

export type DirectionLayout = Readonly<{
  /** Where the direction meets the line at infinity, on the ellipse. */
  tip: Point2d
  tail: Point2d
  angle: number
}>

/** Places an ideal point's marker on the line at infinity, pointing outward from the center. */
export function layoutIdealMarker(
  direction: Point2d,
  viewport: Viewport2d,
  objectRenderScale: number,
): DirectionLayout {
  const { center, radiusX, radiusY } = layoutLineAtInfinity(viewport, objectRenderScale)
  // Screen y grows downward while the mathematical y grows upward.
  const dx = direction.x
  const dy = -direction.y
  const t = 1 / Math.sqrt((dx / radiusX) ** 2 + (dy / radiusY) ** 2)
  const tip = { x: center.x + dx * t, y: center.y + dy * t }
  const length = 22 * objectRenderScale
  return {
    tip,
    tail: { x: tip.x - dx * length, y: tip.y - dy * length },
    angle: Math.atan2(dy, dx),
  }
}

/** The arrow of a positioned ideal point, laid out like an oriented segment. */
export function layoutIdealArrow(
  primitive: IdealPointPrimitive,
  viewport: Viewport2d,
  objectRenderScale: number,
): SegmentLayout {
  return layoutOrientedSegment({
    kind: 'oriented-segment',
    start: primitive.position,
    end: {
      x: primitive.position.x + primitive.direction.x * primitive.magnitude,
      y: primitive.position.y + primitive.direction.y * primitive.magnitude,
    },
    accessibleName: primitive.accessibleName,
  }, viewport, objectRenderScale)
}

/** The spacing of orientation ticks, in screen pixels, when few lines show them. */
export const ORIENTATION_TICK_SPACING = 48

/** The most orientation ticks a scene draws (#440). */
export const ORIENTATION_TICK_BUDGET = 1000

/**
 * The spacing of the orientation ticks of a scene (#440): every 48 px while
 * the lines showing them carry at most 1,000 ticks in all, and else doubled
 * as often as needed to stay within that budget. The browser rasterizes
 * every tick at each frame, and thousands of them, on a list of 200 lines,
 * held a playback to 8 frames per second. A doubling keeps every other tick
 * in place, so the ticks do not slide while the lines move.
 */
export function orientationTickSpacing(
  lines: readonly Readonly<{ layout: NonNullable<LineLayout>; orientationVisible: boolean }>[],
): number {
  let length = 0
  for (const { layout, orientationVisible } of lines) {
    if (orientationVisible) length += Math.hypot(layout.end.x - layout.start.x, layout.end.y - layout.start.y)
  }
  let spacing = ORIENTATION_TICK_SPACING
  while (length / spacing > ORIENTATION_TICK_BUDGET) spacing *= 2
  return spacing
}

/** Short ticks on the positive side of a clipped line, every `spacing` screen pixels. */
export function lineOrientationTicks(
  primitive: UnboundedLinePrimitive,
  layout: NonNullable<LineLayout>,
  objectRenderScale: number,
  spacing = ORIENTATION_TICK_SPACING,
): string {
  const dx = layout.end.x - layout.start.x
  const dy = layout.end.y - layout.start.y
  const length = Math.hypot(dx, dy)
  if (length === 0) return ''
  // The positive side is the normal's side; screen y is flipped.
  const nx = primitive.normal.x
  const ny = -primitive.normal.y
  const tick = 6 * objectRenderScale
  // Ticks are spaced from the foot of the perpendicular from the origin, a
  // point of the line itself, so they stay put while the clipped segment
  // changes with the viewport or with the line's motion.
  const footAlong = ((layout.foot.x - layout.start.x) * dx + (layout.foot.y - layout.start.y) * dy) / length
  const ux = dx / length
  const uy = dy / length
  const ticks: string[] = []
  for (let index = Math.ceil(-footAlong / spacing); footAlong + index * spacing <= length; index += 1) {
    const along = index * spacing
    const x = layout.foot.x + ux * along
    const y = layout.foot.y + uy * along
    ticks.push(`M ${x} ${y} L ${x + nx * tick} ${y + ny * tick}`)
  }
  return ticks.join(' ')
}

/** The normal handle's length in mathematical units at the current zoom. */
export function lineNormalLength(viewport: Viewport2d, objectRenderScale: number): number {
  return LINE_NORMAL_LENGTH * objectRenderScale / viewport.pixelsPerUnit
}

export type LineSelectionLayout = Readonly<{
  anchor: Point2d
  mathematicalAnchor: Point2d
  normalTip: Point2d
  arrowPoints: string
}>

/** Screen length of the normal handle drawn on a selected line, before the object scale. */
export const LINE_NORMAL_LENGTH = 56

/**
 * Projects a point onto the line, then lays out the normal handle drawn from
 * that anchor. The handle has a fixed screen length whatever the zoom: it is
 * a rotation helper, not a vector of the document.
 */
export function layoutLineSelection(
  primitive: UnboundedLinePrimitive,
  near: Point2d,
  viewport: Viewport2d,
  objectRenderScale: number,
): LineSelectionLayout {
  const along = (near.x - primitive.point.x) * primitive.direction.x +
    (near.y - primitive.point.y) * primitive.direction.y
  const mathematicalAnchor = {
    x: primitive.point.x + primitive.direction.x * along,
    y: primitive.point.y + primitive.direction.y * along,
  }
  const length = lineNormalLength(viewport, objectRenderScale)
  const segment = layoutOrientedSegment({
    kind: 'oriented-segment',
    start: mathematicalAnchor,
    end: {
      x: mathematicalAnchor.x + primitive.normal.x * length,
      y: mathematicalAnchor.y + primitive.normal.y * length,
    },
    accessibleName: primitive.accessibleName,
  }, viewport, objectRenderScale)
  return {
    anchor: segment.start,
    mathematicalAnchor,
    normalTip: segment.end,
    arrowPoints: segment.arrowPoints ?? '',
  }
}
