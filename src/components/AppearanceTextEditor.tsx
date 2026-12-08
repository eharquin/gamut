import { useEffect, useId, useRef, useState } from 'react'
import {
  appearanceText,
  parseAppearanceText,
  type AppearanceTextDefaults,
  type AppearanceTextLineError,
} from '../document/appearanceText'
import type { ExpressionAppearance } from '../document/expressionDocument'
import type { FolderPath } from '../document/folderModel'
import { STUDIO_COLORS } from './appearancePalette'

const STYLE_IDS: ReadonlySet<string> = new Set(STUDIO_COLORS.map(({ id }) => id))

/** What the raw text mode of a row's Appearance menu edits (#491). */
export type AppearanceRawText = Readonly<{
  /** The row's own appearance, as stored. */
  appearance: ExpressionAppearance | undefined
  folder: FolderPath
  defaults: AppearanceTextDefaults
  /** Writes the appearance and the folder of a valid text, as one history step. */
  onApply(appearance: ExpressionAppearance, folder: FolderPath): void
}>

/**
 * The appearance of a row as editable text, one `key: value` line for each
 * setting that differs from its default (#491). The text is applied when the
 * field is left, with Ctrl/Cmd+Enter, or when the menu closes; a text with an
 * invalid line is not applied, and each such line is named with its message.
 * Escape restores the text of the stored appearance.
 */
export function AppearanceTextEditor({ appearance, folder, defaults, onApply }: AppearanceRawText) {
  const current = appearanceText(appearance, folder, defaults)
  const [draft, setDraft] = useState<string | null>(null)
  const [errors, setErrors] = useState<readonly AppearanceTextLineError[]>([])
  const errorsId = useId()
  const hintId = useId()

  /** Applies the draft when it changed; returns false when it is refused. */
  const apply = (): boolean => {
    if (draft === null || draft === current) {
      setDraft(null)
      setErrors([])
      return true
    }
    const parsed = parseAppearanceText(draft, STYLE_IDS)
    if (parsed.status === 'invalid') {
      setErrors(parsed.errors)
      return false
    }
    onApply(parsed.appearance, parsed.folder)
    setDraft(null)
    setErrors([])
    return true
  }

  // Closing the menu, or switching back to its controls, applies a valid draft.
  const applyRef = useRef(apply)
  applyRef.current = apply
  useEffect(() => () => { applyRef.current() }, [])

  const value = draft ?? current
  return (
    <div className="appearance-text">
      <textarea
        className="appearance-text-field"
        aria-label="Appearance as text"
        aria-invalid={errors.length > 0}
        aria-describedby={errors.length > 0 ? `${errorsId} ${hintId}` : hintId}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        rows={Math.max(4, value.split('\n').length + 1)}
        placeholder="Every setting has its default."
        value={value}
        onChange={(event) => { setDraft(event.target.value); setErrors([]) }}
        onBlur={apply}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault()
            apply()
          } else if (event.key === 'Escape' && draft !== null && draft !== current) {
            // The first Escape restores the text; the next one closes the menu.
            event.preventDefault()
            event.stopPropagation()
            setDraft(null)
            setErrors([])
          }
        }}
      />
      {errors.length > 0 && (
        <ul id={errorsId} className="appearance-text-errors" role="alert">
          {errors.map(({ line, message }) => <li key={line}>Line {line}: {message}</li>)}
        </ul>
      )}
      <p id={hintId} className="appearance-note">
        One <code>key: value</code> per line; a deleted line takes its default.{' '}
        <code>folder: A/B</code> moves the row, a <code>/</code> in a name is written <code>\/</code>.
        Applied on leaving the field or with Ctrl+Enter.
      </p>
    </div>
  )
}
