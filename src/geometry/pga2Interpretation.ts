import { type AlgebraBasis } from '../domain/algebraBasis'
import { ownedMultivector, type OwnedMultivector } from '../domain/multivector'
import {
  type IdealPointPrimitive,
  type LineAtInfinityPrimitive,
  type PointMarkerPrimitive,
  type UnboundedLinePrimitive,
} from '../visualization/primitives'
import { type Interpretation, type Point2d } from './interpretation'
import {
  classificationEpsilon,
  classificationScale,
  type ClassificationPolicy,
} from './classificationPolicy'

/*
 * Entities of the plane-based PGA(2) interpretation (PGA-INT-003). Numeric
 * fields are the exact owned coefficients; positions and directions are
 * derived from them under D3 without altering the value.
 */
export type Pga2Entity =
  | Readonly<{ kind: 'scalar'; value: number; approximated: boolean }>
  | Readonly<{ kind: 'euclidean-point'; x: number; y: number; weight: number; approximated: boolean }>
  | Readonly<{ kind: 'ideal-point'; x: number; y: number; approximated: boolean }>
  | Readonly<{ kind: 'euclidean-line'; a: number; b: number; c: number; approximated: boolean }>
  | Readonly<{ kind: 'line-at-infinity'; c: number; approximated: boolean }>
  | Readonly<{ kind: 'rotor' | 'translator' | 'motor' | 'reflection'; approximated: boolean }>
  | Readonly<{ kind: 'mixed-multivector' }>

/**
 * The PGA-INT-005 tolerance. Coefficients of blades containing `e0`, the
 * bulk, use the VGA-INT-005 formula and values. The others, the weight, use
 * `weightRelativeTerm` instead of `relativeTerm` (#68): the weight decides
 * whether a point or a line is Euclidean or ideal, and the bulk grows with
 * the distance from the origin, so measuring the weight against `1E-6` of
 * the largest coefficient declared `point(1E+6, 0)` ideal. With `1E-9`, an
 * element is classified at infinity only beyond about 10^9 units, far past
 * the viewport's reach, while the weight leakage of a computed ideal point
 * (about 1E-15 for unit lines) stays below the absolute floor.
 */
export type Pga2ClassificationPolicy = ClassificationPolicy & Readonly<{ weightRelativeTerm: number }>

export const STANDARD_PGA2_CLASSIFICATION_POLICY: Pga2ClassificationPolicy =
  Object.freeze({ absoluteFloor: 1e-10, relativeTerm: 1e-6, weightRelativeTerm: 1e-9 })

const INDEX = { e: 0, e0: 1, e1: 2, e2: 3, e01: 4, e02: 5, e12: 6, e012: 7 } as const
const GRADE = [0, 1, 1, 1, 2, 2, 2, 3] as const
/** Whether a blade contains `e0`: its coefficient is bulk, the others are weight. */
const BULK = [false, true, false, false, true, true, false, true] as const



/**
 * Classifies an owned `Cl(2,0,1)` value under PGA convention section 10.
 * Norm comparisons come first so that a point stays a point even though a
 * unit point is also a valid rotor generator.
 */
export function interpretPga2(
  value: OwnedMultivector,
  policy: Pga2ClassificationPolicy = STANDARD_PGA2_CLASSIFICATION_POLICY,
): Pga2Entity {
  // A classification already kept for this value is reused; a new one is
  // not kept, since only the values the panel shows need their residue,
  // and keeping one for every element of a long list cost more than
  // classifying those few again (#393).
  return (policy === STANDARD_PGA2_CLASSIFICATION_POLICY && standardClassifications.get(value)?.entity) ||
    computeClassifyPga2(value, policy, false).entity
}

/**
 * Which coefficients the PGA(2) classification ignored as residue (#68):
 * those outside the grades of the kind it chose, and the part that decided
 * the kind (the weight of an ideal point, the `e01`, `e02` of a rotor), when
 * nonzero but within the tolerance. A small coefficient that the kind keeps,
 * such as the `y` of `point(1E+6, 0.5)`, is not residue.
 */
export function pga2Residue(
  value: OwnedMultivector,
  policy: Pga2ClassificationPolicy = STANDARD_PGA2_CLASSIFICATION_POLICY,
): readonly boolean[] {
  return classifyPga2(value, policy).ignored
}

