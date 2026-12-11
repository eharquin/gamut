import type { PointStyle } from '../document/expressionDocument'

/** Whether a point style is drawn by its stroke (ring, cross, plus) rather than filled. */
export const STROKED_POINT_STYLES: ReadonlySet<PointStyle> = new Set(['ring', 'cross', 'plus'])

/** The stroke width of a stroked point style of radius `r`, as `PointShape` draws it. */
export function pointShapeStrokeWidth(pointStyle: PointStyle, r: number): number {
  return pointStyle === 'ring' ? r * 0.45 : r * 0.62
}

const round = (value: number) => Math.round(value * 100) / 100

/**
 * One point shape as path data, with the geometry `PointShape` gives it, so
 * that many points of one style can be drawn as a single path (#394). A dot
 * or a ring is a circle of two arcs, all drawn in the same direction, so that
 * overlapping dots fill as their union. Coordinates are rounded to a
 * hundredth of a pixel.
 */
export function pointShapePath(pointStyle: PointStyle, x: number, y: number, r: number): string {
  switch (pointStyle) {
    case 'square':
      return `M${round(x - r)} ${round(y - r)}H${round(x + r)}V${round(y + r)}H${round(x - r)}Z`
    case 'diamond': {
      const d = r * 1.25
      return `M${round(x)} ${round(y - d)}L${round(x + d)} ${round(y)}L${round(x)} ${round(y + d)}L${round(x - d)} ${round(y)}Z`
    }
    case 'cross':
      return `M${round(x - r)} ${round(y - r)}L${round(x + r)} ${round(y + r)}M${round(x + r)} ${round(y - r)}L${round(x - r)} ${round(y + r)}`
    case 'plus': {
      const d = r * 1.3
      return `M${round(x)} ${round(y - d)}V${round(y + d)}M${round(x - d)} ${round(y)}H${round(x + d)}`
    }
    case 'ring':
    case 'dot': {
      const radius = round(r)
      return `M${round(x - r)} ${round(y)}A${radius} ${radius} 0 1 0 ${round(x + r)} ${round(y)}A${radius} ${radius} 0 1 0 ${round(x - r)} ${round(y)}Z`
    }
  }
}

/**
 * A list draws its points as one path (#394), and its vectors as two (#600),
 * from this many shown elements, when they are plain: list elements, which
 * carry no handle or label, with no opacity, since separate translucent
 * glyphs darken where they overlap and one path does not, and for points the
 * marker shown. A shorter list keeps a node per element, with each element's
 * accessible name.
 */
export const GROUPED_LIST_MINIMUM = 65
