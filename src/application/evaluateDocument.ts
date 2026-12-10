import { registeredSymbols, type AlgebraEngine } from '../algebra/algebraEngine'
import { pureScalar } from '../algebra/engineSupport'
import {
  colorFrom,
  inspectColor,
  inspectColorList,
  isColorFunction,
  ownedColorList,
  type ColorFunctionName,
  type OwnedColor,
} from '../domain/color'
import type {
  ExpressionDocument,
  ExpressionItem,
} from '../document/expressionDocument'
import type { SourceSpan } from '../domain/diagnostic'
import {
  inspectMultivector,
  type OwnedMultivector,
} from '../domain/multivector'
import {
  ElementIdentity,
  elementIdentity,
  elementName,
  inspectLanguageValue,
  outerConstruction,
  ownedList,
  regroupedList,
  retainElementIdentity,
  type LanguageValue,
} from '../domain/languageValue'
import {
  evaluateExpression,
  ExpressionEvaluationError,
  validatedListIndex,
  type EvaluationBudget,
  type FunctionScope,
} from '../evaluation/evaluateExpression'
import { languageFunction } from '../language/functions'
import { type AnyInterpretation, type InterpretedEntity, type PrimitiveConstruction } from '../geometry/interpretation'
import type { CoreExpressionNode, SurfaceExpressionNode, SymbolNode } from '../language/ast'
import { declaredName } from '../language/declaredName'
import { lowerExpression } from '../language/lowerExpression'
import {
  parseDocumentExpression,
  parseExpression,
  type ParsedDocumentExpression,
} from '../language/parseExpression'
import { normalizeItemValue } from './normalization'
import {
  presentEvaluation,
  type EvaluationContext,
  type EvaluationState,
} from './evaluateSource'

export type EvaluatedDocumentItem = Readonly<{
  item: ExpressionItem
  position: number
  evaluation: EvaluationState | null
  positionEvaluation: EvaluationState | null
  headInspection: string | null
}>

type NodeProperty = 'value' | 'position'
type ReferenceProperty = 'position' | 'head' | null
type Reference = Readonly<{
  name: string
  property: ReferenceProperty
  span: SourceSpan
}>
type ParsedNode = Readonly<{
  key: string
  item: ExpressionItem
  position: number
  property: NodeProperty
  expression: SurfaceExpressionNode
  declaration: ParsedDocumentExpression['declaration']
  /** The names the source uses as values; a function's parameters are not among them. */
  references: readonly Reference[]
  /** The names the source calls that may be declared functions (#340). */
  calls: readonly Reference[]
}>

/** The function `iterate(f, …)` or `map(f, …)` names, which is called, not used as a value (#341, #360). */
function iteratedFunction(expression: SurfaceExpressionNode): Reference | null {
  if (expression.kind !== 'call-expression' || (expression.callee !== 'iterate' && expression.callee !== 'map')) return null
  const [first] = expression.arguments
  return first?.kind === 'reference' && first.property === null
    ? { name: first.name, property: null, span: first.span }
    : null
}

/** The arguments of a call that are values: all but the function `iterate` or `map` names. */
function functionArguments(expression: Extract<SurfaceExpressionNode, { kind: 'call-expression' }>) {
  return iteratedFunction(expression) ? expression.arguments.slice(1) : expression.arguments
}

/** Every name called as `name(…)` that is not a common-language function, and the function `iterate` or `map` names. */
function collectCalls(expression: SurfaceExpressionNode): Reference[] {
  const own: Reference[] = expression.kind === 'call-expression' && !languageFunction(expression.callee)
    ? [{ name: expression.callee, property: null, span: expression.span }]
    : []
  const iterated = iteratedFunction(expression)
  return [...own, ...(iterated ? [iterated] : []), ...surfaceChildren(expression).flatMap(collectCalls)]
}

/** The first registered symbol of `names` a source uses, such as `n0` in CGA, or null. */
function firstSymbol(expression: SurfaceExpressionNode, names: ReadonlySet<string>): SymbolNode | null {
  if (expression.kind === 'symbol') return names.has(expression.name) ? expression : null
  for (const child of surfaceChildren(expression)) {
    const found = firstSymbol(child, names)
    if (found) return found
  }
  return null
}

/** The direct sub-expressions of a node. */
function surfaceChildren(expression: SurfaceExpressionNode): readonly SurfaceExpressionNode[] {
  switch (expression.kind) {
    case 'unary-expression': return [expression.operand]
    case 'binary-expression': return [expression.left, expression.right]
    case 'property-expression': return [expression.object]
    case 'vector-constructor':
    case 'tuple': return expression.components
    case 'call-expression': return expression.arguments
    case 'list-expression': return expression.elements
    case 'range-expression': return [expression.start, ...(expression.next ? [expression.next] : []), expression.end]
    case 'index-expression': return [expression.object, expression.index]
    case 'reference':
    case 'scalar-literal':
    case 'basis-blade':
    case 'pseudoscalar':
    case 'symbol': return []
  }
}

function nodeKey(itemId: string, property: NodeProperty): string {
  return `${itemId}:${property}`
}

function diagnostic(
  code: string,
  message: string,
  span: SourceSpan,
): EvaluationState {
  return {
    status: 'invalid',
    diagnostic: { code, severity: 'error', message, span },
  }
}

function collectReferences(expression: SurfaceExpressionNode): Reference[] {
  switch (expression.kind) {
    case 'reference':
      return [{
        name: expression.name,
        property: expression.property,
        span: expression.span,
      }]
    case 'unary-expression':
      return collectReferences(expression.operand)
    case 'binary-expression':
      return [
        ...collectReferences(expression.left),
        ...collectReferences(expression.right),
      ]
    case 'property-expression':
      return collectReferences(expression.object)
    case 'vector-constructor':
    case 'tuple':
      return expression.components.flatMap(collectReferences)
    case 'call-expression':
      return functionArguments(expression).flatMap(collectReferences)
    case 'list-expression':
      return expression.elements.flatMap(collectReferences)
    case 'range-expression':
      return [expression.start, ...(expression.next ? [expression.next] : []), expression.end]
        .flatMap(collectReferences)
    case 'index-expression':
      return [...collectReferences(expression.object), ...collectReferences(expression.index)]
    case 'scalar-literal':
    case 'basis-blade':
    case 'pseudoscalar':
    case 'symbol':
      return []
  }
}

function isPositionValue(interpretation: AnyInterpretation, value: LanguageValue): boolean {
  return value.kind === 'multivector'
    ? interpretation.isPositionValue(value)
    : value.elements.every((element) => interpretation.isPositionValue(element.value))
}

function supportsEvaluationPosition(
  interpretation: AnyInterpretation,
  evaluation: Extract<EvaluationState, { status: 'valid' }>,
): boolean {
  return evaluation.valueType === 'list'
    ? evaluation.elements.every((element) => interpretation.supportsPosition(element.entity))
    : interpretation.supportsPosition(evaluation.entity)
}

