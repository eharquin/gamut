import { cga2Residue, classifyCga2, type Cga2Kind, type Cga2Reading } from '../algebra/cga2Classification'
import { type AlgebraBasis } from '../domain/algebraBasis'
import { ownedMultivector, type OwnedMultivector } from '../domain/multivector'
import {
  type CirclePrimitive,
  type PointMarkerPrimitive,
  type PointPairPrimitive,
  type UnboundedLinePrimitive,
  type VisualizationPrimitive,
} from '../visualization/primitives'
import { type Interpretation, type Point2d } from './interpretation'

/*
 * The standard CGA(2) interpretation (CGA-INT-001 to CGA-INT-006). Its
 * entities are the readings of CGA convention section 10, made by the
 * classification the engine normalizes with, so that both read a value the
 * same way. Numeric fields are derived from the owned coefficients without
 * altering them.
 */
export type Cga2Entity = Cga2Reading & Readonly<{ approximated: boolean }>

/** The canonical indices of the CGA(2) basis that a point reads and writes. */
const INDEX = { e1: 1, e2: 2, e3: 3, e4: 4 } as const

const NAMES: Readonly<Record<Cga2Kind, string>> = {
  'scalar': 'Scalar',
  'point': 'Point',
  'point-at-infinity': 'Point at infinity',
  'circle': 'Circle',
  'imaginary-circle': 'Imaginary circle',
  'line': 'Line',
  'line-at-infinity': 'Line at infinity',
  'point-pair': 'Point pair',
  'imaginary-point-pair': 'Imaginary point pair',
  'tangent': 'Tangent',
  'flat-point': 'Flat point',
  'direction': 'Direction',
  'pair-at-infinity': 'Pair at infinity',
  'pseudoscalar': 'Pseudoscalar',
  'rotor': 'Rotor',
  'translator': 'Translator',
  'dilator': 'Dilator',
  'motor': 'Motor',
  'even-versor': 'Even versor',
  'odd-versor': 'Odd versor',
  'multivector': 'Mixed multivector',
}

/**
 * Classifications by value: owned values are frozen, so a value is
 * classified once however often the panel and the canvas read it.
 */
const classifications = new WeakMap<OwnedMultivector, Cga2Entity>()

export function interpretCga2(value: OwnedMultivector): Cga2Entity {
  const kept = classifications.get(value)
  if (kept) return kept
  const reading = classifyCga2(value.coefficients)
  const approximated = cga2Residue(value.coefficients).some(Boolean)
  const entity = Object.freeze({ ...reading, approximated })
  classifications.set(value, entity)
  return entity
}

/** The kind, and the form of a circle or line read from a vector (CGA-INT-001). */
export function describeCga2Entity(entity: Cga2Entity): string {
  const name = NAMES[entity.kind]
  return entity.form === 'dual' ? `${name} (dual form)` : name
}

const number = (value: number) => Number(value.toPrecision(6)).toString()
const pair = ([x, y]: readonly [number, number]) => `(${number(x)}, ${number(y)})`
const weight = (entity: Cga2Entity) =>
  entity.weight === undefined || entity.weight === 1 ? '' : `, weight ${number(entity.weight)}`

/** `a x + b y + c = 0`, its terms signed and its zero terms left out. */
function equation([a, b, c]: readonly [number, number, number]): string {
  const terms = [[a, 'x'], [b, 'y'], [c, '']] as const
  const text = terms
    .filter(([coefficient]) => coefficient !== 0)
    .map(([coefficient, variable], index) => {
      const magnitude = Math.abs(coefficient) === 1 && variable !== '' ? '' : number(Math.abs(coefficient))
      const sign = coefficient < 0 ? (index === 0 ? '-' : ' - ') : index === 0 ? '' : ' + '
      return `${sign}${magnitude}${variable}`
    })
    .join('')
  return `${text} = 0`
}

