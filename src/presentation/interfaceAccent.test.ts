import { describe, expect, it } from 'vitest'
import { studioColor } from '../components/appearancePalette'
import {
  ACCENT_TOKEN_NAMES,
  DEFAULT_INTERFACE_ACCENT,
  INTERFACE_ACCENTS,
  accentTokens,
  isInterfaceAccent,
} from './interfaceAccent'

describe('interface accent', () => {
  it('defaults to the ink interface, without a hue', () => {
    expect(DEFAULT_INTERFACE_ACCENT).toBe('none')
    expect(accentTokens('none')).toEqual({})
  })

  it('offers the eight hues of the palette, not its neutral ramp', () => {
    expect(INTERFACE_ACCENTS).toEqual([
      'none', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink',
    ])
    expect(isInterfaceAccent('neutral')).toBe(false)
    expect(isInterfaceAccent('teal')).toBe(true)
    expect(isInterfaceAccent(undefined)).toBe(false)
  })

  it('takes every token from the ramp of the chosen hue', () => {
    expect(accentTokens('blue')).toEqual({
      '--accent-light': studioColor('blue-4'),
      '--accent-light-strong': studioColor('blue-5'),
      '--accent-light-border': studioColor('blue-2'),
      '--accent-light-tint': studioColor('blue-1'),
      '--accent-dark': studioColor('blue-3'),
      '--accent-dark-strong': studioColor('blue-2'),
    })
    // Yellow is too light at tone 4 to carry white text on a light ground.
    expect(accentTokens('yellow')['--accent-light']).toBe(studioColor('yellow-5'))
  })

  it('sets the same properties for every hue', () => {
    for (const accent of INTERFACE_ACCENTS.filter((candidate) => candidate !== 'none')) {
      expect(Object.keys(accentTokens(accent))).toEqual(ACCENT_TOKEN_NAMES)
    }
  })
})