/**
 * Classifications under the standard policy, by value (#390): owned values are
 * frozen, so the residue of a value the panel shows is classified once across
 * renders. Interpretation reads it but does not fill it (#393): keeping a
 * classification for every element of a long list cost more than classifying
 * the few shown values a second time.
 */
const standardClassifications = new WeakMap<OwnedMultivector, Readonly<{ entity: Pga2Entity; ignored: readonly boolean[] }>>()

function classifyPga2(
  value: OwnedMultivector,
  policy: Pga2ClassificationPolicy,
): Readonly<{ entity: Pga2Entity; ignored: readonly boolean[] }> {
  if (policy !== STANDARD_PGA2_CLASSIFICATION_POLICY) return computeClassifyPga2(value, policy, true)
  const cached = standardClassifications.get(value)
  if (cached) return cached
  const classification = computeClassifyPga2(value, policy, true)
  standardClassifications.set(value, classification)
  return classification
}

/** The ignored coefficients of a value that ignored none, shared. */
const NOTHING_IGNORED: readonly boolean[] = Object.freeze(new Array<boolean>(8).fill(false))

/**
 * Classifies a value, with the coefficients the kind ignored when `ignored`
 * is asked for: only the residue of a shown value needs them.
 */
function computeClassifyPga2(
  value: OwnedMultivector,
  policy: Pga2ClassificationPolicy,
  withIgnored: boolean,
): Readonly<{ entity: Pga2Entity; ignored: readonly boolean[] }> {
  const c = value.coefficients
  const scale = classificationScale(c)
  const bulkEpsilon = classificationEpsilon(policy, scale)
  // The weight's tolerance, as `classificationEpsilon` with `weightRelativeTerm`, without a policy object per value (#446).
  const weightEpsilon = policy.absoluteFloor + policy.weightRelativeTerm * scale
  // In one pass over the coefficients (#393): which are residue, nonzero
  // within their tolerance, which read as zero, and which grades are present,
  // as bits, so that classifying every element of a list makes no array (#446).
  let residues = 0
  let zeros = 0
  let gradesPresent = 0
  for (let index = 0; index < c.length; index += 1) {
    const coefficient = c[index]
    const residue = coefficient !== 0 && Math.abs(coefficient) <= (BULK[index] ? bulkEpsilon : weightEpsilon)
    if (residue) residues |= 1 << index
    if (coefficient === 0 || residue) zeros |= 1 << index
    else gradesPresent |= 1 << GRADE[index]
  }
  const allZero = gradesPresent === 0
  const zero = (index: number) => (zeros >> index & 1) === 1
  /**
   * The kind found, ignoring the residue outside `grades` and the nonzero
   * coefficients at `decided`, which the kind read as zero.
   */
  const found = (entity: Pga2Entity, grades: readonly number[], decided: readonly number[] = []) => {
    const isIgnored = (index: number) => (!grades.includes(GRADE[index]) && (residues >> index & 1) === 1) ||
      (decided.includes(index) && c[index] !== 0)
    let approximated = false
    for (let index = 0; index < c.length && !approximated; index += 1) approximated = isIgnored(index)
    const ignored = !withIgnored ? NOTHING_IGNORED
      : approximated ? c.map((_, index) => isIgnored(index)) : NOTHING_IGNORED
    // The entity was just made for this call: it takes its flag in place.
    if ('approximated' in entity) (entity as { approximated: boolean }).approximated = approximated
    return Object.freeze({ entity: Object.freeze(entity), ignored })
  }

  // The all-zero value is scalar zero, as in VGA, so scalar controls apply to it.
  if (allZero) {
    return found({ kind: 'scalar', value: c[INDEX.e], approximated: false }, [], [])
  }

  const only = (grade: number) => gradesPresent === 1 << grade
  if (only(0)) {
    return found({ kind: 'scalar', value: c[INDEX.e], approximated: false }, [0])
  }
  if (only(1)) {
    const a = c[INDEX.e1], b = c[INDEX.e2], cc = c[INDEX.e0]
    // The weight (a, b) decides: Euclidean line or line at infinity.
    if (Math.hypot(a, b) > weightEpsilon) {
      return found({ kind: 'euclidean-line', a, b, c: cc, approximated: false }, [1])
    }
    return found({ kind: 'line-at-infinity', c: cc, approximated: false }, [1], [INDEX.e1, INDEX.e2])
  }
  if (only(2)) {
    const weight = c[INDEX.e12], x = -c[INDEX.e02], y = c[INDEX.e01]
    if (!zero(INDEX.e12)) {
      return found({ kind: 'euclidean-point', x, y, weight, approximated: false }, [2])
    }
    return found({ kind: 'ideal-point', x, y, approximated: false }, [2], [INDEX.e12])
  }
  // Grades 1 and 3 are bits 0b1010, grades 0 and 2 bits 0b0101.
  const even = (gradesPresent & 0b1010) === 0
  const odd = (gradesPresent & 0b0101) === 0
  if (even || odd) {
    // V * ~V for an even or odd element of Cl(2,0,1) is scalar; a unit one is a versor.
    const s = c[INDEX.e], w = c[INDEX.e12]
    const a = c[INDEX.e1], b = c[INDEX.e2]
    const norm = even ? s * s + w * w : a * a + b * b
    const unitTolerance = classificationEpsilon(policy, 1)
    if (Math.abs(norm - 1) <= unitTolerance) {
      const grades = even ? [0, 2] : [1, 3]
      if (odd) return found({ kind: 'reflection', approximated: false }, grades)
      if (zero(INDEX.e01) && zero(INDEX.e02)) {
        return found({ kind: 'rotor', approximated: false }, grades, [INDEX.e01, INDEX.e02])
      }
      if (zero(INDEX.e12)) {
        return found({ kind: 'translator', approximated: false }, grades, [INDEX.e12])
      }
      return found({ kind: 'motor', approximated: false }, grades)
    }
  }
  return found({ kind: 'mixed-multivector' }, [0, 1, 2, 3])
}