/** The read-outs of CGA-INT-005: position and weight, centre and radius, equation, points. */
export function detailCga2Entity(entity: Cga2Entity): string | null {
  switch (entity.kind) {
    case 'point':
    case 'flat-point':
      return `at ${pair(entity.position!)}${weight(entity)}`
    case 'tangent':
      return `at ${pair(entity.centre!)}`
    case 'circle':
      return `centre ${pair(entity.centre!)}, radius ${number(Math.sqrt(entity.squaredRadius!))}${weight(entity)}`
    case 'imaginary-circle':
    case 'imaginary-point-pair':
      return `centre ${pair(entity.centre!)}, r² = ${number(entity.squaredRadius!)}${weight(entity)}`
    case 'point-pair':
      return `${pair(entity.points![0])} and ${pair(entity.points![1])}`
    case 'line':
      return equation(entity.equation!)
    case 'direction':
      return `direction ${pair(entity.direction!)}`
    case 'pair-at-infinity':
      return `about ${pair(entity.centre!)}${weight(entity)}`
    default:
      return null
  }
}

const point2d = ([x, y]: readonly [number, number]): Point2d => Object.freeze({ x, y })

function pointMarker(at: readonly [number, number], accessibleName: string): PointMarkerPrimitive {
  return Object.freeze({ kind: 'point-marker' as const, point: point2d(at), accessibleName })
}

function circle(entity: Cga2Entity, accessibleName: string): CirclePrimitive {
  return Object.freeze({
    kind: 'circle' as const,
    centre: point2d(entity.centre!),
    radius: Math.sqrt(Math.abs(entity.squaredRadius!)),
    imaginary: entity.kind === 'imaginary-circle',
    accessibleName,
  })
}

/** The two points of a pair; those of an imaginary pair at the real radius along its line. */
function pointPair(entity: Cga2Entity, accessibleName: string): PointPairPrimitive {
  const imaginary = entity.kind === 'imaginary-point-pair'
  const [cx, cy] = entity.centre!
  const [ux, uy] = entity.axis!
  const radius = Math.sqrt(Math.abs(entity.squaredRadius!))
  const points: readonly [Point2d, Point2d] = imaginary
    ? [point2d([cx - radius * ux, cy - radius * uy]), point2d([cx + radius * ux, cy + radius * uy])]
    : [point2d(entity.points![0]), point2d(entity.points![1])]
  return Object.freeze({ kind: 'point-pair' as const, points: Object.freeze(points), imaginary, accessibleName })
}

function unboundedLine([a, b, c]: readonly [number, number, number], accessibleName: string): UnboundedLinePrimitive {
  const squared = a * a + b * b
  const scale = Math.sqrt(squared)
  return Object.freeze({
    kind: 'unbounded-line' as const,
    // The foot of the perpendicular from the origin, and the direction along the line.
    point: Object.freeze({ x: -a * c / squared, y: -b * c / squared }),
    direction: Object.freeze({ x: -b / scale, y: a / scale }),
    normal: Object.freeze({ x: a / scale, y: b / scale }),
    scale,
    accessibleName,
  })
}

/** The kinds drawn on the canvas (CGA-VIZ-001, CGA-VIZ-002); the others are reported textually. */
const DRAWN: ReadonlySet<Cga2Kind> = new Set([
  'point', 'flat-point', 'tangent', 'point-pair', 'imaginary-point-pair', 'circle', 'imaginary-circle', 'line',
])

function toPrimitive(entity: Cga2Entity, accessibleName: string): VisualizationPrimitive | null {
  switch (entity.kind) {
    case 'point':
    case 'flat-point':
      return pointMarker(entity.position!, accessibleName)
    case 'tangent':
      return pointMarker(entity.centre!, accessibleName)
    case 'point-pair':
    case 'imaginary-point-pair':
      return pointPair(entity, accessibleName)
    case 'circle':
    case 'imaginary-circle':
      return circle(entity, accessibleName)
    case 'line':
      return unboundedLine(entity.equation!, accessibleName)
    default:
      return null
  }
}

/** A position is a point with an exact non-zero weight, nothing but grade 1, and null. */
function isPointValue(value: OwnedMultivector): boolean {
  const c = value.coefficients
  const onlyVector = c.every((coefficient, index) => coefficient === 0 || (index >= 1 && index <= 4))
  return onlyVector && c[INDEX.e4] - c[INDEX.e3] !== 0 && interpretCga2(value).kind === 'point'
}

