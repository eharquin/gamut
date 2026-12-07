import { describe, expect, it } from 'vitest'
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
  }
})
