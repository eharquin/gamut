import { describe, expect, it } from 'vitest'
import { combinedLineage, ElementIdentity } from './languageValue'

describe('combining the lineages of operands (#393)', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((owner) => new ElementIdentity(owner))

  it('keeps each identity once, in the order it first appears', () => {
    expect(combinedLineage([[b, a], [a, c], [c, b]])).toEqual([b, a, c])
  })

  it('reuses a lineage that one operand alone has, or that all share', () => {
    const shared = a.alone()
    expect(combinedLineage([shared, [], shared])).toBe(shared)
    expect(combinedLineage([[], shared])).toBe(shared)
    expect(a.alone()).toBe(shared)
  })

  it('gives an empty lineage for operands without one', () => {
    expect(combinedLineage([[], []])).toEqual([])
  })

  it('removes the repeats of an array that it did not make', () => {
    expect(combinedLineage([[a, b, a]])).toEqual([a, b])
  })

  it('merges long lineages, such as a reduction over a list, in order', () => {
    const many = Array.from({ length: 40 }, (_, index) => new ElementIdentity('l', index))
    expect(combinedLineage([many, [...many].reverse(), [a]])).toEqual([...many, a])
  })
})
