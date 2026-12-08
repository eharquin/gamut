import { describe, expect, it } from 'vitest'
import { expressionDocument, type ExpressionDocument } from './expressionDocument'
import { graphText, parseGraphText, type GraphTextContext } from './graphText'

const VGA = expressionDocument([])
const CONTEXT: GraphTextContext = {
  algebras: [
    { name: 'VGA', algebra: VGA.algebra, interpretation: VGA.interpretation, visualizerId: 'org.multivector.vga-2d' },
    {
      name: 'PGA',
      algebra: { algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: {} },
      interpretation: { interpretationId: 'org.multivector.pga-2d', interpretationVersion: 1 },
      visualizerId: 'org.multivector.pga-2d',
    },
  ],
  styles: new Set(['blue-4', 'red-5', 'green-3']),
  defaultsOf: () => ({ style: 'blue-4', orientationVisible: true, linesOrientationVisible: false }),
}

function idsFrom(start: number) {
  let next = start
  return () => `new-${next++}`
}

const graph = (): ExpressionDocument => ({
  ...expressionDocument(
    [
      { id: 'a', source: 'A = vector(1, 2)', folder: ['Curves', 'G'] },
      { id: 'n', kind: 'annotation', source: ' A note,\n on two lines' },
      { id: 't', source: 't = 0.5', control: { mode: 'slider', minimumSource: '', maximumSource: '2', stepSource: '', animation: null } },
      { id: 'c', source: 'C = rgb(1, 0, 0)' },
      { id: 'e', source: '' },
    ],
    { a: { pointStyle: 'square', labelVisible: true, colorItemId: 'c' } },
  ),
  view: { ...VGA.view, display: { ...VGA.view.display, decimalPlaces: 2 } },
  folders: [
    { path: ['Curves'], collapsed: true },
    { path: ['Curves', 'G'], collapsed: false },
    { path: ['Empty'], collapsed: false },
  ],
})

const TEXT = [
  '@algebra: VGA',
  '@view.display.decimalPlaces: 2',
  '@folder Curves',
  '  collapsed: true',
  '@folder Empty',
  '',
  'A = vector(1, 2)',
  '  colorItemId: C',
  '  pointStyle: square',
  '  labelVisible: true',
  '  folder: Curves/G',
  '" A note,',
  '  " on two lines',
  't = 0.5',
  '  control.maximumSource: 2',
  '  control.animation: none',
  'C = rgb(1, 0, 0)',
].join('\n')