function supportsDirectPosition(
  interpretation: AnyInterpretation,
  evaluation: Extract<EvaluationState, { status: 'valid' }>,
): boolean {
  return evaluation.valueType === 'single' && interpretation.supportsPosition(evaluation.entity)
}

function addPositionValues(
  value: LanguageValue,
  position: LanguageValue,
  engine: AlgebraEngine,
): LanguageValue {
  if (value.kind === 'multivector' && position.kind === 'multivector') {
    return engine.add(position, value)
  }
  if (value.kind !== 'list') return value
  const positions = position.kind === 'list' ? position.elements : null
  if (positions && positions.length !== 1 && positions.length !== value.elements.length) {
    throw new ExpressionEvaluationError(
      'GEOM_POSITION_LENGTH',
      `Position list length ${positions.length} does not match value list length ${value.elements.length}.`,
      { start: 0, end: 0 },
    )
  }
  // A list of lists keeps its inner lists (#360).
  return regroupedList(value, value.elements.map((element, index) => ({
    id: element.id,
    sources: element.sources,
    value: engine.add(
      positions
        ? positions[positions.length === 1 ? 0 : index].value
        : position as OwnedMultivector,
      element.value,
    ),
  })))
}

/**
 * Whether the declaration `name` is one of `targets` or depends on one of
 * them, directly or through other declarations, their positions included.
 * A drag that rewrites `targets` uses it to refuse a kept value, such as a
 * weight, that the rewrite would change (#181).
 */
export function declarationDependsOn(
  items: readonly ExpressionItem[],
  name: string,
  targets: ReadonlySet<string>,
): boolean {
  const declarations = new Map<string, ExpressionItem>()
  for (const item of items) {
    if (item.kind === 'annotation') continue
    const parsed = parseDocumentExpression(item.source)
    if (parsed.ok && parsed.source.declaration) declarations.set(parsed.source.declaration.name, item)
  }
  const visited = new Set<string>()
  const pending = [name]
  while (pending.length > 0) {
    const current = pending.pop()!
    if (targets.has(current)) return true
    if (visited.has(current)) continue
    visited.add(current)
    const item = declarations.get(current)
    if (!item) continue
    for (const source of [item.source, item.positionSource ?? '']) {
      const parsed = parseDocumentExpression(source)
      // A called function is a dependency too, through its body (#340).
      if (parsed.ok) pending.push(...[...collectReferences(parsed.source.expression), ...collectCalls(parsed.source.expression)]
        .map((reference) => reference.name))
    }
  }
  return false
}

/**
 * Evaluates value and position sources as separate document graph nodes.
 *
 * Position metadata never enters the owned value. Missing and invalid
 * positions render at the origin while preserving a valid item value.
 */
/**
 * What evaluation reads of a document: its items, and whether positions are
 * on. The rest of the view (viewport, display) never changes a value, so that
 * a pan or a zoom evaluates nothing (PERF-001, #388).
 */
export type EvaluationDocument = Readonly<{
  items: ExpressionDocument['items']
  view: Readonly<{ positionEnabled: ExpressionDocument['view']['positionEnabled'] }>
}>

/**
 * The analysis of a document before evaluation (#392): its parsed nodes, its
 * declarations, its dependency edges, and the results already known, such as
 * parse failures, duplicate names and cycles. Evaluation starts from a copy of
 * those results.
 */
export type DocumentAnalysis = Readonly<{
  nodes: ReadonlyMap<string, ParsedNode>
  declarations: ReadonlyMap<string, readonly ParsedNode[]>
  results: ReadonlyMap<string, EvaluationState | null>
  dependencyKeys: (reference: Reference) => string[]
}>

type ParsedValueSource =
  | Readonly<{ ok: false; diagnostic: Extract<ReturnType<typeof parseDocumentExpression>, { ok: false }>['diagnostic'] }>
  | Readonly<{ ok: true; source: Extract<ReturnType<typeof parseDocumentExpression>, { ok: true }>['source']; references: readonly Reference[]; calls: readonly Reference[] }>
type ParsedPositionSource =
  | Readonly<{ ok: false; diagnostic: Extract<ReturnType<typeof parseExpression>, { ok: false }>['diagnostic'] }>
  | Readonly<{ ok: true; expression: SurfaceExpressionNode; references: readonly Reference[]; calls: readonly Reference[] }>

/**
 * Parsed sources, by row (#392). A row the document keeps unchanged is the
 * same object from one evaluation to the next, so it is not parsed again;
 * its source is checked too, in case a row object is reused with another.
 */
const parsedValues = new WeakMap<ExpressionItem, Readonly<{ source: string; symbols: ReadonlySet<string>; parsed: ParsedValueSource }>>()
const parsedPositions = new WeakMap<ExpressionItem, Readonly<{ source: string; symbols: ReadonlySet<string>; parsed: ParsedPositionSource }>>()

/** `symbols`: the constants of the active algebra, which change how a source reads (language §6). */
function parsedSource(item: ExpressionItem, symbols: ReadonlySet<string>): ParsedValueSource {
  const cached = parsedValues.get(item)
  if (cached && cached.source === item.source && cached.symbols === symbols) return cached.parsed
  const result = parseDocumentExpression(item.source, symbols)
  const parsed: ParsedValueSource = result.ok
    ? { ok: true, source: result.source, references: collectReferences(result.source.expression), calls: collectCalls(result.source.expression) }
    : { ok: false, diagnostic: result.diagnostic }
  parsedValues.set(item, { source: item.source, symbols, parsed })
  return parsed
}

function parsedPositionSource(item: ExpressionItem, symbols: ReadonlySet<string>): ParsedPositionSource {
  const source = item.positionSource!
  const cached = parsedPositions.get(item)
  if (cached && cached.source === source && cached.symbols === symbols) return cached.parsed
  const result = parseExpression(source, symbols)
  const parsed: ParsedPositionSource = result.ok
    ? { ok: true, expression: result.expression, references: collectReferences(result.expression), calls: collectCalls(result.expression) }
    : { ok: false, diagnostic: result.diagnostic }
  parsedPositions.set(item, { source, symbols, parsed })
  return parsed
}