export function describePga2Entity(entity: Pga2Entity): string {
  switch (entity.kind) {
    case 'scalar': return 'Scalar'
    case 'euclidean-point': return 'Point'
    case 'ideal-point': return 'Ideal point'
    case 'euclidean-line': return 'Line'
    case 'line-at-infinity': return 'Line at infinity'
    case 'rotor': return 'Rotor'
    case 'translator': return 'Translator'
    case 'motor': return 'Motor'
    case 'reflection': return 'Reflection'
    case 'mixed-multivector': return 'Mixed multivector'
  }
}

const number = (value: number) => Number(value.toPrecision(6)).toString()

/** The projective reading (PGA-INT-004): position and weight for points, scale for lines. */
export function detailPga2Entity(entity: Pga2Entity): string | null {
  switch (entity.kind) {
    case 'euclidean-point':
      return `at (${number(entity.x / entity.weight)}, ${number(entity.y / entity.weight)})` +
        (entity.weight === 1 ? '' : `, weight ${number(entity.weight)}`)
    case 'ideal-point':
      return `direction (${number(entity.x)}, ${number(entity.y)})`
    case 'euclidean-line': {
      // The coefficients are already inspected below the kind; only the
      // projective scale adds information here.
      const scale = Math.hypot(entity.a, entity.b)
      return scale === 1 ? null : `scale ${number(scale)}`
    }
    case 'line-at-infinity':
      return `scale ${number(entity.c)}`
    default:
      return null
  }
}

function pointMarker(entity: Extract<Pga2Entity, { kind: 'euclidean-point' }>, accessibleName: string): PointMarkerPrimitive {
  return Object.freeze({
    kind: 'point-marker' as const,
    point: Object.freeze({ x: entity.x / entity.weight, y: entity.y / entity.weight }),
    accessibleName,
  })
}

function unboundedLine(entity: Extract<Pga2Entity, { kind: 'euclidean-line' }>, accessibleName: string): UnboundedLinePrimitive {
  const squared = entity.a * entity.a + entity.b * entity.b
  const scale = Math.sqrt(squared)
  return Object.freeze({
    kind: 'unbounded-line' as const,
    // The foot of the perpendicular from the origin, and the direction along the line.
    point: Object.freeze({ x: -entity.a * entity.c / squared, y: -entity.b * entity.c / squared }),
    direction: Object.freeze({ x: -entity.b / scale, y: entity.a / scale }),
    normal: Object.freeze({ x: entity.a / scale, y: entity.b / scale }),
    scale,
    accessibleName,
  })
}

function idealPoint(
  entity: Extract<Pga2Entity, { kind: 'ideal-point' }>,
  accessibleName: string,
  position: Point2d,
): IdealPointPrimitive {
  const magnitude = Math.hypot(entity.x, entity.y)
  return Object.freeze({
    kind: 'ideal-point' as const,
    position: Object.freeze({ x: position.x, y: position.y }),
    direction: Object.freeze({ x: entity.x / magnitude, y: entity.y / magnitude }),
    magnitude,
    accessibleName,
  })
}

