import {
  CGA,
  dualOf,
  geometricProduct,
  gradePart,
  N0,
  NINF,
  outerProduct,
  reversed,
  type Coefficients,
} from './cga2Products'

/*
 * The classification and read-outs of CGA convention version 1, section 10,
 * on canonical coefficients. The interpretation (#500) describes and draws
 * what it returns; the engine uses it for natural normalization (section 7).
 */

/** The entities and versor kinds of section 10.2. */
export type Cga2Kind =
  | 'scalar'
  | 'point'
  | 'point-at-infinity'
  | 'circle'
  | 'imaginary-circle'
  | 'line'
  | 'line-at-infinity'
  | 'point-pair'
  | 'imaginary-point-pair'
  | 'tangent'
  | 'flat-point'
  | 'direction'
  | 'pair-at-infinity'
  | 'pseudoscalar'
  | 'rotor'
  | 'translator'
  | 'dilator'
  | 'motor'
  | 'even-versor'
  | 'odd-versor'
  | 'multivector'

export type Cga2Reading = Readonly<{
  kind: Cga2Kind
  /** How a circle or line was read (section 10): `dual` for a vector, `direct` otherwise. */
  form?: 'direct' | 'dual'
  position?: readonly [number, number]
  centre?: readonly [number, number]
  squaredRadius?: number
  weight?: number
  /** `(a, b, c)` of the line `a x + b y + c = 0`. */
  equation?: readonly [number, number, number]
  points?: readonly [readonly [number, number], readonly [number, number]]
  direction?: readonly [number, number]
  /** The unit direction of the line that carries a point pair, a tangent, or an imaginary pair. */
  axis?: readonly [number, number]
}>

const GRADES = [0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4] as const

// Section 10.3.
const FLOOR = 1e-10
const epsilonGrade = (scale: number) => FLOOR + 1e-12 * scale
const epsilonWeight = (scale: number) => FLOOR + 1e-12 * scale
const epsilonBlade = (scale: number) => FLOOR + 1e-12 * scale * scale
const epsilonRadius = (k: number) => FLOOR + 1e-13 * k * k
const EPSILON_VERSOR = FLOOR + 1e-6

const largest = (values: Coefficients): number => {
  let result = 0
  for (const value of values) result = Math.max(result, Math.abs(value))
  return result
}

/** `w(s) = -(ninf | s)`, the `n0` coordinate of a grade-1 value: `s4 - s3`. */
const weightOf = (s: Coefficients): number => s[CGA.e4] - s[CGA.e3]

/** Section 10.1 for a grade-1 value, `scale` being that of the value classified. */
function readVector(s: Coefficients, scale: number): Cga2Reading {
  const w = weightOf(s)
  if (Math.abs(w) > epsilonWeight(scale)) {
    const centre = [s[CGA.e1] / w, s[CGA.e2] / w] as const
    const square = s[CGA.e1] ** 2 + s[CGA.e2] ** 2 + s[CGA.e3] ** 2 - s[CGA.e4] ** 2
    const squaredRadius = square / (w * w)
    const k = scale / Math.abs(w)
    if (Math.abs(squaredRadius) <= epsilonRadius(k)) return { kind: 'point', position: centre, weight: w }
    return { kind: squaredRadius > 0 ? 'circle' : 'imaginary-circle', centre, squaredRadius, weight: w }
  }
  const a = s[CGA.e1]
  const b = s[CGA.e2]
  // `a e1 + b e2 + d ninf` is the dual line `a x + b y - d = 0`.
  const d = 0.5 * (s[CGA.e3] + s[CGA.e4])
  if (Math.hypot(a, b) > epsilonWeight(scale)) return { kind: 'line', equation: [a, b, -d] }
  return { kind: 'point-at-infinity' }
}

/** The position `(x, y)` of a grade-1 value read as a point, from its weight. */
function located(v: Coefficients): readonly [number, number] {
  const w = weightOf(v)
  return [v[CGA.e1] / w, v[CGA.e2] / w]
}

