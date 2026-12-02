import { describe, expect, it } from 'vitest'
import { createPga2Engine } from '../algebra/pgaEngine'
import { createVga2Engine } from '../algebra/vgaEngine'
import { expressionDocument } from '../document/expressionDocument'
import { PGA_2D_INTERPRETATION } from '../geometry/pga2Interpretation'
import { VGA_2D_INTERPRETATION } from '../geometry/vga2Interpretation'
import { formatDisplayValue } from '../presentation/formatNumber'
import { evaluateDocument } from './evaluateDocument'
import { evaluateAppearanceSources } from './evaluateAppearanceSources'
import { evaluateScalarControl } from './evaluateScalarControl'
import type { EvaluationContext } from './evaluateSource'

const vga = { engine: createVga2Engine(), interpretation: VGA_2D_INTERPRETATION }
const pga = { engine: createPga2Engine(), interpretation: PGA_2D_INTERPRETATION }

function evaluate(sources: readonly string[], context: EvaluationContext = vga) {
  return evaluateDocument(
    expressionDocument(sources.map((source, index) => ({ id: `item-${index + 1}`, source }))),
    context,
  ).map(({ evaluation }) => evaluation)
}

describe('color rows (#381)', () => {
  it.each([['VGA', vga], ['PGA', pga]] as const)('makes a color the value of a row, in %s', (_, context) => {
    const [, color] = evaluate(['t = 0.5', 'C = rgb(t, 1, 0.4)'], context)
    expect(color).toMatchObject({
      status: 'valid', valueType: 'color', value: { kind: 'color', red: 0.5, green: 1, blue: 0.4 },
      inspection: 'rgb(0.5, 1, 0.4)', primitive: null,
    })
  })

  it('builds colors in HSV and HSL from a hue in radians', () => {
    const [hsv, hsl] = evaluate(['hsv(tau / 3, 1, 1)', 'hsl(0, 1, 0.5)'])
    expect(hsv).toMatchObject({ valueType: 'color', value: { green: 1 } })
    expect(hsl).toMatchObject({ valueType: 'color', value: { red: 1, green: 0, blue: 0 } })
  })

  it('lets a row name a color alone, as an alias', () => {
    const [color, alias] = evaluate(['C = rgb(1, 0, 0)', 'D = C'])
    expect(alias).toEqual(color)
  })

  it('refuses a color inside an expression, and a color call inside one', () => {
    const results = evaluate([
      'C = rgb(1, 0, 0)',
      'C + 1',
      '2 * rgb(1, 0, 0)',
      'f(x) = rgb(x, 0, 0)',
      'f(0.5)',
      'if(1 > 0, C, C)',
    ])
    expect(results[1]).toMatchObject({ status: 'invalid', diagnostic: {
      code: 'LANG_COLOR_VALUE', message: '“C” is a color, which cannot be used inside an expression; a row may name it alone, as in D = C.',
      span: { start: 0, end: 1 },
    } })
    expect(results[2]).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_COLOR_VALUE', span: { start: 4, end: 16 } } })
    expect(results[3]).toMatchObject({ status: 'function' })
    expect(results[4]).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_COLOR_VALUE' } })
    expect(results[5]).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_COLOR_VALUE' } })
  })

  it('names the component at fault: out of range or not a number', () => {
    const results = evaluate([
      'rgb(255, 0, 0)',
      'hsv(0, 1, -0.5)',
      'rgb(e1, 0, 0)',
      'rgb(0, [0.1, 0.2], 0)',
      'rgb(0, 1 / 0, 0)',
    ])
    expect(results[0]).toMatchObject({ status: 'invalid', diagnostic: {
      code: 'LANG_COLOR_COMPONENT', span: { start: 4, end: 7 },
      message: 'Color components range from 0 to 1, but this one is 255: divide by 255 for a component written from 0 to 255.',
    } })
    expect(results[1]).toMatchObject({ diagnostic: { code: 'LANG_COLOR_COMPONENT', span: { start: 10, end: 14 } } })
    expect(results[2]).toMatchObject({ diagnostic: { code: 'LANG_COLOR_COMPONENT', message: 'A component of “rgb” must be a number.' } })
    // A list of numbers broadcasts into a list of colors (#415).
    expect(results[3]).toMatchObject({ status: 'valid', valueType: 'colors' })
    // The division by zero fails first, with its own diagnostic.
    expect(results[4]).toMatchObject({ status: 'invalid', diagnostic: { code: 'ALG_SINGULAR' } })
  })

  it('reserves the color functions and checks their three arguments', () => {
    const [declared, short, used] = evaluate(['rgb = 1', 'hsl(1, 2)', 'hsv(x) = x'])
    expect(declared).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_SYNTAX', message: 'The built-in name “rgb” cannot be redefined.' } })
    expect(short).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_SYNTAX' } })
    expect(used).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_SYNTAX' } })
    // `color` itself stays free.
    expect(evaluate(['color = 2'])[0]).toMatchObject({ status: 'valid', inspection: '2' })
  })

  it('has no position: a color row draws nothing and no position applies to it', () => {
    const document = expressionDocument([
      { id: 'c', source: 'C = rgb(0, 0, 1)', positionSource: '(1, 2)' },
      { id: 'p', source: 'P = C.position' },
    ])
    const [color, position] = evaluateDocument(document, vga)
    expect(color.evaluation).toMatchObject({ valueType: 'color', primitive: null })
    expect(position.evaluation).toMatchObject({ status: 'invalid' })
  })

  it('is written rgb(…) with the display decimals, in the panel and in labels', () => {
    const [color] = evaluate(['rgb(1, 1 / 3, 0)'])
    if (color?.status !== 'valid') throw new Error('expected a color')
    expect(formatDisplayValue(color.value, 2)).toBe('rgb(1, 0.33, 0)')
  })

  it('is no bound of a slider', () => {
    const items = evaluateDocument(expressionDocument([
      { id: 'c', source: 'C = rgb(1, 0, 0)' },
      { id: 's', source: 's = 1' },
    ]), vga)
    const control = evaluateScalarControl(
      { mode: 'slider', minimumSource: '0', maximumSource: 'C', stepSource: '0.1', animation: null },
      items, vga.engine, 1,
    )
    expect(control.fields.maximum).toMatchObject({ status: 'invalid' })
    expect(control.status).toBe('invalid')
  })

  it('shows a color row named alone in a label, and refuses one inside an insertion', () => {
    const document = expressionDocument(
      [
        { id: 'c', source: 'C = rgb(1, 0.5, 0)' },
        { id: 'v', source: 'V = e1' },
      ],
      { v: { label: 'color ${C}, twice ${2 * C}' } },
    )
    const label = evaluateAppearanceSources(document, evaluateDocument(document, vga), vga.engine, vga.interpretation)
      .get('v')?.label
    expect(label?.text).toBe('color rgb(1, 0.5, 0), twice ?')
    expect(label?.error).toContain('is a color')
  })
})

