import { describe, expect, it } from 'vitest'
import { executeDocumentCommand } from './documentCommands'
import { expressionDocument } from './expressionDocument'
import { migrateSourceToVersion2 } from '../language/migrateLanguage'
import {
  compareCodePoints,
  fromCanonicalDocument,
  parseCanonicalDocument,
  parseCanonicalDocumentBytes,
  serializeCanonicalDocument,
  toCanonicalDocument,
  resolveCanonicalImport,
  type CanonicalDocument,
} from './canonicalDocument'

function sample() {
  return toCanonicalDocument(
    expressionDocument(
      [{ id: 'v', source: 'V = vector(2, 1)', positionSource: '(1, 1)', normalization: 'natural' }],
      { v: { visible: false, labelVisible: true, label: 'V', style: 'yellow-4' } },
      { id: 'doc-1', title: 'Vectors', description: 'A test document' },
    ),
  )
}

/** The canonical appearance of a new object with no stored setting. */
const DEFAULT_V7_APPEARANCE = {
  visible: true, labelVisible: false, label: '', style: 'blue-4', colorItemId: null, borderVisible: false,
  orientationVisible: true, bivectorShape: 'from-vectors', idealPointDisplay: 'vector',
  strokeStyle: 'solid', strokeWidthSource: '', pointStyle: 'dot', pointSizeSource: '',
  opacitySource: '', labelAngleSource: '', labelSizeSource: '', labelDistanceSource: '',
  labelAnchor: 'auto', labelOnly: false, draggable: true, sliderInCanvas: false,
  primitiveStyles: {
    points: { visible: true, pointStyle: 'dot', pointSizeSource: '', connection: 'none', strokeStyle: 'solid', strokeWidthSource: '', fill: false, fillOpacitySource: '' },
    lines: { visible: true, strokeStyle: 'solid', strokeWidthSource: '', orientationVisible: true },
  },
} as const

/** The same document in format version 7: no `valuesVisible` display setting. */
function version7(document: CanonicalDocument) {
  const { valuesVisible: _valuesVisible, ...display } = document.view.display
  return { ...document, formatVersion: 7, view: { ...document.view, display } }
}

/**
 * The same document in format version 6, the input of the migration tests:
 * no version 7 appearance fields, and the list settings at the top level.
 */
function version6(document: CanonicalDocument) {
  return {
    ...version7(document),
    formatVersion: 6,
    appearance: Object.fromEntries(Object.entries(document.appearance).map(([id, entry]) => {
      const {
        strokeStyle: _strokeStyle, strokeWidthSource: _strokeWidthSource, pointStyle: _pointStyle,
        pointSizeSource: _pointSizeSource, opacitySource: _opacitySource, labelAngleSource: _labelAngleSource,
        labelSizeSource: _labelSizeSource, labelDistanceSource: _labelDistanceSource, labelAnchor: _labelAnchor,
        primitiveStyles, ...rest
      } = entry
      return [id, { ...rest, pointListDisplay: primitiveStyles.points.connection, pointMarkersVisible: primitiveStyles.points.visible }]
    })),
  }
}

