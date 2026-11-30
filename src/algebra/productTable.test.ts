import Algebra from 'ganja.js'
import { describe, expect, it } from 'vitest'
import { ownedMultivector } from '../domain/multivector'
import { createPga2Engine, PGA_2D_BASIS, PGA_2D_PRODUCTS } from './pgaEngine'
import { createVga2Engine, VGA_2D_BASIS } from './vgaEngine'

// ganja.js is the oracle of the direct products (#384, TEST-003): every
// product the engines compute on owned coefficients agrees with it.
const Pga2 = Algebra({ p: 2, q: 0, r: 1, baseType: Float64Array })
const Vga2 = Algebra({ p: 2, q: 0, r: 0, baseType: Float64Array })
type Backend = { Mul(other: Backend): Backend; Add(other: Backend): Backend } & ArrayLike<number>

const random = (() => {
  let state = 384
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648
    // A quarter of the coefficients are zero, as in the values of documents.
    return state % 4 === 0 ? 0 : (state / 2147483648) * 20 - 10
  }
})()
const values = (size: number) => Array.from({ length: size }, random)
const close = (actual: readonly number[], expected: ArrayLike<number>) => {
  expect(actual.length).toBe(expected.length)
  actual.forEach((coefficient, index) => expect(coefficient).toBeCloseTo(expected[index], 9))
}
/** Grade `k` of a ganja.js value, as the engines' convention defines the outer and inner products. */
const gradePart = (value: ArrayLike<number>, grades: readonly number[], k: number) =>
  Array.from(value, (coefficient, index) => grades[index] === k ? coefficient : 0)

describe('direct products against ganja.js (#384)', () => {
  it('builds the PGA(2) table of signed blades, with e0 squaring to zero', () => {
    const e0 = PGA_2D_BASIS.blades.findIndex((blade) => blade.grade === 1)
    expect(PGA_2D_PRODUCTS.sign[e0 * 8 + e0]).toBe(0)
    expect(PGA_2D_PRODUCTS.sign[0]).toBe(1)
    expect([...PGA_2D_PRODUCTS.grades]).toEqual(PGA_2D_BASIS.blades.map((blade) => blade.grade))
  })

  it('agrees with ganja.js on PGA(2) products, sums and graded products', () => {
    const engine = createPga2Engine()
    const grades = PGA_2D_BASIS.blades.map((blade) => blade.grade)
    for (let trial = 0; trial < 300; trial += 1) {
      const a = values(8)
      const b = values(8)
      const left = ownedMultivector(a, PGA_2D_BASIS)
      const right = ownedMultivector(b, PGA_2D_BASIS)
      const A = new Pga2(a) as unknown as Backend
      const B = new Pga2(b) as unknown as Backend
      close(engine.multiply(left, right).coefficients, A.Mul(B))
      close(engine.add(left, right).coefficients, A.Add(B))
      // Outer and inner products as sums of graded geometric products.
      const outer = new Array(8).fill(0)
      const inner = new Array(8).fill(0)
      for (let r = 0; r <= 3; r += 1) for (let s = 0; s <= 3; s += 1) {
        const product = (new Pga2(gradePart(A, grades, r)) as unknown as Backend).Mul(new Pga2(gradePart(B, grades, s)) as unknown as Backend)
        if (r + s <= 3) gradePart(product, grades, r + s).forEach((value, index) => { outer[index] += value })
        gradePart(product, grades, Math.abs(r - s)).forEach((value, index) => { inner[index] += value })
      }
      close(engine.outer(left, right).coefficients, outer)
      close(engine.inner(left, right).coefficients, inner)
    }
  })

  it('agrees with ganja.js on VGA(2) products and sums', () => {
    const engine = createVga2Engine()
    for (let trial = 0; trial < 300; trial += 1) {
      const a = values(4)
      const b = values(4)
      const A = new Vga2(a) as unknown as Backend
      const B = new Vga2(b) as unknown as Backend
      close(engine.multiply(ownedMultivector(a, VGA_2D_BASIS), ownedMultivector(b, VGA_2D_BASIS)).coefficients, A.Mul(B))
      close(engine.add(ownedMultivector(a, VGA_2D_BASIS), ownedMultivector(b, VGA_2D_BASIS)).coefficients, A.Add(B))
    }
  })
})