export function analyseDocument(
  document: EvaluationDocument,
  engine: EvaluationContext['engine'],
): DocumentAnalysis {
  const nodes = new Map<string, ParsedNode>()
  const results = new Map<string, EvaluationState | null>()
  const symbols = registeredSymbols(engine)
  // A graph read in an algebra that registers a name it declares, such as a
  // variable `n0` read in CGA(2): its declaration is refused, and a row that
  // uses the name is too, so that it never takes the constant silently (#502).
  const shadowed = new Set(symbols.size === 0 ? [] : document.items.flatMap((item) => {
    const name = item.kind === 'annotation' ? null : declaredName(item.source)
    return name !== null && symbols.has(name) ? [name] : []
  }))
  const shadowing = (expression: SurfaceExpressionNode): EvaluationState | null => {
    const symbol = shadowed.size === 0 ? null : firstSymbol(expression, shadowed)
    return symbol && diagnostic(
      'LANG_RESERVED_NAME',
      `“${symbol.name}” is declared in this graph, but it is a constant of the active algebra: rename the declaration.`,
      symbol.span,
    )
  }

  document.items.forEach((item, index) => {
    const valueKey = nodeKey(item.id, 'value')
    if (item.kind === 'annotation') {
      results.set(valueKey, null)
      return
    }
    if (item.source.trim() === '') {
      results.set(valueKey, null)
    } else {
      const parsed = parsedSource(item, symbols)
      if (!parsed.ok) {
        results.set(valueKey, {
          status: 'invalid',
          diagnostic: parsed.diagnostic,
        })
      } else {
        const parameters = new Set(parsed.source.declaration?.parameters?.map(({ name }) => name))
        nodes.set(valueKey, {
          key: valueKey,
          item,
          position: index + 1,
          property: 'value',
          expression: parsed.source.expression,
          declaration: parsed.source.declaration,
          references: parsed.references.filter((reference) => !parameters.has(reference.name)),
          // A function of the active algebra, such as `line`, is never a dependency.
          calls: parsed.calls.filter((call) => !engine.functions.has(call.name)),
        })
        const conflict = shadowing(parsed.source.expression)
        if (conflict) results.set(valueKey, conflict)
      }
    }
    // A function has no position of its own.
    if (nodes.get(valueKey)?.declaration?.parameters) return

    const positionSource = document.view.positionEnabled
      ? item.positionSource?.trim() ?? ''
      : ''
    if (!positionSource) return
    const positionKey = nodeKey(item.id, 'position')
    const parsedPosition = parsedPositionSource(item, symbols)
    if (!parsedPosition.ok) {
      results.set(positionKey, {
        status: 'invalid',
        diagnostic: parsedPosition.diagnostic,
      })
    } else {
      nodes.set(positionKey, {
        key: positionKey,
        item,
        position: index + 1,
        property: 'position',
        expression: parsedPosition.expression,
        declaration: null,
        references: parsedPosition.references,
        calls: parsedPosition.calls.filter((call) => !engine.functions.has(call.name)),
      })
      const conflict = shadowing(parsedPosition.expression)
      if (conflict) results.set(positionKey, conflict)
    }
  })

  const declarations = new Map<string, ParsedNode[]>()
  for (const node of nodes.values()) {
    if (node.property !== 'value' || !node.declaration) continue
    const entries = declarations.get(node.declaration.name) ?? []
    entries.push(node)
    declarations.set(node.declaration.name, entries)
  }

  for (const [name, entries] of declarations) {
    if (entries.length < 2) continue
    for (const entry of entries) {
      results.set(
        entry.key,
        diagnostic(
          'LANG_DUPLICATE_NAME',
          `The name “${name}” is declared more than once.`,
          entry.declaration!.span,
        ),
      )
    }
  }

  const dependencyKeys = (reference: Reference): string[] => {
    const targets = declarations.get(reference.name)
    if (targets?.length !== 1) return []
    const target = targets[0]
    if (reference.property === null) return [target.key]
    const positionKey = nodeKey(target.item.id, 'position')
    if (reference.property === 'position') {
      return nodes.has(positionKey) ? [positionKey] : []
    }
    return [
      target.key,
      ...(nodes.has(positionKey) ? [positionKey] : []),
    ]
  }

  const cycleKeys = new Set<string>()
  const visited = new Set<string>()
  const visiting: string[] = []
  const findCycles = (node: ParsedNode) => {
    if (visited.has(node.key)) return
    const cycleStart = visiting.indexOf(node.key)
    if (cycleStart >= 0) {
      visiting.slice(cycleStart).forEach((key) => cycleKeys.add(key))
      return
    }
    visiting.push(node.key)
    for (const reference of [...node.references, ...node.calls]) {
      dependencyKeys(reference).forEach((key) => {
        const dependency = nodes.get(key)
        if (dependency) findCycles(dependency)
      })
    }
    visiting.pop()
    visited.add(node.key)
  }
  nodes.forEach(findCycles)

  for (const key of cycleKeys) {
    const node = nodes.get(key)!
    results.set(
      key,
      diagnostic(
        'LANG_DEPENDENCY_CYCLE',
        `This ${node.property} source is part of a dependency cycle.`,
        node.declaration?.span ?? node.expression.span,
      ),
    )
  }

  return { nodes, declarations, results, dependencyKeys }
}

type ValidState = Extract<EvaluationState, { status: 'valid' }>
type ColorState = Extract<EvaluationState, { valueType: 'color' | 'colors' }>

/** Whether a row's value is a color or a list of colors (#381, #415). */
function isColorValued(state: ValidState): state is ColorState {
  return state.valueType === 'color' || state.valueType === 'colors'
}

const isBareReference = (expression: CoreExpressionNode) =>
  expression.kind === 'reference' && expression.property === null

/**
 * Where a row's expression may name a color (#415): as an element of a
 * list, as in [C0, C1], or as the list it indexes, as in colors[2]. Each
 * place is the start of the name.
 */
function colorSlots(expression: CoreExpressionNode): ReadonlySet<number> {
  const slots = new Set<number>()
  if (expression.kind === 'list') {
    for (const element of expression.elements) if (isBareReference(element)) slots.add(element.origin.start)
  }
  if (expression.kind === 'index' && isBareReference(expression.object)) slots.add(expression.object.origin.start)
  return slots
}

/**
 * The value of a row that builds colors, or null for any other row (#381,
 * #415): a color function, a list of colors, or a list of colors indexed.
 * `colorReferences` holds the colors the row names, by the start of their
 * name.
 */
function evaluateColorRow(
  expression: CoreExpressionNode,
  colorReferences: ReadonlyMap<number, ColorState>,
  evaluateArgument: (argument: CoreExpressionNode) => LanguageValue,
): EvaluationState | null {
  if (expression.kind === 'function' && isColorFunction(expression.name)) {
    return evaluateColor(expression.name, expression.arguments, expression.origin, evaluateArgument)
  }
  if (expression.kind === 'list') {
    const isColor = (element: CoreExpressionNode) =>
      (element.kind === 'function' && isColorFunction(element.name)) ||
      (element.kind === 'reference' && colorReferences.has(element.origin.start))
    if (!expression.elements.some(isColor)) return null
    const colors: OwnedColor[] = []
    for (const [index, element] of expression.elements.entries()) {
      const origin = expression.elementOrigins[index]
      const state = element.kind === 'function' && isColorFunction(element.name)
        ? evaluateColor(element.name, element.arguments, element.origin, evaluateArgument)
        : element.kind === 'reference' ? colorReferences.get(element.origin.start) : undefined
      if (!state) {
        return diagnostic('LANG_COLOR_LIST', `List element ${index} is not a color: a list of colors holds colors only.`, origin)
      }
      if (state.status === 'invalid') return state
      if (state.status !== 'valid' || state.valueType !== 'color') {
        return diagnostic('LANG_NESTED_LIST', `List element ${index} is a list of colors; nested lists are not supported.`, origin)
      }
      colors.push(state.value)
    }
    return colorsState(colors)
  }
  if (expression.kind === 'index' && expression.object.kind === 'reference') {
    const list = colorReferences.get(expression.object.origin.start)
    if (!list) return null
    if (list.valueType !== 'colors') {
      return diagnostic('LANG_INDEX_TYPE', 'Only a list can be indexed.', expression.object.origin)
    }
    const { colors } = list.value
    try {
      const index = evaluateArgument(expression.index)
      if (index.kind === 'multivector') {
        return colorState(colors[validatedListIndex(index, colors.length, expression.index)])
      }
      return colorsState(index.elements.map((element, position) =>
        colors[validatedListIndex(element.value, colors.length, expression.index, position)]))
    } catch (error) {
      if (!(error instanceof ExpressionEvaluationError)) throw error
      return diagnostic(error.code, error.message, error.origin)
    }
  }
  return null
}

