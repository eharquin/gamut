import { describe, expect, it } from 'vitest'
import { DocumentFormatError, toCanonicalDocument } from './canonicalDocument'
import { executeDocumentCommand } from './documentCommands'
import { createDocumentHistory, documentHistoryReducer } from './documentHistory'
import { expressionDocument, MAX_EXPRESSION_ITEMS, type ExpressionDocument, type ExpressionItem } from './expressionDocument'
import { expressionRows, type ItemPlacement } from './expressionFolders'
import {
  folderClipboardData,
  folderFragmentDocument,
  fragmentFromHtml,
  fragmentSources,
  parseFolderFragment,
  parseFragment,
  pasteFolderFragment,
  pasteRowFragment,
  rowFragmentDocument,
  serializeFolderFragment,
  serializeRowFragment,
} from './folderFragment'
import { MAX_EXPRESSION_FOLDERS } from './folderModel'

/** a, then F holding b, F/G holding c and F/Empty before c, then d at the top level. */
function source(): ExpressionDocument {
  const items: ExpressionItem[] = [
    { id: 'a', source: 'a = 1' },
    { id: 'b', source: 'b = 2', folder: ['F'], positionSource: '(1, 2)', normalization: 'euclidean' },
    { id: 'c', source: 'c = b + 1', folder: ['F', 'G'] },
    { id: 'n', kind: 'annotation', source: 'A **note**', folder: ['F', 'G'] },
    { id: 'd', source: 'd = a + c' },
  ]
  return {
    ...expressionDocument(items, { a: { style: 'red-3' }, b: { style: 'blue-3', label: 'B' }, c: { visible: false } }),
    folders: [
      { path: ['F'], collapsed: false, before: 'a' },
      { path: ['F', 'G'], collapsed: true, appearance: { style: 'green-3' }, overwrite: ['color', 'vector'] },
      { path: ['F', 'Empty'], collapsed: false, before: 'c' },
    ],
  }
}

/** The fragment text of folder `path` of a document, as copying writes it. */
function copied(document: ExpressionDocument, path: readonly string[]): string {
  const fragment = folderFragmentDocument(document, path)
  if (!fragment) throw new Error('no folder')
  return serializeFolderFragment(toCanonicalDocument(fragment, 'system'))
}

function target(): ExpressionDocument {
  return {
    ...expressionDocument([
      { id: 'x', source: 'x = 1' },
      { id: 'y', source: 'y = 2', folder: ['H'] },
      { id: 'z', source: 'z = 3' },
    ]),
    folders: [{ path: ['H'], collapsed: false }],
  }
}

function layout(document: ExpressionDocument): string[] {
  const all = { ...document, folders: (document.folders ?? []).map((folder) => ({ ...folder, collapsed: false })) }
  return expressionRows(all).map((row) => row.kind === 'folder'
    ? `${'  '.repeat(row.depth)}[${row.name}]`
    : `${'  '.repeat(row.depth)}${row.entry.id}`)
}

function paste(document: ExpressionDocument, text: string, placement: ItemPlacement | null, prefix = 'p') {
  const { document: fragment } = parseFolderFragment(text)
  const ids = fragment.items.map((_, index) => `${prefix}${index}`)
  const result = pasteFolderFragment(document, fragment, placement, ids)
  if (result.status !== 'applied') throw new Error(result.reason)
  return result
}

function code(run: () => unknown): string {
  try {
    run()
  } catch (error) {
    if (error instanceof DocumentFormatError) return error.code
    throw error
  }
  return 'none'
}

