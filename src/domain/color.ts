/**
 * A color value (#381): red, green and blue on the 0–1 scale of the
 * language, whatever space it was written in. It belongs to no algebra and
 * has no arithmetic; a row's value can be one.
 */
export type OwnedColor = Readonly<{
  kind: 'color'
  red: number
  green: number
  blue: number
}>

/** The color spaces of the language, by function name. */
export const COLOR_FUNCTIONS = ['rgb', 'hsv', 'hsl'] as const
export type ColorFunctionName = (typeof COLOR_FUNCTIONS)[number]

export const isColorFunction = (name: string): name is ColorFunctionName =>
  (COLOR_FUNCTIONS as readonly string[]).includes(name)

export type ColorResult =
  | Readonly<{ ok: true; color: OwnedColor }>
  /** `component` is the index of the argument at fault. */
  | Readonly<{ ok: false; component: number; message: string }>

const TAU = 2 * Math.PI
const unit = (value: number) => (value === 0 ? 0 : value)

function ownedColor(red: number, green: number, blue: number): OwnedColor {
  return Object.freeze({ kind: 'color' as const, red: unit(red), green: unit(green), blue: unit(blue) })
}

/**
 * The color that `rgb`, `hsv` or `hsl` builds from its three
 * components. Every component but the hue ranges from 0 to 1, and one
 * outside is an error that says so; the hue is in radians and wraps.
 */
export function colorFrom(name: ColorFunctionName, components: readonly number[]): ColorResult {
  for (let index = 0; index < components.length; index += 1) {
    if (!Number.isFinite(components[index])) {
      return { ok: false, component: index, message: 'A color component must be finite.' }
    }
  }
  const ranged = name === 'rgb' ? [0, 1, 2] : [1, 2]
  for (const index of ranged) {
    const value = components[index]
    if (value < 0 || value > 1) {
      return {
        ok: false,
        component: index,
        message: value > 1 && name === 'rgb'
          ? `Color components range from 0 to 1, but this one is ${value}: divide by 255 for a component written from 0 to 255.`
          : `Color components range from 0 to 1, but this one is ${value}.`,
      }
    }
  }
  const [first, second, third] = components
  if (name === 'rgb') return { ok: true, color: ownedColor(first, second, third) }
  // The hue in radians, as the trigonometric functions take angles, wrapped
  // to one turn and read in sixths of it.
  const sector = (((first % TAU) + TAU) % TAU) / TAU * 6
  const [red, green, blue] = name === 'hsv'
    ? hsvToRgb(sector, second, third)
    : hslToRgb(sector, second, third)
  return { ok: true, color: ownedColor(red, green, blue) }
}

/** HSV to RGB, with the hue in sixths of a turn, from 0 to 6. */
function hsvToRgb(sector: number, saturation: number, value: number): readonly [number, number, number] {
  const chroma = value * saturation
  return withChroma(sector, chroma, value - chroma)
}

/** HSL to RGB, with the hue in sixths of a turn, from 0 to 6. */
function hslToRgb(sector: number, saturation: number, lightness: number): readonly [number, number, number] {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  return withChroma(sector, chroma, lightness - chroma / 2)
}

function withChroma(sector: number, chroma: number, offset: number): readonly [number, number, number] {
  const second = chroma * (1 - Math.abs((sector % 2) - 1))
  const [red, green, blue] =
    sector < 1 ? [chroma, second, 0]
      : sector < 2 ? [second, chroma, 0]
        : sector < 3 ? [0, chroma, second]
          : sector < 4 ? [0, second, chroma]
            : sector < 5 ? [second, 0, chroma]
              : [chroma, 0, second]
  // Rounding may leave a component a hair outside the range.
  const clamp = (component: number) => Math.min(1, Math.max(0, component + offset))
  return [clamp(red), clamp(green), clamp(blue)]
}

/** A color as the language writes it: `rgb(1, 0.5, 0)`, each component formatted by `format`. */
export function inspectColor(color: OwnedColor, format: (value: number) => string = String): string {
  return `rgb(${format(color.red)}, ${format(color.green)}, ${format(color.blue)})`
}

/** The color of a CSS hexadecimal `#rrggbb` or `#rgb`, such as a palette swatch, or null. */
export function colorFromHex(hex: string): OwnedColor | null {
  const digits = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())?.[1]
  if (!digits) return null
  const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits
  const byte = (index: number) => parseInt(full.slice(index, index + 2), 16) / 255
  return ownedColor(byte(0), byte(2), byte(4))
}

/** Whether two colors show the same, on the 0–255 scale of CSS. */
export function sameDisplayedColor(a: OwnedColor, b: OwnedColor): boolean {
  const byte = (component: number) => Math.round(component * 255)
  return byte(a.red) === byte(b.red) && byte(a.green) === byte(b.green) && byte(a.blue) === byte(b.blue)
}

