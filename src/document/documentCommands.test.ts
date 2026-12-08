import { describe, expect, it } from 'vitest'
import { executeDocumentCommand, hasContent, keptExpressionRowId } from './documentCommands'
import { expressionDocument } from './expressionDocument'

describe('semantic document commands', () => {
  it('turns positions on when a position is written into a document that has them off', () => {
    const base = expressionDocument([{ id: 'v', source: 'V = vector(2, 1)' }])
    const off = { ...base, view: { ...base.view, positionEnabled: false } }
    const written = executeDocumentCommand(off, { kind: 'update-position', itemId: 'v', positionSource: '(1, 1)' })
    expect(written.document.view.positionEnabled).toBe(true)
    expect(written.document.items[0].positionSource).toBe('(1, 1)')
    // Clearing a position does not turn them on.
    const cleared = executeDocumentCommand(off, { kind: 'update-position', itemId: 'v', positionSource: '' })
    expect(cleared.document.view.positionEnabled).toBe(false)
  })

  it('targets stable identities independently of row position', () => {
    const document = expressionDocument([
      { id: 'first', source: 'A = 1' },
      { id: 'target', source: 'B = 2', positionSource: '(1, 2)' },
    ])
    const result = executeDocumentCommand(document, {
      kind: 'update-source', itemId: 'target', source: 'B = 3',
    })
    expect(result.status).toBe('applied')
    expect(result.document.items).toEqual([
      { id: 'first', source: 'A = 1' },
      { id: 'target', source: 'B = 3', positionSource: '(1, 2)' },
    ])
  })

  it('moves an item before or after an anchor, preserving other items', () => {
    const document = expressionDocument([
      { id: 'a', source: 'A = 1' },
      { id: 'b', source: 'B = 2' },
      { id: 'c', source: 'C = 3' },
    ])
    const beforeA = executeDocumentCommand(document, {
      kind: 'move-item', itemId: 'c', anchorId: 'a', placement: 'before',
    })
    expect(beforeA.document.items.map(({ id }) => id)).toEqual(['c', 'a', 'b'])

    const afterA = executeDocumentCommand(document, {
      kind: 'move-item', itemId: 'c', anchorId: 'a', placement: 'after',
    })
    expect(afterA.document.items.map(({ id }) => id)).toEqual(['a', 'c', 'b'])
  })

  it('moves an item to the end when no anchor is given', () => {
    const document = expressionDocument([
      { id: 'a', source: 'A = 1' },
      { id: 'b', source: 'B = 2' },
    ])
    const result = executeDocumentCommand(document, { kind: 'move-item', itemId: 'a' })
    expect(result.document.items.map(({ id }) => id)).toEqual(['b', 'a'])
  })

  it('moves an item to the start using the first item as a before-anchor', () => {
    const document = expressionDocument([
      { id: 'a', source: 'A = 1' },
      { id: 'b', source: 'B = 2' },
      { id: 'c', source: 'C = 3' },
    ])
    const result = executeDocumentCommand(document, {
      kind: 'move-item', itemId: 'c', anchorId: 'a', placement: 'before',
    })
    expect(result.document.items.map(({ id }) => id)).toEqual(['c', 'a', 'b'])
  })

  it('rejects moving an item relative to itself or a missing item', () => {
    const document = expressionDocument([
      { id: 'a', source: 'A = 1' },
      { id: 'b', source: 'B = 2' },
    ])
    expect(executeDocumentCommand(document, {
      kind: 'move-item', itemId: 'a', anchorId: 'a',
    })).toEqual({
      status: 'invalid', document,
      reason: 'An item cannot move relative to itself.',
    })
    expect(executeDocumentCommand(document, {
      kind: 'move-item', itemId: 'a', anchorId: 'missing',
    })).toEqual({
      status: 'invalid', document,
      reason: 'Item “missing” does not exist.',
    })
    expect(executeDocumentCommand(document, {
      kind: 'move-item', itemId: 'missing',
    })).toEqual({
      status: 'invalid', document,
      reason: 'Item “missing” does not exist.',
    })
  })

  it('preserves appearance, control, and other item fields across a move', () => {
    const document = expressionDocument([
      { id: 'a', source: 'A = 1', control: { mode: 'number', minimumSource: '0', maximumSource: '1', stepSource: '0.1', animation: null } },
      { id: 'b', source: 'B = 2' },
    ], { a: { visible: false } })
    const result = executeDocumentCommand(document, {
      kind: 'move-item', itemId: 'a', anchorId: 'b', placement: 'after',
    })
    expect(result.document.items.find(({ id }) => id === 'a')).toEqual(document.items[0])
    expect(result.document.appearance).toEqual(document.appearance)
  })

  it('returns explicit invalid and unsupported results without mutation', () => {
    const document = expressionDocument([
      { id: 'note', kind: 'annotation', source: 'prose' },
    ])
    expect(executeDocumentCommand(document, {
      kind: 'update-source', itemId: 'missing', source: 'A = 1',
    })).toEqual(expect.objectContaining({ status: 'invalid', document }))
    expect(executeDocumentCommand(document, {
      kind: 'update-position', itemId: 'note', positionSource: '(1, 2)',
    })).toEqual({
      status: 'unsupported', document,
      reason: 'Annotations do not own position source.',
    })
  })

  it('stores the kind of a row and changes it only by its own command (#187)', () => {
    const control = { mode: 'slider', minimumSource: '0', maximumSource: '1', stepSource: '0.1', animation: null } as const
    const document = {
      ...expressionDocument([
        { id: 'a', source: 'A = e1', positionSource: '(1, 2)', normalization: 'natural', control, folder: ['F'] },
      ], { a: { visible: false } }),
      folders: [{ path: ['F'], collapsed: false }],
    }
    // A source edit never changes the kind, whatever the source starts with.
    expect(executeDocumentCommand(document, { kind: 'update-source', itemId: 'a', source: '# A = e1' }).document.items[0])
      .toEqual({ ...document.items[0], source: '# A = e1' })

    const noted = executeDocumentCommand(document, { kind: 'set-item-kind', itemId: 'a', itemKind: 'annotation' })
    // The format forbids position, normalization, and control on an annotation; the folder stays.
    expect(noted.document.items).toEqual([{ id: 'a', kind: 'annotation', source: 'A = e1', folder: ['F'] }])
    expect(noted.document.appearance).toEqual(document.appearance)
    // A note keeps its kind while its source changes, even to a heading.
    const heading = executeDocumentCommand(noted.document, { kind: 'update-source', itemId: 'a', source: '# Title' })
    expect(heading.document.items).toEqual([{ id: 'a', kind: 'annotation', source: '# Title', folder: ['F'] }])

    const restored = executeDocumentCommand(heading.document, { kind: 'set-item-kind', itemId: 'a', itemKind: 'expression', source: 'A = e2' })
    expect(restored.document.items).toEqual([{ id: 'a', source: 'A = e2', folder: ['F'] }])

    // An inserted item keeps the kind it is given.
    expect(executeDocumentCommand(document, { kind: 'insert-item', item: { id: 'c', source: '# not a note' } })
      .document.items[1]).toEqual({ id: 'c', source: '# not a note' })
    // A stored annotation reading like a scalar declaration has no slider value.
    const scalarNote = expressionDocument([{ id: 'n', kind: 'annotation', source: 'a = 1' }])
    expect(executeDocumentCommand(scalarNote, { kind: 'set-scalar-value', itemId: 'n', value: 5 })).toEqual({
      status: 'unsupported', document: scalarNote, reason: 'Annotations do not own algebraic controls.',
    })
  })

  it('rewrites the smallest eligible literal and refuses compound inverse edits', () => {
    const document = expressionDocument([
      { id: 'vector', source: 'V = vector(-2, s + 1)' },
    ])
    const applied = executeDocumentCommand(document, {
      kind: 'rewrite-source-literal', itemId: 'vector', property: 'source',
      span: { start: 11, end: 13 }, replacement: '-3.5',
    })
    expect(applied.document.items[0].source).toBe('V = vector(-3.5, s + 1)')

    const refused = executeDocumentCommand(document, {
      kind: 'rewrite-source-literal', itemId: 'vector', property: 'source',
      span: { start: 15, end: 20 }, replacement: '4',
    })
    expect(refused).toEqual(expect.objectContaining({
      status: 'unsupported', document,
      reason: 'Only a direct numeric or unary-signed numeric literal can be rewritten.',
    }))
  })

  it('sets a direct scalar through a language-owned semantic command', () => {
    const document = expressionDocument([
      { id: 'scalar', source: 'a = ((-2))' },
      { id: 'computed', source: 'b = a + 1' },
    ])
    expect(executeDocumentCommand(document, {
      kind: 'set-scalar-value', itemId: 'scalar', value: 3.5,
    }).document.items[0].source).toBe('a = ((3.5))')
    expect(executeDocumentCommand(document, {
      kind: 'set-scalar-value', itemId: 'computed', value: 4,
    })).toEqual(expect.objectContaining({ status: 'unsupported', document }))
  })

  it('clears item-keyed appearance atomically and keeps document identity', () => {
    const document = expressionDocument(
      [{ id: 'value', source: 'A = 1' }],
      { value: { style: 'green-4' } },
      { id: 'stable-document' },
    )
    const result = executeDocumentCommand(document, { kind: 'clear-items' })
    // One empty expression row stays (#475).
    expect(result.document).toEqual(expect.objectContaining({
      id: 'stable-document', items: [{ id: 'item-1', source: '' }], appearance: {},
    }))
  })

  describe('keeps one expression row after a deletion (#475)', () => {
    it('replaces the last expression row deleted by the user with an empty one', () => {
      const document = expressionDocument([{ id: 'item-1', source: 'A = 1' }, { id: 'note', kind: 'annotation', source: 'A note' }])
      const deleted = executeDocumentCommand(document, { kind: 'delete-item', itemId: 'item-1', keepExpressionRow: true })
      // A comment does not count; the identity is the first item-N neither document uses.
      expect(deleted.document.items).toEqual([{ id: 'note', kind: 'annotation', source: 'A note' }, { id: 'item-2', source: '' }])
      expect(keptExpressionRowId(document, { kind: 'delete-item', itemId: 'item-1', keepExpressionRow: true })).toBe('item-2')
    })

    it('adds nothing while another expression row remains, or for a structural deletion', () => {
      const two = expressionDocument([{ id: 'a', source: 'A = 1' }, { id: 'b', source: 'B = 2' }])
      expect(executeDocumentCommand(two, { kind: 'delete-item', itemId: 'a', keepExpressionRow: true }).document.items.map(({ id }) => id)).toEqual(['b'])
      expect(keptExpressionRowId(two, { kind: 'delete-item', itemId: 'a', keepExpressionRow: true })).toBeNull()
      const one = expressionDocument([{ id: 'a', source: 'A = 1' }])
      expect(executeDocumentCommand(one, { kind: 'delete-item', itemId: 'a' }).document.items).toEqual([])
    })

    it('leaves an empty row when a folder takes the last expressions with it', () => {
      const document = {
        ...expressionDocument([{ id: 'a', source: 'A = 1', folder: ['F'] }, { id: 'note', kind: 'annotation' as const, source: 'Note' }]),
        folders: [{ path: ['F'], collapsed: false }],
      }
      const deleted = executeDocumentCommand(document, { kind: 'delete-folder', path: ['F'], withContents: true })
      expect(deleted.document.items).toEqual([{ id: 'note', kind: 'annotation', source: 'Note' }, { id: 'item-1', source: '' }])
      expect(deleted.document.folders).toEqual([])
    })

    it('refuses to clear a lone empty row, which clearing would only replace', () => {
      const document = expressionDocument([{ id: 'item-1', source: '' }])
      expect(executeDocumentCommand(document, { kind: 'clear-items' }).status).toBe('invalid')
      expect(hasContent(executeDocumentCommand(expressionDocument([{ id: 'x', source: 'A = 1' }]), { kind: 'clear-items' }).document)).toBe(false)
    })
  })

  it('selects an algebra with its interpretation and visualizer, keeping the content as it is', () => {
    const selection = {
      kind: 'select-algebra' as const,
      algebra: { algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 } },
      interpretation: { interpretationId: 'org.multivector.pga-2d', interpretationVersion: 1 },
      visualizerId: 'org.multivector.pga-2d',
    }
    const document = expressionDocument(
      [{ id: 'item-1', source: 'A = (1, 1)' }, { id: 'item-2', source: 'B = (2, 0)', positionSource: '(2, 0)' }],
      { 'item-1': { style: 'red-4' } },
      { id: 'kept-identity', title: 'Two points', description: 'Valid in VGA and PGA.' },
    )
    const applied = executeDocumentCommand(document, selection)
    expect(applied.status).toBe('applied')
    expect(applied.document.id).toBe('kept-identity')
    expect(applied.document.title).toBe('Two points')
    expect(applied.document.description).toBe('Valid in VGA and PGA.')
    expect(applied.document.algebra).toEqual(selection.algebra)
    expect(applied.document.interpretation).toEqual(selection.interpretation)
    expect(applied.document.view.visualizerId).toBe('org.multivector.pga-2d')
    expect(applied.document.items).toBe(document.items)
    expect(applied.document.appearance).toBe(document.appearance)
  })

  it('merges list primitive styles per block, keeping the settings it does not name', () => {
    const document = expressionDocument([{ id: 'p', source: 'P = [e1, e2]' }], {
      p: { style: 'teal-4', primitiveStyles: { points: { connection: 'closed-loop', pointStyle: 'ring' }, lines: { strokeStyle: 'dashed' } } },
    })
    const result = executeDocumentCommand(document, {
      kind: 'update-appearance', itemId: 'p', appearance: { primitiveStyles: { points: { visible: false } } },
    })
    expect(result.status).toBe('applied')
    expect(result.document.appearance.p).toEqual({
      style: 'teal-4',
      primitiveStyles: {
        points: { connection: 'closed-loop', pointStyle: 'ring', visible: false },
        lines: { strokeStyle: 'dashed' },
      },
    })
  })
})