describe('copying a folder', () => {
  it('keeps the folder at the top level with its subfolders, rows, and their appearances', () => {
    const fragment = folderFragmentDocument(source(), ['F'])!
    expect(fragment.items.map(({ id, folder }) => [id, folder])).toEqual([
      ['b', ['F']], ['c', ['F', 'G']], ['n', ['F', 'G']],
    ])
    expect(Object.keys(fragment.appearance)).toEqual(['b', 'c'])
    // The folder's own place among the rows of its graph is not copied; a subfolder's place is.
    expect(fragment.folders).toEqual([
      { path: ['F'], collapsed: false },
      { path: ['F', 'G'], collapsed: true, appearance: { style: 'green-3' }, overwrite: ['color', 'vector'] },
      { path: ['F', 'Empty'], collapsed: false, before: 'c' },
    ])
  })

  it('copies a nested folder as a top-level one', () => {
    const fragment = folderFragmentDocument(source(), ['F', 'G'])!
    expect(fragment.folders?.map(({ path }) => path)).toEqual([['G']])
    expect(fragment.items.map(({ folder }) => folder)).toEqual([['G'], ['G']])
    expect(folderFragmentDocument(source(), ['Missing'])).toBeNull()
  })

  it('reads its own fragment back, item for item', () => {
    const parsed = parseFolderFragment(copied(source(), ['F']))
    expect(parsed.root).toEqual(['F'])
    expect(parsed.migration).toBeNull()
    expect(parsed.document.items).toEqual(folderFragmentDocument(source(), ['F'])!.items)
    // Appearances are read back complete, as an imported document's are.
    expect(parsed.document.appearance.b).toMatchObject({ style: 'blue-3', label: 'B' })
    expect(parsed.document.folders?.map(({ path, collapsed, before, overwrite }) => ({ path, collapsed, before, overwrite })))
      .toEqual(folderFragmentDocument(source(), ['F'])!.folders?.map(({ path, collapsed, before, overwrite }) => ({ path, collapsed, before, overwrite })))
    expect(parsed.document.folders?.[1].appearance).toMatchObject({ style: 'green-3' })
  })

  it('writes the sources as plain text, one row per line, a note after a quote', () => {
    const fragment = folderFragmentDocument({
      ...source(),
      items: [...source().items, { id: 'blank', source: '  ', folder: ['F'] }],
    }, ['F'])!
    expect(fragmentSources(fragment)).toBe('b = 2\nc = b + 1\n"A **note**')
  })

  it('carries the fragment in clipboard HTML that shows the sources', () => {
    const text = copied({ ...source(), items: source().items.map((item) => item.id === 'b' ? { ...item, source: 'b = 2 < 3 & "é" 🙂' } : item) }, ['F'])
    const { html, text: plain } = folderClipboardData(text, 'b < c & "d"')
    expect(plain).toBe('b < c & "d"')
    expect(html).toContain('>b &lt; c &amp; &quot;d&quot;</pre>')
    // Browsers wrap the HTML they put on the clipboard.
    const wrapped = `<html><body><!--StartFragment-->${html}<!--EndFragment--></body></html>`
    expect(fragmentFromHtml(wrapped)).toBe(text)
    expect(fragmentFromHtml('<p>no fragment</p>')).toBeNull()
    expect(code(() => fragmentFromHtml('<pre data-gamut-fragment="not base64!">'))).toBe('FRAGMENT_ENCODING')
    expect(code(() => fragmentFromHtml('<pre data-gamut-fragment="/w==">'))).toBe('FRAGMENT_ENCODING')
  })
})

