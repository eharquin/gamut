import { useRef, type ChangeEvent, type RefObject } from 'react'
import { useHoldToConfirm } from '../hooks/useHoldToConfirm'
import type { ThemeMode } from '../document/canonicalDocument'
import type { InterfaceAccent } from '../presentation/interfaceAccent'
import { DocumentCommands, GraphNameField, LibraryCommands } from './DocumentCommands'
import { SettingsMenu, type DisplaySettings } from './SettingsMenu'
import { ThemeToggle } from './ThemeToggle'
import { GamutLogo } from './GamutLogo'
import { DiscardConfirm } from './DiscardConfirm'

/** How long the logo is held before it opens as a graph; its G closes meanwhile. */
export const LOGO_HOLD_MS = 1_000

/** The header buttons that other parts of the editor focus or anchor to. */
export type DocumentHeaderRefs = Readonly<{
  /** The Save button, to which the library panel returns focus after a save request. */
  saveButtonRef: RefObject<HTMLButtonElement | null>
  /** The Library button, which opens the library panel and takes focus back when it closes. */
  libraryButtonRef: RefObject<HTMLButtonElement | null>
}>

export type DocumentHeaderActions = Readonly<{
  renameGraph(name: string): void
  saveToLibrary(): void
  toggleLibrary(): void
  /** Opens a document file chosen in the file dialog. */
  importFile(file: File): Promise<void>
  exportDocument(): void
  copyLink(): void
  changeTheme(theme: ThemeMode): void
  changeDisplay(change: Partial<DisplaySettings>): void
  changeAccent(accent: InterfaceAccent): void
  changePerformanceMonitor(shown: boolean): void
  /** Shows the graphs of the open project, in the Project section of the library. */
  showProject(): void
  /** Opens the logo graph of the current theme and plays the opening of its G. */
  openLogoGraph(): void
}>

/**
 * The confirmation shown under the logo when an action would replace a graph
 * whose changes are not saved: the long press on the logo (#489), or a link
 * pasted into the address bar (#477).
 */
export type HeaderDiscardConfirm = Readonly<{
  question: string
  onConfirm(): void
  onCancel(): void
}>

/** The gist project a graph is open from, named at the centre of the header. */
export type HeaderProject = Readonly<{ title: string }>

/** Undo and redo of the open graph, whose history covers every change to it. */
export type HeaderHistory = Readonly<{
  canUndo: boolean
  canRedo: boolean
  onUndo(): void
  onRedo(): void
}>

export type DocumentHeaderProps = Readonly<{
  history: HeaderHistory
  /** The open graph's name, or `''` for a graph never saved. */
  graphName: string
  /** Set in a temporary scene-link session, whose graph name is read-only. */
  temporarySession: boolean
  unsavedChanges: boolean
  libraryOpen: boolean
  /** Set while a scene link is being created. */
  sharing: boolean
  theme: ThemeMode
  display: DisplaySettings
  /** The accent of the interface, a per-browser preference. */
  accent: InterfaceAccent
  /** Whether the performance monitor is shown over the canvas, a per-browser preference. */
  performanceMonitor: boolean
  /** Whether the display settings that only affect the canvas are offered. */
  renderingSettings: boolean
  /** The gist project of the open graph, or null outside project mode. */
  project?: HeaderProject | null
  /** Set while an action that replaces the open graph waits for its changes to be discarded. */
  discardConfirm?: HeaderDiscardConfirm | null
  refs: DocumentHeaderRefs
  actions: DocumentHeaderActions
}>

/**
 * The application header: undo and redo on the left, above the expression
 * panel, then the project in project mode; the logo in the centre; and
 * three command groups for the open graph (name, Save, Library), the
 * document file (Import, Export, Copy link), and the display (theme and
 * settings).
 */
