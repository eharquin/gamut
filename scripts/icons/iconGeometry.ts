// The drawing of one icon graph (#542): its graph evaluated as the
// application evaluates it, and what its canvas would draw turned into SVG
// geometry on the 16 × 16 grid of an interface icon. Strokes are the lists of
// points drawn as connected links, dots the point markers, fills the filled
// lists. Hidden rows and rows of hidden folders draw nothing, so the handles
// of a graph stay out of its icon.
import { createBuiltinAlgebraRegistry } from '../../src/algebra/builtinAlgebras'
import { evaluateAppearanceSources } from '../../src/application/evaluateAppearanceSources'
import { evaluateDocument } from '../../src/application/evaluateDocument'
import { fromCanonicalDocument, parseCanonicalDocument } from '../../src/document/canonicalDocument'
import { drawnAppearances } from '../../src/document/expressionFolders'
import { declaredName } from '../../src/language/declaredName'
import { collectRenderedPrimitives, type PointListLink } from '../../src/visualization/layout'

export type IconStroke = Readonly<{ d: string; width: number }>
export type IconDot = Readonly<{ cx: number; cy: number; r: number }>
export type IconFill = Readonly<{ d: string; opacity: number }>
export type IconGeometry = Readonly<{ strokes: IconStroke[]; dots: IconDot[]; fills: IconFill[] }>

/** The grid of an icon: graph units from 0 to 16, y up; SVG units y down. */
const GRID = 16
/** Sizes of strokes and points are reference pixels, drawn 1.5 times larger at object size 1. */
const REFERENCE_SCALE = 1.5
const DIGITS = 3
const EPSILON = 1e-6

const registry = createBuiltinAlgebraRegistry()
const round = (value: number) => Number(value.toFixed(DIGITS))
type Point = Readonly<{ x: number; y: number }>
const svgPoint = ({ x, y }: Point) => `${round(x)} ${round(GRID - y)}`
const same = (a: Point, b: Point) => Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON

/** Drops the vertices that lie on the segment of their neighbours. */
function simplified(points: readonly Point[]): Point[] {
  const kept: Point[] = []
  for (const [index, point] of points.entries()) {
    const before = kept.at(-1)
    const after = points[index + 1]
    if (before && after) {
      const cross = (point.x - before.x) * (after.y - before.y) - (point.y - before.y) * (after.x - before.x)
      const length = Math.hypot(after.x - before.x, after.y - before.y)
      const dot = (point.x - before.x) * (after.x - before.x) + (point.y - before.y) * (after.y - before.y)
      if (length > EPSILON && Math.abs(cross) / length < 1e-3 && dot > 0 && dot < length * length) continue
    }
    kept.push(point)
  }
  return kept
}

/** The SVG path of a chain of links: one subpath per run of joined segments, closed when it ends where it began. */
function linksPath(links: readonly PointListLink[]): string {
  const runs: Point[][] = []
  for (const link of links) {
    if (link.kind !== 'segment') throw new Error('An icon stroke cannot hold an ideal point.')
    const run = runs.at(-1)
    if (run && same(run.at(-1)!, link.start)) run.push(link.end)
    else runs.push([link.start, link.end])
  }
  return runs.map((run) => {
    const closed = run.length > 2 && same(run[0], run.at(-1)!)
    const points = simplified(closed ? run.slice(0, -1) : run)
    return `M${points.map(svgPoint).join('L')}${closed ? 'Z' : ''}`
  }).join('')
}

/** The geometry an icon graph draws, from its canonical JSON. */
export function iconGeometry(source: string): IconGeometry {
  const { document } = fromCanonicalDocument(parseCanonicalDocument(source), {
    visualizerAvailable: (visualizerId) => registry.resolveVisualizer(visualizerId) !== null,
  })
  const algebra = registry.resolve(document.algebra)
  if (algebra.status !== 'resolved') throw new Error(algebra.message)
  const interpretation = registry.resolveInterpretation(document.interpretation)
  if (interpretation.status !== 'resolved') throw new Error(interpretation.message)
  const stored = document.view.viewport
  if (stored.kind !== 'two-dimensional') throw new Error('An icon graph has a 2D view.')
  const units = REFERENCE_SCALE / stored.zoom
  const evaluated = evaluateDocument(document, { engine: algebra.engine, interpretation: interpretation.interpretation })
  const invalid = evaluated.find(({ evaluation }) => evaluation?.status === 'invalid')
  if (invalid) throw new Error(`The row “${invalid.item.source}” is invalid.`)
  const appearance = drawnAppearances(document)
  const drawn = appearance === document.appearance ? document : { ...document, appearance }
  const sources = evaluateAppearanceSources(drawn, evaluated, algebra.engine, interpretation.interpretation)
  const { rendered, connections } = collectRenderedPrimitives(
    evaluated, drawn.appearance, interpretation.interpretation, declaredName, sources, false,
  )
  const strokes: IconStroke[] = []
  const fills: IconFill[] = []
  for (const connection of connections) {
    if (connection.opacity === 0) continue
    if (connection.fill) fills.push({ d: `M${simplified(connection.fill).map(svgPoint).join('L')}Z`, opacity: connection.fillOpacity })
    if (connection.segments.length === 0) continue
    if (connection.strokeWidth === null) throw new Error(`The stroke of ${connection.id} has no width.`)
    strokes.push({ d: linksPath(connection.segments), width: round(connection.strokeWidth * units) })
  }
  const dots: IconDot[] = []
  for (const entry of rendered) {
    if (entry.opacity === 0 || !entry.markerVisible) continue
    if (entry.primitive.kind !== 'point-marker') throw new Error(`An icon draws points and lists of points, not ${entry.primitive.kind}.`)
    if (entry.pointSize === null) throw new Error(`The point ${entry.id} has no size.`)
    const { x, y } = entry.primitive.point
    dots.push({ cx: round(x), cy: round(GRID - y), r: round(entry.pointSize * units) })
  }
  return { strokes, dots, fills }
}
