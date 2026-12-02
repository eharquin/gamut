import type { OwnedColor } from '../domain/color'
import { declaredName } from '../language/declaredName'
import type { EvaluatedDocumentItem } from './evaluateDocument'

/** What an appearance finds at the color row it refers to (#416). */
export type ColorRowState = Readonly<{ color: OwnedColor }> | Readonly<{ error: string }>

/** The color row of an item identity, as an appearance reads it. */
export type ColorRowLookup = (itemId: string) => ColorRowState

const lookups = new WeakMap<readonly EvaluatedDocumentItem[], ColorRowLookup>()

/**
 * The color rows of an evaluation, by item identity (#416). A row that is
 * gone, invalid, or not one color gives the reason the object falls back to
 * its style. The lookup is made once per evaluation: the panel asks it for
 * every row.
 */
export function colorRowLookup(items: readonly EvaluatedDocumentItem[]): ColorRowLookup {
  const known = lookups.get(items)
  if (known) return known
  const byId = new Map(items.map((entry) => [entry.item.id, entry]))
  const lookup: ColorRowLookup = (itemId) => {
    const entry = byId.get(itemId)
    if (!entry) return { error: 'Its color row no longer exists: the style is used.' }
    const evaluation = entry.evaluation
    if (evaluation?.status === 'valid' && evaluation.valueType === 'color') return { color: evaluation.value }
    if (evaluation?.status === 'invalid') return { error: 'Its color row is invalid: the style is used.' }
    return { error: 'Its color row is not a color: the style is used.' }
  }
  lookups.set(items, lookup)
  return lookup
}

/** A color row that an appearance menu offers (#416). */
export type ColorRowChoice = Readonly<{ id: string; name: string; color: OwnedColor }>

const choices = new WeakMap<readonly EvaluatedDocumentItem[], readonly ColorRowChoice[]>()

/**
 * The document's color rows, in document order, named by their declared
 * name, or `Color row n` by their rank when unnamed (#416).
 */
export function colorRowChoices(items: readonly EvaluatedDocumentItem[]): readonly ColorRowChoice[] {
  const known = choices.get(items)
  if (known) return known
  const found = items.flatMap((entry, index): ColorRowChoice[] =>
    entry.evaluation?.status === 'valid' && entry.evaluation.valueType === 'color'
      ? [{ id: entry.item.id, name: declaredName(entry.item.source) ?? `Color row ${index + 1}`, color: entry.evaluation.value }]
      : [])
  choices.set(items, found)
  return found
}
