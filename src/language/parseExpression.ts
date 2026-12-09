import type { Diagnostic, SourceSpan } from '../domain/diagnostic'
import { LANGUAGE_FUNCTION_NAMES, languageFunction } from './functions'
import type {
  BasisBladeNode,
  ComparisonOperator,
  SurfaceExpressionNode,
} from './ast'
import { tokenize, type Token, type TokenKind } from './tokenize'

export type {
  BasisBladeNode,
  BinaryExpressionNode,
  ScalarLiteralNode,
  SurfaceExpressionNode,
  ReferenceNode,
  TupleNode,
  VectorConstructorNode,
} from './ast'

export type ParseResult =
  | Readonly<{ ok: true; expression: SurfaceExpressionNode }>
  | Readonly<{ ok: false; diagnostic: Diagnostic }>

/** A parameter of a declared function, `x` in `f(x) = …` (#340). */
export type FunctionParameter = Readonly<{ name: string; span: SourceSpan }>

export type ParsedDocumentExpression = Readonly<{
  /**
   * The declared name; `parameters` is present for a function declaration
   * `f(x, …) = body` and absent for a value `A = …`.
   */
  declaration: Readonly<{
    name: string
    span: SourceSpan
    parameters?: readonly FunctionParameter[]
  }> | null
  expression: SurfaceExpressionNode
}>

export type DocumentExpressionParseResult =
  | Readonly<{ ok: true; source: ParsedDocumentExpression }>
  | Readonly<{ ok: false; diagnostic: Diagnostic }>

type NodeResult =
  | Readonly<{ ok: true; node: SurfaceExpressionNode }>
  | Readonly<{ ok: false; diagnostic: Diagnostic }>

const RESERVED_FUNCTION_NAMES = LANGUAGE_FUNCTION_NAMES

/** The argument counts a common-language function accepts, checked at parse time. */
function reservedArities(callee: string): Readonly<{ arities: readonly number[]; minArity?: number }> | null {
  return languageFunction(callee) ?? null
}

function acceptsCount(entry: Readonly<{ arities: readonly number[]; minArity?: number }>, count: number): boolean {
  return entry.minArity !== undefined ? count >= entry.minArity : entry.arities.includes(count)
}

function arityText(entry: Readonly<{ arities: readonly number[]; minArity?: number }>): string {
  const words = ['no argument', 'one argument', 'two arguments']
  if (entry.minArity !== undefined) return `at least ${words[entry.minArity] ?? `${entry.minArity} arguments`}`
  const { arities } = entry
  if (arities.length === 1) return `exactly ${words[arities[0]] ?? `${arities[0]} arguments`}`
  return `${arities.slice(0, -1).join(', ')} or ${arities[arities.length - 1]} arguments`
}

/** A registered symbol of the active algebra cannot be declared (section 3). */
function reservedSymbol(name: string, span: SourceSpan): Diagnostic {
  return {
    code: 'LANG_RESERVED_NAME',
    severity: 'error',
    message: `“${name}” is a constant of the active algebra and cannot be redefined.`,
    span,
  }
}

function syntaxDiagnostic(message: string, span: SourceSpan): Diagnostic {
  return {
    code: 'LANG_SYNTAX',
    severity: 'error',
    message,
    span,
  }
}

function insertionAt(token: Token): SourceSpan {
  return { start: token.span.start, end: token.span.start }
}

function isImplicitCoefficient(expression: SurfaceExpressionNode): boolean {
  return isScalarExpression(expression)
}

function isScalarExpression(expression: SurfaceExpressionNode): boolean {
  switch (expression.kind) {
    case 'scalar-literal':
      return true
    case 'unary-expression':
      return (
        (expression.operator === '+' || expression.operator === '-') &&
        isScalarExpression(expression.operand)
      )
    case 'binary-expression':
      return (
        isScalarExpression(expression.left) &&
        isScalarExpression(expression.right)
      )
    case 'basis-blade':
    case 'vector-constructor':
    case 'tuple':
    case 'pseudoscalar':
    case 'symbol':
      return false
    case 'call-expression':
      return expression.callee === 'exp'
        ? isScalarExpression(expression.arguments[0])
        : languageFunction(expression.callee)?.scalarResult ?? false
    case 'property-expression':
      return (
        /^e\d*$/.test(expression.property) ||
        expression.property === 'g0'
      )
    case 'reference':
      return true
    case 'list-expression':
    case 'range-expression':
    case 'index-expression':
      return false
  }
}

