import { describe, expect, it } from 'vitest'
import { createPga2Engine } from '../algebra/pgaEngine'
import { expressionDocument, type ExpressionItem } from '../document/expressionDocument'
import { analyseDocument } from './evaluateDocument'

const engine = createPga2Engine()
const document = (items: readonly ExpressionItem[]) => expressionDocument(items)

// The analysis that evaluation starts from (#392): parsed nodes, declarations,
// dependency edges and the results already known.
describe('the analysis of a document (#392)', () => {
  const items: ExpressionItem[] = [
    { id: 'a', source: 'A = point(1, 2)' },
    { id: 'b', source: 'B = A + point(0, 1)', positionSource: 'A' },
    { id: 'f', source: 'f(x) = x * x' },
    { id: 'c', source: 'c = f(2) + d' },
    { id: 'd', source: 'd = c' },
  ]

  it('exposes nodes, declarations, dependency edges and cycles', () => {
    const analysis = analyseDocument({ ...document(items), view: { positionEnabled: true } }, engine)
    expect([...analysis.declarations.keys()]).toEqual(['A', 'B', 'f', 'c', 'd'])
    const b = analysis.nodes.get('b:value')!
    expect(b.references.flatMap(analysis.dependencyKeys)).toEqual(['a:value'])
    expect(analysis.nodes.has('b:position')).toBe(true)
    // A call of an algebra function, such as point, is no dependency; a call of f is.
    expect(analysis.nodes.get('c:value')!.calls.map((call) => call.name)).toEqual(['f'])
    expect(analysis.results.get('c:value')).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_DEPENDENCY_CYCLE' } })
    expect(analysis.results.get('d:value')).toMatchObject({ status: 'invalid', diagnostic: { code: 'LANG_DEPENDENCY_CYCLE' } })
  })

  it('does not parse an unchanged row again, and parses a changed one', () => {
    const first = analyseDocument({ items, view: { positionEnabled: true } }, engine)
    const moved = items.map((item) => item.id === 'a' ? { ...item, source: 'A = point(3, 2)' } : item)
    const second = analyseDocument({ items: moved, view: { positionEnabled: true } }, engine)
    expect(second.nodes.get('b:value')!.expression).toBe(first.nodes.get('b:value')!.expression)
    expect(second.nodes.get('b:position')!.expression).toBe(first.nodes.get('b:position')!.expression)
    expect(second.nodes.get('a:value')!.expression).not.toBe(first.nodes.get('a:value')!.expression)
  })

  it('reads positions only when they are on', () => {
    const analysis = analyseDocument({ items, view: { positionEnabled: false } }, engine)
    expect(analysis.nodes.has('b:position')).toBe(false)
  })
})
