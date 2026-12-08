import { formatRoundTripNumber } from '../domain/numberFormat'
import { declaredName } from '../language/declaredName'
import type { TupleConstructor } from '../language/ast'

const MAX_COORDINATE_DECIMALS = 8

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/**
 * The first free name for an object created in the viewport: `A` through `Z`,
 * then `A1` through `Z1`, `A2`, and so on, skipping every declared name.
 */
export function nextObjectName(sources: readonly string[]): string {
  const declarations = new Set(
    sources.flatMap((source) => {
      const name = declaredName(source)
      return name ? [name] : []
    }),
  )
  for (let round = 0; ; round += 1) {
    const suffix = round === 0 ? '' : String(round)
    const free = [...LETTERS].find((letter) => !declarations.has(`${letter}${suffix}`))
    if (free) return `${free}${suffix}`
  }
}

/**
 * The decimal places of a coordinate written by the viewport: about one
 * reference screen pixel at the given scale, `round(log10(pixelsPerUnit))`
 * clamped from zero through eight. Precision grows as the user zooms in.
 */
export function viewportCoordinateDecimals(pixelsPerUnit: number): number {
  return Math.max(0, Math.min(MAX_COORDINATE_DECIMALS, Math.round(Math.log10(pixelsPerUnit))))
}

/**
 * Formats a coordinate written by creation, drags, and keyboard moves, so that
 * source shows only the digits the screen can resolve. Trailing zeroes are
 * removed and negative zero is written `0`. A caller that needs a finer step,
 * such as line coefficients, passes a proportionally larger scale.
 */
export function formatViewportCoordinate(
  value: number,
  pixelsPerUnit: number,
): string {
  return formatRoundTripNumber(Number(value.toFixed(viewportCoordinateDecimals(pixelsPerUnit))))
}

/**
 * Whether a weighted point can be dragged at this zoom: the weight is finite
 * and non-zero, and the scaled step `|w| / pixelsPerUnit` needs no more than
 * the eight decimals a viewport coordinate may have. A tinier weight would
 * round `X·w` to zero, so such a point shows no handle (#181).
 */
export function weightedDragSupported(weight: number, pixelsPerUnit: number): boolean {
  return Number.isFinite(weight) && weight !== 0 &&
    Math.round(Math.log10(pixelsPerUnit / Math.abs(weight))) <= MAX_COORDINATE_DECIMALS
}

/**
 * The literal coordinates that draw a weighted point `point(x, y, w)` at a
 * viewport point `(X, Y)`: `(X·w, Y·w)`, each rounded with the pointer step
 * scaled by `|w|`, so the drawn point keeps the precision of an unweighted
 * drag. A weight of 1 gives the coordinates of an unweighted drag; `null`
 * when `weightedDragSupported` refuses the weight (#181).
 */
export function weightedViewportCoordinates(
  point: Readonly<{ x: number; y: number }>,
  weight: number,
  pixelsPerUnit: number,
): readonly [number, number] | null {
  if (!weightedDragSupported(weight, pixelsPerUnit)) return null
  const scale = pixelsPerUnit / Math.abs(weight)
  return [
    Number(formatViewportCoordinate(point.x * weight, scale)),
    Number(formatViewportCoordinate(point.y * weight, scale)),
  ]
}

/**
 * The declaration created for a located object at a viewport point
 * (INTERACT2D-001). It is written as a coordinate tuple, `A = (x, y)`, when
 * the active algebra reads a two-component tuple as the creation constructor:
 * `(x, y)` is then a vector in VGA(2) and a point in PGA(2), so the source
 * stays valid when the algebra changes (#511). Otherwise, with the constructor.
 */
export function creationSource(
  constructor: string,
  name: string,
  point: Readonly<{ x: number; y: number }>,
  pixelsPerUnit: number,
  tuple: TupleConstructor | null = null,
): string {
  const coordinates = `${formatViewportCoordinate(point.x, pixelsPerUnit)}, ${formatViewportCoordinate(point.y, pixelsPerUnit)}`
  return tuple?.constructor === constructor && tuple.arities.includes(2)
    ? `${name} = (${coordinates})`
    : `${name} = ${constructor}(${coordinates})`
}

export function vectorCreationSource(
  name: string,
  point: Readonly<{ x: number; y: number }>,
  pixelsPerUnit: number,
): string {
  return creationSource('vector', name, point, pixelsPerUnit)
}
