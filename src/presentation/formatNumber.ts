import { inspectColor, inspectColorList, type OwnedColor, type OwnedColorList } from '../domain/color'
import { innerLists, isListOfLists, type LanguageValue } from '../domain/languageValue'
import { type OwnedMultivector } from '../domain/multivector'

/**
 * Which coefficients of a value are numerical residue, as the active
 * interpretation classifies it (#68), or `null` to show every coefficient.
 */
export type ResidueTest = ((value: OwnedMultivector) => readonly boolean[]) | null

export const MIN_DECIMAL_PLACES = 0
export const MAX_DECIMAL_PLACES = 15

function normalizedExponent(value: string): string {
  return value.replace('e', 'E').replace(/E\+/, 'E')
}

/** Formats a finite number for compact, presentation-only inspection. */
export function formatDisplayNumber(value: number, decimalPlaces: number): string {
  if (!Number.isFinite(value)) throw new RangeError('Display values must be finite.')
  const places = Math.max(
    MIN_DECIMAL_PLACES,
    Math.min(MAX_DECIMAL_PLACES, Math.trunc(decimalPlaces)),
  )
  if (value === 0 || Object.is(value, -0)) return '0'

  const magnitude = Math.abs(value)
  const rounded = Number(value.toFixed(places))
  if (rounded === 0 || magnitude >= 1e9) {
    return normalizedExponent(value.toExponential(places))
  }
  return rounded.toString()
}

/**
 * Formats a multivector without changing its coefficients or semantic kind.
 *
 * With a `residue` test, a coefficient the active interpretation treats as
 * numerical residue is omitted from the printed terms, exactly mirroring
 * which coefficients made that value's classification `approximated`. This
 * only changes which terms are printed: the returned string is never used as
 * a computational value.
 */
export function formatDisplayMultivector(
  value: OwnedMultivector,
  decimalPlaces: number,
  residue: ResidueTest = null,
): string {
  const omitted = residue ? residue(value) : null
  const terms: string[] = []
  value.coefficients.forEach((coefficient, index) => {
    if (coefficient === 0 || omitted?.[index]) return
    const magnitude = Math.abs(coefficient)
    const formatted = formatDisplayNumber(magnitude, decimalPlaces)
    const blade = value.basis.blades[index].name
    const body = index === 0
      ? formatted
      : `${formatted === '1' ? '' : formatted}${blade}`
    terms.push(terms.length === 0
      ? `${coefficient < 0 ? '-' : ''}${body}`
      : `${coefficient < 0 ? '-' : '+'} ${body}`)
  })
  return terms.join(' ') || '0'
}

/** Formats a scalar, multivector, list or color for the expression panel and labels. */
export function formatDisplayValue(
  value: LanguageValue | OwnedColor | OwnedColorList,
  decimalPlaces: number,
  residue: ResidueTest = null,
): string {
  // A color is written `rgb(r, g, b)` on the 0–1 scale of the language (#381).
  if (value.kind === 'color') return inspectColor(value, (component) => formatDisplayNumber(component, decimalPlaces))
  if (value.kind === 'colors') return inspectColorList(value, (component) => formatDisplayNumber(component, decimalPlaces))
  if (value.kind === 'multivector') {
    return formatDisplayMultivector(value, decimalPlaces, residue)
  }
  const format = (elements: readonly Readonly<{ value: OwnedMultivector }>[]) =>
    `[${elements.map(({ value: element }) => formatDisplayMultivector(element, decimalPlaces, residue)).join(', ')}]`
  // A list of lists shows its inner lists (#360).
  if (isListOfLists(value)) return `[${innerLists(value).map(format).join(', ')}]`
  return format(value.elements)
}
