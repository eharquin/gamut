import { COLOR_FUNCTIONS, colorComponents, type ColorFunctionName, type OwnedColor } from '../domain/color'
import type { SurfaceExpressionNode } from '../language/ast'
import { parseDocumentExpression } from '../language/parseExpression'

/** How a colour row is written, as its appearance menu reads it (#381). */
export type ColorRowSource =
  /** `[C =] rgb(a, b, c)` with three numbers: the menu can write it in another space. */
  | Readonly<{ kind: 'numbers'; space: ColorFunctionName; rewrite(space: ColorFunctionName, color: OwnedColor, decimalPlaces: number): string }>
  /** A colour call whose components are expressions: converting would freeze them. */
  | Readonly<{ kind: 'expressions'; space: ColorFunctionName }>
  /** Anything else, such as an alias `D = C`. */
  | Readonly<{ kind: 'other' }>

const isNumber = (node: SurfaceExpressionNode): boolean =>
  node.kind === 'scalar-literal' ||
  (node.kind === 'unary-expression' && (node.operator === '-' || node.operator === '+') && node.operand.kind === 'scalar-literal')

/** A component written with at most `decimalPlaces` decimals, and `0` for `-0`. */
function written(value: number, decimalPlaces: number): string {
  const rounded = Number(value.toFixed(decimalPlaces))
  return String(rounded === 0 ? 0 : rounded)
}

/**
 * How the source of a colour row is written, and, when its components are
 * numbers, the same row in another space: the call is replaced by the
 * colour's components in that space, rounded to the display's decimal
 * places, and the declaration before it is kept.
 */
export function colorRowSource(source: string): ColorRowSource {
  const parsed = parseDocumentExpression(source)
  if (!parsed.ok || parsed.source.declaration?.parameters) return { kind: 'other' }
  const expression = parsed.source.expression
  if (expression.kind !== 'call-expression' || !(COLOR_FUNCTIONS as readonly string[]).includes(expression.callee) ||
      expression.arguments.length !== 3) return { kind: 'other' }
  const space = expression.callee as ColorFunctionName
  if (!expression.arguments.every(isNumber)) return { kind: 'expressions', space }
  return {
    kind: 'numbers',
    space,
    rewrite: (target, color, decimalPlaces) => {
      const call = `${target}(${colorComponents(color, target).map((value) => written(value, decimalPlaces)).join(', ')})`
      return source.slice(0, expression.span.start) + call + source.slice(expression.span.end)
    },
  }
}