/**
 * A call to `rgb(…)`, `hsv(…)` or `hsl(…)` (#381): each argument shall be a
 * number within the range the color space gives it. Lists of numbers
 * broadcast like the arguments of any function (#415): lists of one length
 * pair up, a number or a list of one applies to every element, and the
 * call gives a list of colors.
 */
function evaluateColor(
  name: ColorFunctionName,
  args: readonly CoreExpressionNode[],
  origin: SourceSpan,
  evaluateArgument: (argument: CoreExpressionNode) => LanguageValue,
): EvaluationState {
  const components: (number | readonly number[])[] = []
  for (const argument of args) {
    let component: LanguageValue
    try {
      component = evaluateArgument(argument)
    } catch (error) {
      if (!(error instanceof ExpressionEvaluationError)) throw error
      return diagnostic(error.code, error.message, error.origin)
    }
    if (component.kind === 'list') {
      // A list of lists, as `map` makes, counts all its elements in order,
      // as a list of colors pairs with the elements of a list of lists.
      const numbers = component.elements.map(({ value }) => pureScalar(value))
      if (numbers.some((value) => value === null)) {
        return diagnostic(
          'LANG_COLOR_COMPONENT',
          `A component of “${name}” must be a number or a list of numbers.`,
          argument.origin,
        )
      }
      components.push(numbers as number[])
      continue
    }
    const scalar = pureScalar(component)
    if (scalar === null) {
      return diagnostic('LANG_COLOR_COMPONENT', `A component of “${name}” must be a number.`, argument.origin)
    }
    components.push(scalar)
  }
  const lengths = components.flatMap((component) => (typeof component === 'number' ? [] : [component.length]))
  if (lengths.length === 0) {
    const result = colorFrom(name, components as number[])
    if (!result.ok) return diagnostic('LANG_COLOR_COMPONENT', result.message, args[result.component].origin)
    return colorState(result.color)
  }
  if (lengths.some((length) => length === 0)) {
    if (lengths.every((length) => length === 0)) return colorsState([])
    return diagnostic('LANG_LIST_LENGTH', 'An empty list is incompatible with a non-empty list.', origin)
  }
  const length = Math.max(...lengths)
  if (lengths.some((candidate) => candidate !== 1 && candidate !== length)) {
    return diagnostic('LANG_LIST_LENGTH', `List lengths ${[...new Set(lengths)].join(' and ')} are incompatible.`, origin)
  }
  const colors: OwnedColor[] = []
  for (let index = 0; index < length; index += 1) {
    const picked = components.map((component) =>
      typeof component === 'number' ? component : component[component.length === 1 ? 0 : index])
    const result = colorFrom(name, picked)
    if (!result.ok) {
      return diagnostic('LANG_COLOR_COMPONENT', `List element ${index}: ${result.message}`, args[result.component].origin)
    }
    colors.push(result.color)
  }
  return colorsState(colors)
}

function colorState(color: OwnedColor): EvaluationState {
  return {
    status: 'valid',
    valueType: 'color',
    value: color,
    inspection: inspectColor(color),
    entity: COLOR_ENTITY,
    primitive: null,
    elements: null,
    elementId: null,
    visualization: AVAILABLE,
  }
}

function colorsState(colors: readonly OwnedColor[]): EvaluationState {
  const value = ownedColorList(colors)
  return {
    status: 'valid',
    valueType: 'colors',
    value,
    inspection: inspectColorList(value),
    entity: COLOR_ENTITY,
    primitive: null,
    elements: null,
    elementId: null,
    visualization: AVAILABLE,
  }
}

const COLOR_ENTITY = Object.freeze({ kind: 'color' as const })
const AVAILABLE = Object.freeze({ status: 'available' as const })

/** What one node's evaluation was, kept so that the next evaluation can reuse it (#392). */
type NodeMemory = Readonly<{
  source: string
  positionSource: string | undefined
  normalization: ExpressionItem['normalization']
  position: number
  /** How the node's names resolved: the rows they named, and its parameters' clashes. */
  signature: string
  /** The nodes whose results it read, in the order it evaluates them. */
  dependencies: readonly string[]
  state: EvaluationState
  /** The budget its own expression consumed. */
  consumed: EvaluationBudget
}>

type DocumentMemory = Readonly<{
  engine: EvaluationContext['engine']
  interpretation: EvaluationContext['interpretation']
  positionEnabled: EvaluationDocument['view']['positionEnabled']
  nodes: ReadonlyMap<string, NodeMemory>
}>

const memories = new WeakMap<readonly EvaluatedDocumentItem[], DocumentMemory>()

/**
 * How a node reads the values its names resolved to. Made here, outside the
 * evaluation, so that the closure holds `resolved` alone: a function's
 * definition keeps it, and a closure made inside the evaluation would keep
 * the evaluation's whole scope with it, the previous evaluation's memory
 * included, and so every earlier frame of a gesture, in a chain (#446).
 */
function referenceResolver(
  resolved: ReadonlyMap<string, LanguageValue>,
): (name: string, property: 'position' | 'head' | null) => LanguageValue {
  return (name, property) => resolved.get(`${name}:${property ?? 'value'}`)!
}

const NOT_INHERITED = Object.freeze({ position: null, conflict: false })

const isLimit = (state: EvaluationState | null | undefined) =>
  state?.status === 'invalid' && state.diagnostic.code.startsWith('LIMIT_')

/**
 * Evaluates a document. Given the evaluation of a previous version of it
 * (#392), a node whose row, rank and name resolution are unchanged, and
 * whose dependencies were all reused, keeps its previous result: a drag
 * re-evaluates only the rows that depend on the dragged one. The result is
 * that of a full evaluation: every reused node charges the budget what it
 * consumed, and an evaluation that reaches a limit is done again in full,
 * since only then could the order of the charges matter.
 */
export function evaluateDocument(
  document: EvaluationDocument,
  context: EvaluationContext,
  previous?: readonly EvaluatedDocumentItem[],
): readonly EvaluatedDocumentItem[] {
  const memory = reusableMemory(document, context, previous)
  let evaluation = evaluateWith(document, context, memory?.nodes ?? null, null)
  if (evaluation.reused && evaluation.limited) evaluation = evaluateWith(document, context, null, null)
  memories.set(evaluation.items, {
    engine: context.engine,
    interpretation: context.interpretation,
    positionEnabled: document.view.positionEnabled,
    nodes: evaluation.nodes,
  })
  return evaluation.items
}

