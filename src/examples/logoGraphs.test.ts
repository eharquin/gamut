import { describe, expect, it } from 'vitest'
import { createPga2Engine } from '../algebra/pgaEngine'
import { evaluateDocument } from '../application/evaluateDocument'
import { fromCanonicalDocument } from '../document/canonicalDocument'
import { PGA_2D_INTERPRETATION } from '../geometry/pga2Interpretation'
import { logoExample } from './logoGraphs'

describe('the logo graphs', () => {
  for (const scheme of ['light', 'dark'] as const) {
    it(`reads the ${scheme} one, shown with its grid, axes, graduations and multivector values`, () => {
      const example = logoExample(scheme)!
      expect(example).not.toBeNull()
      expect(example.document.view.display).toMatchObject({
        theme: scheme,
        gridVisible: true,
        axisLabelsVisible: true,
        graduationsVisible: true,
        valuesVisible: true,
      })
    })

    it(`explains the ${scheme} one: a title, comments, and every row evaluated`, () => {
      const { document } = fromCanonicalDocument(logoExample(scheme)!.document, { visualizerAvailable: () => true })
      expect(document.items[0]).toMatchObject({ kind: 'annotation', source: expect.stringMatching(/^# GAMUT\n/) })
      // Each letter's folder opens with a comment that names it.
      for (const folder of ['G', 'A', 'M']) {
        const first = document.items.find((item) => item.folder?.[0] === folder)
        expect(first).toMatchObject({ kind: 'annotation', source: expect.stringMatching(/^## /) })
      }
      const evaluated = evaluateDocument(document, { engine: createPga2Engine(), interpretation: PGA_2D_INTERPRETATION })
      const failing = evaluated.filter(({ item, evaluation }) => item.kind !== 'annotation' &&
        evaluation?.status !== 'valid' && evaluation?.status !== 'function')
      expect(failing.map(({ item }) => item.source)).toEqual([])
    })
  }
})