/** A color for CSS, on the 0–255 scale. */
export function cssColor(color: OwnedColor): string {
  const byte = (component: number) => Math.round(component * 255)
  return `rgb(${byte(color.red)} ${byte(color.green)} ${byte(color.blue)})`
}

/**
 * The three components of a color in a space, as `rgb`, `hsv` or `hsl`
 * takes them: the hue in radians from 0 to 2π, every other component from
 * 0 to 1. Building the color back from them gives it again, to rounding.
 */
export function colorComponents(color: OwnedColor, space: ColorFunctionName): readonly [number, number, number] {
  const { red, green, blue } = color
  if (space === 'rgb') return [red, green, blue]
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const chroma = max - min
  const sector = chroma === 0 ? 0
    : max === red ? (((green - blue) / chroma) % 6 + 6) % 6
      : max === green ? (blue - red) / chroma + 2
        : (red - green) / chroma + 4
  const hue = unit((sector / 6) * TAU % TAU)
  if (space === 'hsv') return [hue, unit(max === 0 ? 0 : chroma / max), max]
  const lightness = (max + min) / 2
  const saturation = chroma === 0 ? 0 : chroma / (1 - Math.abs(2 * lightness - 1))
  return [hue, unit(Math.min(1, saturation)), lightness]
}

/**
 * A list of colors (#415): a row's value, built by a list of colors, by a
 * color function over list components, or by indexing another list of
 * colors. Like one color, it has no arithmetic.
 */
export type OwnedColorList = Readonly<{
  kind: 'colors'
  colors: readonly OwnedColor[]
}>

export function ownedColorList(colors: readonly OwnedColor[]): OwnedColorList {
  return Object.freeze({ kind: 'colors' as const, colors: Object.freeze([...colors]) })
}

/** A list of colors as the language writes it: `[rgb(1, 0, 0), rgb(0, 1, 0)]`. */
export function inspectColorList(list: OwnedColorList, format: (value: number) => string = String): string {
  return `[${list.colors.map((color) => inspectColor(color, format)).join(', ')}]`
}

/**
 * The most swatches a strip shows, and the most colors a list object is drawn
 * in (#415): a longer list shows colors taken evenly along it.
 */
export const COLOR_STRIP_BANDS = 64

/** The color a fraction `t` of the way from `a` to `b`, mixed in RGB. */
export function mixColors(a: OwnedColor, b: OwnedColor, t: number): OwnedColor {
  return ownedColor(
    a.red + (b.red - a.red) * t,
    a.green + (b.green - a.green) * t,
    a.blue + (b.blue - a.blue) * t,
  )
}

/**
 * The colors of `count` elements from a list of colors (#415): one each when
 * the lengths match; fewer colors are stops spaced evenly along the
 * elements, the first on the first element and the last on the last, and the
 * elements between two stops take a color mixed between them in RGB.
 */
export function spreadColors(colors: readonly OwnedColor[], count: number): readonly OwnedColor[] {
  if (colors.length === count) return colors
  if (count === 1) return [colors[0]]
  return Array.from({ length: count }, (_, index) => {
    const at = index * (colors.length - 1) / (count - 1)
    const stop = Math.min(Math.floor(at), colors.length - 2)
    return mixColors(colors[stop], colors[stop + 1], at - stop)
  })
}

/**
 * The colors of a list drawn in at most `bands` colors (#415): beyond, the
 * elements fall in `bands` runs of consecutive elements, each drawn in the
 * color of the element at its middle. A run of one color draws as one path,
 * which keeps a long list fast to draw; the eye does not tell 64 steps of a
 * gradient from a continuous one.
 */
export function bandColors<T>(colors: readonly T[], bands = COLOR_STRIP_BANDS): readonly T[] {
  const count = colors.length
  if (count <= bands) return colors
  return colors.map((_, index) => {
    const band = Math.floor(index * bands / count)
    return colors[Math.min(count - 1, Math.floor((band + 0.5) * count / bands))]
  })
}

/**
 * A CSS background image showing a list of colors as a strip of equal
 * swatches, side by side, or `none` for an empty list. A color may be given
 * as a CSS color already.
 */
export function cssColorStrip(colors: readonly (OwnedColor | string)[]): string {
  if (colors.length === 0) return 'none'
  const bands = Math.min(colors.length, COLOR_STRIP_BANDS)
  const width = 100 / bands
  const stops = Array.from({ length: bands }, (_, band) => {
    const color = colors[Math.floor(band * colors.length / bands)]
    return `${typeof color === 'string' ? color : cssColor(color)} ${Number((band * width).toFixed(3))}% ${Number(((band + 1) * width).toFixed(3))}%`
  })
  return `linear-gradient(to right, ${stops.join(', ')})`
}
