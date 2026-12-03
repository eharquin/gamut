import { describe, expect, it } from 'vitest'
import { describeVga2Entity } from '../geometry/vga2Interpretation'
import type { StandardVga2Entity } from '../geometry/vga2Interpretation'
import {
  DEFAULT_OBJECT_STYLES,
  defaultStyleForKind,
  paletteEntry,
  RAMP_ORDER,
  resolveItemAppearance,
  STUDIO_COLORS,
} from './appearancePalette'

const entities: readonly StandardVga2Entity[] = [
  { kind: 'scalar', value: 0, approximated: false },
  { kind: 'vector-2d', x: 1, y: 0, approximated: false },
  { kind: 'bivector-2d', value: 1, approximated: false },
  { kind: 'rotor-2d', scalar: 1, bivector: 0, approximated: false },
  { kind: 'mixed-multivector' },
]

describe('default object styles', () => {
  it('documents every semantic kind the interpretation can produce', () => {
    const documented = DEFAULT_OBJECT_STYLES.map(([kind]) => kind)

    for (const entity of entities) {
      expect(documented).toContain(describeVga2Entity(entity))
    }
    expect(documented).toContain('List')
  })

  it('names a real palette entry for every documented kind', () => {
    for (const [kind, style] of DEFAULT_OBJECT_STYLES) {
      expect(paletteEntry(style), `${kind} uses unknown style ${style}`)
        .toBeDefined()
    }
  })

  it('resolves each documented kind to its documented style', () => {
    for (const [kind, style] of DEFAULT_OBJECT_STYLES) {
      expect(defaultStyleForKind(kind)).toBe(style)
    }
  })

  it('applies the list style to a counted list kind', () => {
    expect(defaultStyleForKind('List (3)')).toBe(defaultStyleForKind('List'))
  })

  it('falls back to a defined style for an unknown kind', () => {
    expect(paletteEntry(defaultStyleForKind('Trivector'))).toBeDefined()
  })
})

describe('resolveItemAppearance', () => {
  it('draws the declared name when no label text is stored', () => {
    const resolved = resolveItemAppearance(undefined, 'Vector', 'V')
    expect(resolved.displayLabel).toBe('V')
    expect(resolved.labelVisible).toBe(false)
  })

  it('keeps stored label text authoritative for editing and drawing', () => {
    const resolved = resolveItemAppearance({ label: 'Velocity' }, 'Vector', 'V')

    expect(resolved.label).toBe('Velocity')
    expect(resolved.displayLabel).toBe('Velocity')
  })

  it('returns to the declared name when label text is cleared', () => {
    const resolved = resolveItemAppearance({ label: '' }, 'Vector', 'V')

    expect(resolved.label).toBe('')
    expect(resolved.displayLabel).toBe('V')
  })
})