describe('canonical document format', () => {
  const errorCode = (action: () => unknown) => {
    try { action() } catch (error) { return (error as { code?: string }).code }
    return undefined
  }
  it('is byte-stable, whitespace-free, sorted, and has no trailing newline', () => {
    const encoded = serializeCanonicalDocument(sample())
    expect(encoded.endsWith('\n')).toBe(false)
    expect(encoded.startsWith('{"algebra":')).toBe(true)
    expect(serializeCanonicalDocument(parseCanonicalDocument(encoded))).toBe(encoded)
  })

  it('applies positions whenever a visualizer draws the document (NoViz alone turns them off)', () => {
    const canonical = parseCanonicalDocument(serializeCanonicalDocument(sample()))
    const off = { ...canonical, view: { ...canonical.view, positionEnabled: false } }
    expect(fromCanonicalDocument(off).document.view.positionEnabled).toBe(true)
    const noViz = { ...off, view: { ...off.view, visualizerId: null, viewport: { kind: 'none' as const } } }
    expect(fromCanonicalDocument(noViz).document.view.positionEnabled).toBe(false)
  })

  it('round-trips source, position, normalization, appearance, and identity, and stores no theme (#595)', () => {
    const canonical = parseCanonicalDocument(serializeCanonicalDocument(sample()))
    const restored = fromCanonicalDocument(canonical)
    expect('theme' in restored).toBe(false)
    expect('theme' in canonical.view.display).toBe(false)
    expect(restored.document).toEqual(expect.objectContaining({
      id: 'doc-1',
      title: 'Vectors',
      description: 'A test document',
      items: [{ id: 'v', source: 'V = vector(2, 1)', positionSource: '(1, 1)', normalization: 'natural' }],
      appearance: { v: { ...DEFAULT_V7_APPEARANCE, visible: false, labelVisible: true, label: 'V', style: 'yellow-4' } },
    }))
  })

  it('round-trips annotation prose without assigning executable fields', () => {
    const document = sample()
    const annotation = {
      ...document,
      items: [{
        id: 'note', kind: 'annotation' as const, source: 'Let V be arbitrary. {not syntax}',
        positionSource: null, normalization: null, control: null,
      }],
      appearance: {
        note: { ...DEFAULT_V7_APPEARANCE, style: 'neutral-4' },
      },
    }
    const encoded = serializeCanonicalDocument(annotation)
    const restored = fromCanonicalDocument(parseCanonicalDocument(encoded))
    expect(restored.document.items).toEqual([{
      id: 'note', kind: 'annotation', source: 'Let V be arbitrary. {not syntax}',
    }])
    expect(serializeCanonicalDocument(toCanonicalDocument(restored.document)))
      .toBe(encoded)
  })

  it('exports object labels as hidden when no appearance override exists', () => {
    const document = expressionDocument([{ id: 'v', source: 'V = e1' }])

    expect(toCanonicalDocument(document).appearance.v.labelVisible).toBe(false)
  })

  it('migrates version one appearances to borderless version three records with orientation', () => {
    const current = version6(sample())
    const legacy = {
      ...current,
      formatVersion: 1,
      appearance: Object.fromEntries(Object.entries(current.appearance).map(
        ([id, appearance]) => {
          const {
            pointListDisplay: _pointListDisplay,
            pointMarkersVisible: _pointMarkersVisible,
            borderVisible: _borderVisible,
            orientationVisible: _orientationVisible,
            bivectorShape: _bivectorShape,
            ...versionOne
          } = appearance
          return [id, versionOne]
        },
      )),
    }
    const migrated = parseCanonicalDocument(JSON.stringify(legacy))
    expect(migrated.formatVersion).toBe(17)
    expect(migrated.appearance.v.borderVisible).toBe(false)
    expect(migrated.appearance.v.orientationVisible).toBe(true)
    expect(migrated.appearance.v.bivectorShape).toBe('from-vectors')
  })

  it('migrates version three documents to version four, defaulting to showing residue', () => {
    const current = version6(sample())
    const { showApproximatedResidue: _showApproximatedResidue, ...legacyDisplay } = current.view.display
    const legacy = {
      ...current,
      formatVersion: 3,
      view: { ...current.view, display: legacyDisplay },
    }
    const migrated = parseCanonicalDocument(JSON.stringify(legacy))
    expect(migrated.formatVersion).toBe(17)
    // Preserves the pre-existing document's prior appearance: version 3 had
    // no toggle, so it always behaved as if residue were shown.
    expect(migrated.view.display.showApproximatedResidue).toBe(true)
  })

  it('migrates version four documents to version five, drawing ideal points as arrows', () => {
    const current = version6(sample())
    const legacy = {
      ...current,
      formatVersion: 4,
      appearance: Object.fromEntries(Object.entries(current.appearance).map(([id, entry]) => {
        const { idealPointDisplay: _idealPointDisplay, pointListDisplay: _pointListDisplay, pointMarkersVisible: _pointMarkersVisible, ...rest } = entry
        return [id, rest]
      })),
    }
    const migrated = parseCanonicalDocument(JSON.stringify(legacy))
    expect(migrated.formatVersion).toBe(17)
    expect(migrated.appearance.v.idealPointDisplay).toBe('vector')
    expect(migrated.appearance.v.primitiveStyles.points.connection).toBe('none')
    expect(errorCode(() => parseCanonicalDocument(JSON.stringify({
      ...current, appearance: { v: { ...current.appearance.v, idealPointDisplay: 'arrow' } },
    })))).toBe('DOCUMENT_SCHEMA')
  })

  it('migrates version five documents to version six, drawing point lists as markers', () => {
    const current = version6(sample())
    const legacy = {
      ...current,
      formatVersion: 5,
      appearance: Object.fromEntries(Object.entries(current.appearance).map(([id, entry]) => {
        const { pointListDisplay: _pointListDisplay, pointMarkersVisible: _pointMarkersVisible, ...rest } = entry
        return [id, rest]
      })),
    }
    const migrated = parseCanonicalDocument(JSON.stringify(legacy))
    expect(migrated.formatVersion).toBe(17)
    expect(migrated.appearance.v.primitiveStyles.points.connection).toBe('none')
    expect(migrated.appearance.v.primitiveStyles.points.visible).toBe(true)
    expect(errorCode(() => parseCanonicalDocument(JSON.stringify({
      ...current, appearance: { v: { ...current.appearance.v, pointListDisplay: 'polygon' } },
    })))).toBe('DOCUMENT_SCHEMA')
    expect(errorCode(() => parseCanonicalDocument(JSON.stringify({
      ...current, appearance: { v: { ...current.appearance.v, pointMarkersVisible: 'no' } },
    })))).toBe('DOCUMENT_SCHEMA')
  })

  it('round-trips every point-list display and marker visibility', () => {
    for (const connection of ['none', 'open-polyline', 'closed-loop'] as const) {
      const document = expressionDocument(
        [{ id: 'p', source: 'P = [e1, e2]' }],
        { p: { visible: true, labelVisible: false, label: '', style: 'blue-4', primitiveStyles: { points: { connection, visible: false } } } },
      )
      const encoded = serializeCanonicalDocument(toCanonicalDocument(document))
      const restored = fromCanonicalDocument(parseCanonicalDocument(encoded))
      expect(restored.document.appearance.p.primitiveStyles?.points?.connection).toBe(connection)
      expect(restored.document.appearance.p.primitiveStyles?.points?.visible).toBe(false)
    }
  })

  it('round-trips showApproximatedResidue and validates its type', () => {
    const encoded = serializeCanonicalDocument(sample())
    expect(parseCanonicalDocument(encoded).view.display.showApproximatedResidue).toBe(false)

    const invalid = {
      ...sample(),
      view: { ...sample().view, display: { ...sample().view.display, showApproximatedResidue: 'yes' } },
    }
    expect(errorCode(() => serializeCanonicalDocument(invalid as never))).toBe('DOCUMENT_SCHEMA')
  })

  it('migrates version 7 documents to the current version, showing the values', () => {
    const legacy = version7(sample())
    expect('valuesVisible' in legacy.view.display).toBe(false)
    const migrated = parseCanonicalDocument(JSON.stringify(legacy))
    expect(migrated.formatVersion).toBe(17)
    // Version 7 had no setting, so it always showed the values.
    expect(migrated.view.display.valuesVisible).toBe(true)
    // Nothing else changes.
    expect(migrated).toEqual(sample())
    // Every earlier version also opens with the values shown.
    expect(parseCanonicalDocument(JSON.stringify(version6(sample()))).view.display.valuesVisible).toBe(true)
  })

  it('opens language version 2 as version 3, which only reserves the color functions (#381)', () => {
    const current = toCanonicalDocument(expressionDocument([
      { id: 'a', source: 'rgb = 1' },
      { id: 'b', source: 'A = norm(e1)' },
    ]))
    const version2 = parseCanonicalDocument(JSON.stringify({ ...current, languageVersion: 2 }))
    expect(version2.languageVersion).toBe(3)
    // Nothing is rewritten: a row that declares a reserved name keeps its text.
    expect(version2.items.map((item) => item.source)).toEqual(['rgb = 1', 'A = norm(e1)'])
    expect(version2).toEqual(current)
  })

  it('migrates language version 1 sources to function calls (#342)', () => {
    const current = toCanonicalDocument(expressionDocument(
      [
        { id: 'a', source: 'd = (A & B).norm', positionSource: 'P.dual', control: {
          mode: 'slider', minimumSource: '-A.norm', maximumSource: 'B.inorm', stepSource: '0.1', animation: null,
        } },
        { id: 'n', kind: 'annotation', source: 'Write A.norm' },
      ],
      {
        a: { label: 'd = ${(A & B).norm}', opacitySource: 'A.inverse.norm', primitiveStyles: { points: { pointSizeSource: 'X.reverse' } } },
      },
    ))
    expect(current.languageVersion).toBe(3)
    const legacy = { ...current, languageVersion: 1 }
    const migrated = parseCanonicalDocument(JSON.stringify(legacy))
    expect(migrated.languageVersion).toBe(3)
    expect(migrated.items[0]).toMatchObject({
      source: 'd = norm(A & B)', positionSource: 'dual(P)',
      control: { minimumSource: '-norm(A)', maximumSource: 'inorm(B)', stepSource: '0.1' },
    })
    // A note is text, not a source.
    expect(migrated.items[1].source).toBe('Write A.norm')
    expect(migrated.appearance.a).toMatchObject({
      label: 'd = ${norm(A & B)}', opacitySource: 'norm(inverse(A))',
      primitiveStyles: { points: { pointSizeSource: 'reverse(X)' } },
    })
    // A rewrite that would exceed the source limit keeps the version 1 text.
    const atLimit = `${'A'.repeat(65_536 - 5)}.norm`
    expect(migrateSourceToVersion2(atLimit).length).toBe(65_537)
    expect(parseCanonicalDocument(JSON.stringify({ ...legacy, items: [{ ...legacy.items[0], source: atLimit }, legacy.items[1]] })).items[0].source)
      .toBe(atLimit)
    // A version 2 document is read as written, and a later version is refused.
    expect(parseCanonicalDocument(JSON.stringify({ ...current, items: [{ ...current.items[0], source: 'A.norm' }, current.items[1]] })).items[0].source).toBe('A.norm')
    expect(() => parseCanonicalDocument(JSON.stringify({ ...current, languageVersion: 4 }))).toThrow('Unsupported language version 4.')
  })

  it('round-trips valuesVisible, defaults it to true, and validates it', () => {
    expect(sample().view.display.valuesVisible).toBe(true)
    for (const valuesVisible of [true, false]) {
      const document = expressionDocument([{ id: 'v', source: 'v = e1' }])
      const hidden = { ...document, view: { ...document.view, display: { ...document.view.display, valuesVisible } } }
      const encoded = serializeCanonicalDocument(toCanonicalDocument(hidden))
      expect(encoded).toContain(`"valuesVisible":${valuesVisible}`)
      const restored = fromCanonicalDocument(parseCanonicalDocument(encoded))
      expect(restored.document.view.display.valuesVisible).toBe(valuesVisible)
      expect(serializeCanonicalDocument(toCanonicalDocument(restored.document))).toBe(encoded)
    }
    const display = sample().view.display
    expect(errorCode(() => serializeCanonicalDocument({
      ...sample(), view: { ...sample().view, display: { ...display, valuesVisible: 'no' } },
    } as never))).toBe('DOCUMENT_SCHEMA')
    const { valuesVisible: _valuesVisible, ...missing } = display
    expect(errorCode(() => parseCanonicalDocument(JSON.stringify({
      ...sample(), view: { ...sample().view, display: missing },
    })))).toBe('DOCUMENT_UNKNOWN_FIELD')
  })

  it('migrates version 8 annotations to notes without their # marker', () => {
    const current = JSON.parse(serializeCanonicalDocument(toCanonicalDocument(expressionDocument([
      { id: 'a', kind: 'annotation', source: '  # Titre **gras**  ' },
      { id: 'b', kind: 'annotation', source: '## still text # here' },
      { id: 'c', kind: 'annotation', source: 'prose without a marker' },
      { id: 'd', source: 'V = vector(2, 1)' },
    ])))) as Record<string, unknown>
    const migrated = parseCanonicalDocument(JSON.stringify({ ...current, formatVersion: 8 }))
    expect(migrated.formatVersion).toBe(17)
    expect(migrated.items.map(({ kind, source }) => [kind, source])).toEqual([
      ['annotation', 'Titre **gras**'],
      // Only the first # was the marker; what follows is the text version 8 showed.
      ['annotation', '# still text # here'],
      ['annotation', 'prose without a marker'],
      ['expression', 'V = vector(2, 1)'],
    ])
    // A current document keeps a note that starts with #: it is a heading, not a marker.
    expect(parseCanonicalDocument(JSON.stringify(current)).items[0].source).toBe('  # Titre **gras**  ')
  })

  it('rejects duplicate keys before schema validation', () => {
    expect(errorCode(() => parseCanonicalDocument('{"id":"a","id":"b"}'))).toBe('DOCUMENT_DUPLICATE_KEY')
  })

  it('migrates version 15 documents to version 16 with the view unlocked, and keeps a lock (#521)', () => {
    const current = sample()
    const { viewportLocked: _locked, ...view } = current.view
    const migrated = parseCanonicalDocument(JSON.stringify({ ...current, formatVersion: 15, view }))
    expect(migrated.formatVersion).toBe(17)
    expect(migrated.view.viewportLocked).toBe(false)
    expect(errorCode(() => parseCanonicalDocument(JSON.stringify({ ...current, view })))).toBe('DOCUMENT_UNKNOWN_FIELD')

    const locked = { ...current, view: { ...current.view, viewportLocked: true } }
    const restored = fromCanonicalDocument(parseCanonicalDocument(serializeCanonicalDocument(locked))).document
    expect(restored.view.viewportLocked).toBe(true)
    expect(toCanonicalDocument(restored).view.viewportLocked).toBe(true)
    // A document that never set it is stored unlocked.
    expect(sample().view.viewportLocked).toBe(false)
  })

  it('migrates version 16 documents to version 17 without their theme, a preference of the reader (#595)', () => {
    const current = sample()
    for (const theme of ['light', 'dark', 'system']) {
      const legacy = { ...current, formatVersion: 16, view: { ...current.view, display: { ...current.view.display, theme } } }
      const migrated = parseCanonicalDocument(JSON.stringify(legacy))
      expect(migrated.formatVersion).toBe(17)
      expect('theme' in migrated.view.display).toBe(false)
      expect(serializeCanonicalDocument(migrated)).toBe(serializeCanonicalDocument(current))
    }
    // Version 17 stores no theme: one is an unknown field.
    const withTheme = { ...current, view: { ...current.view, display: { ...current.view.display, theme: 'dark' } } }
    expect(errorCode(() => parseCanonicalDocument(JSON.stringify(withTheme)))).toBe('DOCUMENT_UNKNOWN_FIELD')
  })

  it('selects the version boundary before complete schema validation', () => {
    expect(errorCode(() => parseCanonicalDocument('{"formatVersion":18,"future":true}'))).toBe('DOCUMENT_FORMAT_VERSION')
  })

  it('rejects unknown fields and unregistered styles', () => {
    const withUnknown = { ...sample(), extra: true }
    expect(errorCode(() => serializeCanonicalDocument(withUnknown as never))).toBe('DOCUMENT_UNKNOWN_FIELD')
    const invalidStyle = { ...sample(), appearance: { v: { ...sample().appearance.v, style: 'purple-9' } } }
    expect(errorCode(() => serializeCanonicalDocument(invalidStyle))).toBe('DOCUMENT_STYLE')
  })

  it('normalizes negative zero during canonicalization', () => {
    const document = { ...sample(), view: { ...sample().view, viewport: { ...sample().view.viewport, centerX: -0 } } }
    expect(serializeCanonicalDocument(document)).toContain('"centerX":0')
  })

  it('orders even integer-like object keys by Unicode code point', () => {
    const document = {
      ...sample(),
      algebra: { ...sample().algebra, parameters: { '2': 0, '10': 0 } },
    }
    expect(serializeCanonicalDocument(document)).toContain('"parameters":{"10":0,"2":0}')
  })

  it('preserves reserved numeric-control and view configuration records', () => {
    const document = sample()
    const configured = {
      ...document,
      items: [{
        ...document.items[0],
        control: {
          mode: 'slider' as const,
          minimumSource: '-2',
          maximumSource: '2',
          stepSource: '0.1',
          animation: {
            mode: 'ping-pong' as const,
            direction: 'forward' as const,
            durationSeconds: 3,
          },
        },
      }],
      view: {
        ...document.view,
        viewport: { ...document.view.viewport, centerX: 4, zoom: 90 },
      },
    }
    const encoded = serializeCanonicalDocument(configured)
    expect(serializeCanonicalDocument(toCanonicalDocument(
      fromCanonicalDocument(parseCanonicalDocument(encoded)).document,
    ))).toBe(encoded)
  })

  it('rejects malformed UTF-8 and a byte-order mark at the byte boundary', () => {
    expect(errorCode(() => parseCanonicalDocumentBytes(new Uint8Array([0xc3, 0x28])))).toBe('DOCUMENT_UTF8')
    expect(errorCode(() => parseCanonicalDocumentBytes(new Uint8Array([0xef, 0xbb, 0xbf, 0x7b, 0x7d])))).toBe('DOCUMENT_BOM')
  })

  it('accepts and byte-stably round-trips the closed none viewport', () => {
    const document = sample()
    const withoutViewport = {
      ...document,
      interpretation: null,
      view: {
        ...document.view,
        visualizerId: null,
        positionEnabled: false,
        viewport: { kind: 'none' as const },
      },
    }
    const encoded = serializeCanonicalDocument(withoutViewport)
    expect(serializeCanonicalDocument(parseCanonicalDocument(encoded))).toBe(encoded)
    expect(fromCanonicalDocument(parseCanonicalDocument(encoded)).document.view.viewport)
      .toEqual({ kind: 'none' })
  })

  it('reports malformed and unknown closed viewport variants precisely', () => {
    const document = sample()
    expect(errorCode(() => serializeCanonicalDocument({
      ...document,
      view: { ...document.view, viewport: { kind: 'three-dimensional' } },
    } as never))).toBe('DOCUMENT_VIEWPORT')
    expect(errorCode(() => serializeCanonicalDocument({
      ...document,
      view: { ...document.view, viewport: { kind: 'none', zoom: 2 } },
    } as never))).toBe('DOCUMENT_UNKNOWN_FIELD')
  })

  it('preserves unsupported view combinations with a recovery diagnostic', () => {
    const document = sample()
    const unsupported = {
      ...document,
      view: { ...document.view, visualizerId: 'org.example.future-view' },
    }
    const restored = fromCanonicalDocument(parseCanonicalDocument(
      serializeCanonicalDocument(unsupported),
    ))
    expect(restored.document.view.visualizerId).toBe('org.example.future-view')
    expect(restored.recoveryDiagnostic).toMatch(/^DOCUMENT_VIEW_UNSUPPORTED:/)
  })

  it('duplicates identity collisions with fresh document and item identities', () => {
    const ids = ['new-document', 'new-item']
    const original = sample()
    const duplicated = resolveCanonicalImport('doc-1', original, 'duplicate', () => ids.shift()!)
    expect(duplicated.id).toBe('new-document')
    expect(duplicated.items[0]).toEqual(expect.objectContaining({
      id: 'new-item',
      source: 'V = vector(2, 1)',
      positionSource: '(1, 1)',
      normalization: 'natural',
    }))
    expect(duplicated.appearance['new-item']).toEqual(original.appearance.v)
    expect(duplicated.appearance.v).toBeUndefined()
    expect(resolveCanonicalImport('doc-1', original, 'replace')).toBe(original)
  })

  it('round-trips a PGA document with its algebra, interpretation, and visualizer', () => {
    const selected = executeDocumentCommand(expressionDocument([{ id: 'p', source: '' }]), {
      kind: 'select-algebra',
      algebra: { algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 } },
      interpretation: { interpretationId: 'org.multivector.pga-2d', interpretationVersion: 1 },
      visualizerId: 'org.multivector.pga-2d',
    })
    expect(selected.status).toBe('applied')
    const withPoint = executeDocumentCommand(selected.document, { kind: 'update-source', itemId: 'p', source: 'P = point(1, 2)' })
    const restored = fromCanonicalDocument(
      parseCanonicalDocument(serializeCanonicalDocument(toCanonicalDocument(withPoint.document))),
      { visualizerAvailable: (visualizerId) => visualizerId === 'org.multivector.pga-2d' },
    )
    expect(restored.document.algebra).toEqual({
      algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 },
    })
    expect(restored.document.interpretation).toEqual({ interpretationId: 'org.multivector.pga-2d', interpretationVersion: 1 })
    expect(restored.document.view.visualizerId).toBe('org.multivector.pga-2d')
    expect(restored.document.items[0].source).toBe('P = point(1, 2)')
    expect(restored.recoveryDiagnostic).toBeNull()
  })
})

