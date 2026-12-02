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

describe('colour rows (#381)', () => {
  it.each([['VGA', vga], ['PGA', pga]] as const)('makes a colour the value of a row, in %s', (_, context) => {
    const [, colour] = evaluate(['t = 0.5', 'C = colorrgb(t, 1, 0.4)'], context)
    expect(colour).toMatchObject({
      status: 'valid', valueType: 'color', value: { kind: 'color', red: 0.5, green: 1, blue: 0.4 },
      inspection: 'rgb(0.5, 1, 0.4)', primitive: null,
    })
  })

  it('builds colours in HSV and HSL from a hue in radians', () => {
    const [hsv, hsl] = evaluate(['colorhsv(tau / 3, 1, 1)', 'colorhsl(0, 1, 0.5)'])
    expect(hsv).toMatchObject({ valueType: 'color', value: { green: 1 } })
    expect(hsl).toMatchObject({ valueType: 'color', value: { red: 1, green: 0, blue: 0 } })
  })

  it('lets a row name a colour alone, as an alias', () => {
    const [colour, alias] = evaluate(['C = colorrgb(1, 0, 0)', 'D = C'])
    expect(alias).toEqual(colour)
  })

  it('refuses a colour inside an expression, and a colour call inside one', () => {
    const results = evaluate([
      'C = colorrgb(1, 0, 0)',
      'C + 1',
      '2 * colorrgb(1, 0, 0)',
      'f(x) = colorrgb(x, 0, 0)',
      'f(0.5)',
      'if(1 > 0, C, C)',
    ])
    expect(results[1]).toMatchObject({ status: 'invalid', diagnostic: {
      code: 'LANG_COLOR_VALUE', message: '“C” is a colour, which cannot be used inside an expression; a row may name it alone, as in D = C.',
      span: { start: 0, end: 1 },
    } })
    expect(results[2]).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_COLOR_VALUE', span: { start: 4, end: 21 } } })
    expect(results[3]).toMatchObject({ status: 'function' })
    expect(results[4]).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_COLOR_VALUE' } })
    expect(results[5]).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_COLOR_VALUE' } })
  })

  it('names the component at fault: out of range, not a number, or a list', () => {
    const results = evaluate([
      'colorrgb(255, 0, 0)',
      'colorhsv(0, 1, -0.5)',
      'colorrgb(e1, 0, 0)',
      'colorrgb(0, [0.1, 0.2], 0)',
      'colorrgb(0, 1 / 0, 0)',
    ])
    expect(results[0]).toMatchObject({ status: 'invalid', diagnostic: {
      code: 'LANG_COLOR_COMPONENT', span: { start: 9, end: 12 },
      message: 'Colour components range from 0 to 1, but this one is 255: divide by 255 for a component written from 0 to 255.',
    } })
    expect(results[1]).toMatchObject({ diagnostic: { code: 'LANG_COLOR_COMPONENT', span: { start: 15, end: 19 } } })
    expect(results[2]).toMatchObject({ diagnostic: { code: 'LANG_COLOR_COMPONENT', message: 'A component of “colorrgb” must be a number.' } })
    expect(results[3]).toMatchObject({ diagnostic: {
      code: 'LANG_COLOR_COMPONENT', message: 'A component of “colorrgb” is a list; a colour takes one number for each component.',
    } })
    // The division by zero fails first, with its own diagnostic.
    expect(results[4]).toMatchObject({ status: 'invalid', diagnostic: { code: 'ALG_SINGULAR' } })
  })

  it('reserves the colour functions and checks their three arguments', () => {
    const [declared, short, used] = evaluate(['colorrgb = 1', 'colorhsl(1, 2)', 'colorhsv(x) = x'])
    expect(declared).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_SYNTAX', message: 'The built-in name “colorrgb” cannot be redefined.' } })
    expect(short).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_SYNTAX' } })
    expect(used).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_SYNTAX' } })
    // `color` itself stays free.
    expect(evaluate(['color = 2'])[0]).toMatchObject({ status: 'valid', inspection: '2' })
  })

  it('has no position: a colour row draws nothing and no position applies to it', () => {
    const document = expressionDocument([
      { id: 'c', source: 'C = colorrgb(0, 0, 1)', positionSource: '(1, 2)' },
      { id: 'p', source: 'P = C.position' },
    ])
    const [colour, position] = evaluateDocument(document, vga)
    expect(colour.evaluation).toMatchObject({ valueType: 'color', primitive: null })
    expect(position.evaluation).toMatchObject({ status: 'invalid' })
  })

  it('is written rgb(…) with the display decimals, in the panel and in labels', () => {
    const [colour] = evaluate(['colorrgb(1, 1 / 3, 0)'])
    if (colour?.status !== 'valid') throw new Error('expected a colour')
    expect(formatDisplayValue(colour.value, 2)).toBe('rgb(1, 0.33, 0)')
  })

  it('is no bound of a slider', () => {
    const items = evaluateDocument(expressionDocument([
      { id: 'c', source: 'C = colorrgb(1, 0, 0)' },
      { id: 's', source: 's = 1' },
    ]), vga)
    const control = evaluateScalarControl(
      { mode: 'slider', minimumSource: '0', maximumSource: 'C', stepSource: '0.1', animation: null },
      items, vga.engine, 1,
    )
    expect(control.fields.maximum).toMatchObject({ status: 'invalid' })
    expect(control.status).toBe('invalid')
  })

  it('shows a colour row named alone in a label, and refuses one inside an insertion', () => {
    const document = expressionDocument(
      [
        { id: 'c', source: 'C = colorrgb(1, 0.5, 0)' },
        { id: 'v', source: 'V = e1' },
      ],
      { v: { label: 'colour ${C}, twice ${2 * C}' } },
    )
    const label = evaluateAppearanceSources(document, evaluateDocument(document, vga), vga.engine, vga.interpretation)
      .get('v')?.label
    expect(label?.text).toBe('colour rgb(1, 0.5, 0), twice ?')
    expect(label?.error).toContain('is a colour')
  })
})
