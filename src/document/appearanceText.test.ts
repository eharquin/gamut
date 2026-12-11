import { describe, expect, it } from 'vitest'
import { appearanceLines, folderPathText, parseAppearanceValue, parseFolderPathText } from './appearanceText'

const DEFAULTS = { style: 'blue-4', orientationVisible: true, linesOrientationVisible: false }
const STYLES = new Set(['blue-4', 'red-5'])
const byId = (itemId: string) => `row ${itemId}`

describe('appearance settings as key: value lines (#491)', () => {
  it('writes only the settings that differ from their defaults, in the order of the menu', () => {
    expect(appearanceLines({
      visible: true,
      labelVisible: true,
      pointStyle: 'square',
      pointSizeSource: '2 + t',
      strokeStyle: 'solid',
      style: 'blue-4',
      opacitySource: '',
      colorItemId: null,
    }, DEFAULTS, byId)).toEqual(['pointStyle: square', 'pointSizeSource: 2 + t', 'labelVisible: true'])
    expect(appearanceLines(undefined, DEFAULTS, byId)).toEqual([])
  })

  it('takes the defaults of the kind for the color and the orientation', () => {
    expect(appearanceLines({ style: 'red-5', orientationVisible: true }, DEFAULTS, byId)).toEqual(['style: red-5'])
    expect(appearanceLines({ orientationVisible: false }, DEFAULTS, byId)).toEqual(['orientationVisible: false'])
    // A list's lines follow the row's orientation unless they set their own.
    expect(appearanceLines({ orientationVisible: false, primitiveStyles: { lines: { orientationVisible: false } } }, DEFAULTS, byId))
      .toEqual(['orientationVisible: false'])
    expect(appearanceLines({ primitiveStyles: { lines: { orientationVisible: true }, points: { fill: true } } }, DEFAULTS, byId))
      .toEqual(['primitiveStyles.points.fill: true', 'primitiveStyles.lines.orientationVisible: true'])
    // Read back from a graph, every setting is written: an orientation equal to
    // its kind's default is not a setting of the lines (#594).
    expect(appearanceLines({ orientationVisible: true, primitiveStyles: { lines: { orientationVisible: false } } }, DEFAULTS, byId))
      .toEqual([])
    // For a list of lines, whose kind draws no orientation, a row orientation
    // turned on carries to its lines, and lines turned on alone are written.
    const LINES = { ...DEFAULTS, orientationVisible: false, linesOrientationVisible: false }
    expect(appearanceLines({ orientationVisible: true, primitiveStyles: { lines: { orientationVisible: true } } }, LINES, byId))
      .toEqual(['orientationVisible: true'])
    expect(appearanceLines({ orientationVisible: false, primitiveStyles: { lines: { orientationVisible: true } } }, LINES, byId))
      .toEqual(['primitiveStyles.lines.orientationVisible: true'])
    // Without a color of its kind, as for a folder, a stored color is written.
    expect(appearanceLines({ style: 'blue-4' }, { ...DEFAULTS, style: null }, byId)).toEqual(['style: blue-4'])
  })

  it('names the color row by the name it is given', () => {
    expect(appearanceLines({ colorItemId: 'item-3' }, DEFAULTS, byId)).toEqual(['colorItemId: row item-3'])
  })

  it('reads each kind of value, an empty one as the default', () => {
    const read = (key: string, value: string) => parseAppearanceValue(key, value, STYLES, (name) => name === 'C' ? 'item-3' : null)
    expect(read('visible', 'false')).toEqual({ value: false })
    expect(read('visible', 'no')).toEqual({ error: '“visible” is true or false.' })
    expect(read('pointStyle', 'ring')).toEqual({ value: 'ring' })
    expect(read('pointStyle', 'star')).toEqual({ error: '“pointStyle” is one of dot, ring, cross, plus, square, diamond.' })
    expect(read('pointStyle', '')).toEqual({ value: undefined })
    expect(read('style', 'red-5')).toEqual({ value: 'red-5' })
    expect(read('style', 'purple-9')).toEqual({ error: 'Unknown color “purple-9”.' })
    expect(read('colorItemId', 'C')).toEqual({ value: 'item-3' })
    expect(read('colorItemId', 'D')).toEqual({ error: 'No row is named “D”.' })
    expect(read('label', 'A: ${x}')).toEqual({ value: 'A: ${x}' })
    expect(read('strokeWidthSource', '')).toEqual({ value: undefined })
    expect(read('colour', 'red')).toEqual({ error: 'Unknown setting “colour”.' })
  })
})

describe('folder paths as text (#491)', () => {
  it('escapes a / and a \\ inside a name', () => {
    expect(folderPathText(['Curves', 'G'])).toBe('Curves/G')
    expect(folderPathText(['x/y', 'a\\b'])).toBe('x\\/y/a\\\\b')
    expect(parseFolderPathText('x\\/y/a\\\\b')).toEqual(['x/y', 'a\\b'])
  })

  it('keeps a \\ that escapes nothing', () => {
    expect(parseFolderPathText('a\\b')).toEqual(['a\\b'])
  })

  it('is the top level when empty, and refuses empty names and deep paths', () => {
    expect(parseFolderPathText('')).toEqual([])
    expect(parseFolderPathText('a/')).toBe('A folder name cannot be empty.')
    expect(parseFolderPathText('1/2/3/4/5/6/7/8/9')).toBe('Folders may be nested at most 8 levels deep.')
  })
})