/**
 * One row of a document, as `evaluateDocument` would give it (#395). The
 * nodes are evaluated as there, reusing what the previous evaluation still
 * holds, but only this row is presented: validating an anchor candidate of a
 * dragged base costs the rows its position reaches, not the primitives of
 * every list.
 */
export function evaluateDocumentItem(
  document: EvaluationDocument,
  context: EvaluationContext,
  itemId: string,
  previous?: readonly EvaluatedDocumentItem[],
): EvaluatedDocumentItem | null {
  const memory = reusableMemory(document, context, previous)
  let evaluation = evaluateWith(document, context, memory?.nodes ?? null, itemId)
  if (evaluation.reused && evaluation.limited) evaluation = evaluateWith(document, context, null, itemId)
  return evaluation.items[0] ?? null
}

function reusableMemory(
  document: EvaluationDocument,
  context: EvaluationContext,
  previous: readonly EvaluatedDocumentItem[] | undefined,
): DocumentMemory | null {
  const memory = previous ? memories.get(previous) : undefined
  return memory &&
    memory.engine === context.engine &&
    memory.interpretation === context.interpretation &&
    memory.positionEnabled === document.view.positionEnabled
    ? memory
    : null
}

/**
 * Evaluates a document, reusing the previous results that still hold, and
 * presents every row, or only the row `only`.
 */