class Parser {
  private offset = 0
  private readonly tokens: readonly Token[]

  constructor(tokens: readonly Token[]) {
    this.tokens = tokens
  }

  parse(): ParseResult {
    const expression = this.parseComparison()
    if (!expression.ok) return expression

    const trailing = this.current()
    if (trailing.kind !== 'end') {
      return {
        ok: false,
        diagnostic: syntaxDiagnostic(
          'Unexpected source after the expression.',
          trailing.span,
        ),
      }
    }
    return { ok: true, expression: expression.node }
  }

  /**
   * The closing parenthesis of `name(…) =` when the source starts with a
   * function declaration, or -1: a call followed by `=`.
   */
  private functionDeclarationEnd(): number {
    if ((this.current().kind !== 'identifier' && this.current().kind !== 'symbol') ||
        this.tokens[this.offset + 1]?.kind !== 'left-parenthesis') return -1
    let depth = 0
    for (let index = this.offset + 1; index < this.tokens.length; index += 1) {
      const kind = this.tokens[index].kind
      if (kind === 'left-parenthesis') depth += 1
      else if (kind === 'right-parenthesis') {
        depth -= 1
        if (depth === 0) return this.tokens[index + 1]?.kind === 'equals' ? index : -1
      } else if (kind === 'end') return -1
    }
    return -1
  }

  /** `name(p1, …, pk) =`: distinct names that are not reserved. */
  private parseFunctionDeclaration(end: number): Readonly<{ ok: true; declaration: NonNullable<ParsedDocumentExpression['declaration']> }> | Readonly<{ ok: false; diagnostic: Diagnostic }> {
    const identifier = this.current()
    const parameters: FunctionParameter[] = []
    let index = this.offset + 2
    while (index < end) {
      const token = this.tokens[index]
      if (token.kind === 'symbol') {
        return { ok: false, diagnostic: reservedSymbol(token.text, token.span) }
      }
      if (token.kind !== 'identifier') {
        return { ok: false, diagnostic: syntaxDiagnostic(
          `A parameter of “${identifier.text}” must be a name.`, token.span,
        ) }
      }
      if (RESERVED_FUNCTION_NAMES.has(token.text)) {
        return { ok: false, diagnostic: syntaxDiagnostic(
          `The built-in name “${token.text}” cannot be a parameter.`, token.span,
        ) }
      }
      if (parameters.some((parameter) => parameter.name === token.text)) {
        return { ok: false, diagnostic: syntaxDiagnostic(
          `The parameter “${token.text}” is repeated.`, token.span,
        ) }
      }
      parameters.push({ name: token.text, span: token.span })
      const separator = this.tokens[index + 1]
      if (index + 1 < end && separator.kind !== 'comma') {
        return { ok: false, diagnostic: syntaxDiagnostic(
          'Expected “,” between the parameters.', separator.span,
        ) }
      }
      if (index + 2 === end && separator.kind === 'comma') {
        return { ok: false, diagnostic: syntaxDiagnostic(
          'Expected a parameter after “,”.', this.tokens[end].span,
        ) }
      }
      index += 2
    }
    if (parameters.length === 0) {
      return { ok: false, diagnostic: syntaxDiagnostic(
        `“${identifier.text}” needs at least one parameter.`,
        { start: identifier.span.start, end: this.tokens[end].span.end },
      ) }
    }
    this.offset = end + 2
    return { ok: true, declaration: { name: identifier.text, span: identifier.span, parameters } }
  }

