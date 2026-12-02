import { inspectMultivector, type OwnedMultivector } from './multivector'

export const MAX_GENERATED_VALUES = 10_000

/**
 * The identity of a list element, or of a value a row names (#393): where it
 * was made (`owner`, such as a row's node or an expression's scope, kind and
 * span), its ordinal there when it has one, and the identities it was made
 * from. Identities compare by reference, so making one costs a small object
 * whatever its lineage; `identityKey` spells it out for tests and records.
 */
export class ElementIdentity {
  readonly owner: string
  readonly index: number | null
  readonly parents: readonly ElementIdentity[]

  constructor(owner: string, index: number | null = null, parents: readonly ElementIdentity[] = NO_PARENTS) {
    this.owner = owner
    this.index = index
    this.parents = parents
  }
}

const NO_PARENTS: readonly ElementIdentity[] = Object.freeze([])

/** The parent of a conditional's element that comes from a scalar branch. */
export const TRUE_IDENTITY = new ElementIdentity('true')
export const FALSE_IDENTITY = new ElementIdentity('false')

/**
 * An identity as one string: its owner, its index, then its parents' keys,
 * separated by colons. Two identities with the same key name the same
 * element; the evaluation never builds keys, only tests and records do.
 */
export function identityKey(identity: ElementIdentity): string {
  let key = identity.index === null ? identity.owner : `${identity.owner}:${identity.index}`
  for (const parent of identity.parents) key += `:${identityKey(parent)}`
  return key
}

export type ListElement = Readonly<{
  id: ElementIdentity
  value: OwnedMultivector
  sources?: readonly ElementIdentity[]
}>

export type OwnedList = Readonly<{
  kind: 'list'
  elements: readonly ListElement[]
  /**
   * A list of lists (#360), made only by `map`: the lengths of its inner
   * lists, in order, which partition `elements`. Absent for a flat list.
   * Only indexing reads its inner lists; every operation rejects it.
   */
  groups?: readonly number[]
}>

export type LanguageValue = OwnedMultivector | OwnedList

const elementIdentities = new WeakMap<OwnedMultivector, ElementIdentity>()

export function retainElementIdentity(
  value: OwnedMultivector,
  identity: ElementIdentity,
): OwnedMultivector {
  elementIdentities.set(value, identity)
  return value
}

/**
 * The identity a value stands for: a row's value, or a list element that an
 * index, a reduction or `map` took out of its list. An element inside its
 * list carries its identity in the list instead (#393).
 */
export function elementIdentity(value: OwnedMultivector): ElementIdentity | null {
  return elementIdentities.get(value) ?? null
}

const operationSources = new WeakMap<OwnedMultivector, readonly ElementIdentity[]>()

/**
 * Records the identities a single value was computed from, so a list element
 * built by an operation keeps its operands' lineage (position inheritance).
 */
export function retainOperationSources(
  value: OwnedMultivector,
  sources: readonly ElementIdentity[],
): OwnedMultivector {
  if (sources.length > 0) operationSources.set(value, Object.freeze([...new Set(sources)]))
  return value
}

/** The identities a value stands for: its own identity, else its operands'. */
export function valueLineage(value: OwnedMultivector): readonly ElementIdentity[] {
  const identity = elementIdentity(value)
  return identity ? [identity] : operationSources.get(value) ?? []
}

const outerConstructions = new WeakMap<
  OwnedMultivector,
  readonly [OwnedMultivector, OwnedMultivector]
>()

/**
 * Records the two operands an outer product was built from. This is
 * presentation provenance only (VIZ2D-007): it never changes the value, and
 * the interpretation validates it against the value before drawing.
 */
export function retainOuterConstruction(
  value: OwnedMultivector,
  sides: readonly [OwnedMultivector, OwnedMultivector],
): OwnedMultivector {
  outerConstructions.set(value, Object.freeze([sides[0], sides[1]] as const))
  return value
}

export function outerConstruction(
  value: OwnedMultivector,
): readonly [OwnedMultivector, OwnedMultivector] | null {
  return outerConstructions.get(value) ?? null
}

export function ownedList(elements: readonly ListElement[], groups?: readonly number[]): OwnedList {
  if (elements.length > MAX_GENERATED_VALUES) {
    throw new RangeError('A list cannot contain more than 10,000 elements.')
  }
  if (groups && groups.reduce((sum, length) => sum + length, 0) !== elements.length) {
    throw new RangeError('The inner lists of a list of lists must partition its elements.')
  }
  return Object.freeze({
    kind: 'list' as const,
    elements: Object.freeze(elements.map((element) => Object.freeze(element))),
    ...(groups ? { groups: Object.freeze([...groups]) } : {}),
  })
}

/** Whether a value is a list of lists (#360). */
export function isListOfLists(value: LanguageValue): value is OwnedList & Readonly<{ groups: readonly number[] }> {
  return value.kind === 'list' && value.groups !== undefined
}

/** The inner lists of a list of lists, as slices of its elements. */
export function innerLists(value: OwnedList & Readonly<{ groups: readonly number[] }>): readonly (readonly ListElement[])[] {
  let start = 0
  return value.groups.map((length) => {
    const inner = value.elements.slice(start, start + length)
    start += length
    return inner
  })
}

/**
 * Where element `index` of a list is: `[index]` in a flat list, `[i][j]` in
 * a list of lists (#360).
 */
export function elementPath(value: OwnedList, index: number): readonly number[] {
  if (!value.groups) return [index]
  let start = 0
  for (const [i, length] of value.groups.entries()) {
    if (index < start + length) return [i, index - start]
    start += length
  }
  return [index]
}

/** A list with the same elements' grouping as `like`, for a list rebuilt element by element. */
export function regroupedList(like: OwnedList, elements: readonly ListElement[]): OwnedList {
  return ownedList(elements, like.groups)
}

export function inspectLanguageValue(value: LanguageValue): string {
  // Blade names come from the value's own basis, so every algebra inspects alike.
  if (value.kind === 'multivector') return inspectMultivector(value)
  if (isListOfLists(value)) {
    return `[${innerLists(value).map((inner) =>
      `[${inner.map((element) => inspectLanguageValue(element.value)).join(', ')}]`).join(', ')}]`
  }
  return `[${value.elements.map((element) => inspectLanguageValue(element.value)).join(', ')}]`
}