describe('reading a fragment', () => {
  const valid = () => JSON.parse(copied(source(), ['F'])) as Record<string, unknown>
  const document = () => valid().document as Record<string, unknown>

  it('refuses anything but a closed envelope of a known version around one folder', () => {
    expect(code(() => parseFolderFragment('{'))).toBe('FRAGMENT_JSON')
    expect(code(() => parseFolderFragment('[]'))).toBe('FRAGMENT_SHAPE')
    expect(code(() => parseFolderFragment(JSON.stringify({ ...valid(), extra: 1 })))).toBe('FRAGMENT_SHAPE')
    expect(code(() => parseFolderFragment(JSON.stringify({ ...valid(), gamutFragment: 2 })))).toBe('FRAGMENT_VERSION')
    expect(code(() => parseFolderFragment(JSON.stringify({ ...valid(), gamutFragment: '1' })))).toBe('FRAGMENT_SHAPE')
    expect(code(() => parseFolderFragment(JSON.stringify({ ...valid(), kind: 'row' })))).toBe('FRAGMENT_SHAPE')
    expect(code(() => parseFolderFragment(JSON.stringify({ ...valid(), root: ['G'] })))).toBe('FRAGMENT_SHAPE')
    expect(code(() => parseFolderFragment(JSON.stringify({ ...valid(), root: ['F', 'G'] })))).toBe('FRAGMENT_SHAPE')
    expect(code(() => parseFolderFragment(copied(source(), ['F']).replace('"kind":"folder"', '"kind":"folder","kind":"folder"'))))
      .toBe('DOCUMENT_DUPLICATE_KEY')
  })

  it('validates the document as an imported one', () => {
    const items = document().items as Record<string, unknown>[]
    expect(code(() => parseFolderFragment(JSON.stringify({ ...valid(), document: { ...document(), formatVersion: 99 } }))))
      .not.toBe('none')
    expect(code(() => parseFolderFragment(JSON.stringify({ ...valid(), document: { ...document(), items: [{ ...items[0], script: 1 }] } }))))
      .not.toBe('none')
    // A row outside the folder.
    const { folder: _folder, ...outside } = items[0]
    const appearance = { [outside.id as string]: (document().appearance as Record<string, unknown>)[outside.id as string] }
    expect(code(() => parseFolderFragment(JSON.stringify({ ...valid(), document: { ...document(), items: [outside], appearance } }))))
      .toBe('FRAGMENT_SHAPE')
    // Two folders at the top level.
    const folders = document().folders as Record<string, unknown>[]
    expect(code(() => parseFolderFragment(JSON.stringify({
      ...valid(), document: { ...document(), folders: [...folders, { ...folders[0], path: ['Other'] }] },
    })))).toBe('FRAGMENT_SHAPE')
  })

  it('migrates a fragment written in an earlier language', () => {
    const items = document().items as Record<string, unknown>[]
    const legacy = { ...valid(), document: { ...document(), languageVersion: 1, items: [{ ...items[0], source: 'b = (a + a).norm' }, ...items.slice(1)] } }
    const parsed = parseFolderFragment(JSON.stringify(legacy))
    expect(parsed.document.items[0].source).toBe('b = norm(a + a)')
    expect(parsed.migration?.languageVersion).toBe(1)
  })
})