  parseDocumentExpression(): DocumentExpressionParseResult {
    let declaration: ParsedDocumentExpression['declaration'] = null
    const functionEnd = this.functionDeclarationEnd()
    const head = this.current()
    if (head.kind === 'symbol' && (functionEnd >= 0 || this.tokens[this.offset + 1]?.kind === 'equals')) {
      return { ok: false, diagnostic: reservedSymbol(head.text, head.span) }
    }
    if (functionEnd >= 0) {
      const identifier = this.current()
      if (RESERVED_FUNCTION_NAMES.has(identifier.text)) {
        return {
          ok: false,
          diagnostic: syntaxDiagnostic(
            `The built-in name “${identifier.text}” cannot be redefined.`,
            identifier.span,
          ),
        }
      }
      const parsed = this.parseFunctionDeclaration(functionEnd)
      if (!parsed.ok) return parsed
      declaration = parsed.declaration
    } else if (
      this.current().kind === 'identifier' &&
      this.tokens[this.offset + 1]?.kind === 'equals'
    ) {
      const identifier = this.current()
      this.offset += 2
      if (RESERVED_FUNCTION_NAMES.has(identifier.text)) {
        return {
          ok: false,
          diagnostic: syntaxDiagnostic(
            `The built-in name “${identifier.text}” cannot be redefined.`,
            identifier.span,
          ),
        }
      }
      declaration = { name: identifier.text, span: identifier.span }
    }

    const expression = this.parseComparison()
    if (!expression.ok) return expression
    const trailing = this.current()
    if (trailing.kind !== 'end') {
      return {
        ok: false,
        diagnostic: syntaxDiagnostic(
          'Unexpected source after the expression.',
          trailing.span,
        ),
      }
    }
    return {
      ok: true,
      source: { declaration, expression: expression.node },
    }
  }

  private current(): Token {
    return this.tokens[this.offset]
  }

  private consume(kind: TokenKind): Token | null {
    if (this.current().kind !== kind) return null
    const token = this.current()
    this.offset += 1
    return token
  }

  /**
   * The weakest level: one comparison between two additive expressions. A
   * comparison is not associative, so `a < b < c` is a syntax diagnostic.
   */
  private parseComparison(): NodeResult {
    const left = this.parseAdditive()
    if (!left.ok) return left
    const operator = this.consume('comparison')
    if (!operator) return left
    const right = this.parseAdditive()
    if (!right.ok) return right
    const chained = this.current()
    if (chained.kind === 'comparison') {
      return {
        ok: false,
        diagnostic: syntaxDiagnostic(
          'Comparisons cannot be chained; combine them with parentheses, such as (a < b) * (b < c).',
          chained.span,
        ),
      }
    }
    return {
      ok: true,
      node: {
        kind: 'binary-expression',
        operator: operator.text as ComparisonOperator,
        left: left.node,
        right: right.node,
        implicit: false,
        span: { start: left.node.span.start, end: right.node.span.end },
      },
    }
  }

  private parseAdditive(): NodeResult {
    let left = this.parseSandwich()
    if (!left.ok) return left

    while (
      this.current().kind === 'plus' ||
      this.current().kind === 'minus'
    ) {
      const operator = this.current()
      this.offset += 1
      const right = this.parseSandwich()
      if (!right.ok) return right
      left = {
        ok: true,
        node: {
          kind: 'binary-expression',
          operator: operator.kind === 'plus' ? '+' : '-',
          left: left.node,
          right: right.node,
          implicit: false,
          span: {
            start: left.node.span.start,
            end: right.node.span.end,
          },
        },
      }
    }
    return left
  }

  private parseSandwich(): NodeResult {
    let left = this.parseMultiplicative()
    if (!left.ok) return left
    while (this.consume('sandwich')) {
      const right = this.parseMultiplicative()
      if (!right.ok) return right
      left = {
        ok: true,
        node: {
          kind: 'binary-expression', operator: '>>>', left: left.node,
          right: right.node, implicit: false,
          span: { start: left.node.span.start, end: right.node.span.end },
        },
      }
    }
    return left
  }

  private parseMultiplicative(): NodeResult {
    let left = this.parseGeometric()
    if (!left.ok) return left

    while (true) {
      const explicit = this.consume('star') ??
        this.consume('slash') ??
        this.consume('percent')
      const implicit: boolean =
        !explicit &&
        isImplicitCoefficient(left.node) &&
        (this.current().kind === 'blade' ||
          this.current().kind === 'constant' ||
          this.current().kind === 'symbol' ||
          this.current().kind === 'pseudoscalar')

      if (!explicit && !implicit) break

      const right = this.parseGeometric()
      if (!right.ok) return right
      left = {
        ok: true,
        node: {
          kind: 'binary-expression',
          operator:
            explicit?.kind === 'slash'
              ? '/'
              : explicit?.kind === 'percent'
                ? '%'
                : '*',
          left: left.node,
          right: right.node,
          implicit,
          span: {
            start: left.node.span.start,
            end: right.node.span.end,
          },
        },
      }
    }
    return left
  }

