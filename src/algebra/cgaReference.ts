import {
  generalReference,
  pseudoscalarEntry,
  referenceEntry as entry,
  referenceTopic as topic,
  type ReferenceSection,
  type ReferenceTopic,
} from '../language/expressionReference'

/*
 * The first CGA(2) reference, limited to what the engine evaluates through
 * the language today. The constants `n0` and `ninf`, and the recipes of
 * rotations, translations, and dilations, are added with the language (#499).
 */

/** The Algebra section of the CGA(2) reference: each primitive and how it is written. */
export const CGA_2_ALGEBRA_REFERENCE: readonly ReferenceTopic[] = [
  topic('Point', 'point(x, y), (x, y)', 'point (x, y), a null vector',
    { source: 'P = point(1, 2)', inspection: 'e1 + 2e2 + 2e3 + 3e4' }),
  topic('Point pair', 'P ^ Q', 'the two points P and Q',
    { source: 'point(0, 0) ^ point(1, 0)', inspection: '0.5e13 - 0.5e14 - 0.5e34' }),
  topic('Circle', 'circle(x, y, r), P ^ Q ^ R', 'centre (x, y) and radius r, or the circle through P, Q, R',
    { source: 'circle(0, 0, 1)', inspection: 'e124' },
    { source: 'point(0, 0) ^ point(2, 0) ^ point(0, 2)', inspection: '-2e123 + 2e124 + 4e134 - 4e234' }),
  topic('Line', 'line(a, b, c)', 'a·x + b·y + c = 0', { source: 'L = line(0, 1, 0)', inspection: 'e134' }),
  topic('Intersection', 'A & B', 'where two circles or lines meet',
    { source: 'circle(0, 0, 1) & line(0, 1, -0.5)', inspection: '-0.5e12 - e14' }),
  topic('Inversion', 'C >>> X', 'inversion in the circle C',
    { source: 'circle(0, 0, 1) >>> point(2, 0)', inspection: '-2e1 + 1.5e3 - 2.5e4' }),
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
      entry('point(x, y), (x, y)', 'Euclidean point at (x, y)', { source: 'point(1, 2)', inspection: 'e1 + 2e2 + 2e3 + 3e4' }),
      entry('circle(x, y, r)', 'counter-clockwise circle of centre (x, y) and radius r',
        { source: 'circle(1, 2, 3)', inspection: '1.5e123 + 2.5e124 + 2e134 - e234' }),
      entry('line(a, b, c)', 'the line a x + b y + c = 0', { source: 'line(1, 1, -2)', inspection: '-2e123 - 2e124 + e134 - e234' }),
    ],
  },
]
