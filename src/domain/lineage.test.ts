import { describe, expect, it } from 'vitest'
import { VGA_2D_BASIS } from '../algebra/vgaEngine'
import { combinedLineage, ElementIdentity, elementName, ownedList } from './languageValue'
import { ownedMultivector } from './multivector'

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

describe('the name of a list element (#393)', () => {
  const elements = [0, 1, 2].map((index) => ({ id: new ElementIdentity('e', index), value: ownedMultivector([index, 0, 0, 0], VGA_2D_BASIS) }))
  it('is name[i] in a flat list and name[i][j] in a list of lists', () => {
    expect([0, 1, 2].map((index) => elementName('L', ownedList(elements), index))).toEqual(['L[0]', 'L[1]', 'L[2]'])
    expect([0, 1, 2].map((index) => elementName('L', ownedList(elements, [1, 2]), index))).toEqual(['L[0][0]', 'L[1][0]', 'L[1][1]'])
  })
})
