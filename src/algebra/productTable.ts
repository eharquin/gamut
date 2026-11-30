import type { AlgebraBasis } from '../domain/algebraBasis'

/*
 * Products computed directly on owned coefficients (#384). The product of two
 * basis blades is another blade, up to a sign, or zero under a degenerate
 * metric; a table of those products, built once per algebra from the
 * backend's own multiplication, gives every product as one loop over the
 * nonzero coefficients, without backend objects or intermediate copies.
 * The backend stays the source of the table and the test oracle (TEST-003).
 */

export type ProductTable = Readonly<{
  size: number
  /** For blades `i` and `j`, the blade of `e_i e_j` at `i * size + j`. */
  index: Int8Array
  /** Its sign, or 0 when the product vanishes. */
  sign: Int8Array
  /** The grade of each blade. */
  grades: Int8Array
}>

/**
 * The table of an algebra from the product of two of its basis blades, as
 * coefficient arrays. Each product must be a single signed blade or zero.
 */
export function createProductTable(
  basis: AlgebraBasis,
  bladeProduct: (left: number, right: number) => readonly number[],
): ProductTable {
  const size = basis.blades.length
  const index = new Int8Array(size * size)
  const sign = new Int8Array(size * size)
  for (let left = 0; left < size; left += 1) {
    for (let right = 0; right < size; right += 1) {
      const product = bladeProduct(left, right)
      const nonzero = product.flatMap((coefficient, blade) => coefficient === 0 ? [] : [blade])
      if (nonzero.length > 1 || (nonzero.length === 1 && Math.abs(product[nonzero[0]]) !== 1)) {
        throw new Error(`The product of blades ${left} and ${right} is not a signed blade.`)
      }
      index[left * size + right] = nonzero[0] ?? 0
      sign[left * size + right] = nonzero.length === 1 ? Math.sign(product[nonzero[0]]) : 0
    }
  }
  const grades = Int8Array.from(basis.blades, (blade) => blade.grade)
  return { size, index, sign, grades }
}

/** Which blade products a product keeps, from the grades of its factors and result. */
export type GradeFilter = (left: number, right: number, result: number) => boolean

/**
 * The product of two coefficient arrays under the table, keeping the blade
 * products the filter accepts (all of them for the geometric product).
 */
export function tableProduct(
  table: ProductTable,
  left: readonly number[],
  right: readonly number[],
  filter: GradeFilter | null = null,
): number[] {
  const { size, index, sign, grades } = table
  const result = new Array<number>(size).fill(0)
  for (let i = 0; i < size; i += 1) {
    const a = left[i]
    if (a === 0) continue
    const row = i * size
    for (let j = 0; j < size; j += 1) {
      const b = right[j]
      if (b === 0) continue
      const s = sign[row + j]
      if (s === 0) continue
      const k = index[row + j]
      if (filter !== null && !filter(grades[i], grades[j], grades[k])) continue
      result[k] += s * a * b
    }
  }
  return result
}

/** `<A_r B_s>_(r+s)`: the outer product. */
export const OUTER: GradeFilter = (left, right, result) => result === left + right
/** `<A_r B_s>_|r-s|`: the symmetric grade-difference inner product. */
export const INNER: GradeFilter = (left, right, result) => result === Math.abs(left - right)

/** The coefficient-wise sum of two arrays. */
export function tableSum(left: readonly number[], right: readonly number[]): number[] {
  const result = new Array<number>(left.length)
  for (let index = 0; index < left.length; index += 1) result[index] = left[index] + right[index]
  return result
}
