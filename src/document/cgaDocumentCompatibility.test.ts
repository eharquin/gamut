// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createBuiltinAlgebraRegistry } from '../algebra/builtinAlgebras'
import { CGA_DEFINITION } from '../algebra/cgaDefinition'
import { evaluateDocument } from '../application/evaluateDocument'
import {
  CURRENT_FORMAT_VERSION,
  fromCanonicalDocument,
  parseCanonicalDocument,
  serializeCanonicalDocument,
  toCanonicalDocument,
} from './canonicalDocument'
import { expressionDocument, type ExpressionDocument } from './expressionDocument'
import { graphText, parseGraphText, type GraphTextContext } from './graphText'
import { createSceneLink, decodeSceneFragment } from './sceneLink'
import { CURRENT_LANGUAGE_VERSION } from '../language/migrateLanguage'

/*
 * C2D-010: a CGA(2) document goes through every way a document is stored or
 * shared, with no change of the language (version 3) and none of the
 * document format for CGA(2) beyond the identifiers of the CGA definition:
 * format version 17 only drops the theme, a preference of the reader (#595).
 */

const registry = createBuiltinAlgebraRegistry()
const CGA = {
  algebra: { algebraId: CGA_DEFINITION.algebraId, definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 } },
  interpretation: { interpretationId: CGA_DEFINITION.standardInterpretationId, interpretationVersion: 1 },
  visualizerId: CGA_DEFINITION.standardVisualizerId,
}
const restoreOptions = { visualizerAvailable: (visualizerId: string) => registry.resolveVisualizer(visualizerId) !== null }

/** Every kind of row and setting a CGA(2) graph may hold. */
function cgaGraph(): ExpressionDocument {
  const base = expressionDocument(
    [
      { id: 'note', kind: 'annotation', source: 'Circles and lines, with $n_\\infty$.' },
      { id: 'x', source: 'x = 1.5', control: { mode: 'slider', minimumSource: '-4', maximumSource: '4', stepSource: '0.01', animation: { mode: 'loop', direction: 'forward', durationSeconds: 12 } } },
      { id: 'a', source: 'A = (1, 2)', folder: ['Points'] },
      { id: 'b', source: 'B = point(-1, 0.5)', folder: ['Points'] },
      { id: 'k', source: 'K = circle(x, 0, 1.5)', normalization: 'natural' },
      { id: 'l', source: 'L = A ^ B ^ ninf', normalization: 'euclidean' },
      { id: 'p', source: 'P = K & L' },
      { id: 'f', source: 'F = n0 ^ ninf' },
      { id: 'v', source: 'exp(-0.5 * (e1 - 2e2) ^ ninf) >>> K' },
      { id: 'e', source: '' },
    ],
    {
      a: { labelVisible: true, pointStyle: 'square' },
      k: { style: 'green-4', strokeStyle: 'dashed', strokeWidthSource: '3' },
      p: { label: 'P = ${P}', labelVisible: true },
    },
    { id: 'cga-compatibility', title: 'CGA compatibility' },
  )
  return {
    ...base,
    ...CGA,
    view: { ...base.view, visualizerId: CGA.visualizerId },
    folders: [{ path: ['Points'], collapsed: false }],
  }
}

/** The parameters a definition takes by default, as a new graph of its algebra stores them. */
function defaultParameters(definition: ReturnType<typeof registry.definitions>[number]) {
  const validation = definition.validateParameters({})
  return validation.status === 'valid' ? validation.parameters : {}
}

/** The value or diagnostic of every row, for comparing two evaluations. */
function evaluatedRows(document: ExpressionDocument): string[] {
  const engine = registry.resolve(document.algebra)
  const interpretation = registry.resolveInterpretation(document.interpretation!)
  if (engine.status !== 'resolved' || interpretation.status !== 'resolved') throw new Error('unresolved')
  return evaluateDocument(document, { engine: engine.engine, interpretation: interpretation.interpretation }).map(({ item, evaluation }) =>
    `${item.id}: ${evaluation === null ? 'empty' : evaluation.status === 'valid' ? evaluation.inspection : evaluation.status === 'invalid' ? evaluation.diagnostic.code : evaluation.status}`)
}

