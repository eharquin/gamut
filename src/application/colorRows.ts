import type { OwnedColor } from '../domain/color'
import { declaredName } from '../language/declaredName'
import type { EvaluatedDocumentItem } from './evaluateDocument'

/**
 * What an appearance finds at the color row it refers to: one color (#416),
 * a list of colors that a list object pairs with its elements (#415), or why
 * there is none.
 */
export type ColorRowState =
  | Readonly<{ color: OwnedColor }>
  | Readonly<{ colors: readonly OwnedColor[] }>
  | Readonly<{ error: string }>

/** The color row of an item identity, as an appearance reads it. */
export type ColorRowLookup = (itemId: string) => ColorRowState

const lookups = new WeakMap<readonly EvaluatedDocumentItem[], ColorRowLookup>()

/**
 * The color rows of an evaluation, by item identity (#416). A row that is
 * gone, invalid, or neither a color nor a list of colors gives the reason the
 * object falls back to its style. The lookup is made once per evaluation: the
 * panel asks it for every row.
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
    if (evaluation?.status === 'valid' && evaluation.valueType === 'colors') return { colors: evaluation.value.colors }
    if (evaluation?.status === 'invalid') return { error: 'Its color row is invalid: the style is used.' }
    return { error: 'Its color row is not a color: the style is used.' }
  }
  lookups.set(items, lookup)
  return lookup
}

/**
 * A color row that an appearance menu offers (#416): its color, or for a list
 * of colors (#415) its first color and all of them, which only a list object
 * can take.
 */
export type ColorRowChoice = Readonly<{ id: string; name: string; color: OwnedColor; colors?: readonly OwnedColor[] }>

const choices = new WeakMap<readonly EvaluatedDocumentItem[], readonly ColorRowChoice[]>()

/**
 * The document's color rows and rows of colors, in document order, named by
 * their declared name, or `Color row n` by their rank when unnamed (#416).
 * An empty list of colors is not offered: it has no color to show.
 */
export function colorRowChoices(items: readonly EvaluatedDocumentItem[]): readonly ColorRowChoice[] {
  const known = choices.get(items)
  if (known) return known
  const found = items.flatMap((entry, index): ColorRowChoice[] => {
    const evaluation = entry.evaluation
    if (evaluation?.status !== 'valid') return []
    const name = declaredName(entry.item.source) ?? `Color row ${index + 1}`
    if (evaluation.valueType === 'color') return [{ id: entry.item.id, name, color: evaluation.value }]
    if (evaluation.valueType === 'colors' && evaluation.value.colors.length > 0) {
      return [{ id: entry.item.id, name, color: evaluation.value.colors[0], colors: evaluation.value.colors }]
    }
    return []
  })
  choices.set(items, found)
  return found
}
