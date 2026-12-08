import { useEffect, useId, useRef, useState } from 'react'
import type { ExpressionDocument } from '../document/expressionDocument'
import {
  graphText,
  parseGraphText,
  type GraphTextContext,
  type GraphTextLineError,
} from '../document/graphText'

type GraphTextPanelProps = Readonly<{
  document: ExpressionDocument
  context: GraphTextContext
  /** A row identity no row of the graph has. */
  newId(taken: ReadonlySet<string>): string
  /** The error of each row that does not evaluate, by row identity. */
  rowErrors: ReadonlyMap<string, string>
  /** Writes the graph the text describes, as one history step. */
  onApply(document: ExpressionDocument): void
}>

/**
 * The Text style of the expression panel (#491): the whole graph as text,
 * its algebra, view, folders, rows and their settings, one `key: value` line
 * for each setting that differs from its default. The text is applied when
 * the field is left, with Ctrl/Cmd+Enter, or when the panel goes back to
 * another style; a text with an invalid line is not applied, and each such
 * line is listed with its message. Escape restores the text of the graph.
 */
export function GraphTextPanel({ document, context, newId, rowErrors, onApply }: GraphTextPanelProps) {
  const { text: current, lines } = graphText(document, context)
  // The text the edit started from, which keeps the view when its lines are untouched.
  const [edit, setEdit] = useState<Readonly<{ draft: string; base: string }> | null>(null)
  const [errors, setErrors] = useState<readonly GraphTextLineError[]>([])
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const gutterRef = useRef<HTMLDivElement>(null)
  const errorsId = useId()
  const hintId = useId()

  /** Applies the draft when it changed; returns false when it is refused. */
  const apply = (): boolean => {
    if (edit === null || edit.draft === edit.base) {
      setEdit(null)
      setErrors([])
      return true
    }
    const taken = new Set(document.items.map(({ id }) => id))
    const parsed = parseGraphText(edit.draft, document, context, () => {
      const id = newId(taken)
      taken.add(id)
      return id
    }, edit.base)
    if (parsed.status === 'invalid') {
      setErrors(parsed.errors)
      return false
    }
    onApply(parsed.document)
    setEdit(null)
    setErrors([])
    return true
  }

  // Leaving the Text style applies a valid draft.
  const applyRef = useRef(apply)
  applyRef.current = apply
  useEffect(() => () => { applyRef.current() }, [])

  /** Selects line `line` of the field, to show where an error is. */
  const showLine = (line: number) => {
    const field = fieldRef.current
    if (!field) return
    const all = field.value.split('\n')
    const start = all.slice(0, line - 1).reduce((sum, text) => sum + text.length + 1, 0)
    field.focus()
    field.setSelectionRange(start, start + (all[line - 1]?.length ?? 0))
  }

  const value = edit?.draft ?? current
  // The errors of the rows, at their lines, while the text is that of the graph.
  const evaluationErrors = edit === null || edit.draft === edit.base
    ? [...rowErrors].flatMap(([itemId, message]) => {
        const line = lines.get(itemId)
        return line === undefined ? [] : [{ line, message }]
      }).sort((left, right) => left.line - right.line)
    : []
  const listed = errors.length > 0 ? errors : evaluationErrors
  const errorLines = new Set(listed.map(({ line }) => line))
  const lineCount = value.split('\n').length
  return (
    <div className="graph-text">
      <div className="graph-text-editor">
        {/* The line numbers, which the errors refer to; they scroll with the text. */}
        <div ref={gutterRef} className="graph-text-gutter" aria-hidden="true">
          {Array.from({ length: lineCount }, (_, index) => (
            <span key={index} className={errorLines.has(index + 1) ? 'is-error' : undefined}>{index + 1}</span>
          ))}
        </div>
        <textarea
          ref={fieldRef}
          className="graph-text-field"
          aria-label="Graph as text"
          aria-invalid={errors.length > 0}
          aria-describedby={listed.length > 0 ? `${errorsId} ${hintId}` : hintId}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          value={value}
          onChange={(event) => {
            setEdit({ draft: event.target.value, base: edit?.base ?? current })
            setErrors([])
          }}
          onBlur={apply}
          onScroll={(event) => {
            if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              apply()
            } else if (event.key === 'Escape' && edit !== null) {
              event.preventDefault()
              event.stopPropagation()
              setEdit(null)
              setErrors([])
            }
          }}
        />
      </div>
      {listed.length > 0 && (
        <ul id={errorsId} className={`graph-text-errors${errors.length > 0 ? ' is-refused' : ''}`}
          role={errors.length > 0 ? 'alert' : undefined}
          aria-label={errors.length > 0 ? 'Lines to correct' : 'Rows in error'}>
          {listed.map(({ line, message }, index) => (
            <li key={`${line}-${index}`}>
              <button type="button" className="graph-text-line" onClick={() => showLine(line)}>Line {line}</button>
              {' '}{message}
            </li>
          ))}
        </ul>
      )}
      <p id={hintId} className="graph-text-hint">
        One row per line, a note after <code>"</code>; under it, indented, one <code>key: value</code> for each
        setting that differs from its default, its folder as <code>folder: A/B</code> (<code>\/</code> for a{' '}
        <code>/</code> in a name). <code>@</code> lines set the algebra, the view and the folders. Applied on leaving
        the field or with Ctrl+Enter; Escape restores the graph.
      </p>
    </div>
  )
}
