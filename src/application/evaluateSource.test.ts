import { VGA_2D_BASIS } from '../algebra/vgaEngine'
import { describe, expect, it } from 'vitest'
import { createVga2Engine } from '../algebra/vgaEngine'
import { createPga2Engine } from '../algebra/pgaEngine'
import { VGA_2D_INTERPRETATION } from '../geometry/vga2Interpretation'
import { PGA_2D_INTERPRETATION } from '../geometry/pga2Interpretation'
import type { Vector2dEntity } from '../geometry/vga2Interpretation'
import { evaluateSource, presentEvaluation } from './evaluateSource'
import { ElementIdentity, inspectLanguageValue, ownedList, type LanguageValue, type OwnedList } from '../domain/languageValue'
import { evaluateExpression } from '../evaluation/evaluateExpression'
import { lowerExpression } from '../language/lowerExpression'
import { parseExpression } from '../language/parseExpression'
import { ownedMultivector } from '../domain/multivector'

const engine = createVga2Engine()
const context = { engine, interpretation: VGA_2D_INTERPRETATION }

function validValue(source: string) {
  const result = evaluateSource(source, context)
  if (result.status !== 'valid') throw new Error(JSON.stringify(result))
  if (result.valueType !== 'single') throw new Error('Expected one multivector')
  return result.value
}

