import { adoptedMultivector, ownedMultivector, type OwnedMultivector } from '../domain/multivector'
import { AlgebraOperationError, type AlgebraEngine } from './algebraEngine'
import { classifyCga2, naturalDivisor } from './cga2Classification'
import {
  CGA,
  CGA_2D_BASIS,
  CGA_2D_SIZE,
  dualOf,
  geometricProduct,
  innerProduct,
  N0,
  NINF,
  outerProduct,
  PSEUDOSCALAR,
} from './cga2Products'
import {
  conjugateSign,
  exponentialFromScalarSquare,
  gradeProjection,
  gradeSigned,
  integerPower,
  inverseBySolve,
  involutionSign,
  pureScalar,
  requireBladeIndex,
  reverseSign,
  scalarFunctionValue,
  scalarOf,
  scalarReciprocal,
  unitCoefficients,
} from './engineSupport'
import { tableSum } from './productTable'

export { CGA_2D_BASIS } from './cga2Products'

function finiteOwned(coefficients: readonly number[]): OwnedMultivector {
  try {
    // The engine's operations pass arrays they have just made: those are
    // adopted without a copy, and a frozen one, held by a value, is copied (#446).
    return Array.isArray(coefficients) && !Object.isFrozen(coefficients)
      ? adoptedMultivector(coefficients as number[], CGA_2D_BASIS)
      : ownedMultivector(coefficients, CGA_2D_BASIS)
  } catch (error) {
    if (error instanceof RangeError) {
      throw new AlgebraOperationError('ALG_NON_FINITE', 'The operation produced a non-finite coefficient.')
    }
    throw error
  }
}

const multiplyOwned = (left: OwnedMultivector, right: OwnedMultivector): OwnedMultivector =>
  finiteOwned(geometricProduct(left.coefficients, right.coefficients))
const outerOwned = (left: OwnedMultivector, right: OwnedMultivector): OwnedMultivector =>
  finiteOwned(outerProduct(left.coefficients, right.coefficients))
const scaleOwned = (value: OwnedMultivector, factor: number): OwnedMultivector =>
  finiteOwned(value.coefficients.map((coefficient) => coefficient * factor))
/** `!A = A * ps` (CGA convention section 5). */
const dualOwned = (value: OwnedMultivector): OwnedMultivector => finiteOwned(dualOf(value.coefficients))
const reverseOwned = (value: OwnedMultivector): OwnedMultivector =>
  gradeSigned(CGA_2D_BASIS, value, reverseSign, finiteOwned)
const inverseOwned = (value: OwnedMultivector): OwnedMultivector =>
  inverseBySolve(CGA_2D_BASIS, value, multiplyOwned, finiteOwned)

/** The VGA Clifford norm `sqrt(abs(<A * cliffordConjugate(A)>0))` (section 7). */
function normScalar(value: OwnedMultivector): number {
  const conjugate = gradeSigned(CGA_2D_BASIS, value, conjugateSign, finiteOwned)
  const squared = multiplyOwned(value, conjugate).coefficients[0]
  if (!Number.isFinite(squared)) {
    throw new AlgebraOperationError('ALG_NON_FINITE', 'The norm calculation produced a non-finite intermediate value.')
  }
  return Math.sqrt(Math.abs(squared))
}

type Complex = readonly [number, number]

/** The principal square root of `a + b i`, `b != 0`, without cancellation. */
function complexSqrt([a, b]: Complex): Complex {
  const r = Math.hypot(a, b)
  if (a >= 0) {
    const re = Math.sqrt((r + a) / 2)
    return [re, b / (2 * re)]
  }
  const im = Math.sign(b) * Math.sqrt((r - a) / 2)
  return [b / (2 * im), im]
}

/**
 * Section 8: the exponential of a bivector `B`. Its square is `a + b * ps`,
 * with no grade-2 part, which the products compute only up to rounding, so
 * `a` and `b` are read from grades 0 and 4. With `b = 0` the VGA closed
 * forms apply; otherwise `cosh(q) + (sinh(q) / q) * B`, `q = sqrt(a + b * ps)`,
 * with `ps` as the imaginary unit. Null when the value is not a bivector.
 */
