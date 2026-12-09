import type { Diagnostic, SourceSpan } from '../domain/diagnostic'

export type TokenKind =
  | 'number'
  | 'vector'
  | 'pseudoscalar'
  | 'constant'
  | 'symbol'
  | 'blade'
  | 'identifier'
  | 'equals'
  | 'dot'
  | 'plus'
  | 'minus'
  | 'star'
  | 'slash'
  | 'percent'
  | 'power'
  | 'sandwich'
  | 'comparison'
  | 'caret'
  | 'pipe'
  | 'ampersand'
  | 'tilde'
  | 'bang'
  | 'left-parenthesis'
  | 'right-parenthesis'
  | 'comma'
  | 'left-bracket'
  | 'right-bracket'
  | 'ellipsis'
  | 'end'

export type Token = Readonly<{
  kind: TokenKind
  text: string
  span: SourceSpan
}>

export type TokenizeResult =
  | Readonly<{ ok: true; tokens: readonly Token[] }>
  | Readonly<{ ok: false; diagnostic: Diagnostic }>

// An exponent sign is mandatory. Consequently `1e1` becomes `1` then `e1`,
// while `1e+1` remains one numeric token.
const NUMBER_PATTERN =
  /(?:(?:\d+(?:\.\d*)?)|(?:\.\d+))(?:[eE][+-]\d+)?/y
const IDENTIFIER_PATTERN = /[A-Za-z_][A-Za-z0-9_]*/y

function diagnostic(message: string, span: SourceSpan): TokenizeResult {
  return {
    ok: false,
    diagnostic: {
      code: 'LANG_SYNTAX',
      severity: 'error',
      message,
      span,
    },
  }
}

const NO_SYMBOLS: ReadonlySet<string> = new Set()

/**
 * The parts of a name that only juxtaposes registered symbols and compact
 * blades, at least one of them a symbol, such as `n0e1` or `n0ninf`; null
 * for any other name. Registered symbols are complete names, never segments
 * of a blade (section 6).
 */
function compoundSymbol(text: string, symbols: ReadonlySet<string>): readonly string[] | null {
  const split = (rest: string): string[] | null => {
    if (rest === '') return []
    for (const symbol of symbols) {
      if (!rest.startsWith(symbol)) continue
      const tail = split(rest.slice(symbol.length))
      if (tail) return [symbol, ...tail]
    }
    const blade = /^e\d+/.exec(rest)
    // A blade takes as many digits as it can, so `e12n0` reads e12 then n0.
    for (let length = blade?.[0].length ?? 0; length > 1; length -= 1) {
      const tail = split(rest.slice(length))
      if (tail) return [rest.slice(0, length), ...tail]
    }
    return null
  }
  const parts = split(text)
  return parts && parts.length > 1 && parts.some((part) => symbols.has(part)) ? parts : null
}

function compoundDiagnostic(text: string, parts: readonly string[], span: SourceSpan): TokenizeResult {
  return {
    ok: false,
    diagnostic: {
      code: 'LANG_COMPOUND_SYMBOL',
      severity: 'error',
      message: `“${text}” is not a name: ${parts.filter((part) => !/^e\d+$/.test(part)).map((part) => `“${part}”`).join(' and ')} must be combined with an operator, as in ${parts.join(' ^ ')}.`,
      span,
    },
  }
}

/**
 * Tokenizes the current scalar, vector, blade, property, and operator syntax.
 *
 * Token spans are half-open UTF-16 ranges in the preserved source. `symbols`
 * are the names the active algebra registers, such as `n0` and `ninf` in
 * CGA: each is read as one token before ordinary identifiers (section 6).
 */
export function tokenize(source: string, symbols: ReadonlySet<string> = NO_SYMBOLS): TokenizeResult {
  const tokens: Token[] = []
  let offset = 0

  while (offset < source.length) {
    if (/\s/u.test(source[offset])) {
      offset += 1
      continue
    }

    NUMBER_PATTERN.lastIndex = offset
    const number = NUMBER_PATTERN.exec(source)
    if (number) {
      let end = NUMBER_PATTERN.lastIndex
      let text = number[0]
      if (text.endsWith('.') && source.startsWith('..', end)) {
        end -= 1
        text = text.slice(0, -1)
      }
      tokens.push({
        kind: 'number',
        text,
        span: { start: offset, end },
      })
      offset = end
      continue
    }

    IDENTIFIER_PATTERN.lastIndex = offset
    const identifier = IDENTIFIER_PATTERN.exec(source)
    if (identifier) {
      const end = IDENTIFIER_PATTERN.lastIndex
      const text = identifier[0]
      if (text === 'pi' || text === 'tau') {
        tokens.push({ kind: 'constant', text, span: { start: offset, end } })
      } else if (text === 'vector') {
        tokens.push({
          kind: 'vector',
          text,
          span: { start: offset, end },
        })
      } else if (text === 'ps') {
        tokens.push({
          kind: 'pseudoscalar',
          text,
          span: { start: offset, end },
        })
      } else if (symbols.has(text)) {
        tokens.push({ kind: 'symbol', text, span: { start: offset, end } })
      } else if (/^e\d+$/.test(text)) {
        tokens.push({
          kind: 'blade',
          text,
          span: { start: offset, end },
        })
      } else {
        const parts = symbols.size > 0 ? compoundSymbol(text, symbols) : null
        if (parts) {
          return compoundDiagnostic(text, parts, { start: offset, end })
        }
        tokens.push({
          kind: 'identifier',
          text,
          span: { start: offset, end },
        })
      }
      offset = end
      continue
    }

    if (source.startsWith('>>>', offset)) {
      tokens.push({ kind: 'sandwich', text: '>>>', span: { start: offset, end: offset + 3 } })
      offset += 3
      continue
    }
    // `>>>` is read first, so `>` and `>=` here are comparisons; `!=` is one
    // token, never the dual `!` followed by `=` (#339). The planned left
    // contraction `<<` shall be read before `<` when it is implemented.
    const comparison = ['<=', '>=', '==', '!=', '<', '>'].find((operator) => source.startsWith(operator, offset))
    if (comparison) {
      tokens.push({ kind: 'comparison', text: comparison, span: { start: offset, end: offset + comparison.length } })
      offset += comparison.length
      continue
    }
    if (source.startsWith('...', offset)) {
      tokens.push({ kind: 'ellipsis', text: '...', span: { start: offset, end: offset + 3 } })
      offset += 3
      continue
    }
    if (source.startsWith('**', offset)) {
      tokens.push({ kind: 'power', text: '**', span: { start: offset, end: offset + 2 } })
      offset += 2
      continue
    }

    const punctuation: Partial<Record<string, TokenKind>> = {
      '+': 'plus',
      '-': 'minus',
      '*': 'star',
      '/': 'slash',
      '%': 'percent',
      '^': 'caret',
      '|': 'pipe',
      '&': 'ampersand',
      '~': 'tilde',
      '!': 'bang',
      '(': 'left-parenthesis',
      ')': 'right-parenthesis',
      ',': 'comma',
      '[': 'left-bracket',
      ']': 'right-bracket',
      '=': 'equals',
      '.': 'dot',
    }
    const kind = punctuation[source[offset]]
    if (!kind) {
      return diagnostic(`Unexpected character “${source[offset]}”.`, {
        start: offset,
        end: offset + 1,
      })
    }

    tokens.push({
      kind,
      text: source[offset],
      span: { start: offset, end: offset + 1 },
    })
    offset += 1
  }

  tokens.push({
    kind: 'end',
    text: '',
    span: { start: source.length, end: source.length },
  })
  return { ok: true, tokens }
}