  private parseGeometric(): NodeResult {
    let left = this.parseUnary()
    if (!left.ok) return left

    while (
      this.current().kind === 'caret' ||
      this.current().kind === 'pipe' ||
      this.current().kind === 'ampersand'
    ) {
      const operator = this.current()
      this.offset += 1
      const right = this.parseUnary()
      if (!right.ok) return right
      left = {
        ok: true,
        node: {
          kind: 'binary-expression',
          operator:
            operator.kind === 'caret'
              ? '^'
              : operator.kind === 'pipe'
                ? '|'
                : '&',
          left: left.node,
          right: right.node,
          implicit: false,
          span: { start: left.node.span.start, end: right.node.span.end },
        },
      }
    }
    return left
  }

  private parseUnary(): NodeResult {
    const operator =
      this.consume('plus') ??
      this.consume('minus') ??
      this.consume('tilde') ??
      this.consume('bang')
    if (!operator) return this.parsePower()

    const operand = this.parseUnary()
    if (!operand.ok) return operand
    return {
      ok: true,
      node: {
        kind: 'unary-expression',
        operator:
          operator.kind === 'plus'
            ? '+'
            : operator.kind === 'minus'
              ? '-'
              : operator.kind === 'tilde'
                ? '~'
                : '!',
        operand: operand.node,
        span: { start: operator.span.start, end: operand.node.span.end },
      },
    }
  }

  private parsePower(): NodeResult {
    const base = this.parsePostfix()
    if (!base.ok || !this.consume('power')) return base
    const exponent = this.parseUnary()
    if (!exponent.ok) return exponent
    return {
      ok: true,
      node: {
        kind: 'binary-expression', operator: '**', left: base.node,
        right: exponent.node, implicit: false,
        span: { start: base.node.span.start, end: exponent.node.span.end },
      },
    }
  }

  private parsePostfix(): NodeResult {
    let expression = this.parsePrimary()
    if (!expression.ok) return expression

    while (this.current().kind === 'dot' || this.current().kind === 'left-bracket') {
      const leftBracket = this.consume('left-bracket')
      if (leftBracket) {
        const index = this.parseComparison()
        if (!index.ok) return index
        const rightBracket = this.consume('right-bracket')
        if (!rightBracket) {
          return { ok: false, diagnostic: syntaxDiagnostic(
            'Expected “]” after the list index.', insertionAt(this.current()),
          ) }
        }
        expression = { ok: true, node: {
          kind: 'index-expression', object: expression.node, index: index.node,
          span: { start: expression.node.span.start, end: rightBracket.span.end },
        } }
        continue
      }
      this.consume('dot')
      const propertyToken =
        this.consume('identifier') ?? this.consume('blade')
      if (!propertyToken) {
        return {
          ok: false,
          diagnostic: syntaxDiagnostic(
            'Expected a property name after “.”.',
            insertionAt(this.current()),
          ),
        }
      }

      if (
        expression.node.kind === 'reference' &&
        expression.node.property === null &&
        (propertyToken.text === 'position' || propertyToken.text === 'head')
      ) {
        expression = {
          ok: true,
          node: {
            ...expression.node,
            property: propertyToken.text,
            span: {
              start: expression.node.span.start,
              end: propertyToken.span.end,
            },
          },
        }
        continue
      }

      expression = {
        ok: true,
        node: {
          kind: 'property-expression',
          object: expression.node,
          property: propertyToken.text,
          propertySpan: propertyToken.span,
          span: {
            start: expression.node.span.start,
            end: propertyToken.span.end,
          },
        },
      }
    }
    return expression
  }

