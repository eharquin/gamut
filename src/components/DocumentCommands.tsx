import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react'
import { studioColor } from './appearancePalette'
import { GamutIcon } from './icons/GamutIcon'

export type GraphNameFieldProps = Readonly<{
  /** The open graph's name, or `''` for a graph never saved, shown as “Untitled”. */
  name: string
  /** Set in a temporary scene-link session, whose label the field shows read-only. */
  temporaryLabel: string | null
  /** Called with a new, non-empty name when the field is confirmed. */
  onRename(name: string): void
}>

/**
 * The open graph's name, left of Save (#212). Clicking it edits the name;
 * Enter or leaving the field confirms it, and Escape restores it.
 */
export function GraphNameField({ name, temporaryLabel, onRename }: GraphNameFieldProps) {
  const [draft, setDraft] = useState(name)
  const editing = useRef(false)
  // The shown name follows the open graph unless the user is editing it.
  useEffect(() => {
    if (!editing.current) setDraft(name)
  }, [name])
  const commit = () => {
    editing.current = false
    const next = draft.trim()
    if (next && next !== name) onRename(next)
    else setDraft(name)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      event.currentTarget.blur()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      // Leaving the field must not confirm the abandoned draft.
      editing.current = false
      setDraft(name)
      event.currentTarget.blur()
    }
  }
  // Inputs do not truncate their text with an ellipsis in every browser, so
  // the name is drawn by a truncated copy while the field is not edited.
  if (temporaryLabel !== null) {
    return (
      <span className="graph-name-field">
        <input
          className="graph-name is-placeholder"
          value={temporaryLabel}
          readOnly
          aria-label="Open graph name"
          title="A shared scene is temporary until it is saved"
        />
        <span className="graph-name-text is-placeholder" aria-hidden="true">{temporaryLabel}</span>
      </span>
    )
  }
  return (
    <span className="graph-name-field">
      <input
        className={`graph-name${name === '' ? ' is-placeholder' : ''}`}
        value={draft}
        placeholder="Untitled"
        aria-label="Open graph name"
        title={name === '' ? 'Name this graph to save it in the library' : 'Rename this graph'}
        spellCheck={false}
        onFocus={(event) => {
          editing.current = true
          event.currentTarget.select()
        }}
        onChange={(event) => {
          editing.current = true
          setDraft(event.target.value)
        }}
        onBlur={() => {
          if (editing.current) commit()
        }}
        onKeyDown={onKeyDown}
      />
      <span className="graph-name-text" aria-hidden="true">{draft}</span>
    </span>
  )
}

export type LibraryCommandProps = Readonly<{
  /** Saves the open graph in the local library (#212). */
  onSave(): void
  /** Whether the open graph differs from its last saved revision. */
  unsavedChanges: boolean
  /** Opens or closes the library panel. */
  onLibrary(): void
  libraryOpen: boolean
  saveRef: RefObject<HTMLButtonElement | null>
  libraryRef: RefObject<HTMLButtonElement | null>
}>

/**
 * Save, a text button filled in blue while the open graph has unsaved
 * changes, and Library, a folder open while its panel is open (#212, #542).
 */
export function LibraryCommands({ onSave, unsavedChanges, onLibrary, libraryOpen, saveRef, libraryRef }: LibraryCommandProps) {
  const saveLabel = unsavedChanges ? 'Save (unsaved changes)' : 'Save'
  return (
    <>
      <button
        ref={saveRef}
        type="button"
        className={`settings-menu-button document-command-button save-button${unsavedChanges ? ' has-unsaved-changes' : ''}`}
        style={unsavedChanges ? { '--save-unsaved': studioColor('blue-4') } as CSSProperties : undefined}
        aria-label={saveLabel}
        title={`${saveLabel} (Ctrl/Cmd+S)`}
        aria-keyshortcuts="Control+S Meta+S"
        onClick={onSave}
      >
        Save
      </button>
      <button
        ref={libraryRef}
        type="button"
        className={`settings-menu-button document-command-button${libraryOpen ? ' is-open' : ''}`}
        aria-label="Library"
        title="Library"
        aria-expanded={libraryOpen}
        aria-controls={libraryOpen ? 'library-panel' : undefined}
        onClick={onLibrary}
      >
        <GamutIcon name={libraryOpen ? 'library-open' : 'library-closed'} />
      </button>
    </>
  )
}

/** File commands offered in the header; the caller owns their effects. */
export type CopyLinkButtonProps = Readonly<{
  onCopyLink(): void
  /** True while a scene link is being created. */
  sharing: boolean
}>

/**
 * Copy link, beside Save: it shares the open graph as a scene link. Import and
 * export of a graph file are actions of the library (#541).
 */
export function CopyLinkButton({ onCopyLink, sharing }: CopyLinkButtonProps) {
  return (
    <button
      type="button"
      className="settings-menu-button document-command-button"
      aria-label="Copy link"
      title="Copy link"
      disabled={sharing}
      onClick={onCopyLink}
    >
      <GamutIcon name="copy-link" />
    </button>
  )
}
