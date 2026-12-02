import { COLOR_FUNCTIONS, colorComponents, type ColorFunctionName, type OwnedColor } from '../domain/color'
import type { SurfaceExpressionNode } from '../language/ast'
import { parseDocumentExpression } from '../language/parseExpression'

/** How a colour row is written, as its appearance menu reads it (#381). */
export type ColorRowSource =
  /**
   * `[C =] rgb(a, b, c)` with three numbers: the menu can write it in another
   * space, or write other components in the same space from its picker.
   */
  | Readonly<{
      kind: 'numbers'
      space: ColorFunctionName
      /** The three numbers as written, which keep a hue that a grey colour no longer carries. */
      components: readonly [number, number, number]
      rewrite(space: ColorFunctionName, color: OwnedColor, decimalPlaces: number): string
      write(components: readonly number[], decimalPlaces: number): string
    }>
  /**
   * A colour call whose components are expressions. Converting them would
   * freeze them into numbers, so the menu only renames the function: the same
   * three components are read in the other space, and the colour changes.
   */
  | Readonly<{ kind: 'expressions'; space: ColorFunctionName; rename(space: ColorFunctionName): string }>
  /** Anything else, such as an alias `D = C`. */
  | Readonly<{ kind: 'other' }>

const isNumber = (node: SurfaceExpressionNode): boolean =>
  node.kind === 'scalar-literal' ||
  (node.kind === 'unary-expression' && (node.operator === '-' || node.operator === '+') && node.operand.kind === 'scalar-literal')

/** The value of a node that `isNumber` accepts. */
const numberOf = (node: SurfaceExpressionNode): number =>
  node.kind === 'scalar-literal' ? node.value
    : node.kind === 'unary-expression' && node.operand.kind === 'scalar-literal'
      ? (node.operator === '-' ? -node.operand.value : node.operand.value)
      : Number.NaN

/** A component written with at most `decimalPlaces` decimals, and `0` for `-0`. */
function written(value: number, decimalPlaces: number): string {
  const rounded = Number(value.toFixed(decimalPlaces))
  return String(rounded === 0 ? 0 : rounded)
}

/**
 * How the source of a colour row is written, and the same row in another
 * space. With numbers, the call is replaced by the colour's components in
 * that space, rounded to the display's decimal places, so the colour is kept.
 * With expressions, only the function is renamed and the components are kept.
 * The declaration before the call is kept in both cases.
 */
export function colorRowSource(source: string): ColorRowSource {
  const parsed = parseDocumentExpression(source)
  if (!parsed.ok || parsed.source.declaration?.parameters) return { kind: 'other' }
  const expression = parsed.source.expression
  if (expression.kind !== 'call-expression' || !(COLOR_FUNCTIONS as readonly string[]).includes(expression.callee) ||
      expression.arguments.length !== 3) return { kind: 'other' }
  const space = expression.callee as ColorFunctionName
  // The call starts with the function's name, which is all a rename replaces.
  const nameEnd = expression.span.start + space.length
  if (source.slice(expression.span.start, nameEnd) !== space) return { kind: 'other' }
  if (!expression.arguments.every(isNumber)) {
    return {
      kind: 'expressions',
      space,
      rename: (target) => source.slice(0, expression.span.start) + target + source.slice(nameEnd),
    }
  }
  const [a, b, c] = expression.arguments.map(numberOf)
  const call = (target: ColorFunctionName, components: readonly number[], decimalPlaces: number) =>
    source.slice(0, expression.span.start) +
    `${target}(${components.map((value) => written(value, decimalPlaces)).join(', ')})` +
    source.slice(expression.span.end)
  return {
    kind: 'numbers',
    space,
    components: [a, b, c],
    rewrite: (target, color, decimalPlaces) => call(target, colorComponents(color, target), decimalPlaces),
    write: (components, decimalPlaces) => call(space, components, decimalPlaces),
  }
}
