import { studioColor } from '../components/appearancePalette'

/**
 * The accent of the interface, a per-browser preference. By default the
 * interface is drawn in ink, without a hue of its own, so that colour belongs
 * to the objects of the figure; a hue of the palette can be chosen instead.
 */
export const INTERFACE_ACCENTS = [
  'none',
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
] as const

export type InterfaceAccent = (typeof INTERFACE_ACCENTS)[number]

export const DEFAULT_INTERFACE_ACCENT: InterfaceAccent = 'none'

export function isInterfaceAccent(value: unknown): value is InterfaceAccent {
  return (INTERFACE_ACCENTS as readonly unknown[]).includes(value)
}

/**
 * The tone of each ramp that stands as accent on a light ground: the lightest
 * one that keeps white text and thin strokes legible (red, blue, purple and
 * pink reach it one tone earlier than the others).
 */
const LIGHT_TONE: Readonly<Record<Exclude<InterfaceAccent, 'none'>, number>> = {
  red: 4,
  orange: 5,
  yellow: 5,
  green: 5,
  teal: 5,
  blue: 4,
  purple: 4,
  pink: 4,
}

/**
 * The custom properties index.css derives the accent tokens from, for both
 * themes; empty for `none`, whose ink tokens are the stylesheet's own.
 */
export function accentTokens(accent: InterfaceAccent): Readonly<Record<string, string>> {
  if (accent === 'none') return {}
  const tone = LIGHT_TONE[accent]
  const color = (index: number) => studioColor(`${accent}-${index}`)
  return {
    '--accent-light': color(tone),
    '--accent-light-strong': color(Math.min(tone + 1, 6)),
    '--accent-light-border': color(2),
    '--accent-light-tint': color(1),
    '--accent-dark': color(3),
    '--accent-dark-strong': color(2),
  }
}

/** The names of the custom properties `accentTokens` may set. */
export const ACCENT_TOKEN_NAMES: readonly string[] = Object.freeze(Object.keys(accentTokens('blue')))
