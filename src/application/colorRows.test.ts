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
      { id: 'c', source: 'C = rgb(t, 1, 0.4)' },
      { id: 'u', source: 'hsl(0, 1, 0.5)' },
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

describe('an object colored by a color row (#416)', () => {
  it('takes the color of its row, which a value it depends on changes', () => {
    expect(drawnColor(document())).toBe('rgb(128 255 102)')
    const moved = { ...document(), items: document().items.map((item) => item.id === 't' ? { ...item, source: 't = 0' } : item) }
    expect(drawnColor(moved)).toBe('rgb(0 255 102)')
  })

  it('keeps its row when the row is renamed or loses its name, since it refers to it by identity', () => {
    for (const source of ['D = rgb(t, 1, 0.4)', 'rgb(t, 1, 0.4)']) {
      const renamed = { ...document(), items: document().items.map((item) => item.id === 'c' ? { ...item, source } : item) }
      expect(drawnColor(renamed)).toBe('rgb(128 255 102)')
    }
  })

  it('falls back to its style, saying why, when the row is gone, invalid, or not a color', () => {
    const cases: readonly [string | null, string][] = [
      ['gone', 'Its color row no longer exists: the style is used.'],
      ['n', 'Its color row is not a color: the style is used.'],
    ]
    for (const [colorItemId, error] of cases) {
      const source = document(colorItemId)
      const lookup = colorRowLookup(evaluateDocument(source, context))
      expect(resolveItemAppearance(source.appearance.e, 'Vector', 'E', lookup)).toMatchObject({
        color: studioColor('red-3'), colorItemId, colorError: error,
      })
    }
    const broken = { ...document(), items: document().items.map((item) => item.id === 'c' ? { ...item, source: 'C = rgb(2, 0, 0)' } : item) }
    const lookup = colorRowLookup(evaluateDocument(broken, context))
    expect(resolveItemAppearance(broken.appearance.e, 'Vector', 'E', lookup).colorError)
      .toBe('Its color row is invalid: the style is used.')
  })

  it('uses its style without a color row, or without the document evaluated', () => {
    const lookup = colorRowLookup(evaluateDocument(document(null), context))
    expect(resolveItemAppearance(document(null).appearance.e, 'Vector', 'E', lookup)).toMatchObject({
      color: studioColor('red-3'), colorItemId: null, colorError: null,
    })
    expect(resolveItemAppearance(document().appearance.e, 'Vector', 'E')).toMatchObject({
      color: studioColor('red-3'), colorError: null,
    })
  })

  it('offers the color rows of the document, by name or by rank', () => {
    expect(colorRowChoices(evaluateDocument(document(), context)).map(({ id, name }) => [id, name]))
      .toEqual([['c', 'C'], ['u', 'Color row 3']])
  })

  it('takes the color row of a folder whose Color section overwrites its rows', () => {
    const inFolder = {
      ...document(null),
      items: document(null).items.map((item) => item.id === 'e' ? { ...item, folder: ['F'] } : item),
      folders: [{ path: ['F'], collapsed: false, appearance: { style: 'blue-2', colorItemId: 'u' }, overwrite: ['color' as const] }],
    }
    const item = inFolder.items.find(({ id }) => id === 'e')!
    expect(rowAppearance(inFolder, item, 'Vector')).toMatchObject({ colorItemId: 'u', style: 'blue-2' })
    const withoutRow = { ...inFolder, folders: [{ ...inFolder.folders[0], appearance: { style: 'blue-2' } }] }
    // The folder's color replaces the row's own color row too.
    const own = { ...withoutRow, appearance: { e: { colorItemId: 'c' } } }
    expect(rowAppearance(own, item, 'Vector')?.colorItemId).toBeUndefined()
  })
})

describe('color rows in format 15 (#416)', () => {
  it('stores the color row of an appearance, and null without one', () => {
    const stored = toCanonicalDocument(document(), 'system')
    expect(stored.formatVersion).toBe(15)
    expect(stored.appearance.e.colorItemId).toBe('c')
    expect(stored.appearance.t.colorItemId).toBeNull()
    expect(parseCanonicalDocument(serializeCanonicalDocument(stored))).toEqual(stored)
  })

  it('keeps a color row that no longer exists, which falls back at evaluation', () => {
    const stored = toCanonicalDocument(document('gone'), 'system')
    expect(parseCanonicalDocument(serializeCanonicalDocument(stored)).appearance.e.colorItemId).toBe('gone')
  })

  it('refuses an empty or non-text color row', () => {
    const stored = toCanonicalDocument(document(), 'system')
    for (const colorItemId of ['', 3, true]) {
      const json = JSON.stringify({ ...stored, appearance: { ...stored.appearance, e: { ...stored.appearance.e, colorItemId } } })
      expect(() => parseCanonicalDocument(json)).toThrow(DocumentFormatError)
    }
  })

  it('migrates format 14 appearances, folders included, to no color row', () => {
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

describe('copying a folder with color rows (#416)', () => {
  const folderDocument = (): ExpressionDocument => ({
    ...expressionDocument(
      [
        { id: 'outside', source: 'O = rgb(1, 0, 0)' },
        { id: 'inside', source: 'I = rgb(0, 0, 1)', folder: ['F'] },
        { id: 'p', source: 'P = e1', folder: ['F'] },
        { id: 'q', source: 'Q = e2', folder: ['F'] },
      ],
      { p: { colorItemId: 'inside' }, q: { colorItemId: 'outside' } },
    ),
    folders: [{ path: ['F'], collapsed: false, appearance: { colorItemId: 'inside' }, overwrite: [] }],
  })

  it('follows a color row copied with the folder, and drops one left behind', () => {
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

describe('a row of colors as a color row (#415)', () => {
  const rows = () => evaluateDocument(expressionDocument([
    { id: 'c', source: 'C = rgb(1, 0, 0)' },
    { id: 'k', source: 'K = rgb([1, 0], 0, [0, 1])' },
    { id: 'z', source: 'Z = rgb([], [], [])' },
  ]), context)

  it('gives its colors to the lookup', () => {
    expect(colorRowLookup(rows())('k')).toEqual({ colors: [
      { kind: 'color', red: 1, green: 0, blue: 0 },
      { kind: 'color', red: 0, green: 0, blue: 1 },
    ] })
  })

  it('is offered with its colors, unless it has none', () => {
    const offered = colorRowChoices(rows())
    expect(offered.map(({ id, colors }) => [id, colors?.length ?? null])).toEqual([['c', null], ['k', 2]])
    expect(offered[1].color).toEqual({ kind: 'color', red: 1, green: 0, blue: 0 })
  })
})