describe('lists of colors (#415)', () => {
  const red = { kind: 'color', red: 1, green: 0, blue: 0 }
  const green = { kind: 'color', red: 0, green: 1, blue: 0 }

  it('lists color rows and color calls, as in colors = [C0, C1, C2]', () => {
    const [, , colors] = evaluate(['C0 = rgb(1, 0, 0)', 'C1 = hsv(tau / 3, 1, 1)', 'colors = [C0, C1, rgb(0, 0, 1)]'])
    expect(colors).toMatchObject({
      status: 'valid', valueType: 'colors', primitive: null,
      value: { kind: 'colors', colors: [red, { green: 1 }, { blue: 1 }] },
      inspection: expect.stringMatching(/^\[rgb\(1, 0, 0\), rgb\(.+\), rgb\(0, 0, 1\)\]$/),
    })
  })

  it('broadcasts a color function over lists of numbers, a number applying to every element', () => {
    const [, colors] = evaluate(['N = [0, 0.5, 1]', 'rgb(0, N, 0.4)'])
    expect(colors).toMatchObject({ valueType: 'colors', value: { colors: [{ green: 0 }, { green: 0.5 }, { green: 1, blue: 0.4 }] } })
    const [single] = evaluate(['rgb([1], 0, 0)'])
    expect(single).toMatchObject({ valueType: 'colors', value: { colors: [red] } })
  })

  it('counts all the elements of a list of lists from map, in order', () => {
    const [, , colors] = evaluate(['f(a) = a + [0, 0.25]', 'L = map(f, [0, 0.5])', 'rgb(L, 0, 0)'])
    expect(colors).toMatchObject({ valueType: 'colors', value: { colors: [{ red: 0 }, { red: 0.25 }, { red: 0.5 }, { red: 0.75 }] } })
  })

  it('refuses lists of other lengths, and names the element out of range', () => {
    const [lengths, range] = evaluate(['rgb([0, 1], [0, 0.5, 1], 0)', 'rgb([0, 2], 0, 0)'])
    expect(lengths).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_LIST_LENGTH', message: 'List lengths 2 and 3 are incompatible.' } })
    expect(range).toMatchObject({ status: 'invalid', diagnostic: {
      code: 'LANG_COLOR_COMPONENT', span: { start: 4, end: 10 },
      message: expect.stringMatching(/^List element 1: Color components range from 0 to 1, but this one is 2/),
    } })
  })

  it('takes one color, or several, by index from 0', () => {
    const [, one, two, out, alias] = evaluate([
      'colors = [rgb(1, 0, 0), rgb(0, 1, 0)]', 'colors[1]', 'colors[[1, 0]]', 'colors[2]', 'D = colors',
    ])
    expect(one).toMatchObject({ status: 'valid', valueType: 'color', value: green })
    expect(two).toMatchObject({ valueType: 'colors', value: { colors: [green, red] } })
    expect(out).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_INDEX_RANGE' } })
    expect(alias).toMatchObject({ valueType: 'colors', value: { colors: [red, green] } })
  })

  it('holds colors only, one by element, and is used nowhere else', () => {
    const results = evaluate([
      'C = rgb(1, 0, 0)',
      'L = [C, rgb([0, 1], 0, 0)]',
      '[C, e1]',
      'M = [C, C]',
      '[M, C]',
      'M + 1',
      'C[0]',
      '2 * M[0]',
    ])
    expect(results[1]).toMatchObject({ diagnostic: { code: 'LANG_NESTED_LIST', message: 'List element 1 is a list of colors; nested lists are not supported.' } })
    expect(results[2]).toMatchObject({ diagnostic: { code: 'LANG_COLOR_LIST', span: { start: 4, end: 6 } } })
    expect(results[3]).toMatchObject({ valueType: 'colors' })
    expect(results[4]).toMatchObject({ diagnostic: { code: 'LANG_NESTED_LIST' } })
    expect(results[5]).toMatchObject({ diagnostic: { code: 'LANG_COLOR_VALUE' } })
    expect(results[6]).toMatchObject({ diagnostic: { code: 'LANG_INDEX_TYPE' } })
    expect(results[7]).toMatchObject({ diagnostic: { code: 'LANG_COLOR_VALUE' } })
  })

  it('is written as a list of rgb(…) with the display decimals', () => {
    const [colors] = evaluate(['[rgb(1, 1 / 3, 0), rgb(0, 0, 1)]'])
    if (colors?.status !== 'valid') throw new Error('expected colors')
    expect(formatDisplayValue(colors.value, 2)).toBe('[rgb(1, 0.33, 0), rgb(0, 0, 1)]')
  })
})
