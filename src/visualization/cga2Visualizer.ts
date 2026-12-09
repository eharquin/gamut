import type { VisualizerDescriptor } from '../algebra/registry'

/** The SVG 2D visualizer of CGA(2): point markers, point pairs, circles, and unbounded lines (CGA-VIZ-001). */
export const CGA_2D_VISUALIZER: VisualizerDescriptor = Object.freeze<VisualizerDescriptor>({
  visualizerId: 'org.multivector.cga-2d',
  primitiveKinds: new Set(['point-marker', 'point-pair', 'circle', 'unbounded-line']),
  regionName: 'CGA 2D viewport',
  canvasName: 'Two-dimensional CGA viewport',
  describedKinds: [
    { kind: 'point-marker', singular: 'point', plural: 'points' },
    { kind: 'point-pair', singular: 'point pair', plural: 'point pairs' },
    { kind: 'circle', singular: 'circle', plural: 'circles' },
    { kind: 'unbounded-line', singular: 'line', plural: 'lines' },
  ],
})
