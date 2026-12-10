import { type AlgebraBasis } from './algebraBasis'
import { formatRoundTripNumber } from './numberFormat'

/**
 * A backend-independent multivector whose coefficients are owned by
 * GAMUT and stored in the canonical order of its basis.
 *
 * Backend element instances must never be stored in this representation.
 */
export type OwnedMultivector = Readonly<{
  kind: 'multivector'
  basis: AlgebraBasis
  coefficients: readonly number[]
}>

/**
 * Copies coefficients into an immutable value safe to return across the
 * algebra-engine boundary. The coefficient count must match the basis.
 */
export function ownedMultivector(
  coefficients: readonly number[],
  basis: AlgebraBasis,
): OwnedMultivector {
  if (coefficients.length !== basis.blades.length) {
    throw new RangeError(
      `Expected ${basis.blades.length} coefficients for this basis, received ${coefficients.length}.`,
    )
  }
  // One pass that checks and copies, -0 written as 0 (#384).
  const copy = new Array<number>(coefficients.length)
  for (let index = 0; index < coefficients.length; index += 1) {
    const coefficient = coefficients[index]
    if (!Number.isFinite(coefficient)) throw new RangeError('Multivector coefficients must be finite.')
    copy[index] = coefficient === 0 ? 0 : coefficient
  }
  return Object.freeze({
    kind: 'multivector' as const,
    basis,
    coefficients: Object.freeze(copy),
  })
}

/**
 * An owned value from an array the caller has just made and holds alone,
 * such as the result of a product: checked and frozen in place, -0 written
 * as 0, without the copy of `ownedMultivector` (#446). Never pass an array
 * that is shared or kept elsewhere.
 */
export function adoptedMultivector(fresh: number[], basis: AlgebraBasis): OwnedMultivector {
  if (fresh.length !== basis.blades.length) {
    throw new RangeError(`Expected ${basis.blades.length} coefficients for this basis, received ${fresh.length}.`)
  }
  for (let index = 0; index < fresh.length; index += 1) {
    const coefficient = fresh[index]
    if (!Number.isFinite(coefficient)) throw new RangeError('Multivector coefficients must be finite.')
    if (coefficient === 0) fresh[index] = 0
  }
  return Object.freeze({ kind: 'multivector' as const, basis, coefficients: Object.freeze(fresh) })
}

/**
 * Another value with the same coefficients: a distinct object, so that it
 * can take its own identity, sharing the frozen coefficients of `value`
 * instead of copying them (#446).
 */
export function sharedMultivector(value: OwnedMultivector): OwnedMultivector {
  return Object.isFrozen(value.coefficients)
    ? Object.freeze({ kind: 'multivector' as const, basis: value.basis, coefficients: value.coefficients })
    : ownedMultivector(value.coefficients, value.basis)
}

/**
 * Whether a value has a nonzero coefficient besides its scalar one: the test
 * of every scalar boundary, without the copy that `slice(1)` made (#446).
 */
export function hasNonScalarPart(value: OwnedMultivector): boolean {
  const coefficients = value.coefficients
  for (let index = 1; index < coefficients.length; index += 1) if (coefficients[index] !== 0) return true
  return false
}

/** Formats an owned value in the canonical blade order of its basis for inspection. */
export function inspectMultivector(value: OwnedMultivector): string {
  const terms: string[] = []

  value.coefficients.forEach((coefficient, index) => {
    if (coefficient === 0) return

    const magnitude = Math.abs(coefficient)
    const blade = value.basis.blades[index].name
    const body =
      index === 0
        ? formatRoundTripNumber(magnitude)
        : `${magnitude === 1 ? '' : formatRoundTripNumber(magnitude)}${blade}`

    if (terms.length === 0) {
      terms.push(coefficient < 0 ? `-${body}` : body)
    } else {
      terms.push(`${coefficient < 0 ? '-' : '+'} ${body}`)
    }
  })

  return terms.join(' ') || '0'
}