function evaluateWith(
  document: EvaluationDocument,
  context: EvaluationContext,
  previous: ReadonlyMap<string, NodeMemory> | null,
  only: string | null,
): Readonly<{
  items: readonly EvaluatedDocumentItem[]
  nodes: ReadonlyMap<string, NodeMemory>
  reused: boolean
  limited: boolean
}> {
  const { engine, interpretation } = context
  const analysis = analyseDocument(document, engine)
  const { nodes, declarations } = analysis
  const results = new Map(analysis.results)
  const evaluationBudget: EvaluationBudget = { work: 0, generatedValues: 0 }
  const memorized = new Map<string, NodeMemory>()
  const consumedBy = new Map<string, EvaluationBudget>()
  let reused = false

  /**
   * How a node's names resolve in this document, and the nodes it reads. A
   * row added, removed or renamed elsewhere changes the signature of the
   * nodes whose names it now declares, or no longer declares.
   */
  const resolutionOf = (node: ParsedNode): Readonly<{ signature: string; dependencies: string[] }> => {
    const parts: string[] = []
    const dependencies: string[] = []
    const keysOf = (name: string) => declarations.get(name)?.map((target) => target.key) ?? []
    for (const call of node.calls) {
      const builtin = engine.functions.has(call.name)
      const keys = builtin ? [] : keysOf(call.name)
      parts.push(`call ${call.name}${builtin ? ' builtin' : ''} ${keys.join(',')}`)
      dependencies.push(...keys)
    }
    for (const reference of node.references) {
      const keys = keysOf(reference.name)
      parts.push(`reference ${reference.name} ${keys.join(',')}`)
      if (keys.length === 1) dependencies.push(keys[0])
    }
    for (const parameter of node.declaration?.parameters ?? []) {
      parts.push(`parameter ${parameter.name} ${declarations.has(parameter.name)} ${engine.functions.has(parameter.name)}`)
    }
    return { signature: parts.join('\n'), dependencies }
  }

  /**
   * The previous result of a node, if it still holds. A node that reads a
   * position or a head is always evaluated again: inherited positions may
   * read every list of the document.
   */
  const reuse = (node: ParsedNode): EvaluationState | null => {
    const before = previous?.get(node.key)
    // A value node reads its row's source and normalization; a position
    // node, its position source. A row changed elsewhere keeps the other.
    const sameRow = node.property === 'value'
      ? before?.source === node.item.source && before.normalization === node.item.normalization
      : before?.positionSource === node.item.positionSource
    if (!before || !sameRow ||
        before.position !== node.position ||
        isLimit(before.state) ||
        node.references.some((reference) => reference.property !== null)) return null
    const { signature, dependencies } = resolutionOf(node)
    if (signature !== before.signature) return null
    for (const key of dependencies) {
      if (evaluateNode(nodes.get(key)!) !== previous!.get(key)?.state) return null
    }
    evaluationBudget.work += before.consumed.work
    evaluationBudget.generatedValues += before.consumed.generatedValues
    results.set(node.key, before.state)
    memorized.set(node.key, before)
    reused = true
    return before.state
  }

  const evaluateNode = (node: ParsedNode): EvaluationState => {
    const existing = results.get(node.key)
    if (existing !== undefined && existing !== null) return existing
    const kept = reuse(node)
    if (kept) return kept
    const state = computeNode(node)
    const { signature, dependencies } = resolutionOf(node)
    memorized.set(node.key, {
      source: node.item.source,
      positionSource: node.item.positionSource,
      normalization: node.item.normalization,
      position: node.position,
      signature,
      dependencies,
      state,
      consumed: consumedBy.get(node.key) ?? { work: 0, generatedValues: 0 },
    })
    return state
  }

  /** The declared function a call names, once its row has been evaluated (#340). */
  const functionScope: FunctionScope = {
    depth: 0,
    resolve: (name) => {
      const targets = declarations.get(name)
      if (targets?.length !== 1 || !targets[0].declaration?.parameters) return undefined
      const state = results.get(targets[0].key)
      return state?.status === 'function' ? state.definition : undefined
    },
  }

  const computeNode = (node: ParsedNode): EvaluationState => {
    const parameters = node.declaration?.parameters ?? null
    if (parameters) {
      const name = node.declaration!.name
      if (engine.functions.has(name)) {
        const invalid = diagnostic(
          'LANG_RESERVED_NAME',
          `“${name}” is a function of the active algebra.`,
          node.declaration!.span,
        )
        results.set(node.key, invalid)
        return invalid
      }
      // A parameter never hides a name of the document or of the algebra.
      const shadowing = parameters.find((parameter) =>
        declarations.has(parameter.name) || engine.functions.has(parameter.name))
      if (shadowing) {
        const invalid = diagnostic(
          'LANG_PARAMETER_NAME',
          declarations.has(shadowing.name)
            ? `The parameter “${shadowing.name}” has the name of an item of the document.`
            : `The parameter “${shadowing.name}” has the name of a function of the active algebra.`,
          shadowing.span,
        )
        results.set(node.key, invalid)
        return invalid
      }
    }

    // A call to a declared function needs that function, valid.
    for (const call of node.calls) {
      const targets = declarations.get(call.name)
      if (!targets || engine.functions.has(call.name)) continue
      const failure = targets.length > 1
        ? diagnostic('LANG_DUPLICATE_NAME', `The name “${call.name}” is declared more than once.`, call.span)
        : !targets[0].declaration?.parameters
          ? diagnostic('LANG_NOT_A_FUNCTION', `“${call.name}” is not a function.`, call.span)
          : evaluateNode(targets[0]).status === 'invalid'
            ? diagnostic('LANG_INVALID_DEPENDENCY', `The function “${call.name}” is invalid.`, call.span)
            : null
      if (failure) {
        results.set(node.key, failure)
        return failure
      }
    }

    const resolved = new Map<string, LanguageValue>()
    /** The colors named where a row may name them, by the start of their name. */
    const colorReferences = new Map<number, ColorState>()
    for (const reference of node.references) {
      const targets = declarations.get(reference.name)
      if (!targets) {
        const invalid = diagnostic(
          'LANG_UNDEFINED_NAME',
          `The name “${reference.name}” is not defined.`,
          reference.span,
        )
        results.set(node.key, invalid)
        return invalid
      }
      if (targets.length > 1) {
        const invalid = diagnostic(
          'LANG_DUPLICATE_NAME',
          `The name “${reference.name}” is declared more than once.`,
          reference.span,
        )
        results.set(node.key, invalid)
        return invalid
      }

      const target = targets[0]
      const valueResult = evaluateNode(target)
      if (valueResult.status === 'invalid') {
        const invalid = diagnostic(
          'LANG_INVALID_DEPENDENCY',
          `The dependency “${reference.name}” is invalid.`,
          reference.span,
        )
        results.set(node.key, invalid)
        return invalid
      }
      if (valueResult.status === 'function') {
        const invalid = diagnostic(
          'LANG_FUNCTION_VALUE',
          `“${reference.name}” is a function: call it, as in ${valueResult.signature}.`,
          reference.span,
        )
        results.set(node.key, invalid)
        return invalid
      }
      if (isColorValued(valueResult)) {
        // A color is a row's value (#381): a row may name one alone, as
        // the alias `D = C`, list colors, as in [C0, C1], or index a list
        // of them, as in colors[2] (#415); any other use is a diagnostic.
        const lowered = lowerExpression(node.expression)
        if (!parameters && node.property === 'value' && reference.property === null) {
          if (lowered.kind === 'reference' && lowered.name === reference.name && lowered.property === null) {
            results.set(node.key, valueResult)
            return valueResult
          }
          if (colorSlots(lowered).has(reference.span.start)) {
            colorReferences.set(reference.span.start, valueResult)
            continue
          }
        }
        const invalid = diagnostic(
          'LANG_COLOR_VALUE',
          `“${reference.name}” is a color, which cannot be used inside an expression; a row may name it alone, as in D = ${reference.name}.`,
          reference.span,
        )
        results.set(node.key, invalid)
        return invalid
      }

      if (
        reference.property === 'position' &&
        !supportsEvaluationPosition(interpretation, valueResult)
      ) {
        const invalid = diagnostic(
          'LANG_UNSUPPORTED_PROPERTY',
          `The value “${reference.name}” does not support position.`,
          reference.span,
        )
        results.set(node.key, invalid)
        return invalid
      }

      if (
        reference.property === 'head' &&
        (valueResult.valueType === 'list'
          ? valueResult.elements.some((element) => !interpretation.supportsHead(element.entity))
          : !interpretation.supportsHead(valueResult.entity))
      ) {
        const invalid = diagnostic(
          'LANG_UNSUPPORTED_PROPERTY',
          `The value “${reference.name}” does not support head.`,
          reference.span,
        )
        results.set(node.key, invalid)
        return invalid
      }

      // A plain reference reads the value alone: the positions below, one per
      // element of a list, are made only for `.position` and `.head` (#446).
      if (reference.property === null) {
        resolved.set(`${reference.name}:value`, valueResult.value)
        continue
      }
      const positionNode = supportsDirectPosition(interpretation, valueResult)
        ? nodes.get(nodeKey(target.item.id, 'position'))
        : undefined
      // An empty position is the origin of the active algebra, where the
      // object is drawn: zero in VGA(2), the origin point e12 in PGA(2) (#235).
      const emptyPosition = () => reference.property === null
        ? engine.scalar(0)
        : interpretation.positionValue({ x: 0, y: 0 }, engine.basis)
      // A list of lists keeps its inner lists in its positions too (#360).
      let positionValue: LanguageValue = valueResult.valueType === 'list'
        ? regroupedList(valueResult.value, valueResult.elements.map((element) => ({
            id: element.id,
            value: emptyPosition(),
          })))
        : emptyPosition()
      if (
        reference.property !== null &&
        valueResult.valueType === 'list' &&
        !positionNode
      ) {
        for (const candidate of nodes.values()) {
          if (candidate.property !== 'position') continue
          const candidateValue = results.get(nodeKey(candidate.item.id, 'value'))
          if (candidateValue?.status === 'valid' &&
              supportsDirectPosition(interpretation, candidateValue)) {
            evaluateNode(candidate)
          }
        }
        const localLineage = new Map<ElementIdentity, readonly ElementIdentity[]>()
        const localPositions = new Map<ElementIdentity, Readonly<{ x: number; y: number }>>()
        for (const candidate of nodes.values()) {
          if (candidate.property !== 'value') continue
          const candidateValue = results.get(candidate.key)
          if (candidateValue?.status !== 'valid') continue
          if (candidateValue.valueType === 'list') {
            candidateValue.value.elements.forEach((element) =>
              localLineage.set(element.id, element.sources ?? []))
          }
          const candidatePosition = results.get(nodeKey(candidate.item.id, 'position'))
          if (candidatePosition?.status !== 'valid') continue
          // A color has no position (#381).
          if (isColorValued(candidateValue) || isColorValued(candidatePosition)) continue
          if (candidateValue.valueType === 'single') {
            if (candidateValue.elementId && candidatePosition.value.kind === 'multivector') {
              localPositions.set(candidateValue.elementId,
                interpretation.positionOf(candidatePosition.value))
            }
            continue
          }
          candidateValue.value.elements.forEach((element, elementIndex) => {
            const position = candidatePosition.value.kind === 'list'
              ? candidatePosition.value.elements[
                  candidatePosition.value.elements.length === 1 ? 0 : elementIndex
                ]?.value
              : candidatePosition.value
            if (position) localPositions.set(element.id, interpretation.positionOf(position))
          })
        }
        const resolvePosition = (
          elementId: ElementIdentity,
          visiting = new Set<ElementIdentity>(),
        ): Readonly<{ position: Readonly<{ x: number; y: number }> | null; conflict: boolean }> => {
          const direct = localPositions.get(elementId)
          if (direct) return { position: direct, conflict: false }
          if (visiting.has(elementId)) return { position: null, conflict: false }
          visiting.add(elementId)
          const inherited = (localLineage.get(elementId) ?? [])
            .map((source) => resolvePosition(source, visiting))
            .filter((result) => result.position !== null)
          visiting.delete(elementId)
          const first = inherited[0]?.position ?? null
          const conflict = inherited.some((result) => result.conflict) ||
            inherited.some((result) =>
              result.position!.x !== first!.x || result.position!.y !== first!.y)
          return { position: conflict ? null : first, conflict }
        }
        const inherited = valueResult.value.elements.map((element) =>
          resolvePosition(element.id))
        if (inherited.some((result) => result.conflict)) {
          const invalid = diagnostic(
            'GEOM_POSITION_CONFLICT',
            `The dependency “${reference.name}.position” has conflicting inherited positions.`,
            reference.span,
          )
          results.set(node.key, invalid)
          return invalid
        }
        positionValue = regroupedList(valueResult.value, valueResult.value.elements.map((element, elementIndex) => {
          const position = inherited[elementIndex].position ?? { x: 0, y: 0 }
          return {
            id: element.id,
            sources: element.sources,
            value: interpretation.positionValue(position, engine.basis),
          }
        }))
      }
      if (reference.property !== null && positionNode) {
        const positionResult = evaluateNode(positionNode)
        if (positionResult.status !== 'valid' || isColorValued(positionResult)) {
          const invalid = diagnostic(
            'LANG_INVALID_DEPENDENCY',
            `The dependency “${reference.name}.position” is invalid.`,
            reference.span,
          )
          results.set(node.key, invalid)
          return invalid
        }
        if (
          valueResult.value.kind === 'list' &&
          positionResult.value.kind === 'list' &&
          positionResult.value.elements.length !== 1 &&
          positionResult.value.elements.length !== valueResult.value.elements.length
        ) {
          const invalid = diagnostic(
            'GEOM_POSITION_LENGTH',
            `Position list length ${positionResult.value.elements.length} does not match value list length ${valueResult.value.elements.length}.`,
            reference.span,
          )
          results.set(node.key, invalid)
          return invalid
        }
        positionValue = positionResult.value
      }

      let value: LanguageValue = positionValue
      if (reference.property !== 'position') {
        if (reference.property === 'head') {
          value = addPositionValues(valueResult.value, positionValue, engine)
        } else {
          value = valueResult.value
        }
      }
      resolved.set(
        `${reference.name}:${reference.property ?? 'value'}`,
        value,
      )
    }

    const resolveReference = referenceResolver(resolved)
    if (parameters) {
      const state: EvaluationState = {
        status: 'function',
        signature: `${node.declaration!.name}(${parameters.map(({ name }) => name).join(', ')})`,
        definition: {
          name: node.declaration!.name,
          parameters: parameters.map(({ name }) => name),
          body: lowerExpression(node.expression),
          resolveReference,
        },
      }
      results.set(node.key, state)
      return state
    }

    const lowered = lowerExpression(node.expression)
    if (node.property === 'value') {
      const evaluateArgument = (argument: CoreExpressionNode) =>
        evaluateExpression(argument, engine, resolveReference, node.item.id, evaluationBudget, functionScope)
      const state = evaluateColorRow(lowered, colorReferences, evaluateArgument)
      if (state) {
        results.set(node.key, state)
        return state
      }
    }

    let value: LanguageValue
    const budgetBefore = { ...evaluationBudget }
    try {
      value = evaluateExpression(
        lowered,
        engine,
        resolveReference,
        node.item.id,
        evaluationBudget,
        functionScope,
      )
    } catch (error) {
      if (!(error instanceof ExpressionEvaluationError)) throw error
      const invalid = diagnostic(error.code, error.message, error.origin)
      results.set(node.key, invalid)
      return invalid
    } finally {
      consumedBy.set(node.key, {
        work: evaluationBudget.work - budgetBefore.work,
        generatedValues: evaluationBudget.generatedValues - budgetBefore.generatedValues,
      })
    }
    if (
      node.property === 'value' &&
      node.item.normalization &&
      value.kind === 'multivector'
    ) {
      value = normalizeItemValue(node.item.normalization, value, engine, interpretation).value
    }
    if (node.property === 'position' && !isPositionValue(interpretation, value)) {
      const invalid = diagnostic(
        'GEOM_INVALID_POSITION',
        `A position must evaluate to ${interpretation.positionDescription}.`,
        node.expression.span,
      )
      results.set(node.key, invalid)
      return invalid
    }

    if (node.property === 'value' && value.kind === 'multivector' && !elementIdentity(value)) {
      retainElementIdentity(value, new ElementIdentity(node.key))
    }
    const presented = presentEvaluation(
      value,
      interpretation,
      node.declaration?.name ?? `Vector ${node.position}`,
    )
    results.set(node.key, presented)
    return presented
  }

  for (const node of nodes.values()) {
    if (node.property === 'value') evaluateNode(node)
  }
  for (const node of nodes.values()) {
    if (node.property !== 'position') continue
    const valueResult = results.get(nodeKey(node.item.id, 'value'))
    if (
      valueResult?.status === 'valid' &&
      supportsDirectPosition(interpretation, valueResult)
    ) {
      evaluateNode(node)
    }
  }

  type Point = Readonly<{ x: number; y: number }>
  const explicitPositions = new Map<ElementIdentity, Point>()
  for (const node of nodes.values()) {
    if (node.property !== 'value') continue
    const valueResult = results.get(node.key)
    if (valueResult?.status !== 'valid') continue
    const positionResult = results.get(nodeKey(node.item.id, 'position'))
    if (positionResult?.status !== 'valid') continue
    // A color has no position (#381).
    if (isColorValued(valueResult) || isColorValued(positionResult)) continue
    if (valueResult.valueType === 'single') {
      if (valueResult.elementId && positionResult.value.kind === 'multivector') {
        explicitPositions.set(valueResult.elementId, interpretation.positionOf(positionResult.value))
      }
      continue
    }
    valueResult.value.elements.forEach((element, elementIndex) => {
      const positionValue = positionResult.value
      const position = positionValue.kind === 'list'
        ? positionValue.elements[positionValue.elements.length === 1 ? 0 : elementIndex]?.value
        : positionValue
      if (!position) return
      explicitPositions.set(element.id, interpretation.positionOf(position))
    })
  }

  // The sources of every list element, read only when some element has an
  // explicit position to inherit (#393): a document without positions, such
  // as a large sampled curve, never builds it.
  let lineage: Map<ElementIdentity, readonly ElementIdentity[]> | null = null
  const sourcesOf = (elementId: ElementIdentity): readonly ElementIdentity[] => {
    if (!lineage) {
      lineage = new Map()
      for (const node of nodes.values()) {
        if (node.property !== 'value') continue
        const valueResult = results.get(node.key)
        if (valueResult?.status !== 'valid' || valueResult.valueType !== 'list') continue
        for (const element of valueResult.value.elements) lineage.set(element.id, element.sources ?? [])
      }
    }
    return lineage.get(elementId) ?? []
  }

  const resolveInheritedPosition = (
    elementId: ElementIdentity,
    visiting?: Set<ElementIdentity>,
  ): Readonly<{ position: Point | null; conflict: boolean }> => {
    // Without an explicit position anywhere, nothing is inherited.
    if (explicitPositions.size === 0) return NOT_INHERITED
    const explicit = explicitPositions.get(elementId)
    if (explicit) return { position: explicit, conflict: false }
    visiting ??= new Set<ElementIdentity>()
    if (visiting.has(elementId)) return { position: null, conflict: false }
    visiting.add(elementId)
    const inherited = sourcesOf(elementId)
      .map((source) => resolveInheritedPosition(source, visiting))
      .filter((result) => result.position !== null)
    visiting.delete(elementId)
    if (inherited.some((result) => result.conflict)) {
      return { position: null, conflict: true }
    }
    const first = inherited[0]?.position ?? null
    const conflict = inherited.some((result) =>
      result.position!.x !== first!.x || result.position!.y !== first!.y)
    return { position: conflict ? null : first, conflict }
  }

  // Outer-product provenance travels with the evaluated value, whatever the
  // operand syntax (#85, #87); the interpretation decides whether it applies.
  const constructionOf = (
    value: OwnedMultivector,
  ): PrimitiveConstruction<InterpretedEntity> | undefined => {
    const sides = outerConstruction(value)
    return sides
      ? { operator: '^', operands: sides.map((side) => interpretation.interpret(side)) }
      : undefined
  }

  const present = (item: ExpressionItem, index: number): EvaluatedDocumentItem => {
    const valueEvaluation =
      results.get(nodeKey(item.id, 'value')) ?? null

    if (valueEvaluation?.status === 'valid' && valueEvaluation.valueType === 'list') {
      const rawPositionEvaluation =
        results.get(nodeKey(item.id, 'position')) ?? null
      const positionList = rawPositionEvaluation?.status === 'valid' &&
        rawPositionEvaluation.valueType === 'list'
          ? rawPositionEvaluation.value
          : null
      const positionLengthInvalid =
        rawPositionEvaluation?.status === 'valid' &&
        positionList !== null && positionList.elements.length !== 1 &&
        positionList.elements.length !== valueEvaluation.value.elements.length
      const inheritedConflict = rawPositionEvaluation?.status !== 'valid' &&
        valueEvaluation.value.elements.some((element) =>
          resolveInheritedPosition(element.id).conflict)
      const positionEvaluation = positionLengthInvalid
        ? diagnostic(
            'GEOM_POSITION_LENGTH',
            `Position list length ${positionList!.elements.length} does not match value list length ${valueEvaluation.value.elements.length}.`,
            nodes.get(nodeKey(item.id, 'position'))?.expression.span ?? { start: 0, end: 0 },
          )
        : inheritedConflict
          ? diagnostic(
              'GEOM_POSITION_CONFLICT',
              'Corresponding list elements have conflicting inherited positions.',
              nodes.get(nodeKey(item.id, 'value'))?.expression.span ?? { start: 0, end: 0 },
            )
        : rawPositionEvaluation
      const positionAt = (
        elementIndex: number,
        elementId: ElementIdentity,
      ): Readonly<{
        position: Readonly<{ x: number; y: number }> | null
        conflict: boolean
      }> => {
        if (positionEvaluation?.status !== 'valid' || isColorValued(positionEvaluation)) {
          return resolveInheritedPosition(elementId)
        }
        const positionValue = positionEvaluation.value
        const multivector = positionValue.kind === 'list'
          ? positionValue.elements[positionValue.elements.length === 1 ? 0 : elementIndex]?.value
          : positionValue
        return {
          position: multivector ? interpretation.positionOf(multivector) : null,
          conflict: false,
        }
      }
      const listName = nodes.get(nodeKey(item.id, 'value'))?.declaration?.name ??
        `List ${index + 1}`
      const elements = valueEvaluation.elements.map((element, elementIndex) => {
        const positionState = positionAt(elementIndex, element.id)
        const position = positionState.position ?? { x: 0, y: 0 }
        // `L[i][j]` in a list of lists (#360).
        const name = elementName(listName, valueEvaluation.value, elementIndex)
        return {
          ...element,
          position: positionState.position,
          positionConflict: positionState.conflict,
          primitive: interpretation.toPrimitive(element.entity, {
            accessibleName: name,
            position,
            construction: constructionOf(element.value),
          }),
        }
      })
      const allVectors = elements.every((element) => interpretation.supportsHead(element.entity))
      let headInspection: string | null = null
      if (allVectors) {
        const positions = positionEvaluation?.status === 'valid' && !isColorValued(positionEvaluation)
          ? positionEvaluation.value
          : ownedList(elements.map((element, elementIndex) => {
              const position = positionAt(elementIndex, element.id).position ??
                { x: 0, y: 0 }
              return {
                id: element.id,
                value: interpretation.positionValue(position, engine.basis),
              }
            }))
        headInspection = inspectLanguageValue(
          addPositionValues(valueEvaluation.value, positions, engine),
        )
      }
      return {
        item,
        position: index + 1,
        evaluation: { ...valueEvaluation, elements },
        positionEvaluation,
        headInspection,
      }
    }

    if (
      valueEvaluation?.status === 'valid' &&
      valueEvaluation.valueType === 'single' &&
      interpretation.supportsPosition(valueEvaluation.entity)
    ) {
      const positionEvaluation =
        results.get(nodeKey(item.id, 'position')) ?? null
      const inheritedPosition = valueEvaluation.elementId
        ? resolveInheritedPosition(valueEvaluation.elementId)
        : { position: null, conflict: false }
      const effectivePositionEvaluation =
        positionEvaluation ?? (inheritedPosition.conflict
          ? diagnostic(
              'GEOM_POSITION_CONFLICT',
              'The selected element has conflicting inherited positions.',
              nodes.get(nodeKey(item.id, 'value'))?.expression.span ?? { start: 0, end: 0 },
            )
          : null)
      const positionPoint =
        positionEvaluation?.status === 'valid' &&
        positionEvaluation.valueType === 'single' &&
        interpretation.isPositionValue(positionEvaluation.value)
          ? interpretation.positionOf(positionEvaluation.value)
          : inheritedPosition.position ?? { x: 0, y: 0 }
      const accessibleName =
        nodes.get(nodeKey(item.id, 'value'))?.declaration?.name ??
        interpretation.defaultName(valueEvaluation.entity, index)
      const headInspection = interpretation.supportsHead(valueEvaluation.entity)
        ? inspectMultivector(
            engine.add(
              valueEvaluation.value,
              positionEvaluation?.status === 'valid' && positionEvaluation.valueType === 'single'
                ? positionEvaluation.value
                : interpretation.positionValue(inheritedPosition.position ?? { x: 0, y: 0 }, engine.basis),
            ),
          )
        : null
      return {
        item,
        position: index + 1,
        positionEvaluation: effectivePositionEvaluation,
        headInspection,
        evaluation: {
          ...valueEvaluation,
          primitive: interpretation.toPrimitive(valueEvaluation.entity, {
            accessibleName,
            position: positionPoint,
            construction: constructionOf(valueEvaluation.value),
          }),
        },
      }
    }

    return {
      item,
      position: index + 1,
      evaluation: valueEvaluation,
      positionEvaluation: null,
      headInspection: null,
    }
  }
  const items = document.items.flatMap((item, index) =>
    only === null || item.id === only ? [present(item, index)] : [])
  const limited = [...results.values()].some(isLimit)
  return { items, nodes: memorized, reused, limited }
}
