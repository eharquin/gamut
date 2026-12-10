import type { ExpressionItem } from '../document/expressionDocument'
import { evaluateDocument, type EvaluatedDocumentItem } from './evaluateDocument'
import type { EvaluationContext } from './evaluateSource'

/** How many expressions the question names before it counts the rest (#509). */
export const NAMED_EXPRESSIONS = 5
/** The longest source the question writes out, in characters. */
const SHOWN_SOURCE_LENGTH = 48

/**
 * The expressions an algebra switch would put in error (#509): those valid in
 * the current algebra and invalid in the target one, read with its engine and
 * standard interpretation. A row already in error, a comment, or an empty row
 * is not counted: the switch is not what breaks it.
 */
export function expressionsBrokenBySwitch(
  items: readonly ExpressionItem[],
  current: readonly EvaluatedDocumentItem[],
  positionEnabled: boolean,
  target: EvaluationContext,
): readonly ExpressionItem[] {
  const valid = new Set(current
    .filter(({ item, evaluation }) => item.kind !== 'annotation' && evaluation !== null && evaluation.status !== 'invalid')
    .map(({ item }) => item.id))
  if (valid.size === 0) return []
  return evaluateDocument({ items, view: { positionEnabled } }, target)
    .filter(({ item, evaluation }) => valid.has(item.id) && evaluation?.status === 'invalid')
    .map(({ item }) => item)
}

/** Whether a graph writes `^` or `&`, whose roles may swap with the algebra (CGA-018). */
export function usesOuterOrRegressive(items: readonly ExpressionItem[]): boolean {
  return items.some((item) => item.kind !== 'annotation' &&
    [item.source, item.positionSource ?? ''].some((source) => /[\^&]/.test(source)))
}

/**
 * The question asked before an algebra switch, or null when it needs none:
 * the expressions it would put in error, and, for a saved graph, that the next
 * save stores it in the new algebra.
 */
export function algebraSwitchQuestion({ broken, from, to, savedAs, outerProducts = null }: Readonly<{
  broken: readonly ExpressionItem[]
  from: string
  to: string
  /** Where the graph is saved, named for the reader, and its name; null for a graph never saved. */
  savedAs: Readonly<{ name: string; place: string }> | null
  /**
   * What `^` does in each algebra, when the graph writes `^` or `&`: two
   * algebras where it differs swap the roles of `^` and `&` (CGA-018).
   */
  outerProducts?: Readonly<{ from: 'join' | 'meet'; to: 'join' | 'meet' }> | null
}>): string | null {
  const swapped = outerProducts !== null && outerProducts.from !== outerProducts.to
  if (broken.length === 0 && savedAs === null && !swapped) return null
  const parts: string[] = []
  if (swapped) {
    const roles = (outer: 'join' | 'meet') => outer === 'join' ? '^ joins and & intersects' : '^ intersects and & joins'
    parts.push(`In ${from}, ${roles(outerProducts.from)}; in ${to}, ${roles(outerProducts.to)}: the expressions written with them change meaning.`)
  }
  if (broken.length > 0) {
    const shown = broken.slice(0, NAMED_EXPRESSIONS).map(({ source }) => {
      const line = source.trim().replace(/\s+/g, ' ')
      return `• ${line.length > SHOWN_SOURCE_LENGTH ? `${line.slice(0, SHOWN_SOURCE_LENGTH - 1)}…` : line}`
    })
    const rest = broken.length - shown.length
    parts.push([
      `${broken.length === 1 ? '1 expression is' : `${broken.length} expressions are`} not valid in ${to} and will show an error:`,
      ...shown,
      ...(rest > 0 ? [`and ${rest} more.`] : []),
    ].join('\n'))
  }
  if (savedAs !== null) {
    parts.push(`“${savedAs.name}” is saved ${savedAs.place} as a ${from} graph; saving it then stores it as a ${to} graph.`)
  }
  parts.push(`Switch to ${to}${broken.length > 0 ? ' anyway' : ''}? One undo switches back.`)
  return parts.join('\n\n')
}
