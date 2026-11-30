// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { declaredName } from '../src/language/declaredName'
import { anchorPropertyAvailable, type AnchorProperty } from '../src/visualization/anchoring'
import { snapshotCases } from './evaluationSnapshot'
import { evaluate } from './pipeline'

// An anchor rejected without evaluating (#389, PERF-002) must be one that
// evaluation would refuse: on every shipped example and bench graph, every
// target the rule rejects gives an invalid position when tried for real.
describe('anchors rejected without evaluating (#389)', () => {
  const rejections: Record<string, number> = {}
  it.each(snapshotCases().map((testCase) => [testCase.name, testCase] as const))('%s: never rejects a valid anchor', (name, { graph }) => {
    const evaluated = evaluate(graph)
    const dragged = evaluated.filter(({ evaluation }) => evaluation?.status === 'valid' && evaluation.valueType === 'single'
      && graph.interpretation.supportsPosition(evaluation.entity)).slice(0, 3)
    const targets = evaluated.filter(({ item, evaluation }) => declaredName(item.source) && evaluation?.status === 'valid'
      && evaluation.valueType === 'single' && evaluation.primitive).slice(0, 40)
    let rejected = 0
    for (const moved of dragged) {
      for (const target of targets) {
        if (target.item.id === moved.item.id || target.evaluation?.status !== 'valid' || target.evaluation.valueType !== 'single') continue
        for (const property of ['position', 'head'] as const satisfies readonly AnchorProperty[]) {
          if (anchorPropertyAvailable(graph.interpretation, target.evaluation.entity, property)) continue
          rejected += 1
          const positionSource = `${declaredName(target.item.source)}.${property}`
          const document = {
            ...graph.document,
            items: graph.document.items.map((item) => item.id === moved.item.id ? { ...item, positionSource } : item),
          }
          const status = evaluate(graph, document).find(({ item }) => item.id === moved.item.id)?.positionEvaluation?.status
          expect(status, `${moved.item.source} at ${positionSource}`).not.toBe('valid')
        }
      }
    }
    rejections[name] = rejected
  }, 60_000)

  it('has tried real rejections, in PGA(2) and in VGA(2)', () => {
    const total = (prefix: string) => Object.entries(rejections)
      .filter(([name]) => name.includes(prefix)).reduce((sum, [, count]) => sum + count, 0)
    expect(total('pga')).toBeGreaterThan(0)
    expect(total('vga')).toBeGreaterThan(0)
  })
})
