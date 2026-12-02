import { describe, expect, it } from 'vitest'
import { createVga2Engine } from '../algebra/vgaEngine'
import { resolveItemAppearance, studioColor } from '../components/appearancePalette'
import { DocumentFormatError, parseCanonicalDocument, serializeCanonicalDocument, toCanonicalDocument } from '../document/canonicalDocument'
import { expressionDocument, type ExpressionDocument } from '../document/expressionDocument'
import { rowAppearance } from '../document/expressionFolders'
import {
  folderFragmentDocument,
  parseFolderFragment,
  pasteFolderFragment,
  serializeFolderFragment,
} from '../document/folderFragment'
import { VGA_2D_INTERPRETATION } from '../geometry/vga2Interpretation'
import { collectRenderedPrimitives } from '../visualization/layout'
import { colorRowChoices, colorRowLookup } from './colorRows'
import { evaluateDocument } from './evaluateDocument'

const context = { engine: createVga2Engine(), interpretation: VGA_2D_INTERPRETATION }

function document(colorItemId: string | null = 'c'): ExpressionDocument {
  return expressionDocument(
    [
      { id: 't', source: 't = 0.5' },
      { id: 'c', source: 'C = colorrgb(t, 1, 0.4)' },
      { id: 'u', source: 'colorhsl(0, 1, 0.5)' },
      { id: 'n', source: 'n = 2' },
      { id: 'e', source: 'E = e1' },
    ],
    { e: { style: 'red-3', colorItemId } },
  )
}

const drawnColor = (source: ExpressionDocument) => {
  const evaluated = evaluateDocument(source, context)
  const { rendered } = collectRenderedPrimitives(evaluated, source.appearance, VGA_2D_INTERPRETATION, () => null)
  return rendered.find((entry) => entry.id === 'e')?.color
}

describe('an object coloured by a colour row (#416)', () => {
  it('takes the colour of its row, which a value it depends on changes', () => {
    expect(drawnColor(document())).toBe('rgb(128 255 102)')
    const moved = { ...document(), items: document().items.map((item) => item.id === 't' ? { ...item, source: 't = 0' } : item) }
    expect(drawnColor(moved)).toBe('rgb(0 255 102)')
  })

  it('keeps its row when the row is renamed or loses its name, since it refers to it by identity', () => {
    for (const source of ['D = colorrgb(t, 1, 0.4)', 'colorrgb(t, 1, 0.4)']) {
      const renamed = { ...document(), items: document().items.map((item) => item.id === 'c' ? { ...item, source } : item) }
      expect(drawnColor(renamed)).toBe('rgb(128 255 102)')
    }
  })

  it('falls back to its style, saying why, when the row is gone, invalid, or not a colour', () => {
    const cases: readonly [string | null, string][] = [
      ['gone', 'Its colour row no longer exists: the style is used.'],
      ['n', 'Its colour row is not a colour: the style is used.'],
    ]
    for (const [colorItemId, error] of cases) {
      const source = document(colorItemId)
      const lookup = colorRowLookup(evaluateDocument(source, context))
      expect(resolveItemAppearance(source.appearance.e, 'Vector', 'E', lookup)).toMatchObject({
        color: studioColor('red-3'), colorItemId, colorError: error,
      })
    }
    const broken = { ...document(), items: document().items.map((item) => item.id === 'c' ? { ...item, source: 'C = colorrgb(2, 0, 0)' } : item) }
    const lookup = colorRowLookup(evaluateDocument(broken, context))
    expect(resolveItemAppearance(broken.appearance.e, 'Vector', 'E', lookup).colorError)
      .toBe('Its colour row is invalid: the style is used.')
  })

  it('uses its style without a colour row, or without the document evaluated', () => {
    const lookup = colorRowLookup(evaluateDocument(document(null), context))
    expect(resolveItemAppearance(document(null).appearance.e, 'Vector', 'E', lookup)).toMatchObject({
      color: studioColor('red-3'), colorItemId: null, colorError: null,
    })
    expect(resolveItemAppearance(document().appearance.e, 'Vector', 'E')).toMatchObject({
      color: studioColor('red-3'), colorError: null,
    })
  })

  it('offers the colour rows of the document, by name or by rank', () => {
    expect(colorRowChoices(evaluateDocument(document(), context)).map(({ id, name }) => [id, name]))
      .toEqual([['c', 'C'], ['u', 'Colour row 3']])
  })

  it('takes the colour row of a folder whose Color section overwrites its rows', () => {
    const inFolder = {
      ...document(null),
      items: document(null).items.map((item) => item.id === 'e' ? { ...item, folder: ['F'] } : item),
      folders: [{ path: ['F'], collapsed: false, appearance: { style: 'blue-2', colorItemId: 'u' }, overwrite: ['color' as const] }],
    }
    const item = inFolder.items.find(({ id }) => id === 'e')!
    expect(rowAppearance(inFolder, item, 'Vector')).toMatchObject({ colorItemId: 'u', style: 'blue-2' })
    const withoutRow = { ...inFolder, folders: [{ ...inFolder.folders[0], appearance: { style: 'blue-2' } }] }
    // The folder's colour replaces the row's own colour row too.
    const own = { ...withoutRow, appearance: { e: { colorItemId: 'c' } } }
    expect(rowAppearance(own, item, 'Vector')?.colorItemId).toBeUndefined()
  })
})

