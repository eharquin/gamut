import {
  generalReference,
  pseudoscalarEntry,
  referenceEntry as entry,
  referenceTopic as topic,
  type ReferenceSection,
  type ReferenceTopic,
} from '../language/expressionReference'

/*
 * The CGA(2) reference. A point is a vector, of grade 1: `^` joins points
 * into pairs, circles and lines, and `&` intersects them, the reverse of
 * PGA(2) (CGA convention, sections 9 and 10).
 */

/** The Algebra section of the CGA(2) reference: each primitive and how it is written. */
export const CGA_2_ALGEBRA_REFERENCE: readonly ReferenceTopic[] = [
  topic('Point', 'point(x, y), (x, y)', 'point (x, y), a null vector of grade 1',
    { source: 'P = point(1, 2)', inspection: 'e1 + 2e2 + 2e3 + 3e4' }),
  topic('Point pair', 'P ^ Q', 'the two points P and Q',
    { source: 'point(0, 0) ^ point(1, 0)', inspection: '0.5e13 - 0.5e14 - 0.5e34' }),
  topic('Circle', 'circle(x, y, r), P ^ Q ^ R', 'centre (x, y) and radius r, or the circle through P, Q, R',
    { source: 'circle(0, 0, 1)', inspection: 'e124' },
    { source: 'point(0, 0) ^ point(2, 0) ^ point(0, 2)', inspection: '-2e123 + 2e124 + 4e134 - 4e234' }),
  topic('Line', 'line(a, b, c), P ^ Q ^ ninf', 'a·x + b·y + c = 0, or the line through P and Q',
    { source: 'L = line(0, 1, 0)', inspection: 'e134' },
    { source: 'point(0, 0) ^ point(1, 0) ^ ninf', inspection: 'e134' }),
  topic('Flat point', 'P ^ ninf', 'the point P together with infinity, where two lines meet',
    { source: 'point(1, 2) ^ ninf', inspection: 'e13 + e14 + 2e23 + 2e24 - e34' }),
  topic('Intersection', 'A & B', 'where two circles or lines meet: & meets and ^ joins, the reverse of PGA(2)',
    { source: 'circle(0, 0, 1) & line(0, 1, -0.5)', inspection: '-0.5e12 - e14' }),
  topic('Translation', 'exp(-0.5 * t ^ ninf) >>> X', 'X moved by the vector t',
    { source: 'exp(-0.5 * e1 ^ ninf) >>> n0', inspection: 'e1 + e4' }),
  topic('Inversion', 'C >>> X', 'inversion in the circle C',
    { source: 'circle(0, 0, 1) >>> point(2, 0)', inspection: '-2e1 + 1.5e3 - 2.5e4' }),
  topic('Normalization', 'norm button', 'off · auto · norm'),
]

/** The general expressions in a CGA(2) document. */
export const CGA_2_GENERAL_REFERENCE: readonly ReferenceSection[] = generalReference({
  regressive: { source: 'circle(0, 0, 1) & line(0, 1, -0.5)', inspection: '-0.5e12 - e14' },
  dual: { source: '!e1', inspection: 'e234' },
})

/** The CGA(2) expressions: blades and constructors. */
export const CGA_2_REFERENCE: readonly ReferenceSection[] = [
  {
    title: 'Values',
    entries: [
      entry('e1, e2, e3, e4, e12, …, e1234', 'canonical CGA(2) basis blades',
        { source: 'e4 * e4', inspection: '-1' }, { source: 'e43', inspection: '-e34' }),
      pseudoscalarEntry('e1234'),
      entry('n0, ninf', 'the origin and the point at infinity, null vectors with n0 | ninf = -1',
        { source: 'n0', inspection: '-0.5e3 + 0.5e4' }, { source: 'ninf', inspection: 'e3 + e4' }),
      entry('n0 ^ ninf, n0 * ninf', 'outer and geometric products differ: n0 * ninf = -1 + n0 ^ ninf',
        { source: 'n0 ^ ninf', inspection: '-e34' }, { source: 'n0 * ninf', inspection: '-1 - e34' }),
      entry('n0 ^ e1', 'combine n0 and ninf with an operator, never as in n0e1',
        { source: 'n0 ^ e1', inspection: '0.5e13 - 0.5e14' }),
      entry('point(x, y), (x, y)', 'Euclidean point at (x, y)', { source: 'point(1, 2)', inspection: 'e1 + 2e2 + 2e3 + 3e4' }),
      entry('circle(x, y, r)', 'counter-clockwise circle of centre (x, y) and radius r',
        { source: 'circle(1, 2, 3)', inspection: '1.5e123 + 2.5e124 + 2e134 - e234' }),
      entry('line(a, b, c)', 'the line a x + b y + c = 0', { source: 'line(1, 1, -2)', inspection: '-2e123 - 2e124 + e134 - e234' }),
    ],
  },
]
