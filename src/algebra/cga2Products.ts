import Algebra from 'ganja.js'
import { createAlgebraBasis } from '../domain/algebraBasis'
import { unitCoefficients } from './engineSupport'
import { createProductTable, INNER, OUTER, tableProduct } from './productTable'

/*
 * The basis and products of CGA(2), `Cl(3, 1)`, on plain coefficient arrays,
 * shared by the engine and the classification of CGA convention section 10.
 */

/**
 * Canonical CGA(2) basis: `e, e1, e2, e3, e4, e12, e13, e14, e23, e24, e34,
 * e123, e124, e134, e234, e1234` (CGA convention section 2).
 */
export const CGA_2D_BASIS = createAlgebraBasis([1, 2, 3, 4])

const Cga2 = Algebra({ p: 3, q: 1, r: 0, baseType: Float64Array })
type Backend = InstanceType<typeof Cga2>
const toBackend = (value: readonly number[]): Backend => new Cga2(value)

/** The product table, from ganja.js's own product of basis blades (#384). */
export const CGA_2D_PRODUCTS = createProductTable(CGA_2D_BASIS, (left, right) =>
  Array.from(
    toBackend(unitCoefficients(CGA_2D_BASIS, left)).Mul(toBackend(unitCoefficients(CGA_2D_BASIS, right))) as Iterable<number>,
  ))

export const CGA_2D_SIZE = CGA_2D_BASIS.blades.length

/** Storage indices of the blades the conventions name. */
export const CGA = Object.freeze({
  e: 0, e1: 1, e2: 2, e3: 3, e4: 4, e12: 5, e13: 6, e14: 7, e23: 8, e24: 9, e34: 10,
  e123: 11, e124: 12, e134: 13, e234: 14, e1234: 15,
})

export type Coefficients = readonly number[]

export const geometricProduct = (left: Coefficients, right: Coefficients): number[] =>
  tableProduct(CGA_2D_PRODUCTS, left, right)
export const outerProduct = (left: Coefficients, right: Coefficients): number[] =>
  tableProduct(CGA_2D_PRODUCTS, left, right, OUTER)
export const innerProduct = (left: Coefficients, right: Coefficients): number[] =>
  tableProduct(CGA_2D_PRODUCTS, left, right, INNER)

const vector = (entries: Readonly<Record<number, number>>): number[] =>
  CGA_2D_BASIS.blades.map((_, index) => entries[index] ?? 0)

/** `n0 = 0.5 * (e4 - e3)` (CGA convention section 2.1). */
export const N0: Coefficients = Object.freeze(vector({ [CGA.e3]: -0.5, [CGA.e4]: 0.5 }))
/** `ninf = e3 + e4`. */
export const NINF: Coefficients = Object.freeze(vector({ [CGA.e3]: 1, [CGA.e4]: 1 }))
/** `ps = e1234`. */
export const PSEUDOSCALAR: Coefficients = Object.freeze(vector({ [CGA.e1234]: 1 }))

/** The grade-`k` part. */
export const gradePart = (value: Coefficients, k: number): number[] =>
  value.map((coefficient, index) => (CGA_2D_BASIS.blades[index].grade === k ? coefficient : 0))

/** The reverse `~A`. */
export const reversed = (value: Coefficients): number[] =>
  value.map((coefficient, index) => {
    const grade = CGA_2D_BASIS.blades[index].grade
    return (grade * (grade - 1) / 2) % 2 === 0 ? coefficient : -coefficient
  })

/** `!A = A * ps` (CGA convention section 5). */
export const dualOf = (value: Coefficients): number[] => geometricProduct(value, PSEUDOSCALAR)