/** Section 10.1 and the grade-2 rows of section 10.2, first match; undefined for a non-blade. */
function readBivector(b: Coefficients, scale: number): Cga2Reading | undefined {
  const zero = epsilonWeight(scale)
  if (Math.abs(outerProduct(b, b)[CGA.e1234]) > epsilonBlade(scale)) return undefined
  if (largest(outerProduct(b, NINF)) <= zero) {
    const s = gradePart(geometricProduct(N0, b), 1)
    const w = weightOf(s)
    if (Math.abs(w) > zero) return { kind: 'flat-point', position: located(s), weight: w }
    // `(x e1 + y e2) ^ ninf` has x on e13 and y on e23.
    return { kind: 'direction', direction: [b[CGA.e13], b[CGA.e23]] }
  }
  const m = gradePart(geometricProduct(NINF, b), 1)
  if (largest(m) <= zero) {
    // `a e12 + (p e1 + q e2) ^ ninf`, about `(-q / a, p / a)`.
    const a = b[CGA.e12]
    return { kind: 'pair-at-infinity', centre: [-b[CGA.e23] / a, b[CGA.e13] / a], weight: a }
  }
  const square = geometricProduct(b, b)[CGA.e]
  const mSquare = geometricProduct(m, m)[CGA.e]
  const squaredRadius = square / mSquare
  const k = scale / Math.sqrt(Math.abs(mSquare))
  const centre = located(gradePart(geometricProduct(geometricProduct(b, NINF), b), 1))
  // `ninf << B` is the difference of the points of the pair, so its
  // Euclidean part runs along the line `B ^ ninf` that carries it.
  const length = Math.hypot(m[CGA.e1], m[CGA.e2])
  const axis = [m[CGA.e1] / length, m[CGA.e2] / length] as const
  if (Math.abs(squaredRadius) <= epsilonRadius(k)) return { kind: 'tangent', centre, squaredRadius: 0, axis }
  if (squaredRadius < 0) return { kind: 'imaginary-point-pair', centre, squaredRadius, axis }
  const root = Math.sqrt(square)
  const end = (sign: number) => {
    const shifted = [...b]
    shifted[CGA.e] += sign * root
    return located(gradePart(geometricProduct(shifted, m), 1))
  }
  return { kind: 'point-pair', centre, squaredRadius, points: [end(-1), end(1)], axis }
}

/** The versor rule of section 10.2. */
function readVersor(value: Coefficients, grades: ReadonlySet<number>, scale: number): Cga2Kind {
  const norm = geometricProduct(value, reversed(value))
  if (Math.abs(Math.abs(norm[CGA.e]) - 1) > EPSILON_VERSOR || largest(norm.slice(1)) > EPSILON_VERSOR) {
    return 'multivector'
  }
  if ([...grades].every((grade) => grade % 2 === 1)) return 'odd-versor'
  if (![...grades].every((grade) => grade % 2 === 0)) return 'multivector'
  if (grades.has(4)) return 'even-versor'
  const zero = epsilonGrade(scale)
  const on = (index: number) => Math.abs(value[index]) > zero
  const rotation = on(CGA.e12)
  const dilation = on(CGA.e34)
  // The part on `e1 ^ ninf = e13 + e14` and `e2 ^ ninf = e23 + e24`.
  const translation = on(CGA.e13) || on(CGA.e14) || on(CGA.e23) || on(CGA.e24)
  const onNinf = Math.abs(value[CGA.e13] - value[CGA.e14]) <= zero && Math.abs(value[CGA.e23] - value[CGA.e24]) <= zero
  if (translation && !onNinf) return 'even-versor'
  if (dilation) return rotation || translation ? 'even-versor' : 'dilator'
  if (rotation) return translation ? 'motor' : 'rotor'
  return 'translator'
}

/** Classifies a CGA(2) value by section 10.2 and reads it by section 10.1. */
export function classifyCga2(value: Coefficients): Cga2Reading {
  const scale = largest(value)
  const grades = new Set<number>()
  value.forEach((coefficient, index) => {
    if (Math.abs(coefficient) > epsilonGrade(scale)) grades.add(GRADES[index])
  })
  const only = (grade: number) => grades.size === 1 && grades.has(grade)
  if (grades.size === 0 || only(0)) return { kind: 'scalar' }
  if (only(1)) {
    const read = readVector(value, scale)
    const dual = read.kind === 'circle' || read.kind === 'imaginary-circle' || read.kind === 'line'
    return { form: dual ? 'dual' : 'direct', ...read }
  }
  if (only(2)) {
    const read = readBivector(value, scale)
    if (read) return read
  }
  if (only(3)) {
    const read = readVector(dualOf(value), scale)
    return { form: 'direct', ...(read.kind === 'point-at-infinity' ? { kind: 'line-at-infinity' } : read) }
  }
  if (only(4)) return { kind: 'pseudoscalar' }
  return { kind: readVersor(value, grades, scale) }
}

/**
 * Which coefficients the classification read as zero although they are not:
 * nonzero and within the grade tolerance of section 10.3. The display may
 * omit them, so that it shows what the kind was read from.
 */
export function cga2Residue(value: Coefficients): readonly boolean[] {
  const epsilon = epsilonGrade(largest(value))
  return value.map((coefficient) => coefficient !== 0 && Math.abs(coefficient) <= epsilon)
}

/**
 * The positive divisor of natural normalization (section 7): the absolute
 * weight of a point, a circle, a flat point, or a pair at infinity, and
 * `sqrt(a**2 + b**2)` for a line; null for every other kind, point pairs
 * included, and for a zero or non-finite divisor.
 */
export function naturalDivisor(reading: Cga2Reading): number | null {
  const divisor = reading.weight !== undefined
    ? Math.abs(reading.weight)
    : reading.kind === 'line' && reading.equation
      ? Math.hypot(reading.equation[0], reading.equation[1])
      : null
  return divisor !== null && Number.isFinite(divisor) && divisor > 0 ? divisor : null
}
