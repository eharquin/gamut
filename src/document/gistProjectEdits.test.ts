import { describe, expect, it } from 'vitest'
import { DocumentFormatError, parseCanonicalDocument, toCanonicalDocument, type CanonicalDocument } from './canonicalDocument'
import { expressionDocument } from './expressionDocument'
import { GIST_MANIFEST_FILE, type GistGraph } from './gistLink'
import {
  addProjectGraph,
  createProjectFolder,
  deleteProjectFolder,
  moveProjectGraph,
  removeProjectGraph,
  renameProject,
  renameProjectFolder,
  renameProjectGraph,
  reorderProjectGraph,
  saveProjectGraph,
  type ProjectModel,
} from './gistProjectEdits'

const document = (id: string, title: string): CanonicalDocument =>
  toCanonicalDocument(expressionDocument([{ id: 'item-1', source: 'A = vector(1, 0)' }], {}, { id, title }), 'light')
const graph = (file: string, title: string, folder: string[] = []): GistGraph =>
  ({ file, name: title, folder, document: document(file.replace(/\W/g, '-'), title) })

const model = (overrides: Partial<ProjectModel> = {}): ProjectModel => ({
  title: 'Thesis',
  graphs: [graph('a.gamut.json', 'A'), graph('b.gamut.json', 'B', ['Chapter']), graph('c.gamut.json', 'C', ['Chapter'])],
  folders: [['Chapter']],
  revision: 'a'.repeat(40),
  hasManifest: false,
  fileCount: 3,
  ...overrides,
})

const manifestOf = (changes: Readonly<Record<string, string | null>>) => JSON.parse(changes[GIST_MANIFEST_FILE] ?? 'null')

describe('edits of a gist project (#460, STORE-022)', () => {
  it('saves a graph to its file alone', () => {
    const changed = { ...document('a-gamut-json', 'A, edited') }
    const edit = saveProjectGraph(model(), 'a.gamut.json', changed)
    expect(Object.keys(edit.changes)).toEqual(['a.gamut.json'])
    expect(parseCanonicalDocument(edit.changes['a.gamut.json']!).metadata.title).toBe('A, edited')
    expect(edit.next.graphs[0].name).toBe('A, edited')
  })

  it('renames a graph in its document and keeps its file name', () => {
    const edit = renameProjectGraph(model(), 'b.gamut.json', '  Second step ')
    expect(Object.keys(edit.changes)).toEqual(['b.gamut.json'])
    expect(parseCanonicalDocument(edit.changes['b.gamut.json']!).metadata.title).toBe('Second step')
    expect(edit.next.graphs.map((entry) => entry.file)).toEqual(['a.gamut.json', 'b.gamut.json', 'c.gamut.json'])
    expect(() => renameProjectGraph(model(), 'b.gamut.json', ' ')).toThrow(DocumentFormatError)
  })

  it('adds a graph with a free file name; without a manifest, at the root, it needs none', () => {
    const edit = addProjectGraph(model(), document('new', 'A'))
    expect(edit.file).toBe('a-2.gamut.json')
    expect(Object.keys(edit.changes)).toEqual(['a-2.gamut.json'])
    expect(edit.next.fileCount).toBe(4)
    const kept = addProjectGraph(model({ hasManifest: true, fileCount: 4 }), document('new', 'D'))
    expect(manifestOf(kept.changes).graphs.map((entry: { file: string }) => entry.file))
      .toEqual(['a.gamut.json', 'b.gamut.json', 'c.gamut.json', 'd.gamut.json'])
  })

  it('removes a graph, and its entry from a manifest', () => {
    expect(removeProjectGraph(model(), 'b.gamut.json').changes).toEqual({ 'b.gamut.json': null })
    const edit = removeProjectGraph(model({ hasManifest: true, fileCount: 4 }), 'b.gamut.json')
    expect(edit.changes['b.gamut.json']).toBeNull()
    expect(manifestOf(edit.changes).graphs).toEqual([{ file: 'a.gamut.json' }, { file: 'c.gamut.json', folder: ['Chapter'] }])
    expect(edit.next.fileCount).toBe(3)
  })

  it('writes a manifest on the first change of the layout, listing every graph', () => {
    const edit = moveProjectGraph(model(), 'a.gamut.json', ['Chapter'])
    expect(Object.keys(edit.changes)).toEqual([GIST_MANIFEST_FILE])
    expect(manifestOf(edit.changes)).toEqual({
      version: 1,
      title: 'Thesis',
      graphs: [
        { file: 'a.gamut.json', folder: ['Chapter'] },
        { file: 'b.gamut.json', folder: ['Chapter'] },
        { file: 'c.gamut.json', folder: ['Chapter'] },
      ],
    })
    expect(edit.next).toMatchObject({ hasManifest: true, fileCount: 4 })
    expect(manifestOf(renameProject(edit.next, 'Chapter 2 figures').changes).title).toBe('Chapter 2 figures')
  })

  it('reorders a graph among the graphs of its folder only', () => {
    const down = reorderProjectGraph(model(), 'b.gamut.json', 1)
    expect(down.next.graphs.map((entry) => entry.file)).toEqual(['a.gamut.json', 'c.gamut.json', 'b.gamut.json'])
    expect(reorderProjectGraph(model(), 'b.gamut.json', -1).changes).toEqual({})
  })

  it('creates, renames and deletes folders, the graphs inside following', () => {
    const created = createProjectFolder(model(), ['Chapter'])
    expect(created.path).toEqual(['Chapter', 'New folder'])
    expect(manifestOf(created.changes).folders).toEqual([['Chapter', 'New folder']])
    const renamed = renameProjectFolder(created.next, ['Chapter'], 'Part 1')
    expect(renamed.next.graphs.map((entry) => entry.folder)).toEqual([[], ['Part 1'], ['Part 1']])
    expect(renamed.next.folders).toEqual([['Part 1'], ['Part 1', 'New folder']])
    expect(() => renameProjectFolder(created.next, ['Chapter', 'New folder'], '')).toThrow(DocumentFormatError)
    const deleted = deleteProjectFolder(renamed.next, ['Part 1'])
    expect(deleted.next.graphs.map((entry) => entry.folder)).toEqual([[], [], []])
    expect(deleted.next.folders).toEqual([['New folder']])
  })

  it('refuses a write that would exceed 300 files', () => {
    expect(() => addProjectGraph(model({ fileCount: 300 }), document('new', 'D'))).toThrow(/300 files/)
  })
})