  private parsePrimary(): NodeResult {
    const token = this.current()

    if (this.consume('left-bracket')) return this.parseList(token)

    if (this.consume('number')) {
      const value = Number(token.text)
      if (!Number.isFinite(value)) {
        return {
          ok: false,
          diagnostic: syntaxDiagnostic(
            'Scalar literals must be finite.',
            token.span,
          ),
        }
      }
      return {
        ok: true,
        node: {
          kind: 'scalar-literal',
          value: Object.is(value, -0) ? 0 : value,
          span: token.span,
        },
      }
    }

    if (this.consume('constant')) {
      return {
        ok: true,
        node: {
          kind: 'scalar-literal',
          value: token.text === 'pi' ? Math.PI : 2 * Math.PI,
          span: token.span,
        },
      }
    }

    if (this.consume('blade')) {
      return {
        ok: true,
        node: {
          kind: 'basis-blade',
          name: token.text as BasisBladeNode['name'],
          span: token.span,
        },
      }
    }


    if (this.consume('symbol')) {
      return { ok: true, node: { kind: 'symbol', name: token.text, span: token.span } }
    }

    if (this.consume('pseudoscalar')) {
      return {
        ok: true,
        node: { kind: 'pseudoscalar', span: token.span },
      }
    }

    if (this.consume('identifier')) {
      if (this.current().kind === 'left-parenthesis') {
        return this.parseCall(token)
      }
      return {
        ok: true,
        node: {
          kind: 'reference',
          name: token.text,
          property: null,
          span: token.span,
        },
      }
    }

    if (this.consume('vector')) return this.parseVector(token)

    const leftParenthesis = this.consume('left-parenthesis')
    if (leftParenthesis) {
      const first = this.parseComparison()
      if (!first.ok) return first

      if (this.current().kind === 'comma') {
        return this.parseTuple(leftParenthesis, first.node)
      }

      const rightParenthesis = this.consume('right-parenthesis')
      if (!rightParenthesis) {
        return {
          ok: false,
          diagnostic: syntaxDiagnostic(
            'Expected “)” after the expression.',
            insertionAt(this.current()),
          ),
        }
      }
      return {
        ok: true,
        node: {
          ...first.node,
          span: {
            start: leftParenthesis.span.start,
            end: rightParenthesis.span.end,
          },
        },
      }
    }

    return {
      ok: false,
      diagnostic: syntaxDiagnostic('Expected an expression.', token.span),
    }
  }

  private parseList(leftBracket: Token): NodeResult {
    const emptyEnd = this.consume('right-bracket')
    if (emptyEnd) {
      return { ok: true, node: {
        kind: 'list-expression', elements: [],
        span: { start: leftBracket.span.start, end: emptyEnd.span.end },
      } }
    }

    const first = this.parseComparison()
    if (!first.ok) return first
    if (this.consume('ellipsis')) {
      const end = this.parseComparison()
      if (!end.ok) return end
      const right = this.consume('right-bracket')
      if (!right) return { ok: false, diagnostic: syntaxDiagnostic(
        'Expected “]” after the range.', insertionAt(this.current()),
      ) }
      return { ok: true, node: {
        kind: 'range-expression', start: first.node, next: null, end: end.node,
        span: { start: leftBracket.span.start, end: right.span.end },
      } }
    }

    const singleEnd = this.consume('right-bracket')
    if (singleEnd) {
      return { ok: true, node: {
        kind: 'list-expression', elements: [first.node],
        span: { start: leftBracket.span.start, end: singleEnd.span.end },
      } }
    }

    if (!this.consume('comma')) {
      return { ok: false, diagnostic: syntaxDiagnostic(
        'Expected “,” or “...” in the list.', insertionAt(this.current()),
      ) }
    }
    if (this.consume('right-bracket')) {
      return { ok: true, node: {
        kind: 'list-expression', elements: [first.node],
        span: { start: leftBracket.span.start, end: this.tokens[this.offset - 1].span.end },
      } }
    }

    const second = this.parseComparison()
    if (!second.ok) return second
    if (this.consume('ellipsis')) {
      const end = this.parseComparison()
      if (!end.ok) return end
      const right = this.consume('right-bracket')
      if (!right) return { ok: false, diagnostic: syntaxDiagnostic(
        'Expected “]” after the range.', insertionAt(this.current()),
      ) }
      return { ok: true, node: {
        kind: 'range-expression', start: first.node, next: second.node, end: end.node,
        span: { start: leftBracket.span.start, end: right.span.end },
      } }
    }

    const elements: SurfaceExpressionNode[] = [first.node, second.node]
    while (this.consume('comma')) {
      if (this.current().kind === 'right-bracket') break
      const element = this.parseComparison()
      if (!element.ok) return element
      elements.push(element.node)
    }
    const right = this.consume('right-bracket')
    if (!right) return { ok: false, diagnostic: syntaxDiagnostic(
      'Expected “]” after the list.', insertionAt(this.current()),
    ) }
    return { ok: true, node: {
      kind: 'list-expression', elements,
      span: { start: leftBracket.span.start, end: right.span.end },
    } }
  }


