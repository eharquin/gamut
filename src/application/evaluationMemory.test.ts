// @vitest-environment node
import v8 from 'node:v8'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'
import { createPga2Engine } from '../algebra/pgaEngine'
import { expressionDocument } from '../document/expressionDocument'
import { PGA_2D_INTERPRETATION } from '../geometry/pga2Interpretation'
import { evaluateDocument, type EvaluatedDocumentItem } from './evaluateDocument'

v8.setFlagsFromString('--expose-gc')
const collectGarbage = vm.runInNewContext('gc') as () => void

const PGA = { algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 } }
const context = { engine: createPga2Engine(), interpretation: PGA_2D_INTERPRETATION as never }

/** One frame of a slider on `phase`, which a mapped function reads. */
const frame = (phase: number) => ({
  ...expressionDocument([
    { id: 'phase', source: `phase = ${phase}` },
    { id: 'f', source: 'f(s) = point(s / 100, phase)' },
    { id: 'c', source: 'C = map(f, [0...100])' },
  ]),
  algebra: PGA,
})

/** A weak reference to a row's value, made apart so that no variable of the test holds the value. */
function weakValue(item: EvaluatedDocumentItem): WeakRef<object> {
  const state = item.evaluation
  if (state?.status !== 'valid') throw new Error('the row is not valid')
  return new WeakRef(state.value)
}

describe('the memory of an incremental evaluation (#392, #446)', () => {
  it('lets the frames before the previous one be collected', async () => {
    let previous = evaluateDocument(frame(0), context)
    // The list of the first frame, which only that frame's memory holds.
    const first = weakValue(previous[2])
    // A weak reference holds its target until the end of the job that made it.
    await new Promise((resolve) => setTimeout(resolve, 0))
    for (let step = 1; step <= 5; step += 1) previous = evaluateDocument(frame(step / 10), context, previous)
    expect(previous[2].evaluation?.status).toBe('valid')
    collectGarbage()
    // Each function's definition kept the evaluation that made it, and with it
    // the memory of the frame before: the whole gesture stayed alive.
    expect(first.deref()).toBeUndefined()
  })
})
