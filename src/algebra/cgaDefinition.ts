import { type AlgebraDefinition } from './algebraDefinition'
import { CGA_2_DISPLAY_FRAMES, CGA_2_INFO } from './cga2Info'
import { CGA_2_ALGEBRA_REFERENCE, CGA_2_GENERAL_REFERENCE, CGA_2_REFERENCE } from './cgaReference'
import { createCga2Engine } from './cgaEngine'

/**
 * The built-in CGA definition, `definitionVersion: 1`: the CGA(n) family with
 * `dimension` as its only parameter, of which version 1 supports 2 (CGA-001).
 * It is registered once its language, interpretation, and visualizer exist
 * (#495); until then it is reached only by its tests.
 */
export const CGA_DEFINITION: AlgebraDefinition = Object.freeze({
  algebraId: 'org.multivector.cga',
  badge: 'CGA · 2D',
  outerProduct: 'join',
  definitionVersion: 1,
  conventionVersions: [1],
  capabilities: new Set([
    'org.multivector.capability.constructor.point',
    'org.multivector.capability.constructor.circle',
    'org.multivector.capability.constructor.line',
    'org.multivector.capability.constant.n0',
    'org.multivector.capability.constant.ninf',
    'org.multivector.capability.outer',
    'org.multivector.capability.inner',
    'org.multivector.capability.regressive',
    'org.multivector.capability.dual',
    'org.multivector.capability.reverse',
    'org.multivector.capability.grade-involution',
    'org.multivector.capability.inverse',
    'org.multivector.capability.power',
    'org.multivector.capability.sandwich',
    'org.multivector.capability.norm',
    'org.multivector.capability.normalize',
    'org.multivector.capability.exp',
    'org.multivector.capability.scalar-functions',
    'org.multivector.capability.pseudoscalar',
  ]),
  validateParameters(parameters) {
    const unknown = Object.keys(parameters).find((key) => key !== 'dimension')
    if (unknown) return { status: 'invalid', message: `unknown parameter “${unknown}”.` }
    const dimension = parameters.dimension ?? 2
    if (dimension !== 2) {
      return {
        status: 'invalid',
        message: `dimension ${String(dimension)} is not supported by definition version 1; only 2 is.`,
      }
    }
    return { status: 'valid', parameters: { dimension: 2 } }
  },
  createEngine() {
    return createCga2Engine()
  },
  info() {
    return CGA_2_INFO
  },
  displayFrames: CGA_2_DISPLAY_FRAMES,
  standardInterpretationId: 'org.multivector.cga-2d',
  standardVisualizerId: 'org.multivector.cga-2d',
  // The first of the CGA(2) examples (#503), shipped with the definition.
  showcaseExampleId: 'cga2-circles',
  generalReference: CGA_2_GENERAL_REFERENCE,
  expressionReference: CGA_2_REFERENCE,
  algebraReference: CGA_2_ALGEBRA_REFERENCE,
})
