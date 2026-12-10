import { bladeIndex, type AlgebraBasis } from '../domain/algebraBasis'
import { type OwnedMultivector } from '../domain/multivector'
import { SCALAR_FUNCTIONS, type ScalarFunctionName } from '../domain/scalarFunctions'
import { AlgebraOperationError } from './algebraEngine'

/*
 * Basis-driven helpers shared by engine adapters. They only see owned
 * values and the basis; each adapter supplies its own products.
 */

export type OwnedFactory = (coefficients: readonly number[]) => OwnedMultivector

export function requireBladeIndex(basis: AlgebraBasis, blade: string): number {
  const index = bladeIndex(basis, blade)
  if (index < 0) {
    throw new AlgebraOperationError(
      'ALG_UNKNOWN_BLADE',
      `The blade “${blade}” does not exist in this algebra.`,
    )
  }
  return index
}

export function unitCoefficients(basis: AlgebraBasis, index: number): number[] {
  return basis.blades.map((_, position) => (position === index ? 1 : 0))
}

export function gradeProjection(
  basis: AlgebraBasis,
  value: OwnedMultivector,
  grade: number,
  owned: OwnedFactory,
): OwnedMultivector {
  if (!Number.isInteger(grade) || grade < 0 || grade > basis.maxGrade) {
    throw new AlgebraOperationError(
      'ALG_UNKNOWN_GRADE',
      `Grade ${grade} does not exist in this algebra.`,
    )
  }
  return owned(value.coefficients.map((coefficient, index) =>
    basis.blades[index].grade === grade ? coefficient : 0))
}

/** Applies a per-grade sign, as reverse, grade involution, and Clifford conjugation do. */
export function gradeSigned(
  basis: AlgebraBasis,
  value: OwnedMultivector,
  sign: (grade: number) => 1 | -1,
  owned: OwnedFactory,
): OwnedMultivector {
  return owned(value.coefficients.map((coefficient, index) =>
    coefficient * sign(basis.blades[index].grade)))
}

export const reverseSign = (grade: number): 1 | -1 =>
  (grade * (grade - 1) / 2) % 2 === 0 ? 1 : -1
export const involutionSign = (grade: number): 1 | -1 => grade % 2 === 0 ? 1 : -1
export const conjugateSign = (grade: number): 1 | -1 =>
  (grade * (grade + 1) / 2) % 2 === 0 ? 1 : -1

export function scalarOf(value: OwnedMultivector, label: string): number {
  const scalar = pureScalar(value)
  if (scalar === null) throw new AlgebraOperationError('ALG_DOMAIN', `${label} must be scalar.`)
  return scalar
}

/** The value's scalar coefficient when every other coefficient is zero, or null. */
export function pureScalar(value: OwnedMultivector): number | null {
  const { coefficients } = value
  for (let index = 1; index < coefficients.length; index += 1) {
    if (coefficients[index] !== 0) return null
  }
  return coefficients[0]
}

/**
 * The reciprocal of a scalar divisor, with the diagnostics of the general
 * inverse (#383): a zero divisor is singular, and a reciprocal that overflows
 * is a non-finite intermediate value.
 */
export function scalarReciprocal(scalar: number): number {
  if (scalar === 0) throw new AlgebraOperationError('ALG_SINGULAR', 'This multivector is not invertible.')
  const reciprocal = 1 / scalar
  if (!Number.isFinite(reciprocal)) {
    throw new AlgebraOperationError('ALG_NON_FINITE', 'The inverse calculation produced a non-finite intermediate value.')
  }
  return reciprocal
}

export function integerPower(
  value: OwnedMultivector,
  exponent: number,
  operations: Readonly<{
    one: OwnedMultivector
    multiply(left: OwnedMultivector, right: OwnedMultivector): OwnedMultivector
    inverse(value: OwnedMultivector): OwnedMultivector
  }>,
): OwnedMultivector {
  if (!Number.isSafeInteger(exponent)) {
    throw new AlgebraOperationError(
      'ALG_DOMAIN',
      'A geometric power exponent must be a safe integer.',
    )
  }
  if (exponent < 0) return integerPower(operations.inverse(value), -exponent, operations)
  let result = operations.one
  let factor = value
  let remaining = exponent
  while (remaining > 0) {
    if (remaining % 2 === 1) result = operations.multiply(result, factor)
    remaining = Math.floor(remaining / 2)
    if (remaining > 0) factor = operations.multiply(factor, factor)
  }
  return result
}