describe('pasting a folder', () => {
  const text = () => copied(source(), ['F'])

  it('adds the folder at the end with fresh identities, its appearances and its empty folder placed', () => {
    const { document, path } = paste(target(), text(), null)
    expect(path).toEqual(['F'])
    expect(layout(document)).toEqual(['x', '[H]', '  y', 'z', '[F]', '  p0', '  [Empty]', '  [G]', '    p1', '    p2'])
    expect(document.items.slice(3).map(({ id, source: text, folder }) => [id, text, folder])).toEqual([
      ['p0', 'b = 2', ['F']], ['p1', 'c = b + 1', ['F', 'G']], ['p2', 'A **note**', ['F', 'G']],
    ])
    expect(document.items[3]).toMatchObject({ positionSource: '(1, 2)', normalization: 'euclidean' })
    expect(document.items[5].kind).toBe('annotation')
    expect(document.appearance.p0).toMatchObject({ style: 'blue-3', label: 'B' })
    expect(document.appearance.p1).toMatchObject({ visible: false })
    expect(document.folders?.find(({ path }) => path.join('/') === 'F/Empty')?.before).toBe('p1')
    expect(document.folders?.find(({ path }) => path.join('/') === 'F/G')).toMatchObject({ collapsed: true, overwrite: ['color', 'vector'] })
  })

  it('pastes after the focused row, in its folder, and after a focused folder, beside it', () => {
    expect(layout(paste(target(), text(), { kind: 'after', itemId: 'y' }).document))
      .toEqual(['x', '[H]', '  y', '  [F]', '    p0', '    [Empty]', '    [G]', '      p1', '      p2', 'z'])
    expect(layout(paste(target(), text(), { kind: 'after', itemId: 'x' }).document))
      .toEqual(['x', '[F]', '  p0', '  [Empty]', '  [G]', '    p1', '    p2', '[H]', '  y', 'z'])
    expect(layout(paste(target(), text(), { kind: 'after-folder', path: ['H'] }).document))
      .toEqual(['x', '[H]', '  y', '[F]', '  p0', '  [Empty]', '  [G]', '    p1', '    p2', 'z'])
  })

  it('renames the folder when one beside it has its name, and keeps sources verbatim', () => {
    const once = paste(target(), text(), null).document
    const twice = paste(once, text(), null, 'q')
    expect(twice.path).toEqual(['F 2'])
    expect(twice.document.items.filter(({ id }) => id.startsWith('q')).map(({ source: text }) => text))
      .toEqual(['b = 2', 'c = b + 1', 'A **note**'])
    // A folder of that name elsewhere does not count.
    expect(paste(once, text(), { kind: 'after', itemId: 'y' }, 'q').path).toEqual(['H', 'F'])
  })

  it('pastes an empty folder where it is pasted', () => {
    const empty = { ...expressionDocument([]), folders: [{ path: ['E'], collapsed: false }] }
    expect(layout(paste(target(), copied(empty, ['E']), { kind: 'after', itemId: 'x' }).document))
      .toEqual(['x', '[E]', '[H]', '  y', 'z'])
  })

  it('is one history step', () => {
    const { document: fragment } = parseFolderFragment(text())
    const start = target()
    let history = createDocumentHistory(start)
    history = documentHistoryReducer(history, {
      type: 'execute', command: { kind: 'paste-folder', fragment, placement: { kind: 'after', itemId: 'y' }, itemIds: ['p0', 'p1', 'p2'] },
    })
    expect(history.present.items).toHaveLength(6)
    history = documentHistoryReducer(history, { type: 'undo' })
    expect(history.present).toEqual(start)
  })

  it('changes nothing when a limit would be exceeded or an identity is taken', () => {
    const { document: fragment } = parseFolderFragment(text())
    const refuse = (document: ExpressionDocument, ids = ['p0', 'p1', 'p2'], placement: ItemPlacement | null = null) => {
      const result = executeDocumentCommand(document, { kind: 'paste-folder', fragment, placement, itemIds: ids })
      expect(result.status).toBe('invalid')
      expect(result.document).toBe(document)
      return result.status === 'invalid' ? result.reason : ''
    }
    const full = expressionDocument(Array.from({ length: MAX_EXPRESSION_ITEMS - 2 }, (_, index) => ({ id: `i${index}`, source: '' })))
    expect(refuse(full)).toBe(`The paste would make more than ${MAX_EXPRESSION_ITEMS} rows; nothing was changed.`)
    const folders = { ...target(), folders: Array.from({ length: MAX_EXPRESSION_FOLDERS - 2 }, (_, index) => ({ path: [`f${index}`], collapsed: false })) }
    expect(refuse(folders)).toContain(`more than ${MAX_EXPRESSION_FOLDERS} folders`)
    const deepPath = ['1', '2', '3', '4', '5', '6', '7']
    const deep = {
      ...expressionDocument([{ id: 'k', source: 'k = 1', folder: deepPath }]),
      folders: deepPath.map((_, index) => ({ path: deepPath.slice(0, index + 1), collapsed: false })),
    }
    expect(refuse(deep, undefined, { kind: 'after', itemId: 'k' })).toContain('levels deep')
    expect(refuse(target(), ['p0', 'x', 'p2'])).toContain('identities')
    expect(refuse(target(), ['p0', 'p0', 'p2'])).toContain('identities')
    expect(refuse(target(), ['p0', 'p1'])).toContain('identities')
    expect(refuse(target(), undefined, { kind: 'after', itemId: 'missing' })).toContain('does not exist')
  })
})

