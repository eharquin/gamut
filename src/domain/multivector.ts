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
