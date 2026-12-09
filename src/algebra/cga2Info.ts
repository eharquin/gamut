import { type AlgebraInfo, type DisplayFrame, type DisplayFrames } from './algebraDefinition'
import { CGA_2D_BASIS, N0, NINF, outerProduct } from './cga2Products'
import { createCga2Engine } from './cgaEngine'

const DISPLAY_NAMES = CGA_2D_BASIS.blades.map((blade) => (blade.name === 'e' ? '1' : blade.name))

function term(coefficients: readonly number[]): string {
  const index = coefficients.findIndex((coefficient) => coefficient !== 0)
  if (index < 0) return '0'
  return `${coefficients[index] < 0 ? '−' : ''}${DISPLAY_NAMES[index]}`
}

/** Blade squares and the Cayley table come from the engine, so they cannot drift from it. */
function tables(): Readonly<{ bladeSquares: string[]; cayley: string[][] }> {
  const engine = createCga2Engine()
  const blades = CGA_2D_BASIS.blades.map((blade) => engine.basisBlade(blade.name))
  return {
    bladeSquares: blades.map((blade) => {
      const square = engine.multiply(blade, blade).coefficients[0]
      return square === 0 ? '0' : square > 0 ? '+1' : '−1'
    }),
    cayley: blades.map((left) => blades.map((right) => term(engine.multiply(left, right).coefficients))),
  }
}

const { bladeSquares, cayley } = tables()

export const CGA_2_INFO: AlgebraInfo = Object.freeze<AlgebraInfo>({
  name: 'Conformal Geometric Algebra',
  signature: 'ℝ(3,1,0)',
  description:
    'Conformal 2D geometry: points, point pairs, circles and lines are outer products of points, and rotations, translations, dilations and inversions act on them as versors.',
  blades: DISPLAY_NAMES,
  bladeSquares,
  cayley,
  objects: [
    ['Point', 'n0 + x·e1 + y·e2 + ½(x² + y²)·ninf — the point (x, y), a null vector'],
    ['Point pair', 'P ∧ Q — two points, or an imaginary pair'],
    ['Circle', 'P ∧ Q ∧ R — the circle through three points; a vector c − ½r²·ninf is its dual'],
    ['Line', 'P ∧ Q ∧ ninf — the line through two points, a circle through infinity'],
    ['Flat point', 'P ∧ ninf — a point paired with infinity, where two lines meet'],
    ['Versor', 'exp of a bivector, or a product of vectors: rotations, translations, dilations, inversions'],
    ['Mixed multivector', 'multiple grades without one standard geometric reading'],
  ],
  subalgebras: [
    ['Scalars', '1'],
    ['Complex numbers', '1, e12 (also 1, ps)'],
    ['Even sub-algebra ℝ(3,1,0)⁺', 'the conformal transformations of the plane that keep orientation'],
  ],
  notes: [
    'The basis e1, e2, e3, e4 is orthogonal, with e3² = 1 and e4² = −1; n0 = ½(e4 − e3) and ninf = e3 + e4 are null, with n0 · ninf = −1.',
    'A point is of grade 1: the outer product ∧ joins points, and the regressive product A ∨ B = !(!A ∧ !B) intersects objects, the reverse of PGA.',
    'The pseudoscalar e1234 squares to −1, and duality is the product !A = A · e1234.',
  ],
})

const canonical = (index: number): number[] => CGA_2D_BASIS.blades.map((_, position) => (position === index ? 1 : 0))

/** The diagonal frame: the canonical basis (CGA convention section 11). */
const DIAGONAL_FRAME: DisplayFrame = Object.freeze({
  id: 'diagonal',
  label: 'Diagonal basis',
  vectors: [1, 2, 3, 4].map((index) => ({ symbol: CGA_2D_BASIS.blades[index].name, value: canonical(index) })),
  blades: CGA_2D_BASIS.blades.map((blade, index) => ({ text: blade.name, value: canonical(index) })),
})

/**
 * The null frame `n0, e1, e2, ninf`: its blades are their outer products,
 * ordered by grade then in that order, each written as the outer product of
 * its symbols with the Euclidean part as one blade name (section 11).
 */
function nullFrame(): DisplayFrame {
  const vectors = [
    { symbol: 'n0', value: N0 },
    { symbol: 'e1', value: canonical(1) },
    { symbol: 'e2', value: canonical(2) },
    { symbol: 'ninf', value: NINF },
  ]
  const subsets = [...Array(16).keys()]
    .map((mask) => [0, 1, 2, 3].filter((index) => (mask >> index) & 1))
    .sort((left, right) => left.length - right.length || left.join().localeCompare(right.join()))
  const blades = subsets.map((members) => {
    const symbols = members.map((index) => vectors[index].symbol)
    const euclidean = symbols.filter((symbol) => symbol === 'e1' || symbol === 'e2')
    const parts = [
      ...(symbols.includes('n0') ? ['n0'] : []),
      ...(euclidean.length > 0 ? [`e${euclidean.map((symbol) => symbol.slice(1)).join('')}`] : []),
      ...(symbols.includes('ninf') ? ['ninf'] : []),
    ]
    const value = members.reduce<readonly number[]>((product, index) => outerProduct(product, vectors[index].value), canonical(0))
    return { text: parts.length === 0 ? 'e' : parts.join('^'), value }
  })
  return Object.freeze({ id: 'null', label: 'Null basis', vectors, blades })
}

export const CGA_2_DISPLAY_FRAMES: DisplayFrames = Object.freeze({
  frames: [nullFrame(), DIAGONAL_FRAME],
  defaultId: 'null',
})