function defaultFamily(kind: Cga2Kind): string {
  switch (kind) {
    case 'circle':
    case 'imaginary-circle':
      return 'Circle'
    case 'line':
    case 'line-at-infinity':
      return 'Line'
    case 'point-pair':
    case 'imaginary-point-pair':
    case 'pair-at-infinity':
      return 'Pair'
    case 'point':
    case 'flat-point':
    case 'tangent':
      return 'Point'
    default:
      return 'Object'
  }
}

/**
 * The standard CGA(2) interpretation, `org.multivector.cga-2d` version 1,
 * model `direct-with-dual-vectors` (CGA convention section 10). Every drawn
 * object has an intrinsic location, so none accepts a position; dragging a
 * point rewrites its `point(x, y)` literal or its coordinate pair.
 */
export const CGA_2D_INTERPRETATION: Interpretation<Cga2Entity> = Object.freeze({
  interpretationId: 'org.multivector.cga-2d',
  interpretationVersion: 1,
  model: 'direct-with-dual-vectors',
  interpret: interpretCga2,
  residue: (value) => cga2Residue(value.coefficients),
  describe: describeCga2Entity,
  detail: detailCga2Entity,
  supportsPosition: () => false,
  supportsHead: () => false,
  isPositionValue: isPointValue,
  positionDescription: 'a point',
  positionOf(value) {
    const c = value.coefficients
    const w = c[INDEX.e4] - c[INDEX.e3]
    return { x: c[INDEX.e1] / w, y: c[INDEX.e2] / w }
  },
  positionValue(point: Point2d, basis: AlgebraBasis) {
    // `n0 + x e1 + y e2 + 0.5 (x² + y²) ninf`.
    const lift = 0.5 * (point.x * point.x + point.y * point.y)
    const coefficients = new Array(basis.blades.length).fill(0)
    coefficients[INDEX.e1] = point.x
    coefficients[INDEX.e2] = point.y
    coefficients[INDEX.e3] = lift - 0.5
    coefficients[INDEX.e4] = lift + 0.5
    return ownedMultivector(coefficients, basis)
  },
  visualization(entity) {
    if (DRAWN.has(entity.kind)) return { status: 'available' }
    if (entity.kind === 'scalar') return { status: 'non-spatial' }
    return { status: 'unsupported', message: 'This CGA 2D object is described, not drawn.' }
  },
  defaultName: (entity, index) => `${defaultFamily(entity.kind)} ${index + 1}`,
  creation: { constructor: 'point', objectName: 'Point' },
  // A point is dragged by its `point(x, y)` literal or coordinate pair; a
  // circle by the centre `x, y` of `circle(x, y, r)`, whatever `r` is, and by
  // a radius handle that rewrites `r` (CGA-VIZ-003). `line(a, b, c)` is the
  // line of PGA's equation, moved and turned by the same handles. A point
  // pair has no literal of its own and is not dragged.
  literalEdit(entity) {
    if (entity.kind === 'point') return { constructor: 'point', arity: 2 }
    if (entity.kind === 'circle') return { constructor: 'circle', arity: 2, kept: 1, radiusArgument: 2 }
    if (entity.kind === 'line') return { constructor: 'line', arity: 3 }
    return null
  },
  formatPosition: (x, y) => `point(${x}, ${y})`,
  toPrimitive: (entity, { accessibleName }) => toPrimitive(entity, accessibleName),
  // A circle is drawn with the stroke of a line, and a pair, a flat point and
  // a tangent with the markers of a point, so that the appearance settings
  // and the folder sections of the document format apply to them.
  appearanceKind(entity) {
    switch (entity.kind) {
      case 'point':
      case 'flat-point':
      case 'tangent':
      case 'point-pair':
      case 'imaginary-point-pair':
        return 'Point'
      case 'circle':
      case 'imaginary-circle':
      case 'line':
        return 'Line'
      default:
        return NAMES[entity.kind]
    }
  },
})