function bivectorExponential(value: OwnedMultivector): OwnedMultivector | null {
  const isBivector = value.coefficients.every((coefficient, index) =>
    coefficient === 0 || CGA_2D_BASIS.blades[index].grade === 2)
  if (!isBivector) return null
  const square = geometricProduct(value.coefficients, value.coefficients)
  const [a, b] = [square[CGA.e], square[CGA.e1234]]
  if (b === 0) {
    return exponentialFromScalarSquare(value, finiteOwned(unitCoefficients(CGA_2D_BASIS, 0).map((one) => one * a)), finiteOwned)
  }
  const [x, y] = complexSqrt([a, b])
  const cosh: Complex = [Math.cosh(x) * Math.cos(y), Math.sinh(x) * Math.sin(y)]
  const sinh: Complex = [Math.sinh(x) * Math.cos(y), Math.cosh(x) * Math.sin(y)]
  const denominator = x * x + y * y
  const ratio: Complex = [(sinh[0] * x + sinh[1] * y) / denominator, (sinh[1] * x - sinh[0] * y) / denominator]
  // `(r + i ps) * B = r B + i (B * ps)`: ps commutes with every bivector.
  const dual = dualOf(value.coefficients)
  return finiteOwned(value.coefficients.map((coefficient, index) => {
    const constant = index === CGA.e ? cosh[0] : index === CGA.e1234 ? cosh[1] : 0
    return constant + ratio[0] * coefficient + ratio[1] * dual[index]
  }))
}

const isScalarValue = (value: OwnedMultivector): boolean =>
  value.coefficients.slice(1).every((coefficient) => coefficient === 0)

/**
 * Creates the CGA(2) engine for `Cl(3, 1)` under CGA convention version 1.
 * Products are computed directly on owned coefficients through the product
 * table that ganja.js gives (#384), and ganja.js is the oracle the tests
 * compare them with; duality, the regressive product, the norm, the
 * exponential, the constructors, and natural normalization follow the
 * specification.
 */
