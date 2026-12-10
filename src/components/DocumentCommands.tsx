import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react'
import { studioColor } from './appearancePalette'
import { GamutIcon } from './icons/GamutIcon'
import type { NameRequest } from '../hooks/useLibrarySession'

export type GraphNameFieldProps = Readonly<{
  /** The open graph's name, or `''` for a graph never saved, shown as “Untitled graph”. */
  name: string
  /** Set in a temporary scene-link session, whose label the field shows read-only. */
  temporaryLabel: string | null
  /** Called with a new, non-empty name when the field is confirmed. */
  onRename(name: string): void
  /** Set when Save asks for the name of a graph never saved (#542). */
  nameRequest?: NameRequest | null
  /** The name asked for by Save, confirmed with Enter. */
  onNameConfirm?(name: string): void
  /** Save's question left with Escape or by leaving the field: nothing is saved. */
  onNameCancel?(): void
  /** Follows the name typed while Save asks for it, which a second Save confirms. */
  onNameDraft?(name: string): void
}>

/**
 * The open graph's name, left of Save (#212). Clicking it edits the name;
 * Enter or leaving the field confirms it, and Escape restores it.
 *
 * Save on a graph never saved asks for its name here (#542): the field takes
 * the focus with a name selected, and Enter or Save again saves it; Escape or
 * leaving the field saves nothing. A temporary scene is named the same way.
 */
export function GraphNameField({ name, temporaryLabel, onRename, nameRequest = null, onNameConfirm, onNameCancel, onNameDraft }: GraphNameFieldProps) {
  const [draft, setDraft] = useState(name)
  const editing = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)
  // The shown name follows the open graph unless the user is editing it.
  useEffect(() => {
    if (!editing.current) setDraft(name)
  }, [name])
  // A request from Save starts from the graph's title; the focus follows once the field shows it.
  const focusRequest = useRef<number | null>(null)
  const requested = useRef(false)
  useEffect(() => {
    if (!nameRequest) {
      // Confirmed by Save, the request ends outside the field: it shows the graph's name again.
      if (requested.current) {
        requested.current = false
        editing.current = false
        setDraft(name)
      }
      return
    }
    requested.current = true
    editing.current = true
    setDraft(nameRequest.initialName)
    onNameDraft?.(nameRequest.initialName)
    focusRequest.current = nameRequest.id
    // The name is read when the request starts or ends, not on each rename.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nameRequest])
  useEffect(() => {
    if (focusRequest.current === null || inputRef.current === null) return
    focusRequest.current = null
    inputRef.current.focus()
    inputRef.current.select()
  })
  const restore = () => {
    requested.current = false
    editing.current = false
    setDraft(name)
  }
  const commit = () => {
    editing.current = false
    const next = draft.trim()
    if (next && next !== name) onRename(next)
    else setDraft(name)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (nameRequest && (event.key === 'Enter' || event.key === 'Escape')) {
      event.preventDefault()
      event.stopPropagation()
      const next = draft.trim()
      if (event.key === 'Enter' && !next) return
      restore()
      if (event.key === 'Enter') onNameConfirm?.(next)
      else onNameCancel?.()
      return
    }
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
  if (temporaryLabel !== null && !nameRequest) {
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
        ref={inputRef}
        className={`graph-name${name === '' && !nameRequest ? ' is-placeholder' : ''}`}
        value={draft}
        placeholder="Untitled graph"
        aria-label="Open graph name"
        title={nameRequest ? 'Name this graph, then press Enter to save it in the library'
          : name === '' ? 'Name this graph to save it in the library' : 'Rename this graph'}
        spellCheck={false}
        onFocus={(event) => {
          editing.current = true
          event.currentTarget.select()
        }}
        onChange={(event) => {
          editing.current = true
          setDraft(event.target.value)
          if (nameRequest) onNameDraft?.(event.target.value)
        }}
        onBlur={() => {
          if (nameRequest) {
            restore()
            onNameCancel?.()
          } else if (editing.current) commit()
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
  /** Set while Save asks for a name: pressing Save leaves the focus in the name field, and saves (#542). */
  naming?: boolean
}>

/**
 * Save, a text button filled in blue while the open graph has unsaved
 * changes, and Library, a folder open while its panel is open (#212, #542).
 */
export function LibraryCommands({ onSave, unsavedChanges, onLibrary, libraryOpen, saveRef, libraryRef, naming = false }: LibraryCommandProps) {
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
        // The name field keeps the focus, so that leaving it does not cancel the name.
        onMouseDown={naming ? (event) => event.preventDefault() : undefined}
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