describe('canonical document format version 7', () => {
  const errorCode = (action: () => unknown) => {
    try { action() } catch (error) { return (error as { code?: string }).code }
    return undefined
  }
  /** A version 6 document with one record per point-list case. */
  function legacyListDocument() {
    const current = toCanonicalDocument(expressionDocument(
      [
        { id: 'plain', source: 'P = [e1, e2]', normalization: 'natural' },
        { id: 'hidden-unconnected', source: 'Q = [e1, e2]' },
        { id: 'connected', source: 'R = [e1, e2]' },
        { id: 'loop', source: 'S = [e1, e2]' },
      ],
      {
        plain: { label: 'p', labelVisible: true, orientationVisible: false },
        'hidden-unconnected': { primitiveStyles: { points: { connection: 'none', visible: false } } },
        connected: { primitiveStyles: { points: { connection: 'open-polyline', visible: false } } },
        loop: { primitiveStyles: { points: { connection: 'closed-loop', visible: true } } },
      },
      { id: 'doc-6' },
    ))
    return version6(current)
  }

  it('migrates version 6 documents without changing what they draw', () => {
    const legacy = legacyListDocument()
    expect(legacy.appearance['hidden-unconnected']).toEqual(expect.objectContaining({ pointListDisplay: 'none', pointMarkersVisible: false }))
    const migrated = parseCanonicalDocument(JSON.stringify(legacy))
    expect(migrated.formatVersion).toBe(17)
    expect(migrated.items[0].normalization).toBe('natural')
    expect(migrated.appearance.plain).toEqual({
      visible: true, labelVisible: true, label: 'p', style: 'blue-4', colorItemId: null, borderVisible: false,
      orientationVisible: false, bivectorShape: 'from-vectors', idealPointDisplay: 'vector',
      strokeStyle: 'solid', strokeWidthSource: '', pointStyle: 'dot', pointSizeSource: '',
      opacitySource: '', labelAngleSource: '', labelSizeSource: '', labelDistanceSource: '',
      // Version 11 labels are never drawn alone.
      labelOnly: false, draggable: true, sliderInCanvas: false,
      // The fixed version 6 position, so existing labels do not move.
      labelAnchor: 'top-right',
      primitiveStyles: {
        points: { visible: true, pointStyle: 'dot', pointSizeSource: '', connection: 'none', strokeStyle: 'solid', strokeWidthSource: '', fill: false, fillOpacitySource: '' },
        // List lines used the item's orientation in version 6.
        lines: { visible: true, strokeStyle: 'solid', strokeWidthSource: '', orientationVisible: false },
      },
    })
    // Version 6 always drew the markers of an unconnected list.
    expect(migrated.appearance['hidden-unconnected'].primitiveStyles.points).toEqual(expect.objectContaining({ connection: 'none', visible: true }))
    expect(migrated.appearance.connected.primitiveStyles.points).toEqual(expect.objectContaining({ connection: 'open-polyline', visible: false }))
    expect(migrated.appearance.loop.primitiveStyles.points).toEqual(expect.objectContaining({ connection: 'closed-loop', visible: true }))
    expect(fromCanonicalDocument(migrated).document.appearance.plain.labelAnchor).toBe('top-right')
  })

  it('migrates byte-stably: a migrated document serializes and reparses unchanged', () => {
    const encoded = serializeCanonicalDocument(parseCanonicalDocument(JSON.stringify(legacyListDocument())))
    expect(encoded).toContain('"formatVersion":17')
    expect(encoded).not.toContain('pointListDisplay')
    expect(encoded).not.toContain('pointMarkersVisible')
    expect(serializeCanonicalDocument(parseCanonicalDocument(encoded))).toBe(encoded)
  })

  it('migrates version 11 documents to labels drawn with their object, all shown', () => {
    const current = JSON.parse(serializeCanonicalDocument(sample()))
    const strip = ({ labelOnly: _only, draggable: _draggable, sliderInCanvas: _slider, ...rest }: Record<string, unknown>) => rest
    const { labelsVisible: _labels, ...display } = current.view.display
    const version11 = {
      ...current, formatVersion: 11, view: { ...current.view, display },
      appearance: Object.fromEntries(Object.entries(current.appearance).map(([id, entry]) => [id, strip(entry as Record<string, unknown>)])),
    }
    const migrated = parseCanonicalDocument(JSON.stringify(version11))
    expect(migrated.formatVersion).toBe(17)
    expect(migrated.appearance.v).toEqual(expect.objectContaining({ labelOnly: false, draggable: true, sliderInCanvas: false }))
    expect(migrated.view.display.labelsVisible).toBe(true)
    expect(migrated.appearance.v.labelAngleSource).toBe('')
  })

  it('migrates version 12 lists to unfilled ones, folders included', () => {
    const current = JSON.parse(serializeCanonicalDocument(sample()))
    const strip = (entry: Record<string, unknown>) => {
      const styles = entry.primitiveStyles as { points: Record<string, unknown>; lines: unknown }
      const { fill: _fill, fillOpacitySource: _opacity, ...points } = styles.points
      return { ...entry, primitiveStyles: { ...styles, points } }
    }
    const version12 = {
      ...current, formatVersion: 12,
      appearance: Object.fromEntries(Object.entries(current.appearance).map(([id, entry]) => [id, strip(entry as Record<string, unknown>)])),
    }
    // Version 13 refuses a points block without them; the migration adds them.
    expect(() => parseCanonicalDocument(JSON.stringify({ ...version12, formatVersion: 13 }))).toThrow(/fill, fillOpacitySource/)
    const migrated = parseCanonicalDocument(JSON.stringify(version12))
    expect(migrated.formatVersion).toBe(17)
    expect(migrated.appearance.v.primitiveStyles.points).toEqual(expect.objectContaining({ fill: false, fillOpacitySource: '' }))
  })

  it('migrates a version 11 label angle in degrees to the same angle in radians', () => {
    const current = JSON.parse(serializeCanonicalDocument(sample()))
    const { labelOnly: _only, ...appearance } = current.appearance.v
    const { labelsVisible: _labels, ...display } = current.view.display
    const angleIn = (labelAngleSource: string) => parseCanonicalDocument(JSON.stringify({
      ...current, formatVersion: 11, view: { ...current.view, display },
      appearance: { v: { ...appearance, labelAngleSource } },
    })).appearance.v.labelAngleSource
    expect(angleIn('30')).toBe('30 * pi / 180')
    expect(angleIn(' -45.5 ')).toBe('-45.5 * pi / 180')
    expect(angleIn('a + 10')).toBe('(a + 10) * pi / 180')
  })

  it('keeps a label drawn alone and a centred label', () => {
    const current = sample()
    const document = { ...current, appearance: { v: { ...current.appearance.v, labelOnly: true, labelAnchor: 'center' as const } } }
    const reparsed = parseCanonicalDocument(serializeCanonicalDocument(document))
    expect(reparsed.appearance.v).toEqual(expect.objectContaining({ labelOnly: true, labelAnchor: 'center' }))
  })

  it('saves a new line without orientation, and keeps a stored orientation', () => {
    const document = expressionDocument([{ id: 'new', source: 'L = line(1, 1, 0)' }, { id: 'kept', source: 'M = line(1, 0, 0)' }],
      { kept: { orientationVisible: true } })
    const canonical = toCanonicalDocument(document, {}, { new: false, kept: false })
    expect(canonical.appearance.new.orientationVisible).toBe(false)
    expect(canonical.appearance.new.primitiveStyles.lines.orientationVisible).toBe(false)
    expect(canonical.appearance.kept.orientationVisible).toBe(true)
  })

  it('places the label of a new object automatically', () => {
    const canonical = toCanonicalDocument(expressionDocument([{ id: 'v', source: 'V = e1' }]))
    expect(canonical.appearance.v.labelAnchor).toBe('auto')
    expect(canonical.appearance.v).toEqual({ ...DEFAULT_V7_APPEARANCE })
  })

  it('round-trips every version 7 appearance field', () => {
    const appearance = {
      strokeStyle: 'dotted', strokeWidthSource: 'w', pointStyle: 'diamond', pointSizeSource: '7.5',
      opacitySource: '40', labelAngleSource: '-45', labelSizeSource: 's * 2', labelDistanceSource: '12',
      labelAnchor: 'bottom-left',
      primitiveStyles: {
        points: { visible: false, pointStyle: 'cross', pointSizeSource: 'size', connection: 'closed-loop', strokeStyle: 'dashed', strokeWidthSource: '0.25', fill: true, fillOpacitySource: '35' },
        lines: { visible: false, strokeStyle: 'dotted', strokeWidthSource: '10', orientationVisible: false },
      },
    } as const
    const document = expressionDocument([{ id: 'v', source: 'V = e1' }], { v: appearance })
    const encoded = serializeCanonicalDocument(toCanonicalDocument(document))
    const parsed = parseCanonicalDocument(encoded)
    expect(parsed.appearance.v).toEqual(expect.objectContaining(appearance))
    const restored = fromCanonicalDocument(parsed)
    expect(restored.document.appearance.v).toEqual(expect.objectContaining(appearance))
    expect(serializeCanonicalDocument(toCanonicalDocument(restored.document))).toBe(encoded)
  })

  it('round-trips each enumerated value', () => {
    const roundTrip = (appearance: Parameters<typeof expressionDocument>[1]) => {
      const document = expressionDocument([{ id: 'v', source: 'V = e1' }], appearance)
      return parseCanonicalDocument(serializeCanonicalDocument(toCanonicalDocument(document))).appearance.v
    }
    for (const strokeStyle of ['solid', 'dashed', 'dotted'] as const) {
      expect(roundTrip({ v: { strokeStyle } }).strokeStyle).toBe(strokeStyle)
      expect(roundTrip({ v: { primitiveStyles: { points: { strokeStyle } } } }).primitiveStyles.points.strokeStyle).toBe(strokeStyle)
      expect(roundTrip({ v: { primitiveStyles: { lines: { strokeStyle } } } }).primitiveStyles.lines.strokeStyle).toBe(strokeStyle)
    }
    for (const pointStyle of ['dot', 'ring', 'cross', 'plus', 'square', 'diamond'] as const) {
      expect(roundTrip({ v: { pointStyle } }).pointStyle).toBe(pointStyle)
      expect(roundTrip({ v: { primitiveStyles: { points: { pointStyle } } } }).primitiveStyles.points.pointStyle).toBe(pointStyle)
    }
    for (const labelAnchor of ['auto', 'top-left', 'top', 'top-right', 'left', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const) {
      expect(roundTrip({ v: { labelAnchor } }).labelAnchor).toBe(labelAnchor)
    }
  })

  it('round-trips every normalization mode', () => {
    for (const normalization of ['natural', 'euclidean', 'ideal'] as const) {
      const document = expressionDocument([{ id: 'v', source: 'V = e1', normalization }])
      const restored = fromCanonicalDocument(parseCanonicalDocument(serializeCanonicalDocument(toCanonicalDocument(document))))
      expect(restored.document.items[0].normalization).toBe(normalization)
    }
    const current = sample()
    expect(errorCode(() => serializeCanonicalDocument({
      ...current, items: [{ ...current.items[0], normalization: 'inorm' as never }],
    }))).toBe('DOCUMENT_SCHEMA')
  })

  it('rejects invalid version 7 appearance values', () => {
    const current = sample()
    const withAppearance = (patch: Record<string, unknown>) => () => serializeCanonicalDocument({
      ...current, appearance: { v: { ...current.appearance.v, ...patch } },
    } as never)
    const withPrimitive = (kind: 'points' | 'lines', patch: Record<string, unknown>) => withAppearance({
      primitiveStyles: { ...current.appearance.v.primitiveStyles, [kind]: { ...current.appearance.v.primitiveStyles[kind], ...patch } },
    })
    expect(errorCode(withAppearance({ strokeStyle: 'dash-dot' }))).toBe('DOCUMENT_SCHEMA')
    expect(errorCode(withAppearance({ pointStyle: 'star' }))).toBe('DOCUMENT_SCHEMA')
    expect(errorCode(withAppearance({ labelAnchor: 'middle' }))).toBe('DOCUMENT_SCHEMA')
    expect(errorCode(withAppearance({ labelOnly: 'yes' }))).toBe('DOCUMENT_SCHEMA')
    for (const field of ['strokeWidthSource', 'pointSizeSource', 'opacitySource', 'labelAngleSource', 'labelSizeSource', 'labelDistanceSource']) {
      // Sources are text, like slider bounds: a bare number is not a source.
      expect(errorCode(withAppearance({ [field]: 2 })), field).toBe('DOCUMENT_SCHEMA')
      expect(errorCode(withAppearance({ [field]: null })), field).toBe('DOCUMENT_SCHEMA')
      expect(errorCode(withAppearance({ [field]: 'x'.repeat(65_537) })), field).toBe('LIMIT_SOURCE_LENGTH')
    }
    expect(errorCode(withAppearance({ primitiveStyles: null }))).toBe('DOCUMENT_SCHEMA')
    expect(errorCode(withAppearance({ primitiveStyles: { points: current.appearance.v.primitiveStyles.points } }))).toBe('DOCUMENT_UNKNOWN_FIELD')
    expect(errorCode(withAppearance({ primitiveStyles: { ...current.appearance.v.primitiveStyles, areas: {} } }))).toBe('DOCUMENT_UNKNOWN_FIELD')
    expect(errorCode(withPrimitive('points', { connection: 'polygon' }))).toBe('DOCUMENT_SCHEMA')
    expect(errorCode(withPrimitive('points', { visible: 'yes' }))).toBe('DOCUMENT_SCHEMA')
    expect(errorCode(withPrimitive('points', { pointStyle: 'star' }))).toBe('DOCUMENT_SCHEMA')
    expect(errorCode(withPrimitive('points', { strokeStyle: 'wavy' }))).toBe('DOCUMENT_SCHEMA')
    expect(errorCode(withPrimitive('points', { pointSizeSource: 3 }))).toBe('DOCUMENT_SCHEMA')
    expect(errorCode(withPrimitive('points', { label: 'P' }))).toBe('DOCUMENT_UNKNOWN_FIELD')
    expect(errorCode(withPrimitive('lines', { orientationVisible: 1 }))).toBe('DOCUMENT_SCHEMA')
    expect(errorCode(withPrimitive('lines', { strokeWidthSource: 1 }))).toBe('DOCUMENT_SCHEMA')
    expect(errorCode(withPrimitive('lines', { pointStyle: 'dot' }))).toBe('DOCUMENT_UNKNOWN_FIELD')
    // The version 6 fields are no longer part of an appearance record.
    expect(errorCode(withAppearance({ pointListDisplay: 'none' }))).toBe('DOCUMENT_UNKNOWN_FIELD')
    const { labelAnchor: _labelAnchor, ...missing } = current.appearance.v
    expect(errorCode(() => serializeCanonicalDocument({ ...current, appearance: { v: missing } } as never))).toBe('DOCUMENT_UNKNOWN_FIELD')
  })

  it('accepts the four new hues and still rejects unregistered shades', () => {
    const current = sample()
    for (const style of ['orange-1', 'teal-3', 'purple-4', 'pink-6']) {
      const encoded = serializeCanonicalDocument({ ...current, appearance: { v: { ...current.appearance.v, style } } })
      expect(parseCanonicalDocument(encoded).appearance.v.style).toBe(style)
    }
    for (const style of ['orange-7', 'teal-0', 'violet-4']) {
      expect(errorCode(() => serializeCanonicalDocument({ ...current, appearance: { v: { ...current.appearance.v, style } } }))).toBe('DOCUMENT_STYLE')
    }
  })
})

describe('the key order of canonical JSON (#385)', () => {
  // The reference: code points compared one by one, as the format defines.
  const byCodePoints = (left: string, right: string): number => {
    const a = Array.from(left, (value) => value.codePointAt(0) as number)
    const b = Array.from(right, (value) => value.codePointAt(0) as number)
    for (let index = 0; index < Math.min(a.length, b.length); index += 1) if (a[index] !== b[index]) return a[index] - b[index]
    return a.length - b.length
  }
  const sign = (value: number) => Math.sign(value)

  it('orders by code point, where code-unit order would put an astral character first', () => {
    // U+E000 is below U+10000 as a code point, above its surrogate pair as code units.
    expect(compareCodePoints('', '\u{10000}')).toBeLessThan(0)
    expect(['\u{10000}', '', 'b', 'a', 'ab', '', 'a\u{1F600}', 'a￿'].sort(compareCodePoints))
      .toEqual(['', 'a', 'ab', 'a￿', 'a\u{1F600}', 'b', '', '\u{10000}'])
  })

  it('agrees with the code-point reference on random strings, surrogates and lone halves included', () => {
    const units = [0x41, 0x61, 0x7a, 0xe9, 0x4e2d, 0xd800, 0xdbff, 0xdc00, 0xdfff, 0xe000, 0xfffd, 0xffff]
    let state = 385
    const next = () => (state = (state * 1103515245 + 12345) % 2147483648)
    const randomString = () => String.fromCharCode(...Array.from({ length: next() % 6 }, () => units[next() % units.length]))
    for (let trial = 0; trial < 5000; trial += 1) {
      const left = randomString()
      const right = randomString()
      expect(sign(compareCodePoints(left, right)), `${JSON.stringify(left)} vs ${JSON.stringify(right)}`)
        .toBe(sign(byCodePoints(left, right)))
    }
  })
})

describe('the orientation a list of lines is saved with (#440)', () => {
  const document = expressionDocument([{ id: 's', source: 'S = [e1, e2]' }])

  it('saves the lines of a new list without ticks, and the item with its own orientation', () => {
    const stored = toCanonicalDocument(document, {}, { s: { item: true, lines: false } })
    expect(stored.appearance.s.orientationVisible).toBe(true)
    expect(stored.appearance.s.primitiveStyles.lines.orientationVisible).toBe(false)
  })

  it('gives the lines the stored orientation of the item, as before', () => {
    const shown = { ...document, appearance: { s: { orientationVisible: true } } }
    const stored = toCanonicalDocument(shown, {}, { s: { item: true, lines: false } })
    expect(stored.appearance.s.primitiveStyles.lines.orientationVisible).toBe(true)
    expect(toCanonicalDocument(document, {}, { s: false }).appearance.s.primitiveStyles.lines.orientationVisible).toBe(false)
  })
})
