import { describe, expect, it } from 'vitest'
import { createBuiltinAlgebraRegistry } from '../algebra/builtinAlgebras'
import { CGA_DEFINITION } from '../algebra/cgaDefinition'
import { requireAvailableAlgebra } from '../application/algebraAvailability'
import { evaluateDocument } from '../application/evaluateDocument'
import { fromCanonicalDocument, parseCanonicalDocument, serializeCanonicalDocument } from '../document/canonicalDocument'
import { declaredName } from '../language/declaredName'
import { closeEnough } from '../test/cga2FixtureRecipes'
import { CGA2_EXAMPLE_VALUES } from './cga2ExampleValues'
import { CGA_EXAMPLES, readExamples, SHIPPED_EXAMPLES } from '.'

// The built-in registry, with the CGA definition it registers at #495.
const registry = createBuiltinAlgebraRegistry()
registry.register(CGA_DEFINITION)

describe('CGA(2) examples (#503, C2D-008)', () => {
  const { examples, diagnostic } = readExamples(CGA_EXAMPLES)

  it('reads every example, in CGA(2), in a CGA(2) folder, the first being the showcase', () => {
    expect(diagnostic).toBeNull()
    expect(examples.map((example) => example.id)).toEqual(CGA_EXAMPLES.map((example) => example.id))
    for (const example of examples) {
      expect(example.algebraId, example.id).toBe(CGA_DEFINITION.algebraId)
      expect(example.folder[0], example.id).toBe('CGA(2)')
      expect(example.document.interpretation?.interpretationId, example.id).toBe(CGA_DEFINITION.standardInterpretationId)
      expect(example.document.view.visualizerId, example.id).toBe(CGA_DEFINITION.standardVisualizerId)
    }
    expect(examples[0].id).toBe(CGA_DEFINITION.showcaseExampleId)
    // They join the library with the definition (#495).
    expect(SHIPPED_EXAMPLES.some((example) => example.id.startsWith('cga2-'))).toBe(false)
  })

  for (const { id, source } of CGA_EXAMPLES) {
    describe(id, () => {
      it('is stored in the current canonical format, byte for byte', () => {
        expect(source).toBe(`${serializeCanonicalDocument(parseCanonicalDocument(source))}\n`)
      })

      it('is written with n0 and ninf, never with the diagonal e3 and e4, nor e0 and einf', () => {
        const sources = parseCanonicalDocument(source).items.filter((item) => item.kind !== 'annotation').map((item) => item.source)
        for (const text of sources) expect(text, id).not.toMatch(/\be[0-9]*[034]\b|\beinf\b|\be0\b/)
      })

      it('evaluates without diagnostics to the values Kingdon computes', () => {
        const restored = fromCanonicalDocument(parseCanonicalDocument(source), {
          visualizerAvailable: (visualizerId) => registry.resolveVisualizer(visualizerId) !== null,
        })
        expect(() => requireAvailableAlgebra(registry, restored.document.algebra)).not.toThrow()
        const resolution = registry.resolve(restored.document.algebra)
        const interpretation = registry.resolveInterpretation(restored.document.interpretation)
        if (resolution.status !== 'resolved' || interpretation.status !== 'resolved') throw new Error('unresolved')
        const evaluated = evaluateDocument(restored.document, { engine: resolution.engine, interpretation: interpretation.interpretation })
        const failing = evaluated.filter(({ evaluation }) => evaluation?.status === 'invalid')
        expect(failing.map(({ item }) => item.source)).toEqual([])
        const expected = CGA2_EXAMPLE_VALUES[id]
        const named = new Map(evaluated.flatMap(({ item, evaluation }) => {
          const name = declaredName(item.source)
          return name && evaluation?.status === 'valid' && evaluation.valueType === 'single' ? [[name, evaluation.value] as const] : []
        }))
        expect(Object.keys(expected).length).toBeGreaterThan(2)
        for (const [name, coefficients] of Object.entries(expected)) {
          const value = named.get(name)
          expect(value, `${id}.${name}`).toBeDefined()
          expect(closeEnough(value!.coefficients, coefficients), `${id}.${name}`).toBeNull()
        }
      })
    })
  }

  it('draws what each example teaches', () => {
    const kinds = (id: string) => {
      const example = examples.find((candidate) => candidate.id === id)!
      const restored = fromCanonicalDocument(example.document, { visualizerAvailable: () => true }).document
      const resolution = registry.resolve(restored.algebra)
      const interpretation = registry.resolveInterpretation(restored.interpretation)
      if (resolution.status !== 'resolved' || interpretation.status !== 'resolved') throw new Error('unresolved')
      return Object.fromEntries(evaluateDocument(restored, { engine: resolution.engine, interpretation: interpretation.interpretation })
        .flatMap(({ item, evaluation }) => {
          const name = declaredName(item.source)
          return name && evaluation?.status === 'valid' && evaluation.valueType === 'single'
            ? [[name, interpretation.interpretation.describe(evaluation.entity)]]
            : []
        }))
    }
    expect(kinds('cga2-circles')).toMatchObject({ K: 'Circle', L: 'Line', P: 'Point pair' })
    expect(kinds('cga2-meeting-circles')).toMatchObject({ P: 'Point pair' })
    expect(kinds('cga2-lines-as-circles')).toMatchObject({ K: 'Circle', L: 'Line' })
    expect(kinds('cga2-flat-points')).toMatchObject({ F: 'Flat point', V: 'Direction' })
    expect(kinds('cga2-inversion')).toMatchObject({ Q: 'Point', M: 'Circle' })
    expect(kinds('cga2-reflections')).toMatchObject({ HL: 'Point', HK: 'Point' })
    expect(kinds('cga2-versors')).toMatchObject({ KR: 'Circle', KT: 'Circle', KD: 'Circle', T: 'Translator', D: 'Dilator' })
  })
})
