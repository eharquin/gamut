import type { AlgebraEngine } from '../algebra/algebraEngine'
import { pureScalar } from '../algebra/engineSupport'
import {
  combinedLineage,
  ownedList,
  valueLineage,
  type ElementIdentity as Identity,
  type LanguageValue,
  type ListElement,
  type OwnedList,
} from '../domain/languageValue'
import type { OwnedMultivector } from '../domain/multivector'
import { SCALAR_FUNCTIONS, type ScalarFunctionName } from '../domain/scalarFunctions'
import type { CoreExpressionNode } from '../language/ast'
import { languageFunction } from '../language/functions'

/**
 * `map(f, L…)` evaluated once on columns (#393), instead of once per
 * element, when every element is a plain number and the body of `f` is
 * arithmetic on numbers: numbers, `pi`, `tau`, its parameters, names of
 * rows holding a number, `+`, `-`, `*`, `/`, the scalar functions such as
 * `cos`, and at the top, optionally, a constructor of the algebra such as
 * `point(x, y)` or a coordinate tuple.
 *
 * Each element goes through the same floating-point operations as when the
 * body is evaluated for it: the engine's own scalar division
 * (`scalarDivisor`), `-0` written as `0` after every operation, and the
 * constructor called by the engine. Its lineage is that of the leaves it
 * read, in the order it read them, as `withLineage` records it node by node.
 *
 * Anything else, and any failure, returns null, and `map` evaluates the
 * body for each element as before, which gives every diagnostic. Nothing
 * is charged to the budget here: the caller charges the work, one unit per
 * node per element, as the evaluation of each element would.
 */
export type ColumnMapRequest = Readonly<{
  body: CoreExpressionNode
  parameters: readonly string[]
  lists: readonly OwnedList[]
  engine: AlgebraEngine
  /** The value of a name of the document that the body uses, as the call resolves it. */
  resolveReference: (name: string) => LanguageValue
  /** The identity of element `index` of the result. */
  identity: (index: number) => Identity
}>

export type ColumnMapResult = Readonly<{
  list: OwnedList
  /** The work the per-element evaluation charges: one unit per node of the body, per element. */
  work: number
}>

type Leaf = Readonly<{ parameter: number } | { lineage: readonly Identity[] }>

const unsupported = (): never => {
  throw new Error('unsupported by columns')
}

/** `-0` as `0`, and a non-finite value refused, as `ownedMultivector` does. */
function stored(value: number): number {
  if (!Number.isFinite(value)) unsupported()
  return value === 0 ? 0 : value
}

export function columnMap(request: ColumnMapRequest): ColumnMapResult | null {
  try {
    return evaluateColumns(request)
  } catch {
    // Unsupported, or a failure that the per-element evaluation reports.
    return null
  }
}

function evaluateColumns({ body, parameters, lists, engine, resolveReference, identity }: ColumnMapRequest): ColumnMapResult {
  const length = lists[0]?.elements.length ?? 0
  if (length === 0) unsupported()
  // Every argument is a plain number, read once per list.
  const parameterColumns = lists.map((list) => {
    const column = new Float64Array(length)
    for (let index = 0; index < length; index += 1) {
      const scalar = pureScalar(list.elements[index].value)
      if (scalar === null) unsupported()
      column[index] = scalar as number
    }
    return column
  })
  const leaves: Leaf[] = []
  let nodes = 0

  const evaluate = (node: CoreExpressionNode): Float64Array => {
    nodes += 1
    switch (node.kind) {
      case 'scalar': {
        leaves.push({ lineage: [] })
        return new Float64Array(length).fill(stored(node.value))
      }
      case 'reference': {
        if (node.property !== null) return unsupported()
        const parameter = parameters.indexOf(node.name)
        if (parameter >= 0) {
          leaves.push({ parameter })
          return parameterColumns[parameter]
        }
        const value = resolveReference(node.name)
        if (value.kind !== 'multivector') return unsupported()
        const scalar = pureScalar(value)
        if (scalar === null) return unsupported()
        leaves.push({ lineage: valueLineage(value) })
        return new Float64Array(length).fill(scalar)
      }
      case 'negate': {
        const operand = evaluate(node.operand)
        const result = new Float64Array(length)
        for (let index = 0; index < length; index += 1) result[index] = stored(operand[index] * -1)
        return result
      }
      case 'add':
      case 'multiply':
      case 'divide': {
        const left = evaluate(node.left)
        const right = evaluate(node.right)
        const result = new Float64Array(length)
        if (node.kind === 'add') {
          for (let index = 0; index < length; index += 1) result[index] = stored(left[index] + right[index])
        } else if (node.kind === 'multiply') {
          for (let index = 0; index < length; index += 1) result[index] = stored(left[index] * right[index])
        } else {
          for (let index = 0; index < length; index += 1) {
            result[index] = stored(left[index] * stored(engine.scalarDivisor(right[index])))
          }
        }
        return result
      }
      case 'function': {
        const entry = languageFunction(node.name)
        if (!entry || !entry.available(engine) || !(node.name in SCALAR_FUNCTIONS)) return unsupported()
        const definition = SCALAR_FUNCTIONS[node.name as ScalarFunctionName]
        // `min(L)` and `max(L)` of one argument reduce a list.
        if (node.arguments.length !== definition.arity) return unsupported()
        const args = node.arguments.map(evaluate)
        const result = new Float64Array(length)
        const scalars = new Array<number>(args.length)
        for (let index = 0; index < length; index += 1) {
          for (let position = 0; position < args.length; position += 1) scalars[position] = args[position][index]
          if (definition.domainError(scalars) !== null) unsupported()
          result[index] = stored(definition.apply(scalars))
        }
        return result
      }
      default:
        return unsupported()
    }
  }

  // At the top, a constructor of the algebra builds each element from its
  // numbers; otherwise each element is the number itself.
  let build: (index: number) => OwnedMultivector
  if (body.kind === 'call' || body.kind === 'tuple') {
    const name = body.kind === 'call' ? body.name : engine.tuple?.constructor
    const args = body.kind === 'call' ? body.arguments : body.components
    const arities = name === undefined ? undefined : engine.functions.get(name)
    if (name === undefined || !arities?.includes(args.length)) return unsupported()
    if (body.kind === 'tuple' && !engine.tuple!.arities.includes(args.length)) return unsupported()
    nodes += 1
    const columns = args.map(evaluate)
    const scalarsAt = (index: number) => columns.map((column) => engine.scalar(column[index]))
    build = (index) => engine.call(name, scalarsAt(index))
  } else if (body.kind === 'reference') {
    // A body that is only a name gives the argument itself, with its identity.
    return unsupported()
  } else {
    const column = evaluate(body)
    build = (index) => engine.scalar(column[index])
  }

  const fixed = leaves.map((leaf) => ('lineage' in leaf ? leaf.lineage : null))
  const elements: ListElement[] = new Array(length)
  const parts: (readonly Identity[])[] = new Array(leaves.length)
  for (let index = 0; index < length; index += 1) {
    const value = build(index)
    for (let position = 0; position < leaves.length; position += 1) {
      const leaf = leaves[position]
      parts[position] = 'parameter' in leaf
        ? lists[leaf.parameter].elements[index].id.alone()
        : fixed[position]!
    }
    const lineage = combinedLineage(parts)
    const id = identity(index)
    elements[index] = { id, value, sources: lineage.length > 0 ? lineage : id.alone() }
  }
  return { list: ownedList(elements), work: nodes * length }
}
