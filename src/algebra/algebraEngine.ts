import { type AlgebraBasis } from '../domain/algebraBasis'
import { type OwnedMultivector } from '../domain/multivector'
import { type ScalarFunctionName } from '../domain/scalarFunctions'
import { type TupleConstructor } from '../language/ast'

/**
 * The operation contract every registered algebra definition provides.
 *
 * Blade names, grades, and coefficient access are resolved against the
 * engine's basis; an unknown blade or an out-of-range grade is an
 * `AlgebraOperationError`, never a silent zero. Every value that crosses this
 * boundary is owned (ALG-010).
 */
export type AlgebraEngine = Readonly<{
  basis: AlgebraBasis
  /** Registered function and constructor names with their accepted arities (ALG-028). */
  functions: ReadonlyMap<string, readonly number[]>
  /**
   * The registered constructor a coordinate tuple denotes and the tuple
   * arities it accepts (language section 7); an algebra without one rejects
   * every tuple. Each accepted arity is an arity of that constructor.
   */
  tuple?: TupleConstructor
  /**
   * Named constants the definition registers besides blades and `ps`, such
   * as `n0` and `ninf` in CGA, as canonical owned values (ALG-032, ALG-036).
   */
  constants?: ReadonlyMap<string, OwnedMultivector>
  /** Applies a registered function; the caller has checked name and arity. */
  call(name: string, args: readonly OwnedMultivector[]): OwnedMultivector
  scalar(value: number): OwnedMultivector
  basisBlade(name: string): OwnedMultivector
  pseudoscalar(): OwnedMultivector
  add(left: OwnedMultivector, right: OwnedMultivector): OwnedMultivector
  multiply(left: OwnedMultivector, right: OwnedMultivector): OwnedMultivector
  outer(left: OwnedMultivector, right: OwnedMultivector): OwnedMultivector
  inner(left: OwnedMultivector, right: OwnedMultivector): OwnedMultivector
  regressive(left: OwnedMultivector, right: OwnedMultivector): OwnedMultivector
  negate(value: OwnedMultivector): OwnedMultivector
  reverse(value: OwnedMultivector): OwnedMultivector
  dual(value: OwnedMultivector): OwnedMultivector
  gradeInvolution(value: OwnedMultivector): OwnedMultivector
  grade(value: OwnedMultivector, grade: number): OwnedMultivector
  coefficient(value: OwnedMultivector, blade: string): OwnedMultivector
  divide(left: OwnedMultivector, right: OwnedMultivector): OwnedMultivector
  /**
   * The factor that `divide` scales by when the divisor is the scalar
   * `divisor`, with its diagnostics. `divide` uses it, so that a caller that
   * divides plain numbers, such as `map` on columns (#393), divides as it does.
   */
  scalarDivisor(divisor: number): number
  power(value: OwnedMultivector, exponent: number): OwnedMultivector
  inverse(value: OwnedMultivector): OwnedMultivector
  sandwich(rotor: OwnedMultivector, value: OwnedMultivector): OwnedMultivector
  norm(value: OwnedMultivector): OwnedMultivector
  /** The ideal norm `inorm`, for an algebra that has one (PGA convention §7). */
  idealNorm?(value: OwnedMultivector): OwnedMultivector
  /**
   * Divides by the requested norm, or, without one, by the engine's own
   * choice. A zero or non-finite norm leaves the value unchanged and
   * unavailable.
   */
  normalize(value: OwnedMultivector, norm?: NormKind): NormalizationResult
  /**
   * The positive number natural normalization divides by, when the algebra's
   * natural normalization is not one of its norms (CGA: the absolute weight
   * of the classified kind, convention §7); null when the value has none.
   */
  naturalScale?(value: OwnedMultivector): number | null
  exp(value: OwnedMultivector): OwnedMultivector
  /** A built-in scalar function of language section 10 on scalar arguments. */
  scalarFunction(name: ScalarFunctionName, args: readonly OwnedMultivector[]): OwnedMultivector
}>

/** The Euclidean norm `norm` or the ideal norm `inorm`. */
export type NormKind = 'euclidean' | 'ideal'

export type NormalizationResult =
  | Readonly<{ status: 'normalized'; value: OwnedMultivector }>
  | Readonly<{ status: 'unavailable'; value: OwnedMultivector }>

export class AlgebraOperationError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

const SYMBOLS = new WeakMap<AlgebraEngine, ReadonlySet<string>>()
const NO_SYMBOLS: ReadonlySet<string> = new Set()

/**
 * The names an engine registers as constants, which the language reads as
 * symbols of the active algebra (language §5, §6). The same set for the same
 * engine, so that what is parsed with it can be kept.
 */
export function registeredSymbols(engine: AlgebraEngine): ReadonlySet<string> {
  if (!engine.constants || engine.constants.size === 0) return NO_SYMBOLS
  let symbols = SYMBOLS.get(engine)
  if (!symbols) {
    symbols = new Set(engine.constants.keys())
    SYMBOLS.set(engine, symbols)
  }
  return symbols
}
