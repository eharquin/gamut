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
        // The size of the drawing is a variable of the graph, not a view setting (#528).
        objectScale: 1,
      })
    })

    it(`sizes the ${scheme} one with object_size, which draws it at the former object scale 2 (#528)`, () => {
      const { document } = fromCanonicalDocument(logoExample(scheme)!.document, { visualizerAvailable: () => true })
      expect(document.items.map((item) => item.source)).toContain('object_size = 2')
      const sizes = Object.values(document.appearance).flatMap((appearance) => [
        appearance?.pointSizeSource, appearance?.strokeWidthSource,
        appearance?.primitiveStyles?.points?.pointSizeSource, appearance?.primitiveStyles?.points?.strokeWidthSource,
        appearance?.primitiveStyles?.lines?.strokeWidthSource,
      ]).filter((source): source is string => !!source)
      expect(sizes.length).toBeGreaterThan(0)
      expect(sizes.filter((source) => !source.endsWith(' * object_size'))).toEqual([])
    })

    it(`explains the ${scheme} one: a title, comments, and every row evaluated`, () => {
      const { document } = fromCanonicalDocument(logoExample(scheme)!.document, { visualizerAvailable: () => true })
      expect(document.items[0]).toMatchObject({ kind: 'annotation', source: expect.stringMatching(/^# GAMUT\n/) })
      // A heading names each letter's folder, just above it.
      for (const folder of ['G', 'A', 'M U T']) {
        const index = document.items.findIndex((item) => item.folder?.[0] === folder)
        expect(document.items[index - 1]).toMatchObject({ kind: 'annotation', source: expect.stringMatching(/^## /) })
      }
      // The points that shape the letters can be dragged, the control points of the curves included.
      const draggable = document.items.filter((item) => document.appearance[item.id]?.draggable &&
        document.appearance[item.id]?.visible && /^\w+ = point\(-?[\d.]+, -?[\d.]+\)$/.test(item.source))
      expect(draggable.map((item) => item.source.split(' =')[0])).toEqual([
        'G_start', 'G_end', 'G_control', 'G_bar_end',
        'apex', 'left_foot', 'right_foot', 'left_control', 'right_control',
        'M1', 'M2', 'M3', 'M4', 'M5', 'U1', 'U2', 'U3', 'U4', 'T_left', 'T_right', 'T_foot',
      ])
      const evaluated = evaluateDocument(document, { engine: createPga2Engine(), interpretation: PGA_2D_INTERPRETATION })
      const failing = evaluated.filter(({ item, evaluation }) => item.kind !== 'annotation' &&
        evaluation?.status !== 'valid' && evaluation?.status !== 'function')
      expect(failing.map(({ item }) => item.source)).toEqual([])
    })
  }
})