export function createCga2Engine(): AlgebraEngine {
  const basis = CGA_2D_BASIS
  const one = finiteOwned(unitCoefficients(basis, 0))
  const scalar = (value: number) => finiteOwned(unitCoefficients(basis, 0).map((unit) => unit * value))
  // Section 9: `point(x, y) = n0 + x * e1 + y * e2 + 0.5 * (x**2 + y**2) * ninf`.
  const embed = (x: number, y: number, lift: number): number[] => {
    const result = new Array<number>(CGA_2D_SIZE).fill(0)
    result[CGA.e1] = x
    result[CGA.e2] = y
    for (const index of [CGA.e3, CGA.e4]) result[index] = N0[index] + lift * NINF[index]
    return result
  }
  const point = (x: number, y: number) => finiteOwned(embed(x, y, 0.5 * (x * x + y * y)))
  // `circle(x, y, r) = -((point(x, y) - 0.5 * r**2 * ninf) * ps)`.
  const circle = (x: number, y: number, r: number) =>
    finiteOwned(dualOf(embed(x, y, 0.5 * (x * x + y * y - r * r))).map((coefficient) => -coefficient))
  // `line(a, b, c) = -((a * e1 + b * e2 - c * ninf) * ps)`.
  const line = (a: number, b: number, c: number) => {
    if (a === 0 && b === 0) {
      throw new AlgebraOperationError('ALG_DOMAIN', 'A line needs a or b non-zero: line(0, 0, c) is not a line.')
    }
    const dual = new Array<number>(CGA_2D_SIZE).fill(0)
    dual[CGA.e1] = a
    dual[CGA.e2] = b
    for (const index of [CGA.e3, CGA.e4]) dual[index] = -c * NINF[index]
    return finiteOwned(dualOf(dual).map((coefficient) => -coefficient))
  }
  return {
    basis,
    functions: new Map([
      ['point', [2]],
      ['circle', [3]],
      ['line', [3]],
    ]),
    tuple: { constructor: 'point', arities: [2] },
    constants: new Map([
      ['n0', finiteOwned(N0)],
      ['ninf', finiteOwned(NINF)],
    ]),
    call(name, args) {
      const number = (index: number, label: string) => scalarOf(args[index], label)
      switch (name) {
        case 'point':
          return point(number(0, 'A point coordinate'), number(1, 'A point coordinate'))
        case 'circle':
          return circle(number(0, 'A circle centre coordinate'), number(1, 'A circle centre coordinate'),
            number(2, 'A circle radius'))
        case 'line':
          return line(number(0, 'A line coefficient'), number(1, 'A line coefficient'), number(2, 'A line coefficient'))
        default:
          throw new AlgebraOperationError('ALG_UNSUPPORTED_FUNCTION', `The function “${name}” is not provided by this algebra.`)
      }
    },
    scalar,
    basisBlade(name) {
      return finiteOwned(unitCoefficients(basis, requireBladeIndex(basis, name)))
    },
    pseudoscalar() {
      return finiteOwned(PSEUDOSCALAR)
    },
    add: (left, right) => finiteOwned(tableSum(left.coefficients, right.coefficients)),
    multiply: multiplyOwned,
    outer: outerOwned,
    inner: (left, right) => finiteOwned(innerProduct(left.coefficients, right.coefficients)),
    regressive(left, right) {
      return dualOwned(outerOwned(dualOwned(left), dualOwned(right)))
    },
    negate: (value) => scaleOwned(value, -1),
    reverse: reverseOwned,
    dual: dualOwned,
    gradeInvolution: (value) => gradeSigned(basis, value, involutionSign, finiteOwned),
    grade: (value, k) => gradeProjection(basis, value, k, finiteOwned),
    coefficient(value, blade) {
      return scalar(value.coefficients[requireBladeIndex(basis, blade)])
    },
    divide(left, right) {
      const divisor = pureScalar(right)
      if (divisor !== null) return scaleOwned(left, scalarReciprocal(divisor))
      return multiplyOwned(left, inverseOwned(right))
    },
    scalarDivisor: scalarReciprocal,
    power(value, exponent) {
      return integerPower(value, exponent, { one, multiply: multiplyOwned, inverse: inverseOwned })
    },
    inverse: inverseOwned,
    sandwich(versor, value) {
      return multiplyOwned(multiplyOwned(versor, value), reverseOwned(versor))
    },
    norm: (value) => scalar(normScalar(value)),
    naturalScale: (value) => naturalDivisor(classifyCga2(value.coefficients)),
    normalize(value, norm) {
      // Section 7: `euclidean` divides by `norm`; there is no `inorm`; the
      // natural normalization divides by the weight of the classified kind.
      if (norm === 'ideal') return { status: 'unavailable', value }
      const divisor = norm === 'euclidean' ? normScalar(value) : naturalDivisor(classifyCga2(value.coefficients))
      return divisor !== null && Number.isFinite(divisor) && divisor > 0
        ? { status: 'normalized', value: scaleOwned(value, 1 / divisor) }
        : { status: 'unavailable', value }
    },
    exp(value) {
      if (isScalarValue(value)) return scalar(Math.exp(value.coefficients[0]))
      const result = bivectorExponential(value)
        ?? exponentialFromScalarSquare(value, multiplyOwned(value, value), finiteOwned)
      if (!result) {
        throw new AlgebraOperationError(
          'ALG_UNSUPPORTED_DOMAIN',
          'This multivector exponential is outside the supported closed forms: a bivector, or a value whose square is scalar.',
        )
      }
      return result
    },
    scalarFunction(name, args) {
      // Section 8: no logarithm or square root of a versor in convention version 1.
      if ((name === 'log' || name === 'sqrt') && args.length === 1 && !isScalarValue(args[0])) {
        throw new AlgebraOperationError(
          'ALG_UNSUPPORTED_DOMAIN',
          `“${name}” of a non-scalar value is not provided in CGA(2); only scalars have one.`,
        )
      }
      return scalar(scalarFunctionValue(name, args))
    },
  }
}
