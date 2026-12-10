import { type AlgebraBasis } from '../domain/algebraBasis'
import { type OwnedMultivector } from '../domain/multivector'
import { type VisualizationPrimitive } from '../visualization/primitives'

export type Point2d = Readonly<{ x: number; y: number }>

/**
 * The minimum every interpreted entity carries: a stable semantic kind (INT)
 * and whether classification ignored a coefficient within tolerance.
 */
export type InterpretedEntity = Readonly<{ kind: string; approximated?: boolean }>

/** How a value was built, when the interpretation may draw it construction-aware. */
export type PrimitiveConstruction<E extends InterpretedEntity> = Readonly<{
  operator: '^'
  operands: readonly E[]
}>

export type PrimitiveOptions<E extends InterpretedEntity> = Readonly<{
  accessibleName: string
  position: Point2d
  construction?: PrimitiveConstruction<E>
}>

export type VisualizationSupport =
  | Readonly<{ status: 'available' }>
  | Readonly<{ status: 'non-spatial' }>
  | Readonly<{ status: 'unsupported'; message: string }>

/**
 * A versioned geometric reading of owned values, resolved by identifier from
 * `document.interpretation` (ALG-004). It owns entity classification,
 * descriptions, position semantics, and the mapping from entities to
 * renderer-independent primitives; it never sees backend values and never
 * decides how primitives are drawn.
 */
/** How the viewport creates a new located object by double-click (INTERACT2D-001). */
export type ViewportCreation = Readonly<{
  constructor: string
  objectName: string
}>

/**
 * Which declared constructor literal a drag rewrites for an entity, when its
 * source is that literal. With `weightedConstructor`, the entity may also be
 * written with one more trailing weight argument, such as `point(x, y, w)`:
 * the drag rewrites the leading `arity` arguments and keeps the weight.
 */
export type LiteralEdit = Readonly<{
  constructor: string
  arity: number
  weightedConstructor?: string
  /**
   * Trailing arguments the drag keeps as written, whatever they are, such as
   * the radius of `circle(x, y, r)` when its centre is dragged.
   */
  kept?: number
  /**
   * The argument a radius handle rewrites with its distance from the base,
   * as a non-negative number, such as the `r` of `circle(x, y, r)`.
   */
  radiusArgument?: number
}>

export type Interpretation<E extends InterpretedEntity = InterpretedEntity> = Readonly<{
  interpretationId: string
  interpretationVersion: number
  /** Geometric model, when the algebra admits several readings (for example plane-based PGA). */
  model?: string
  interpret(value: OwnedMultivector): E
  /**
   * Which coefficients the classification treats as numerical residue:
   * nonzero, but within the interpretation's tolerance (#68). The display
   * omits them when asked to, so it shows what the kind was read from.
   */
  residue(value: OwnedMultivector): readonly boolean[]
  describe(entity: E): string
  /** A short projective or numeric reading shown next to the kind, or `null`. */
  detail(entity: E): string | null
  /** Entities with a primitive but no intrinsic location accept a position (VGA-POS-007). */
  supportsPosition(entity: E): boolean
  /** Entities whose `head` is position plus value (VGA-POS-003). */
  supportsHead(entity: E): boolean
  /** Whether an owned value may serve as a position. */
  isPositionValue(value: OwnedMultivector): boolean
  /**
   * What a position must evaluate to, as a noun phrase completing
   * “A position must evaluate to …”, for diagnostics.
   */
  positionDescription: string
  positionOf(value: OwnedMultivector): Point2d
  positionValue(point: Point2d, basis: AlgebraBasis): OwnedMultivector
  visualization(entity: E): VisualizationSupport
  defaultName(entity: E, index: number): string
  creation: ViewportCreation
  /** The literal a head drag (entities with a position) or a base drag (located entities) rewrites. */
  literalEdit(entity: E): LiteralEdit | null
  /** Writes a position source for a point, in this interpretation's syntax. */
  formatPosition(x: string, y: string): string
  toPrimitive(entity: E, options: PrimitiveOptions<E>): VisualizationPrimitive | null
  /**
   * The norm that automatic normalization divides by: `euclidean` for an
   * entity classified Euclidean, `ideal` for one classified ideal, `null`
   * when the classification does not decide (PGA convention §7).
   */
  naturalNorm?(entity: E): 'euclidean' | 'ideal' | null
  /**
   * The kind whose appearance settings, default style and folder section
   * apply to an entity, when it is not its description: CGA draws a circle
   * with the settings of a line, and a point pair with those of a point.
   */
  appearanceKind?(entity: E): string
}>

export type AnyInterpretation = Interpretation<InterpretedEntity>

/** The kind an entity is styled as: its appearance kind, or else its description. */
export function appearanceKind<E extends InterpretedEntity>(interpretation: Interpretation<E>, entity: E): string {
  return interpretation.appearanceKind?.(entity) ?? interpretation.describe(entity)
}

/** Used when a document names an interpretation this runtime does not provide. */
export const OPAQUE_INTERPRETATION: AnyInterpretation = Object.freeze<AnyInterpretation>({
  interpretationId: 'org.multivector.opaque',
  interpretationVersion: 1,
  interpret: () => Object.freeze({ kind: 'uninterpreted' }),
  residue: (value) => value.coefficients.map(() => false),
  describe: () => 'Uninterpreted value',
  detail: () => null,
  supportsPosition: () => false,
  supportsHead: () => false,
  isPositionValue: () => false,
  positionDescription: 'a value the document’s interpretation accepts',
  positionOf: () => ({ x: 0, y: 0 }),
  positionValue(_point, basis) {
    throw new RangeError(`No position values under the opaque interpretation (${basis.blades.length} blades).`)
  },
  visualization: () => ({
    status: 'unsupported',
    message: 'The document’s interpretation is not available in this runtime.',
  }),
  defaultName: (_entity, index) => `Value ${index + 1}`,
  creation: { constructor: 'vector', objectName: 'Object' },
  literalEdit: () => null,
  formatPosition: (x, y) => `(${x}, ${y})`,
  toPrimitive: () => null,
})
