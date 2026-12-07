/**
 * The GAMUT logo, drawn from the logo graph (`docs/logo/GAMUT_poids.gamut.json`)
 * rather than from an exported picture, so that the angle of the G's opening
 * can move: a long press on the logo (`GamutLogo`) plays it from `LOGO_ALPHA` to tau.
 *
 * The G is one rational quadratic Bézier with the negative weight
 * -cos(alpha / 2), which traces the arc of the ellipse that the control
 * polygon does not span. Each leg of the A is a rational quadratic with the
 * weight cos(phi), a circular arc. M, U and T are polylines.
 */

/** The angle of the G's opening at rest, as in the logo graph. */
export const LOGO_ALPHA = 0.7

export type Point = readonly [number, number]
/** A weighted point (x w, y w, w), as a point of PGA with its weight. */
type Weighted = readonly [number, number, number]

export const TAU = 2 * Math.PI
const H_MID = 0.45
// The G: an ellipse of centre (cx, cy) and radii (rx, ry).
const CX = 0.4
const CY = 0.5
const RX = 0.345
const RY = 0.515
const G_SAMPLES = 120
// The A: green apex, blue and red feet.
export const APEX: Point = [1.3, 1]
export const LEFT_FOOT: Point = [0.95, 0]
export const RIGHT_FOOT: Point = [1.65, 0]
const PHI = 0.353
const A_SAMPLES = 80
const M: readonly Point[] = [[1.88, 0], [1.88, 1], [2.23, H_MID], [2.58, 1], [2.58, 0]]
const U: readonly Point[] = [[2.87, 1], [2.87, 0], [3.47, 0], [3.47, 1]]
const T: readonly Point[] = [[3.67, 1], [4.37, 1], [4.02, 1], [4.02, 0]]

/** The rational quadratic Bézier of p0, the weighted control c and p2, at r. */
function quad(r: number, p0: Point, c: Weighted, p2: Point): Point {
  const a = (1 - r) * (1 - r), b = 2 * r * (1 - r), d = r * r
  const w = a + b * c[2] + d
  return [(a * p0[0] + b * c[0] + d * p2[0]) / w, (a * p0[1] + b * c[1] + d * p2[1]) / w]
}

/**
 * The G for an opening alpha in (0, tau]. The control point
 * (cx + rx, cy + ry tan(alpha / 2)) goes to infinity at alpha = pi, where
 * its weight -cos(alpha / 2) vanishes; their product stays finite, so the
 * control is kept weighted.
 */
export function logoG(alpha: number): readonly Point[] {
  const w = -Math.cos(alpha / 2)
  const control: Weighted = [w * (CX + RX), w * CY - RY * Math.sin(alpha / 2), w]
  const start: Point = [CX + RX * Math.cos(alpha), CY + RY * Math.sin(alpha)]
  const end: Point = [CX + RX, CY]
  // Sampled at a constant angle, as in the graph; at tau the limit is r = s.
  const k = Math.tan(alpha / 4)
  return Array.from({ length: G_SAMPLES + 1 }, (_, i) => {
    const s = i / G_SAMPLES
    const r = alpha >= TAU - 1e-9 ? s : (1 + Math.tan((2 * s - 1) * (Math.PI - alpha / 2) / 2) * k) / 2
    return quad(r, start, control, end)
  })
}

/** The control point of the circular arc from foot to apex, turned by PHI to the side `side`. */
function legControl(foot: Point, apex: Point, side: 1 | -1): Weighted {
  const t = Math.tan(PHI), w = Math.cos(PHI)
  const x = (foot[0] + apex[0]) / 2 - side * t * (apex[1] - foot[1]) / 2
  const y = (foot[1] + apex[1]) / 2 + side * t * (apex[0] - foot[0]) / 2
  return [w * x, w * y, w]
}

const LEFT_CONTROL = legControl(LEFT_FOOT, APEX, 1)
const RIGHT_CONTROL = legControl(RIGHT_FOOT, APEX, -1)

/** The parameter at which a leg reaches the height of the bar, H_MID. */
const BAR_R = (() => {
  const w = Math.cos(PHI)
  const a = LEFT_FOOT[1] - H_MID, b = LEFT_CONTROL[1] / w - H_MID, c = APEX[1] - H_MID
  const k = w * b - a
  return -a / (k + Math.sqrt(k * k - (a - 2 * w * b + c) * a))
})()

const leg = (foot: Point, control: Weighted) =>
  Array.from({ length: A_SAMPLES + 1 }, (_, i) => quad(i / A_SAMPLES, foot, control, APEX))

// The drawing, in units of the graph, with y up; the view box flips it.
export const STROKE = 1 / 6
export const DOT = 0.13
const TOP = 1 + DOT + 0.02
const BOTTOM = -DOT - 0.02
const LEFT = CX - RX - STROKE / 2 - 0.02
const RIGHT = 4.37 + STROKE / 2 + 0.02
const SCALE = 100
export const HEIGHT_PX = 28

export const coordinate = (value: number) => Math.round(value * SCALE * 100) / 100
export const path = (points: readonly Point[]) =>
  points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${coordinate(x)} ${coordinate(-y)}`).join('')

export const STATIC_PATHS = {
  gBar: path([[CX + RX, CY], [CX + 0.07, CY]]),
  aLeft: path(leg(LEFT_FOOT, LEFT_CONTROL)),
  aRight: path(leg(RIGHT_FOOT, RIGHT_CONTROL)),
  aBar: path([quad(BAR_R, LEFT_FOOT, LEFT_CONTROL, APEX), quad(BAR_R, RIGHT_FOOT, RIGHT_CONTROL, APEX)]),
  m: path(M),
  u: path(U),
  t: path(T),
}

export const VIEW_BOX = [LEFT, -TOP, RIGHT - LEFT, TOP - BOTTOM].map(coordinate).join(' ')
export const WIDTH_PX = Math.round(HEIGHT_PX * (RIGHT - LEFT) / (TOP - BOTTOM) * 100) / 100