describe('CGA(2) document compatibility (C2D-010)', () => {
  it('round-trips a CGA(2) document through the canonical format, byte for byte, in format version 17', () => {
    const document = cgaGraph()
    const canonical = toCanonicalDocument(document)
    expect(canonical.formatVersion).toBe(CURRENT_FORMAT_VERSION)
    expect(CURRENT_FORMAT_VERSION).toBe(17)
    expect(canonical.languageVersion).toBe(CURRENT_LANGUAGE_VERSION)
    expect(CURRENT_LANGUAGE_VERSION).toBe(3)
    expect(canonical.algebra).toEqual(CGA.algebra)
    expect(canonical.interpretation).toEqual(CGA.interpretation)
    const text = serializeCanonicalDocument(canonical)
    const restored = fromCanonicalDocument(parseCanonicalDocument(text), restoreOptions)
    expect(restored.recoveryDiagnostic).toBeNull()
    expect(restored.document.view.visualizerId).toBe(CGA.visualizerId)
    expect(serializeCanonicalDocument(toCanonicalDocument(restored.document))).toBe(text)
    // Every row evaluates as before, n0 and ninf included.
    expect(evaluatedRows(restored.document)).toEqual(evaluatedRows(document))
    expect(evaluatedRows(document).some((row) => /LANG_|ALG_/.test(row))).toBe(false)
  })

  it('round-trips through a scene link', async () => {
    const canonical = toCanonicalDocument(cgaGraph())
    const link = await createSceneLink(canonical, 'https://example.org/gamut/')
    const decoded = await decodeSceneFragment(new URL(link).hash)
    expect(serializeCanonicalDocument(decoded)).toBe(serializeCanonicalDocument(canonical))
  })

  it('round-trips through the Text style of the expression panel, naming the algebra CGA', () => {
    const context: GraphTextContext = {
      algebras: registry.definitions().map((definition) => ({
        name: definition.badge.split(' ')[0],
        algebra: { algebraId: definition.algebraId, definitionVersion: definition.definitionVersion, conventionVersion: 1, parameters: defaultParameters(definition) },
        interpretation: { interpretationId: definition.standardInterpretationId, interpretationVersion: 1 },
        visualizerId: definition.standardVisualizerId,
      })),
      styles: new Set(['blue-4', 'green-4', 'red-4']),
      defaultsOf: () => ({ style: 'blue-4', orientationVisible: true, linesOrientationVisible: false }),
    }
    const document = cgaGraph()
    const { text } = graphText(document, context)
    expect(text.split('\n')[0]).toBe('@algebra: CGA')
    let next = 0
    const parsed = parseGraphText(text, document, context, () => `new-${next++}`)
    expect(parsed.status).toBe('valid')
    if (parsed.status !== 'valid') return
    expect(parsed.document.algebra).toEqual(CGA.algebra)
    expect(parsed.document.items.map(({ source }) => source)).toEqual(document.items.filter(({ source }) => source !== '').map(({ source }) => source))
    expect(graphText(parsed.document, context).text).toBe(text)
  })

  it('keeps an earlier PGA(2) graph that declares n0 and ninf as it was', () => {
    // A name of PGA(2) documents before CGA(2): still an ordinary name there.
    const pga = {
      ...expressionDocument([
        { id: 'o', source: 'n0 = point(0, 0)' },
        { id: 'i', source: 'ninf = ipoint(1, 0)' },
        { id: 'l', source: 'L = n0 & ninf' },
      ]),
      algebra: { algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 } },
      interpretation: { interpretationId: 'org.multivector.pga-2d', interpretationVersion: 1 },
    }
    const text = serializeCanonicalDocument(toCanonicalDocument(pga))
    const restored = fromCanonicalDocument(parseCanonicalDocument(text), restoreOptions).document
    expect(evaluatedRows(restored)).toEqual(evaluatedRows(pga))
    expect(evaluatedRows(restored).every((row) => !/LANG_|ALG_/.test(row))).toBe(true)
  })
})