describe('source evaluation pipeline', () => {
  it('evaluates heterogeneous lists with stable element identities and text', () => {
    const first = evaluateSource('[1, e1, 2e12]', context, 'L')
    const second = evaluateSource('[1, e1, 2e12]', context, 'L')

    expect(first).toMatchObject({
      status: 'valid',
      valueType: 'list',
      inspection: '[1, e1, 2e12]',
      entity: { kind: 'list', length: 3 },
      elements: [
        { entity: { kind: 'scalar' }, primitive: null },
        { entity: { kind: 'vector-2d' } },
        { entity: { kind: 'bivector-2d' } },
      ],
    })
    if (first.status !== 'valid' || first.valueType !== 'list' ||
        second.status !== 'valid' || second.valueType !== 'list') return
    expect(first.value.elements.map((element) => element.id)).toEqual(
      second.value.elements.map((element) => element.id),
    )
  })

  it.each([
    ['[1...3]', '[1, 2, 3]'],
    ['[3...1]', '[3, 2, 1]'],
    ['[1,3...6]', '[1, 3, 5]'],
    ['[3,1...0]', '[3, 1]'],
  ])('evaluates arithmetic range %s', (source, inspection) => {
    expect(evaluateSource(source, context)).toMatchObject({
      status: 'valid', valueType: 'list', inspection,
    })
  })

  it('broadcasts values and singleton lists without nesting', () => {
    expect(evaluateSource('[e1, e2] + 2e1', context)).toMatchObject({
      status: 'valid', inspection: '[3e1, 2e1 + e2]',
    })
    expect(evaluateSource('[e1, e2] + [e2]', context)).toMatchObject({
      status: 'valid', inspection: '[e1 + e2, 2e2]',
    })
    expect(evaluateSource('[] + e1', context)).toMatchObject({
      status: 'valid', inspection: '[]',
    })
  })

  it('indexes lists and reports range, length, and nesting diagnostics', () => {
    expect(evaluateSource('[e1, e2][1]', context)).toMatchObject({
      status: 'valid', valueType: 'single', inspection: 'e2',
    })
    expect(evaluateSource('[e1, e2][2]', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_INDEX_RANGE' },
    })
    expect(evaluateSource('[e1, e2] + [e1, e2, e1]', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_LIST_LENGTH' },
    })
    expect(evaluateSource('[e1, [e2]]', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_NESTED_LIST' },
    })
    expect(evaluateSource('[1,1...3]', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_RANGE_DIRECTION' },
    })
    expect(evaluateSource('[1,1...1]', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_RANGE_DIRECTION' },
    })
    expect(evaluateSource('[0...10000]', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LIMIT_GENERATED_VALUES' },
    })
    expect(evaluateSource('[] + [e1]', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_LIST_LENGTH' },
    })
    expect(evaluateSource('[e1][-1]', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_INDEX_DOMAIN' },
    })
    expect(evaluateSource('[e1][0.5]', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_INDEX_DOMAIN' },
    })
    expect(evaluateSource('e1[0]', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_INDEX_TYPE' },
    })
    expect(evaluateSource('inverse([1, 0])', context)).toMatchObject({
      status: 'invalid',
      diagnostic: {
        code: 'ALG_SINGULAR',
        message: expect.stringContaining('List element 1'),
      },
    })
  })

  it('gathers list elements in index-list order with stable distinct identities', () => {
    const first = evaluateSource('[10, 20, 30, 40][[3, 1, 1]]', context, 'gather')
    const second = evaluateSource('[10, 20, 30, 40][[3, 1, 1]]', context, 'gather')

    expect(first).toMatchObject({
      status: 'valid', valueType: 'list', inspection: '[40, 20, 20]',
    })
    if (first.status !== 'valid' || first.valueType !== 'list' ||
        second.status !== 'valid' || second.valueType !== 'list') return
    const firstIds = first.value.elements.map((element) => element.id)
    expect(new Set(firstIds)).toHaveLength(3)
    expect(firstIds).toEqual(second.value.elements.map((element) => element.id))
  })

  it('supports range and empty gather indices', () => {
    expect(evaluateSource('[10, 20, 30, 40][[0...2]]', context)).toMatchObject({
      status: 'valid', valueType: 'list', inspection: '[10, 20, 30]',
    })
    expect(evaluateSource('[10, 20][[]]', context)).toMatchObject({
      status: 'valid', valueType: 'list', inspection: '[]',
    })
  })

  it('evaluates gather indexing through the common language layer in VGA and PGA', () => {
    const pgaContext = {
      engine: createPga2Engine(),
      interpretation: PGA_2D_INTERPRETATION,
    }

    expect(evaluateSource('[10, 20][[1, 0]]', context)).toMatchObject({
      status: 'valid', inspection: '[20, 10]',
    })
    expect(evaluateSource('[10, 20][[1, 0]]', pgaContext)).toMatchObject({
      status: 'valid', inspection: '[20, 10]',
    })
  })

  it.each([
    ['[10, 20][[0, -1]]', 'LANG_INDEX_DOMAIN'],
    ['[10, 20][[0, 0.5]]', 'LANG_INDEX_DOMAIN'],
    ['[10, 20][[0, e1]]', 'ALG_DOMAIN'],
    ['[10, 20][[0, 2]]', 'LANG_INDEX_RANGE'],
  ])('reports the failing position in gather index %s', (source, code) => {
    expect(evaluateSource(source, context)).toMatchObject({
      status: 'invalid',
      diagnostic: {
        code,
        message: expect.stringContaining('Index-list element 1'),
      },
    })
  })

  it.each([
    ['vector(1, 2)', 'e1 + 2e2'],
    ['vector(3, -4)', '3e1 - 4e2'],
    ['vector(0, 0)', '0e1 + 0e2'],
  ])('evaluates %s and %s through the same core algebra', (left, right) => {
    expect(validValue(left)).toEqual(validValue(right))
  })

  it('distinguishes blade notation from signed scientific notation', () => {
    expect(validValue('1e1')).toEqual({
      kind: 'multivector',
      basis: VGA_2D_BASIS,
      coefficients: [0, 1, 0, 0],
    })
    expect(validValue('1e+1')).toEqual({
      kind: 'multivector',
      basis: VGA_2D_BASIS,
      coefficients: [10, 0, 0, 0],
    })
  })

  it('canonicalizes negative zero after core evaluation', () => {
    expect(validValue('-0')).toEqual({
      kind: 'multivector',
      basis: VGA_2D_BASIS,
      coefficients: [0, 0, 0, 0],
    })
  })

  it('interprets a bivector and creates an accessible oriented-area primitive', () => {
    const result = evaluateSource('e1 * e2', context)

    expect(result).toMatchObject({
      status: 'valid',
      inspection: 'e12',
      entity: { kind: 'bivector-2d', value: 1 },
      primitive: {
        kind: 'oriented-area',
        area: 1,
        orientation: 'counterclockwise',
        accessibleName: 'Bivector 1',
        shape: { kind: 'loop', center: { x: 0, y: 0 } },
      },
      visualization: { status: 'available' },
    })
  })

  it('derives compact blade permutation signs through the geometric product', () => {
    expect(validValue('e12')).toEqual({
      kind: 'multivector',
      basis: VGA_2D_BASIS,
      coefficients: [0, 0, 0, 1],
    })
    expect(validValue('e21')).toEqual({
      kind: 'multivector',
      basis: VGA_2D_BASIS,
      coefficients: [0, 0, 0, -1],
    })
    expect(validValue('e12 + e21')).toEqual({
      kind: 'multivector',
      basis: VGA_2D_BASIS,
      coefficients: [0, 0, 0, 0],
    })
    expect(evaluateSource('e21', context)).toMatchObject({
      status: 'valid',
      inspection: '-e12',
    })
  })

  it.each([
    ['12 + e1', '12 + e1'],
    ['vector(1, 1) + 12', '12 + e1 + e2'],
    ['12 + 2e1 + 80e12', '12 + 2e1 + 80e12'],
  ])('evaluates and interprets mixed expression %s', (source, inspection) => {
    const result = evaluateSource(source, context)

    expect(result).toMatchObject({
      status: 'valid',
      inspection,
      entity: { kind: 'mixed-multivector' },
      visualization: { status: 'unsupported' },
    })
  })

  it('distinguishes a rotor from a pure bivector', () => {
    expect(evaluateSource('1 + e12', context)).toMatchObject({
      status: 'valid',
      entity: { kind: 'rotor-2d', scalar: 1, bivector: 1 },
      primitive: null,
    })
  })

  it.each([
    ['(1, 0) ^ (0, 1)', 'e12', 'bivector-2d'],
    ['(2, 1) | (1, 3)', '5', 'scalar'],
    ['e1 & e2', '-1', 'scalar'],
    ['~(1 + 2e1 + 3e2 + 4e12)', '1 + 2e1 + 3e2 - 4e12', 'mixed-multivector'],
    ['!e1', 'e2', 'vector-2d'],
    ['ps', 'e12', 'bivector-2d'],
    ['2ps', '2e12', 'bivector-2d'],
    ['(1 + 2e1 + 3e2 + 4e12).g1', '2e1 + 3e2', 'vector-2d'],
    ['(1 + 2e1 + 3e2 + 4e12).e12', '4', 'scalar'],
    ['involution(1 + 2e1 + 3e2 + 4e12)', '1 - 2e1 - 3e2 + 4e12', 'mixed-multivector'],
  ])('evaluates fundamental operation %s', (source, inspection, kind) => {
    expect(evaluateSource(source, context)).toMatchObject({
      status: 'valid',
      inspection,
      entity: { kind },
    })
  })

  it('keeps prefix and canonical postfix dual and reverse forms equivalent', () => {
    expect(validValue('!e1')).toEqual(validValue('dual(e1)'))
    expect(validValue('~e12')).toEqual(validValue('reverse(e12)'))
  })

  it('writes the operations on a value as functions in every algebra (#342)', () => {
    expect(evaluateSource('norm(3e1 + 4e2)', context)).toMatchObject({ status: 'valid', inspection: '5' })
    expect(evaluateSource('normalize(-2e2)', context)).toMatchObject({ status: 'valid', inspection: '-e2' })
    expect(evaluateSource('inverse(2e1)', context)).toMatchObject({ status: 'valid', inspection: '0.5e1' })
    expect(evaluateSource('involution(1 + e1)', context)).toMatchObject({ status: 'valid', inspection: '1 - e1' })
    expect(evaluateSource('normalize(0 * e1)', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'ALG_DOMAIN', message: 'normalize requires a non-zero norm.' },
    })
    // VGA(2) has no ideal norm.
    for (const source of ['inorm(e1)', 'inormalize(e1)']) {
      expect(evaluateSource(source, context)).toMatchObject({
        status: 'invalid', diagnostic: { code: 'LANG_UNSUPPORTED_FUNCTION' },
      })
    }
    expect(evaluateSource('norm(e1, e2)', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_SYNTAX', message: '“norm” takes exactly one argument.' },
    })
  })

  it('distributes the functions over a list, keeping element identities', () => {
    const list = evaluateSource('normalize([2e1, -3e2])', context, 'L')
    // The same literal at the same offset: an element keeps its identity.
    const source = evaluateSource(`${' '.repeat('normalize('.length)}[2e1, -3e2]`, context, 'L')
    expect(list).toMatchObject({ status: 'valid', inspection: '[e1, -e2]' })
    if (list.status !== 'valid' || list.valueType !== 'list' ||
        source.status !== 'valid' || source.valueType !== 'list') return
    expect(list.value.elements.map((element) => element.id))
      .toEqual(source.value.elements.map((element) => element.id))
    expect(evaluateSource('norm([3e1, 4e2])', context)).toMatchObject({ status: 'valid', inspection: '[3, 4]' })
  })

  it('names the function of a one-argument function written as a property', () => {
    expect(evaluateSource('e1.normalize', context)).toMatchObject({
      status: 'invalid', diagnostic: { message: 'The property “normalize” is written as a function: normalize(…).' },
    })
    expect(evaluateSource('e1.size', context)).toMatchObject({
      status: 'invalid', diagnostic: { message: 'The property “size” is not supported.' },
    })
  })

  describe('list reductions min(L), max(L) and sum(L) (#338)', () => {
    it.each([
      ['min([3, -1, 4])', '-1'],
      ['max([3, -1, 4])', '4'],
      ['min([-2.5])', '-2.5'],
      ['max([-7, -3])', '-3'],
      ['sum([1, 2, 3.5])', '6.5'],
      ['sum([])', '0'],
      ['sum([e1, 2e2, e1])', '2e1 + 2e2'],
      ['sum([1, e12])', '1 + e12'],
      ['min([0...4] * 2 - 3)', '-3'],
    ])('evaluates %s to %s', (source, inspection) => {
      expect(evaluateSource(source, context)).toMatchObject({ status: 'valid', valueType: 'single', inspection })
    })

    it('matches the two-argument tree of the same values', () => {
      const values = '[0.3, -1.2, 4, 1, -5.5, 9, 2, -5.4]'
      const tree = 'min(min(min(D[0], D[1]), min(D[2], D[3])), min(min(D[4], D[5]), min(D[6], D[7])))'
      expect(validValue(`min(${values})`)).toEqual(validValue(tree.replaceAll('D', values)))
      expect(validValue(`max(${values})`)).toEqual(validValue(tree.replaceAll('min', 'max').replaceAll('D', values)))
    })

    it('keeps the two-argument forms, distributed over lists', () => {
      expect(evaluateSource('min(2, -1)', context)).toMatchObject({ status: 'valid', inspection: '-1' })
      expect(evaluateSource('max([1, 5], 3)', context)).toMatchObject({ status: 'valid', inspection: '[3, 5]' })
    })

    it.each([
      ['min([])', 'ALG_DOMAIN', '“min” of an empty list is undefined.'],
      ['max([])', 'ALG_DOMAIN', '“max” of an empty list is undefined.'],
      ['min([1, e1, 2])', 'ALG_DOMAIN', 'List element 1: min of a list requires scalar elements.'],
      ['max([2, 3, 1 + e12])', 'ALG_DOMAIN', 'List element 2: max of a list requires scalar elements.'],
      ['min(3)', 'LANG_LIST_REQUIRED', '“min” of one argument takes a list; write min(a, b) for two values.'],
      ['sum(e1)', 'LANG_LIST_REQUIRED', '“sum” takes a list.'],
    ])('reports %s', (source, code, message) => {
      expect(evaluateSource(source, context)).toMatchObject({ status: 'invalid', diagnostic: { code, message } })
    })

    it.each([
      ['max(1, 2, 3)', '“max” takes 1 or 2 arguments.'],
      ['sum([1], [2])', '“sum” takes exactly one argument.'],
    ])('rejects the arity of %s', (source, message) => {
      expect(evaluateSource(source, context)).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_SYNTAX', message } })
    })

    it('rejects an empty call as a syntax error', () => {
      expect(evaluateSource('min()', context)).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_SYNTAX' } })
    })

    it('returns a new value, never an element of its argument', () => {
      for (const source of ['sum([e1])', 'min([2])', 'max([2])']) {
        expect(evaluateSource(source, context)).toMatchObject({ status: 'valid', elementId: null })
      }
    })
  })

  it('names the function of a removed property (#342)', () => {
    expect(evaluateSource('e1.norm', context)).toMatchObject({
      status: 'invalid',
      diagnostic: {
        code: 'LANG_UNSUPPORTED_PROPERTY',
        message: 'The property “norm” is written as a function: norm(…).',
        span: { start: 3, end: 7 },
      },
    })
  })

  it('does not reserve abbreviated involution aliases', () => {
    expect(evaluateSource('e1.rev', context)).toMatchObject({
      status: 'invalid',
      diagnostic: { code: 'LANG_UNSUPPORTED_PROPERTY' },
    })
    expect(evaluateSource('e1.invo', context)).toMatchObject({
      status: 'invalid',
      diagnostic: { code: 'LANG_UNSUPPORTED_PROPERTY' },
    })
  })

  it('reports an unknown property at its source span', () => {
    expect(evaluateSource('(1 + e1).unknown', context)).toEqual({
      status: 'invalid',
      diagnostic: {
        code: 'LANG_UNSUPPORTED_PROPERTY',
        severity: 'error',
        message: 'The property “unknown” is not supported.',
        span: { start: 9, end: 16 },
      },
    })
  })

  it('evaluates a rotor quarter-turn through source syntax', () => {
    const result = evaluateSource('exp(-(pi/4)e12) >>> e1', context)
    expect(result).toMatchObject({ status: 'valid', entity: { kind: 'vector-2d' } })
    if (result.status !== 'valid' || result.entity.kind !== 'vector-2d') return
    const vector = result.entity as Vector2dEntity
    expect(vector.x).toBeCloseTo(0, 14)
    expect(vector.y).toBeCloseTo(1, 14)
  })

  it.each([
    ['sin(pi/2)', 1],
    ['cos(pi)', -1],
    ['sinh(0)', 0],
    ['cosh(0)', 1],
    ['tanh(0)', 0],
    ['abs(-2.5)', 2.5],
    ['sqrt(16)', 4],
    ['log(exp(2))', 2],
    ['asin(1)', Math.PI / 2],
    ['acos(0)', Math.PI / 2],
    ['atan(1)', Math.PI / 4],
    ['atan2(1, 1)', Math.PI / 4],
    ['atan2(-1, -1)', -3 * Math.PI / 4],
    ['atan2(1, 0)', Math.PI / 2],
    ['min(2, -3)', -3],
    ['max(2, -3)', 2],
    ['acos(e1 | e1)', 0],
    ['sqrt(4) e12 * e21', 2],
  ])('evaluates scalar function %s', (source, expected) => {
    expect(validValue(source).coefficients[0]).toBeCloseTo(expected, 14)
  })

  it.each([
    'sqrt(-1)', 'log(0)', 'log(-1)', 'asin(1.5)', 'acos(-1.0001)', 'atan2(0, 0)',
    'abs(e1)', 'min(1, e1)', 'max(e12, 1)',
  ])('reports the scalar-domain failure of %s', (source) => {
    expect(evaluateSource(source, context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'ALG_DOMAIN' },
    })
  })

  it('checks the arity of the built-in scalar functions at parse time', () => {
    expect(evaluateSource('sqrt(1, 2)', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_SYNTAX', span: { start: 0, end: 10 } },
    })
    expect(evaluateSource('atan2(1)', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_SYNTAX' },
    })
    expect(evaluateSource('min = 1', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_SYNTAX' },
    })
  })

  it('broadcasts scalar functions over lists', () => {
    expect(validValue('sqrt([1, 4, 9])[2]').coefficients[0]).toBe(3)
    expect(validValue('max([1, 5], 3)[1]').coefficients[0]).toBe(5)
    expect(validValue('atan2([1, -1], [1, 1])[1]').coefficients[0]).toBeCloseTo(-Math.PI / 4, 14)
  })

  it.each([
    ['10 % 2', 0],
    ['10 % 4', 2],
    ['-1 % 5', 4],
    ['5.5 % 2', 1.5],
  ])('evaluates Euclidean scalar modulo %s', (source, expected) => {
    expect(validValue(source).coefficients[0]).toBe(expected)
  })

  it('canonicalizes a negative-zero modulo result', () => {
    expect(Object.is(validValue('-5 % 5').coefficients[0], -0)).toBe(false)
  })

  it('evaluates modulo through the common language layer in VGA and PGA', () => {
    const pgaContext = {
      engine: createPga2Engine(),
      interpretation: PGA_2D_INTERPRETATION,
    }

    expect(evaluateSource('10 % 4', context)).toMatchObject({
      status: 'valid', inspection: '2', value: { coefficients: [2, 0, 0, 0] },
    })
    expect(evaluateSource('10 % 4', pgaContext)).toMatchObject({
      status: 'valid',
      inspection: '2',
      value: { coefficients: [2, 0, 0, 0, 0, 0, 0, 0] },
    })
  })

  it('broadcasts modulo over values and singleton lists', () => {
    expect(evaluateSource('[10, 11] % 4', context)).toMatchObject({
      status: 'valid', inspection: '[2, 3]',
    })
    expect(evaluateSource('[10, 11] % [3]', context)).toMatchObject({
      status: 'valid', inspection: '[1, 2]',
    })
  })

  it.each(['10 % 0', '10 % -2', 'e1 % 2', '2 % e1'])
    ('reports the scalar modulo domain failure of %s', (source) => {
      expect(evaluateSource(source, context)).toMatchObject({
        status: 'invalid', diagnostic: { code: 'ALG_DOMAIN' },
      })
    })

  it('identifies a failing modulo list element', () => {
    expect(evaluateSource('[10, 11] % [3, 0]', context)).toMatchObject({
      status: 'invalid',
      diagnostic: {
        code: 'ALG_DOMAIN',
        message: expect.stringContaining('List element 1'),
      },
    })
  })

  it('reports singular and scalar-domain failures with source spans', () => {
    expect(evaluateSource('inverse(1 + e1)', context)).toMatchObject({
      status: 'invalid',
      diagnostic: { code: 'ALG_SINGULAR', span: { start: 0, end: 15 } },
    })
    expect(evaluateSource('sin(e1)', context)).toMatchObject({
      status: 'invalid',
      diagnostic: { code: 'ALG_DOMAIN', span: { start: 0, end: 7 } },
    })
    expect(evaluateSource('tan(pi/2)', context)).toMatchObject({
      status: 'invalid',
      diagnostic: { code: 'ALG_DOMAIN' },
    })
    expect(evaluateSource('unknown(1)', context)).toMatchObject({
      status: 'invalid',
      diagnostic: { code: 'LANG_UNSUPPORTED_FUNCTION' },
    })
  })

  it('resolves blades in any generator order against the active basis', () => {
    const engine = createVga2Engine()
    const context = { engine, interpretation: VGA_2D_INTERPRETATION }
    expect(evaluateSource('e21', context)).toMatchObject({
      status: 'valid', value: { coefficients: [0, 0, 0, -1] },
    })
    expect(evaluateSource('(e1 + 2 e12).e21', context)).toMatchObject({
      status: 'valid', value: { coefficients: [-2, 0, 0, 0] },
    })
    expect(evaluateSource('(1 + e1 + e12).g2', context)).toMatchObject({
      status: 'valid', value: { coefficients: [0, 0, 0, 1] },
    })
  })

  it('reports blades and grades the active algebra does not have, with their spans', () => {
    const engine = createVga2Engine()
    const context = { engine, interpretation: VGA_2D_INTERPRETATION }
    expect(evaluateSource('e1 + e0', context)).toMatchObject({
      status: 'invalid',
      diagnostic: { code: 'ALG_UNKNOWN_BLADE', span: { start: 5, end: 7 } },
    })
    expect(evaluateSource('e012', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'ALG_UNKNOWN_BLADE' },
    })
    expect(evaluateSource('(e1).e20', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'ALG_UNKNOWN_BLADE' },
    })
    expect(evaluateSource('(1 + e1).g3', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'ALG_UNKNOWN_GRADE' },
    })
  })

  it('dispatches calls through the registered functions of the active algebra', () => {
    const engine = createVga2Engine()
    const context = { engine, interpretation: VGA_2D_INTERPRETATION }
    expect(evaluateSource('point(1, 2)', context)).toMatchObject({
      status: 'invalid',
      diagnostic: { code: 'LANG_UNSUPPORTED_FUNCTION', span: { start: 0, end: 11 } },
    })
    expect(evaluateSource('vector(1, 2, 3)', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_SYNTAX' },
    })
    expect(evaluateSource('exp(1, 2)', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'LANG_SYNTAX' },
    })
    // A non-scalar component reaches the constructor, which rejects it.
    expect(evaluateSource('vector(e1, 2)', context)).toMatchObject({
      status: 'invalid', diagnostic: { code: 'ALG_DOMAIN', message: 'A vector component must be scalar.' },
    })
  })

  it('broadcasts constructor calls over list arguments', () => {
    const engine = createVga2Engine()
    const lists: Record<string, LanguageValue> = {
      a: ownedList([1, 2].map((x) => ({ id: new ElementIdentity(`a${x}`), value: engine.scalar(x), sources: [] }))),
      b: ownedList([3, 4, 5].map((x) => ({ id: new ElementIdentity(`b${x}`), value: engine.scalar(x), sources: [] }))),
    }
    const evaluate = (source: string) => {
      const parsed = parseExpression(source)
      if (!parsed.ok) throw new Error(parsed.diagnostic.message)
      return evaluateExpression(lowerExpression(parsed.expression), engine, (name) => lists[name])
    }
    expect(evaluate('vector(a, 3)')).toMatchObject({
      kind: 'list',
      elements: [
        { value: { coefficients: [0, 1, 3, 0] }, sources: [(lists.a as OwnedList).elements[0].id] },
        { value: { coefficients: [0, 2, 3, 0] }, sources: [(lists.a as OwnedList).elements[1].id] },
      ],
    })
    expect(() => evaluate('vector(a, b)')).toThrow(/List lengths/)
  })
})

describe('the inspection of a presented list (#393)', () => {
  const elements = [1, 2, 3].map((x) => ({ id: new ElementIdentity(`v${x}`), value: ownedMultivector([x, x, -x, 0], VGA_2D_BASIS) }))
  it.each([
    ['a flat list', ownedList(elements)],
    ['a list of lists', ownedList(elements, [1, 2])],
    ['a list of lists with an empty inner list', ownedList(elements, [0, 3])],
    ['the empty list', ownedList([])],
  ])('joins the inspections of the elements of %s as inspectLanguageValue writes it', (_, value) => {
    const presented = presentEvaluation(value, VGA_2D_INTERPRETATION)
    expect(presented).toMatchObject({ status: 'valid', inspection: inspectLanguageValue(value) })
  })
})