describe('row fragments (#465)', () => {
  /** A graph with a color row C and a row b, in folder F, colored by C. */
  const colored = (): ExpressionDocument => ({
    ...expressionDocument([
      { id: 'c', source: 'C = rgb(1, 0, 0)' },
      { id: 'b', source: 'b = 2', folder: ['F'], positionSource: '(1, 2)', normalization: 'euclidean' },
    ], { b: { style: 'blue-3', label: 'B', colorItemId: 'c' } }, { id: 'graph', title: 'Graph' }),
    folders: [{ path: ['F'], collapsed: false }],
  })
  const copiedRow = (document: ExpressionDocument, itemId: string) =>
    serializeRowFragment(toCanonicalDocument(rowFragmentDocument(document, itemId)!, 'system'))
  const read = (text: string) => {
    const parsed = parseFragment(text)
    if (parsed.kind !== 'row') throw new Error('not a row')
    return parsed.document
  }

  it('copies one row with everything but its folder', () => {
    const text = copiedRow(colored(), 'b')
    expect(JSON.parse(text)).toMatchObject({ gamutFragment: 1, kind: 'row' })
    expect(Object.keys(JSON.parse(text))).toEqual(['gamutFragment', 'kind', 'document'])
    const row = read(text)
    expect(row.items).toEqual([{ id: 'b', source: 'b = 2', positionSource: '(1, 2)', normalization: 'euclidean' }])
    expect(row.appearance.b).toMatchObject({ style: 'blue-3', label: 'B', colorItemId: 'c' })
    expect(row.folders ?? []).toEqual([])
    expect(rowFragmentDocument(colored(), 'missing')).toBeNull()
    // A folder fragment still reads as one.
    expect(parseFragment(copied(source(), ['F'])).kind).toBe('folder')
  })

  it('refuses a row fragment that is not one row at the top level', () => {
    const valid = JSON.parse(copiedRow(colored(), 'b')) as Record<string, unknown>
    const document = valid.document as Record<string, unknown>
    const items = document.items as Record<string, unknown>[]
    expect(code(() => parseFragment(JSON.stringify({ ...valid, root: ['F'] })))).toBe('FRAGMENT_SHAPE')
    expect(code(() => parseFragment(JSON.stringify({ ...valid, gamutFragment: 2 })))).toBe('FRAGMENT_VERSION')
    const appearance = document.appearance as Record<string, unknown>
    expect(code(() => parseFragment(JSON.stringify({ ...valid, document: {
      ...document, items: [...items, { ...items[0], id: 'other' }], appearance: { ...appearance, other: appearance.b },
    } })))).toBe('FRAGMENT_SHAPE')
    expect(code(() => parseFolderFragment(JSON.stringify(valid)))).toBe('FRAGMENT_SHAPE')
  })

  it('pastes after a row, in its folder, at the end of a folder, or at the end of the graph', () => {
    const fragment = read(copiedRow(colored(), 'b'))
    const after = pasteRowFragment(target(), fragment, { kind: 'after', itemId: 'y' }, 'new')
    expect(after.status).toBe('applied')
    if (after.status !== 'applied') return
    expect(layout(after.document)).toEqual(['x', '[H]', '  y', '  new', 'z'])
    const end = pasteRowFragment(target(), fragment, null, 'new')
    if (end.status !== 'applied') throw new Error(end.reason)
    expect(layout(end.document)).toEqual(['x', '[H]', '  y', 'z', 'new'])
    const inFolder = pasteRowFragment(target(), fragment, { kind: 'after-folder', path: ['H'] }, 'new')
    if (inFolder.status !== 'applied') throw new Error(inFolder.reason)
    expect(layout(inFolder.document)).toEqual(['x', '[H]', '  y', '  new', 'z'])
    expect(after.document.items.find(({ id }) => id === 'new')?.source).toBe('b = 2')
    expect(after.document.appearance.new).toMatchObject({ style: 'blue-3', label: 'B' })
  })

  it('keeps the color row in the graph it was copied from, and drops it elsewhere', () => {
    const fragment = read(copiedRow(colored(), 'b'))
    const same = pasteRowFragment(colored(), fragment, { kind: 'after', itemId: 'b' }, 'new')
    if (same.status !== 'applied') throw new Error(same.reason)
    expect(same.document.appearance.new.colorItemId).toBe('c')
    const other = pasteRowFragment({ ...target(), id: 'other-graph' }, fragment, null, 'new')
    if (other.status !== 'applied') throw new Error(other.reason)
    expect(other.document.appearance.new.colorItemId).toBeNull()
    expect(other.document.appearance.new.style).toBe('blue-3')
  })

  it('refuses a taken identity, a missing anchor, and the item limit, and is one undo step', () => {
    const fragment = read(copiedRow(colored(), 'b'))
    expect(pasteRowFragment(target(), fragment, null, 'x').status).toBe('invalid')
    expect(pasteRowFragment(target(), fragment, { kind: 'after', itemId: 'gone' }, 'new').status).toBe('invalid')
    const full = expressionDocument(Array.from({ length: MAX_EXPRESSION_ITEMS }, (_, index) => ({ id: `i${index}`, source: '' })))
    expect(pasteRowFragment(full, fragment, null, 'new').status).toBe('invalid')
    const pasted = executeDocumentCommand(target(), { kind: 'paste-row', fragment, placement: null, itemId: 'new' })
    expect(pasted.status).toBe('applied')
    let history = createDocumentHistory(target())
    history = documentHistoryReducer(history, { type: 'execute', command: { kind: 'paste-row', fragment, placement: null, itemId: 'new' } })
    history = documentHistoryReducer(history, { type: 'undo' })
    expect(history.present.items.map(({ id }) => id)).toEqual(['x', 'y', 'z'])
  })
})
