import type { AlgebraEngine, NormalizationResult, NormKind } from '../algebra/algebraEngine'
import type { ItemNormalization } from '../document/expressionDocument'
import type { OwnedMultivector } from '../domain/multivector'
import type { AnyInterpretation } from '../geometry/interpretation'

/** Values within this distance of 1 count as unit norm. */
export const UNIT_NORM_TOLERANCE = 1e-10

/** Whether the algebra offers a choice of norm: `inorm` besides `norm`. */
export function hasIdealNorm(engine: AlgebraEngine): boolean {
  return engine.idealNorm !== undefined
}

/** Whether natural normalization is its own scale, not a norm: the weight in CGA. */
export function hasNaturalScale(engine: AlgebraEngine): boolean {
  return engine.naturalScale !== undefined
}

/**
 * The normalization modes a row offers: off and auto, with `norm` when auto
 * is not the norm itself, and `inorm` in an algebra that has it.
 */
export function normalizationModes(engine: AlgebraEngine): readonly ('off' | ItemNormalization)[] {
  if (hasIdealNorm(engine)) return ['off', 'natural', 'euclidean', 'ideal']
  if (hasNaturalScale(engine)) return ['off', 'natural', 'euclidean']
  return ['off', 'natural']
}

/** A stored mode the algebra does not offer reads as auto, as from an imported document. */
export function effectiveNormalization(
  mode: ItemNormalization | undefined,
  engine: AlgebraEngine,
): ItemNormalization | undefined {
  return mode === undefined || normalizationModes(engine).includes(mode) ? mode : 'natural'
}

/** What a value is measured by: a norm, or the weight of natural normalization in CGA. */
export type MeasuredNorm = NormKind | 'weight'

/**
 * The norm a normalization mode applies to a value. `euclidean` and `ideal`
 * force `norm` and `inorm`. `natural` (shown as auto), like no mode, follows
 * the interpretation's classification; `null` when it does not decide, and
 * the engine then keeps its own choice.
 */
export function appliedNorm(
  mode: ItemNormalization | undefined,
  value: OwnedMultivector,
  engine: AlgebraEngine,
  interpretation: AnyInterpretation,
): NormKind | null {
  // An algebra whose natural normalization is not a norm (CGA) applies `norm`
  // only when asked, and its own scale otherwise.
  if (hasNaturalScale(engine) && !hasIdealNorm(engine)) return mode === 'euclidean' ? 'euclidean' : null
  // An algebra with one norm (VGA) applies it whatever the stored mode, so a
  // forced mode read from an imported document behaves as auto.
  if (!hasIdealNorm(engine)) return 'euclidean'
  if (mode === 'euclidean') return 'euclidean'
  if (mode === 'ideal') return 'ideal'
  return interpretation.naturalNorm?.(interpretation.interpret(value)) ?? null
}

/** Normalizes an item's value under its mode (document format §2.2). */
export function normalizeItemValue(
  mode: ItemNormalization,
  value: OwnedMultivector,
  engine: AlgebraEngine,
  interpretation: AnyInterpretation,
): NormalizationResult {
  return engine.normalize(value, appliedNorm(mode, value, engine, interpretation) ?? undefined)
}

function normValue(engine: AlgebraEngine, value: OwnedMultivector, norm: MeasuredNorm): number {
  if (norm === 'weight') return engine.naturalScale?.(value) ?? Number.NaN
  return (norm === 'ideal' ? engine.idealNorm?.(value) : engine.norm(value))?.coefficients[0] ?? Number.NaN
}

/**
 * The norm a value is measured by for the unit badge: the one the mode
 * applies, the weight for the natural normalization of CGA, and for an
 * undecided classification the engine's own choice, `norm` unless it is zero.
 */
export function measuredNorm(
  mode: ItemNormalization | undefined,
  value: OwnedMultivector,
  engine: AlgebraEngine,
  interpretation: AnyInterpretation,
): MeasuredNorm {
  const applied = appliedNorm(mode, value, engine, interpretation)
  if (applied) return applied
  if (hasNaturalScale(engine)) return 'weight'
  return normValue(engine, value, 'euclidean') > 0 ? 'euclidean' : 'ideal'
}

/** Whether the norm the mode applies equals 1. */
export function isUnitNorm(
  mode: ItemNormalization | undefined,
  value: OwnedMultivector,
  engine: AlgebraEngine,
  interpretation: AnyInterpretation,
): boolean {
  try {
    const norm = normValue(engine, value, measuredNorm(mode, value, engine, interpretation))
    return Math.abs(norm - 1) <= UNIT_NORM_TOLERANCE
  } catch {
    return false
  }
}