describe('replace-appearance (#491)', () => {
  const base = () => ({
    ...expressionDocument(
      [{ id: 'a', source: 'A = 1' }, { id: 'b', source: 'B = 2', folder: ['F'] }],
      { a: { style: 'red-5', labelVisible: true }, b: { visible: false } },
    ),
    folders: [{ path: ['F'], collapsed: false }],
  })

  it('replaces the whole appearance, dropping the settings the text leaves out', () => {
    const result = executeDocumentCommand(base(), { kind: 'replace-appearance', itemId: 'a', appearance: { pointStyle: 'ring' }, folder: [] })
    expect(result.status).toBe('applied')
    expect(result.document.appearance.a).toEqual({ pointStyle: 'ring' })
    expect(result.document.appearance.b).toEqual({ visible: false })
    // An empty appearance is no appearance.
    const emptied = executeDocumentCommand(base(), { kind: 'replace-appearance', itemId: 'a', appearance: {}, folder: [] })
    expect('a' in emptied.document.appearance).toBe(false)
  })

  it('moves the row to the end of its folder, creating the folders that do not exist', () => {
    const into = executeDocumentCommand(base(), { kind: 'replace-appearance', itemId: 'a', appearance: {}, folder: ['F'] })
    expect(into.document.items.map(({ id, folder }) => [id, folder])).toEqual([['b', ['F']], ['a', ['F']]])
    const created = executeDocumentCommand(base(), { kind: 'replace-appearance', itemId: 'a', appearance: {}, folder: ['F', 'G', 'H'] })
    expect(created.status).toBe('applied')
    expect(created.document.folders?.map(({ path }) => path)).toEqual([['F'], ['F', 'G'], ['F', 'G', 'H']])
    expect(created.document.items.find(({ id }) => id === 'a')?.folder).toEqual(['F', 'G', 'H'])
    const out = executeDocumentCommand(base(), { kind: 'replace-appearance', itemId: 'b', appearance: {}, folder: [] })
    expect(out.document.items.find(({ id }) => id === 'b')?.folder).toBeUndefined()
    // The folder it leaves is kept.
    expect(out.document.folders?.map(({ path }) => path)).toEqual([['F']])
  })

  it('refuses an unknown item', () => {
    expect(executeDocumentCommand(base(), { kind: 'replace-appearance', itemId: 'x', appearance: {}, folder: [] }).status).toBe('invalid')
  })
})