export function DocumentHeader({
  history,
  graphName,
  temporarySession,
  unsavedChanges,
  libraryOpen,
  sharing,
  theme,
  display,
  accent,
  performanceMonitor,
  renderingSettings,
  project = null,
  discardConfirm = null,
  refs,
  actions,
}: DocumentHeaderProps) {
  const importInputRef = useRef<HTMLInputElement>(null)
  const logoRef = useRef<HTMLButtonElement>(null)
  // The logo does nothing on a click: only a long press, which closes its G,
  // opens it as a graph.
  const logoHold = useHoldToConfirm(actions.openLogoGraph, true, LOGO_HOLD_MS)
  const graphNameField = (
    <GraphNameField
      name={graphName}
      temporaryLabel={temporarySession ? graphName : null}
      onRename={actions.renameGraph}
    />
  )
  const importDocument = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await actions.importFile(file)
  }
  return (
    <header className="app-header">
      <div className="header-start">
        <div className="header-history" role="group" aria-label="Document history">
          <button
            type="button"
            className="history-command"
            disabled={!history.canUndo}
            aria-label="Undo document change"
            title="Undo (Ctrl/Cmd+Z)"
            onClick={history.onUndo}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M6.5 3.5L3 7l3.5 3.5" />
              <path d="M3.5 7h7.25a4.25 4.25 0 0 1 0 8.5H8" />
            </svg>
          </button>
          <button
            type="button"
            className="history-command"
            disabled={!history.canRedo}
            aria-label="Redo document change"
            title="Redo (Ctrl/Cmd+Shift+Z)"
            onClick={history.onRedo}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M11.5 3.5L15 7l-3.5 3.5" />
              <path d="M14.5 7H7.25a4.25 4.25 0 0 0 0 8.5H10" />
            </svg>
          </button>
        </div>
        {project && (
          // Project mode: the project's title over the name of the open graph.
          <div className="header-project">
            <button
              type="button"
              className="header-project-title"
              onClick={actions.showProject}
              aria-label={`Project ${project.title}. Show its graphs`}
              title="Show the graphs of the project"
            >
              {project.title}
            </button>
            {graphNameField}
          </div>
        )}
      </div>
      <div className="app-title-anchor">
        <button
          ref={logoRef}
          type="button"
          className={`app-title${logoHold.holding ? ' is-holding' : ''}`}
          aria-label="GAMUT"
          aria-describedby="app-title-hint"
          {...logoHold.props}
          onPointerDown={(event) => {
            if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
            logoHold.props.onPointerDown()
          }}
          // A touch held on the logo would open the browser's menu instead.
          onContextMenu={(event) => {
            if (logoHold.holding) event.preventDefault()
          }}
        >
          {/* The logo, drawn from the logo graph; held, its G closes, then the graph opens. */}
          <GamutLogo holding={logoHold.holding} holdMs={LOGO_HOLD_MS} />
          <span className="visually-hidden" id="app-title-hint">Hold to open the logo as a graph.</span>
        </button>
        {discardConfirm && (
          <DiscardConfirm
            className="logo-confirm"
            question={discardConfirm.question}
            confirmLabel="Discard and open"
            onConfirm={discardConfirm.onConfirm}
            onCancel={() => {
              discardConfirm.onCancel()
              logoRef.current?.focus()
            }}
          />
        )}
      </div>
      <input
        ref={importInputRef}
        className="document-file-input"
        type="file"
        accept="application/json,.json,.gamut.json,.multivector.json"
        aria-label="Import document file"
        onChange={importDocument}
      />
      <div className="header-end">
        <div className="header-actions">
          {/* Three groups: the open graph, the document file, the display. */}
          <div className="header-group header-group-graph" role="group" aria-label="Graph">
            {!project && graphNameField}
            <LibraryCommands
              onSave={actions.saveToLibrary}
              unsavedChanges={unsavedChanges}
              onLibrary={actions.toggleLibrary}
              libraryOpen={libraryOpen}
              saveRef={refs.saveButtonRef}
              libraryRef={refs.libraryButtonRef}
            />
          </div>
          <div className="header-group" role="group" aria-label="Document file">
            <DocumentCommands
              onImport={() => importInputRef.current?.click()}
              onExport={actions.exportDocument}
              onCopyLink={actions.copyLink}
              sharing={sharing}
            />
          </div>
          <div className="header-group" role="group" aria-label="Display">
            <ThemeToggle theme={theme} onThemeChange={actions.changeTheme} />
            <SettingsMenu
              display={display}
              theme={theme}
              onDisplayChange={actions.changeDisplay}
              onThemeChange={actions.changeTheme}
              accent={accent}
              onAccentChange={actions.changeAccent}
              renderingSettings={renderingSettings}
              performanceMonitor={performanceMonitor}
              onPerformanceMonitorChange={actions.changePerformanceMonitor}
            />
          </div>
        </div>
      </div>
    </header>
  )
}

/** The text of a scene link that could not be copied, offered for manual selection. */
export type ShareResult = Readonly<{ content: string; label: string; message: string }>

export type DocumentNoticesProps = Readonly<{
  /** The transient notice after a link is copied, or `null`. */
  copyNotice: string | null
  shareResult: ShareResult | null
  onCloseShare(): void
  /** The diagnostic of the last failed document operation, or `null`. */
  documentDiagnostic: string | null
}>

/**
 * The notices under the header that report on the document commands: the
 * copied-link notice, the scene link to copy
 * by hand, and the document diagnostic.
 */
export function DocumentNotices({
  copyNotice,
  shareResult,
  onCloseShare,
  documentDiagnostic,
}: DocumentNoticesProps) {
  return (
    <>
      <p className="copy-notice" role="status" hidden={copyNotice === null}>{copyNotice}</p>
      {shareResult && (
        <section className="share-result" aria-label="Share scene">
          <p role="status">{shareResult.message}</p>
          <label>{shareResult.label}<textarea readOnly value={shareResult.content} onFocus={(event) => event.currentTarget.select()} /></label>
          <button type="button" onClick={onCloseShare}>Close sharing</button>
        </section>
      )}

      {documentDiagnostic && (
        <div className="document-diagnostic" role="alert">
          {documentDiagnostic}
        </div>
      )}
    </>
  )
}