describe('a graph as text (#491)', () => {
  it('writes the algebra, the view, the folders and the rows with what differs from the defaults', () => {
    const { text, lines } = graphText(graph(), CONTEXT)
    expect(text).toBe(TEXT)
    expect(lines.get('a')).toBe(7)
    expect(lines.get('n')).toBe(12)
    // An empty row has no line.
    expect(lines.has('e')).toBe(false)
  })

  it('reads back what it writes, keeping the identities of the rows', () => {
    const parsed = parseGraphText(TEXT, graph(), CONTEXT, idsFrom(1))
    expect(parsed.status).toBe('valid')
    if (parsed.status !== 'valid') return
    const { items, appearance, folders, view } = parsed.document
    expect(items.map(({ id }) => id)).toEqual(['a', 'n', 't', 'c'])
    expect(items).toEqual(graph().items.filter(({ id }) => id !== 'e'))
    expect(appearance).toEqual(graph().appearance)
    expect(folders).toEqual(graph().folders)
    // A view that never set its lock reads back unlocked.
    expect(view).toEqual({ ...graph().view, viewportLocked: false })
    expect(graphText(parsed.document, CONTEXT).text).toBe(TEXT)
  })

  it('takes the default of a deleted line, and keeps the identity of an edited row', () => {
    const parsed = parseGraphText([
      'A = vector(3, 4)',
      '  pointStyle: square',
      'B = A + A',
    ].join('\n'), graph(), CONTEXT, idsFrom(1))
    if (parsed.status !== 'valid') throw new Error(JSON.stringify(parsed.errors))
    const { items, appearance, folders, view, algebra } = parsed.document
    // A row with a new source takes an unmatched identity in order; a new row gets a new one.
    expect(items.map(({ id, source }) => [id, source])).toEqual([['a', 'A = vector(3, 4)'], ['n', 'B = A + A']])
    expect(items[1].kind).toBeUndefined()
    expect(appearance).toEqual({ a: { pointStyle: 'square' } })
    expect(folders).toBeUndefined()
    expect(view.display.decimalPlaces).toBe(4)
    // Without an @algebra line, the algebra is kept.
    expect(algebra.algebraId).toBe('org.multivector.vga')
  })

  it('switches the algebra and creates the folders it names', () => {
    const parsed = parseGraphText([
      '@algebra: pga',
      'A = (1, 2)',
      '  folder: X/Y\\/Z',
      'B = (2, 1)',
      'C = (0, 0)',
      '  folder: X',
    ].join('\n'), graph(), CONTEXT, idsFrom(1))
    if (parsed.status !== 'valid') throw new Error(JSON.stringify(parsed.errors))
    const { document } = parsed
    expect(document.algebra.algebraId).toBe('org.multivector.pga')
    expect(document.view.visualizerId).toBe('org.multivector.pga-2d')
    expect(document.folders?.map(({ path }) => path)).toEqual([['X'], ['X', 'Y/Z']])
    // The rows of a folder are brought together, at its first row.
    expect(document.items.map(({ source }) => source)).toEqual(['A = (1, 2)', 'C = (0, 0)', 'B = (2, 1)'])
  })

  it('keeps the view when the edit did not change its lines', () => {
    const moved: ExpressionDocument = { ...graph(), view: { ...graph().view, viewport: { kind: 'two-dimensional', centerX: 5, centerY: 0, zoom: 72 } } }
    // The text was written before the canvas moved; only a row changed.
    const edited = TEXT.replace('t = 0.5', 't = 0.75')
    const parsed = parseGraphText(edited, moved, CONTEXT, idsFrom(1), TEXT)
    if (parsed.status !== 'valid') throw new Error(JSON.stringify(parsed.errors))
    expect(parsed.document.view.viewport).toEqual({ kind: 'two-dimensional', centerX: 5, centerY: 0, zoom: 72 })
    // An edit of the view's lines is applied.
    const zoomed = parseGraphText(edited.replace('@view.display.decimalPlaces: 2', '@view.viewport.zoom: 100'), moved, CONTEXT, idsFrom(1), TEXT)
    if (zoomed.status !== 'valid') throw new Error(JSON.stringify(zoomed.errors))
    expect(zoomed.document.view.viewport).toEqual({ kind: 'two-dimensional', centerX: 0, centerY: 0, zoom: 100 })
  })

  it('writes and reads the lock of the canvas view (#521)', () => {
    const locked: ExpressionDocument = { ...graph(), view: { ...graph().view, viewportLocked: true } }
    const { text } = graphText(locked, CONTEXT)
    expect(text.split('\n').slice(0, 3)).toEqual(['@algebra: VGA', '@view.viewportLocked: true', '@view.display.decimalPlaces: 2'])
    const unlocked = parseGraphText(text.replace('@view.viewportLocked: true\n', ''), locked, CONTEXT, idsFrom(1))
    if (unlocked.status !== 'valid') throw new Error(JSON.stringify(unlocked.errors))
    expect(unlocked.document.view.viewportLocked).toBe(false)
  })

  it('reads the settings of folders', () => {
    const parsed = parseGraphText([
      '@folder F',
      '  overwrite: line, color',
      '  strokeStyle: dashed',
      'A = 1',
      '  folder: F',
    ].join('\n'), graph(), CONTEXT, idsFrom(1))
    if (parsed.status !== 'valid') throw new Error(JSON.stringify(parsed.errors))
    expect(parsed.document.folders).toEqual([
      { path: ['F'], collapsed: false, overwrite: ['color', 'line'], appearance: { strokeStyle: 'dashed' } },
    ])
  })

  it('names the error of each invalid line', () => {
    expect(parseGraphText([
      '  pointStyle: ring',
      '@algebra: CGA',
      '@view.display.decimalPlaces: 20',
      '@zoom: 2',
      'A = 1',
      '  pointStyle: star',
      '  visible: false',
      '  visible: true',
      '  just text',
      '  " not a note',
      '  folder: a//b',
      '  control.animation.durationSeconds: 0',
      '  colorItemId: Nobody',
      '@folder',
      '@folder F',
      '  overwrite: everything',
    ].join('\n'), graph(), CONTEXT, idsFrom(1))).toEqual({
      status: 'invalid',
      errors: [
        { line: 1, message: 'An indented line belongs to the row or the folder above it.' },
        { line: 2, message: '“@algebra” is one of VGA, PGA.' },
        { line: 3, message: '“@view.display.decimalPlaces” is a whole number from 0 through 15.' },
        { line: 4, message: 'Unknown graph setting “@zoom”.' },
        { line: 6, message: '“pointStyle” is one of dot, ring, cross, plus, square, diamond.' },
        { line: 8, message: '“visible” is already set above.' },
        { line: 9, message: 'Write a setting as “key: value”.' },
        { line: 10, message: 'Only a note continues on a line that starts with ".' },
        { line: 11, message: 'A folder name cannot be empty.' },
        { line: 12, message: '“control.animation.durationSeconds” is a number of seconds above 0.' },
        { line: 13, message: 'No row is named “Nobody”.' },
        { line: 14, message: 'Name the folder: @folder Curves/G.' },
        { line: 16, message: '“overwrite” lists sections among color, point, ideal-point, vector, line, bivector.' },
      ],
    })
  })
})