describe('style registry', () => {
  it('orders nine hues of six shades', () => {
    expect(RAMP_ORDER).toEqual(['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'neutral'])
    expect(STUDIO_COLORS.map(({ id }) => id)).toEqual(
      RAMP_ORDER.flatMap((ramp) => [1, 2, 3, 4, 5, 6].map((shade) => `${ramp}-${shade}`)),
    )
  })

  it('uses the validated values of the four new hues', () => {
    const hexes = (ramp: string) => STUDIO_COLORS.filter((entry) => entry.ramp === ramp).map(({ hex }) => hex)
    expect(hexes('orange')).toEqual(['#FDE3CF', '#F9C08E', '#F2914A', '#E06A12', '#A84E0D', '#6E3308'])
    expect(hexes('teal')).toEqual(['#CDF1F0', '#93DEDB', '#45C0BB', '#0E9E99', '#0A7470', '#064A48'])
    expect(hexes('purple')).toEqual(['#E9DDFA', '#CDB3F3', '#A47FE6', '#7B4BD0', '#5A339C', '#3A2066'])
    expect(hexes('pink')).toEqual(['#FBDCEF', '#F5ABD7', '#E86AB5', '#CC2E8E', '#9A1F6A', '#651345'])
  })

  it('keeps the values of the five existing hues', () => {
    expect(paletteEntry('red-4')?.hex).toBe('#C30A3A')
    expect(paletteEntry('blue-4')?.hex).toBe('#1482C8')
    expect(paletteEntry('green-4')?.hex).toBe('#0F9D57')
    expect(paletteEntry('yellow-4')?.hex).toBe('#E8A000')
    expect(paletteEntry('neutral-4')?.hex).toBe('#8B93A4')
  })
})

describe('list primitive styles', () => {
  it('draws a list from its points block', () => {
    const resolved = resolveItemAppearance(
      { primitiveStyles: { points: { connection: 'open-polyline', visible: false } } }, 'List (3)', 'P',
    )
    expect(resolved.pointListDisplay).toBe('open-polyline')
    expect(resolved.pointMarkersVisible).toBe(false)
  })

  it('defaults to separate visible markers', () => {
    const resolved = resolveItemAppearance(undefined, 'List (3)', 'P')
    expect(resolved.pointListDisplay).toBe('none')
    expect(resolved.pointMarkersVisible).toBe(true)
  })
})

describe('the orientation of a list of lines (#440)', () => {
  it('starts without ticks, as a single line does, and keeps a stored orientation', () => {
    expect(resolveItemAppearance(undefined, 'List (201)', 'S').linesOrientationVisible).toBe(false)
    expect(resolveItemAppearance(undefined, 'Line', 'L').orientationVisible).toBe(false)
    // A bivector in a list keeps its orientation shown.
    expect(resolveItemAppearance(undefined, 'List (2)', 'B').orientationVisible).toBe(true)
    expect(resolveItemAppearance({ orientationVisible: true }, 'List (2)', 'S').linesOrientationVisible).toBe(true)
    expect(resolveItemAppearance({ primitiveStyles: { lines: { orientationVisible: true } } }, 'List (2)', 'S').linesOrientationVisible).toBe(true)
  })
})

describe('pairing a list of colors with an object (#415)', () => {
  const colors = (n: number) => Array.from({ length: n }, (_, index) => ({ kind: 'color' as const, red: index / 10, green: 0, blue: 0 }))
  const resolve = (n: number, elementCount?: number) =>
    resolveItemAppearance({ colorItemId: 'k' }, 'Point', 'P', () => ({ colors: colors(n) }), elementCount)

  it('colors a list element by element when the lengths match', () => {
    const resolved = resolve(3, 3)
    expect(resolved.elementColors).toEqual(['rgb(0 0 0)', 'rgb(26 0 0)', 'rgb(51 0 0)'])
    expect(resolved.colorError).toBeNull()
  })

  it('colors the whole object with one color, list or not', () => {
    expect(resolve(1, 5)).toMatchObject({ color: 'rgb(0 0 0)', elementColors: null, colorError: null })
    expect(resolve(1)).toMatchObject({ color: 'rgb(0 0 0)', elementColors: null, colorError: null })
  })

  it('spreads fewer colors along the elements as a gradient, the first and the last at the ends', () => {
    // Stops 0, 0.1 and 0.2 of red on elements 0, 2 and 4; the others are mixed.
    expect(resolve(3, 5).elementColors).toEqual(['rgb(0 0 0)', 'rgb(13 0 0)', 'rgb(26 0 0)', 'rgb(38 0 0)', 'rgb(51 0 0)'])
    expect(resolve(2, 4)).toMatchObject({ colorError: null })
  })

  it('draws a list of more than 64 elements in 64 bands of colors', () => {
    const gradient = () => ({ colors: [{ kind: 'color' as const, red: 0, green: 0, blue: 0 }, { kind: 'color' as const, red: 1, green: 1, blue: 1 }] })
    const long = resolveItemAppearance({ colorItemId: 'k' }, 'Point', 'P', gradient, 1000).elementColors!
    expect(long).toHaveLength(1000)
    expect(new Set(long).size).toBe(64)
    // Each band is a run of consecutive elements.
    expect(long.filter((color, index) => index > 0 && color !== long[index - 1])).toHaveLength(63)
    expect(new Set(resolveItemAppearance({ colorItemId: 'k' }, 'Point', 'P', gradient, 64).elementColors).size).toBe(64)
  })

  it('gives the style back for more colors than elements, naming both', () => {
    const style = resolveItemAppearance(undefined, 'Point', 'P').color
    expect(resolve(4, 3)).toMatchObject({
      color: style, elementColors: null,
      colorError: 'Its color row has 4 colors for 3 elements: the style is used.',
    })
    expect(resolve(2).colorError).toBe('Its color row has 2 colors for one object: the style is used.')
  })
})