  private parseCall(callee: Token): NodeResult {
    this.consume('left-parenthesis')
    const argumentNodes: SurfaceExpressionNode[] = []
    do {
      const argument = this.parseComparison()
      if (!argument.ok) return argument
      argumentNodes.push(argument.node)
    } while (this.consume('comma'))
    const rightParenthesis = this.consume('right-parenthesis')
    if (!rightParenthesis) {
      return {
        ok: false,
        diagnostic: syntaxDiagnostic(
          `Expected “)” after the ${argumentNodes.length === 1 ? 'argument' : 'arguments'} to “${callee.text}”.`,
          insertionAt(this.current()),
        ),
      }
    }
    const arities = reservedArities(callee.text)
    if (arities !== null && !acceptsCount(arities, argumentNodes.length)) {
      return {
        ok: false,
        diagnostic: syntaxDiagnostic(
          `“${callee.text}” takes ${arityText(arities)}.`,
          { start: callee.span.start, end: rightParenthesis.span.end },
        ),
      }
    }
    return {
      ok: true,
      node: {
        kind: 'call-expression', callee: callee.text,
        arguments: argumentNodes,
        span: { start: callee.span.start, end: rightParenthesis.span.end },
      },
    }
  }

  /**
   * A coordinate tuple after its first component: `(a,)` or `(a, b, …)`.
   * Every arity and every component expression parses; the active algebra
   * checks the arity, and its constructor the scalar components, at
   * evaluation, exactly as for the constructor call (language section 7).
   */
  private parseTuple(
    leftParenthesis: Token,
    first: SurfaceExpressionNode,
  ): NodeResult {
    const components: SurfaceExpressionNode[] = [first]
    this.consume('comma')
    // A trailing comma after a single component makes it a one-component
    // tuple, so `(1,)` differs from the parenthesized scalar `(1)`.
    if (this.current().kind !== 'right-parenthesis') {
      for (;;) {
        const component = this.parseComparison()
        if (!component.ok) return component
        components.push(component.node)
        const comma = this.consume('comma')
        if (!comma) break
        if (this.current().kind === 'right-parenthesis') {
          return {
            ok: false,
            diagnostic: syntaxDiagnostic(
              'Only a one-component tuple takes a trailing comma.',
              comma.span,
            ),
          }
        }
      }
    }
    const rightParenthesis = this.consume('right-parenthesis')
    if (!rightParenthesis) {
      return {
        ok: false,
        diagnostic: syntaxDiagnostic(
          'Expected “)” after tuple components.',
          insertionAt(this.current()),
        ),
      }
    }
    return {
      ok: true,
      node: {
        kind: 'tuple',
        components,
        span: { start: leftParenthesis.span.start, end: rightParenthesis.span.end },
      },
    }
  }

  private parseVector(vectorToken: Token): NodeResult {
    if (!this.consume('left-parenthesis')) {
      return {
        ok: false,
        diagnostic: syntaxDiagnostic(
          'Expected “(” after vector.',
          insertionAt(this.current()),
        ),
      }
    }

    // Components are any expressions; the constructor rejects a non-scalar
    // one at evaluation, as for every other constructor call.
    const first = this.parseComparison()
    if (!first.ok) return first
    if (!this.consume('comma')) {
      return {
        ok: false,
        diagnostic: syntaxDiagnostic(
          'Expected “,” between vector components.',
          insertionAt(this.current()),
        ),
      }
    }

    const second = this.parseComparison()
    if (!second.ok) return second
    const rightParenthesis = this.consume('right-parenthesis')
    if (!rightParenthesis) {
      return {
        ok: false,
        diagnostic: syntaxDiagnostic(
          'Expected “)” after vector components.',
          insertionAt(this.current()),
        ),
      }
    }

    return {
      ok: true,
      node: {
        kind: 'vector-constructor',
        components: [first.node, second.node],
        span: {
          start: vectorToken.span.start,
          end: rightParenthesis.span.end,
        },
      },
    }
  }
}

/**
 * Parses the current expression-language subset with owned spans, reading
 * `symbols`, the names the active algebra registers, as its constants.
 *
 * Nodes and diagnostics retain half-open UTF-16 source ranges.
 */
export function parseExpression(source: string, symbols?: ReadonlySet<string>): ParseResult {
  const tokenized = tokenize(source, symbols)
  if (!tokenized.ok) return tokenized
  return new Parser(tokenized.tokens).parse()
}

/** Parses an optional named declaration followed by an expression. */
export function parseDocumentExpression(
  source: string,
  symbols?: ReadonlySet<string>,
): DocumentExpressionParseResult {
  const tokenized = tokenize(source, symbols)
  if (!tokenized.ok) return tokenized
  return new Parser(tokenized.tokens).parseDocumentExpression()
}