/**
 * The common scalar boundary for the built-in scalar functions: every argument
 * must be scalar and the function's domain rule must admit the values.
 */
export function scalarFunctionValue(name: ScalarFunctionName, args: readonly OwnedMultivector[]): number {
  const definition = SCALAR_FUNCTIONS[name]
  if (args.length !== definition.arity) {
    throw new AlgebraOperationError(
      'ALG_DOMAIN',
      `“${name}” takes ${definition.arity} ${definition.arity === 1 ? 'argument' : 'arguments'}.`,
    )
  }
  const scalars = args.map((value, index) =>
    scalarOf(value, definition.arity === 1 ? `The argument of “${name}”` : `Argument ${index + 1} of “${name}”`))
  const domainError = definition.domainError(scalars)
  if (domainError !== null) throw new AlgebraOperationError('ALG_DOMAIN', domainError)
  return definition.apply(scalars)
}

/**
 * The closed forms of the exponential when the square is scalar:
 * `cos`/`sin` for a negative square, `cosh`/`sinh` for a positive one, and
 * `1 + X` for a null one. Returns `null` when the square is not scalar.
 */
export function exponentialFromScalarSquare(
  value: OwnedMultivector,
  square: OwnedMultivector,
  owned: OwnedFactory,
): OwnedMultivector | null {
  // In plain loops: an exponential is taken for every element of a list (#446).
  const squared = square.coefficients
  for (let index = 1; index < squared.length; index += 1) if (squared[index] !== 0) return null
  const s = squared[0]
  const coefficients = value.coefficients
  const result = new Array<number>(coefficients.length)
  if (s === 0) {
    for (let index = 0; index < coefficients.length; index += 1) result[index] = coefficients[index]
    result[0] += 1
    return owned(result)
  }
  const magnitude = Math.sqrt(Math.abs(s))
  const cosine = s < 0 ? Math.cos(magnitude) : Math.cosh(magnitude)
  const factor = (s < 0 ? Math.sin(magnitude) : Math.sinh(magnitude)) / magnitude
  for (let index = 0; index < coefficients.length; index += 1) result[index] = coefficients[index] * factor
  result[0] = cosine + coefficients[0] * factor
  return owned(result)
}

/**
 * The general inverse: solves `A * X = 1` on the coefficients by Gaussian
 * elimination with partial pivoting. A scalar's inverse is its reciprocal,
 * with no solve (#383); a structurally singular value, such as a null vector
 * or any blade containing a degenerate generator, hits an exact zero pivot.
 */
export function inverseBySolve(
  basis: AlgebraBasis,
  value: OwnedMultivector,
  multiply: (left: OwnedMultivector, right: OwnedMultivector) => OwnedMultivector,
  owned: OwnedFactory,
): OwnedMultivector {
  const size = basis.blades.length
  const scalar = pureScalar(value)
  if (scalar !== null) return owned(unitCoefficients(basis, 0).map((one) => one * scalarReciprocal(scalar)))
  // Column `k` of the left-multiplication matrix: the coefficients of `A * e_k`.
  const columns = basis.blades.map((_, k) => multiply(value, owned(unitCoefficients(basis, k))).coefficients)
  const matrix = basis.blades.map((_, row) => [...columns.map((column) => column[row]), row === 0 ? 1 : 0])
  for (let pivot = 0; pivot < size; pivot += 1) {
    let best = pivot
    for (let row = pivot + 1; row < size; row += 1) {
      if (Math.abs(matrix[row][pivot]) > Math.abs(matrix[best][pivot])) best = row
    }
    if (matrix[best][pivot] === 0) {
      throw new AlgebraOperationError('ALG_SINGULAR', 'This multivector is not invertible.')
    }
    ;[matrix[pivot], matrix[best]] = [matrix[best], matrix[pivot]]
    for (let row = 0; row < size; row += 1) {
      if (row === pivot) continue
      const factor = matrix[row][pivot] / matrix[pivot][pivot]
      if (factor === 0) continue
      for (let column = pivot; column <= size; column += 1) {
        matrix[row][column] -= factor * matrix[pivot][column]
      }
    }
  }
  const solution = matrix.map((row, index) => row[size] / row[index])
  if (solution.some((coefficient) => !Number.isFinite(coefficient))) {
    throw new AlgebraOperationError('ALG_NON_FINITE', 'The inverse calculation produced a non-finite intermediate value.')
  }
  return owned(solution)
}
