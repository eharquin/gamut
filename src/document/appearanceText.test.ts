import { describe, expect, it } from 'vitest'
import { appearanceText, folderPathText, parseAppearanceText, parseFolderPathText } from './appearanceText'

const DEFAULTS = { style: 'blue-4', orientationVisible: true, linesOrientationVisible: false }
const STYLES = new Set(['blue-4', 'red-5', 'green-3'])

describe('appearance text (#491)', () => {
  it('writes only the settings that differ from their defaults, then the folder', () => {
    expect(appearanceText({
      visible: true,
      labelVisible: true,
      pointStyle: 'square',
      pointSizeSource: '2 + t',
      strokeStyle: 'solid',
      style: 'blue-4',
      opacitySource: '',
      colorItemId: null,
    }, ['Curves', 'G'], DEFAULTS)).toBe([
      'pointStyle: square',
      'pointSizeSource: 2 + t',
      'labelVisible: true',
      'folder: Curves/G',
    ].join('\n'))
    expect(appearanceText(undefined, [], DEFAULTS)).toBe('')
  })

  it('takes the defaults of the kind for the color and the orientation', () => {
    expect(appearanceText({ style: 'red-5', orientationVisible: true }, [], DEFAULTS)).toBe('style: red-5')
    expect(appearanceText({ orientationVisible: false }, [], DEFAULTS)).toBe('orientationVisible: false')
    // A list's lines follow the row's orientation unless they set their own.
    expect(appearanceText({ orientationVisible: false, primitiveStyles: { lines: { orientationVisible: false } } }, [], DEFAULTS))
      .toBe('orientationVisible: false')
    expect(appearanceText({ primitiveStyles: { lines: { orientationVisible: true }, points: { fill: true } } }, [], DEFAULTS))
      .toBe('primitiveStyles.points.fill: true\nprimitiveStyles.lines.orientationVisible: true')
  })

  it('reads back what it writes', () => {
    const appearance = {
      visible: false,
      style: 'red-5',
      label: 'A: ${x}',
      labelAnchor: 'top-left' as const,
      strokeWidthSource: 'w / 2',
      primitiveStyles: { points: { connection: 'closed-loop' as const, fillOpacitySource: '40' } },
    }
    const text = appearanceText(appearance, ['a/b', 'c\\d'], DEFAULTS)
    expect(parseAppearanceText(text, STYLES)).toEqual({ status: 'valid', appearance, folder: ['a/b', 'c\\d'] })
  })

  it('ignores blank lines and spaces around keys and values', () => {
    expect(parseAppearanceText('\n  pointStyle :  ring  \n\nfolder:\n', STYLES))
      .toEqual({ status: 'valid', appearance: { pointStyle: 'ring' }, folder: [] })
  })

  it('takes an empty value as the default', () => {
    expect(parseAppearanceText('label:\nstyle:\npointSizeSource:', STYLES))
      .toEqual({ status: 'valid', appearance: {}, folder: [] })
  })

  it('names the error of each invalid line', () => {
    expect(parseAppearanceText([
      'pointStyle: star',
      'visible: yes',
      'colour: red',
      'just text',
      'style: purple-9',
      'labelOnly: true',
      'labelOnly: false',
      'folder: a//b',
    ].join('\n'), STYLES)).toEqual({
      status: 'invalid',
      errors: [
        { line: 1, message: '“pointStyle” is one of dot, ring, cross, plus, square, diamond.' },
        { line: 2, message: '“visible” is true or false.' },
        { line: 3, message: 'Unknown setting “colour”.' },
        { line: 4, message: 'Write a setting as “key: value”.' },
        { line: 5, message: 'Unknown color “purple-9”.' },
        { line: 7, message: '“labelOnly” is already set above.' },
        { line: 8, message: 'A folder name cannot be empty.' },
      ],
    })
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