describe('colour rows in format 15 (#416)', () => {
  it('stores the colour row of an appearance, and null without one', () => {
    const stored = toCanonicalDocument(document(), 'system')
    expect(stored.formatVersion).toBe(15)
    expect(stored.appearance.e.colorItemId).toBe('c')
    expect(stored.appearance.t.colorItemId).toBeNull()
    expect(parseCanonicalDocument(serializeCanonicalDocument(stored))).toEqual(stored)
  })

  it('keeps a colour row that no longer exists, which falls back at evaluation', () => {
    const stored = toCanonicalDocument(document('gone'), 'system')
    expect(parseCanonicalDocument(serializeCanonicalDocument(stored)).appearance.e.colorItemId).toBe('gone')
  })

  it('refuses an empty or non-text colour row', () => {
    const stored = toCanonicalDocument(document(), 'system')
    for (const colorItemId of ['', 3, true]) {
      const json = JSON.stringify({ ...stored, appearance: { ...stored.appearance, e: { ...stored.appearance.e, colorItemId } } })
      expect(() => parseCanonicalDocument(json)).toThrow(DocumentFormatError)
    }
  })

  it('migrates format 14 appearances, folders included, to no colour row', () => {
    const current = toCanonicalDocument({
      ...document(null),
      folders: [{ path: ['F'], collapsed: false, appearance: { style: 'blue-2' }, overwrite: [] }],
      items: document(null).items.map((item) => item.id === 'e' ? { ...item, folder: ['F'] } : item),
    }, 'system')
    const strip = (appearance: Record<string, unknown>) => {
      const { colorItemId: _row, ...rest } = appearance
      return rest
    }
    const version14 = {
      ...current,
      formatVersion: 14,
      appearance: Object.fromEntries(Object.entries(current.appearance).map(([id, entry]) => [id, strip(entry)])),
      folders: current.folders.map((folder) => folder.appearance ? { ...folder, appearance: strip(folder.appearance) } : folder),
    }
    expect(serializeCanonicalDocument(parseCanonicalDocument(JSON.stringify(version14))))
      .toBe(serializeCanonicalDocument(current))
  })
})

describe('copying a folder with colour rows (#416)', () => {
  const folderDocument = (): ExpressionDocument => ({
    ...expressionDocument(
      [
        { id: 'outside', source: 'O = colorrgb(1, 0, 0)' },
        { id: 'inside', source: 'I = colorrgb(0, 0, 1)', folder: ['F'] },
        { id: 'p', source: 'P = e1', folder: ['F'] },
        { id: 'q', source: 'Q = e2', folder: ['F'] },
      ],
      { p: { colorItemId: 'inside' }, q: { colorItemId: 'outside' } },
    ),
    folders: [{ path: ['F'], collapsed: false, appearance: { colorItemId: 'inside' }, overwrite: [] }],
  })

  it('follows a colour row copied with the folder, and drops one left behind', () => {
    const fragment = folderFragmentDocument(folderDocument(), ['F'])!
    const text = serializeFolderFragment(toCanonicalDocument(fragment, 'system'))
    const { document: parsed } = parseFolderFragment(text)
    const pasted = pasteFolderFragment(expressionDocument([{ id: 'x', source: 'x = 1' }]), parsed, null, ['n1', 'n2', 'n3'])
    if (pasted.status !== 'applied') throw new Error(pasted.reason)
    const appearance = pasted.document.appearance
    expect(appearance.n2.colorItemId).toBe('n1')
    expect(appearance.n3.colorItemId).toBeNull()
    expect(pasted.document.folders?.find((folder) => folder.path[0] === pasted.path[0])?.appearance?.colorItemId).toBe('n1')
  })
})