const lineAtInfinity = (accessibleName: string): LineAtInfinityPrimitive =>
  Object.freeze({ kind: 'line-at-infinity' as const, accessibleName })

/** A position in PGA is a Euclidean point with an exact non-zero weight. */
function exactEuclideanPoint(value: OwnedMultivector): boolean {
  const c = value.coefficients
  return c[INDEX.e12] !== 0 &&
    c.every((coefficient, index) => GRADE[index] === 2 || coefficient === 0)
}

/**
 * The standard plane-based PGA(2) interpretation, `org.multivector.pga-2d`
 * version 1 (PGA-INT-001 through PGA-INT-008). Points and lines have
 * intrinsic locations, so they accept no position; dragging a point rewrites
 * its `point(x, y)` literal and moving a line its `line(a, b, c)` literal
 * (PGA-VIZ-003, PGA-VIZ-004). An ideal point has no
 * location and accepts a rendering position, a Euclidean point; its head is
 * `position + value`, the Euclidean point at the end of its arrow.
 */
export const PGA_2D_INTERPRETATION: Interpretation<Pga2Entity> = Object.freeze({
  interpretationId: 'org.multivector.pga-2d',
  interpretationVersion: 1,
  model: 'plane-based',
  interpret: (value) => interpretPga2(value),
  residue: (value) => pga2Residue(value),
  describe: describePga2Entity,
  detail: detailPga2Entity,
  supportsPosition: (entity) => entity.kind === 'ideal-point',
  supportsHead: (entity) => entity.kind === 'ideal-point',
  isPositionValue: exactEuclideanPoint,
  positionDescription: 'a Euclidean point',
  positionOf(value) {
    const c = value.coefficients
    return { x: -c[INDEX.e02] / c[INDEX.e12], y: c[INDEX.e01] / c[INDEX.e12] }
  },
  positionValue(point: Point2d, basis: AlgebraBasis) {
    const coefficients = new Array(basis.blades.length).fill(0)
    coefficients[INDEX.e12] = 1
    coefficients[INDEX.e02] = -point.x
    coefficients[INDEX.e01] = point.y
    return ownedMultivector(coefficients, basis)
  },
  visualization(entity) {
    switch (entity.kind) {
      case 'euclidean-point':
      case 'euclidean-line':
      case 'ideal-point':
      case 'line-at-infinity':
        return { status: 'available' }
      case 'scalar':
        return { status: 'non-spatial' }
      default:
        return { status: 'unsupported', message: 'This PGA 2D object has no supported visualization.' }
    }
  },
  defaultName(entity, index) {
    const family = entity.kind === 'euclidean-line' || entity.kind === 'line-at-infinity'
      ? 'Line'
      : entity.kind === 'ideal-point' ? 'Direction' : 'Point'
    return `${family} ${index + 1}`
  },
  creation: { constructor: 'point', objectName: 'Point' },
  literalEdit(entity) {
    // A weighted point(x, y, w) keeps its weight while dragged; written with
    // a zero weight it is an ideal point, dragged like ipoint(x, y) (#181).
    if (entity.kind === 'euclidean-point') return { constructor: 'point', arity: 2, weightedConstructor: 'point' }
    if (entity.kind === 'ideal-point') return { constructor: 'ipoint', arity: 2, weightedConstructor: 'point' }
    if (entity.kind === 'euclidean-line') return { constructor: 'line', arity: 3 }
    return null
  },
  formatPosition: (x, y) => `point(${x}, ${y})`,
  // Automatic normalization follows the classification (PGA-INT-006), so a
  // point whose weight is within tolerance of zero is ideal and uses inorm.
  naturalNorm(entity) {
    if (entity.kind === 'euclidean-point' || entity.kind === 'euclidean-line') return 'euclidean'
    if (entity.kind === 'ideal-point' || entity.kind === 'line-at-infinity') return 'ideal'
    return null
  },
  toPrimitive(entity, { accessibleName, position }) {
    switch (entity.kind) {
      case 'euclidean-point': return pointMarker(entity, accessibleName)
      case 'euclidean-line': return unboundedLine(entity, accessibleName)
      case 'ideal-point': return idealPoint(entity, accessibleName, position)
      case 'line-at-infinity': return lineAtInfinity(accessibleName)
      default: return null
    }
  },
})
