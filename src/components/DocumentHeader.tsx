import { useRef, type ChangeEvent, type RefObject } from 'react'
import type { ThemeMode } from '../document/canonicalDocument'
import type { InterfaceAccent } from '../presentation/interfaceAccent'
import { AlgebraMenu, type AlgebraChoice } from './AlgebraMenu'
import { DocumentCommands, GraphNameField, LibraryCommands } from './DocumentCommands'
import { SettingsMenu, type DisplaySettings, type PanelStyle } from './SettingsMenu'
import { ThemeToggle } from './ThemeToggle'

/** The header buttons that other parts of the editor focus or anchor to. */
export type DocumentHeaderRefs = Readonly<{
  /** The algebra information button, to which the information dialog returns focus. */
  algebraInfoButtonRef: RefObject<HTMLButtonElement | null>
  /** The Save button, to which the library panel returns focus after a save request. */
  saveButtonRef: RefObject<HTMLButtonElement | null>
  /** The Library button, which opens the library panel and takes focus back when it closes. */
  libraryButtonRef: RefObject<HTMLButtonElement | null>
}>

export type DocumentHeaderActions = Readonly<{
  selectAlgebra(algebraId: string): void
  showAlgebraInfo(): void
  renameGraph(name: string): void
  saveToLibrary(): void
  toggleLibrary(): void
  /** Opens a document file chosen in the file dialog. */
  importFile(file: File): Promise<void>
  exportDocument(): void
  copyLink(): void
  changeTheme(theme: ThemeMode): void
  changeDisplay(change: Partial<DisplaySettings>): void
  changePanelStyle(style: PanelStyle): void
  changeAccent(accent: InterfaceAccent): void
  changePerformanceMonitor(shown: boolean): void
  /** Shows the graphs of the open project, in the Project section of the library. */
  showProject(): void
}>

/** The gist project a graph is open from, named at the centre of the header. */
export type HeaderProject = Readonly<{ title: string }>

export type DocumentHeaderProps = Readonly<{
  algebraBadge: string
  algebraChoices: readonly AlgebraChoice[]
  selectedAlgebraId: string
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
  /** How the rows of the expression panel are drawn, a per-browser preference. */
  panelStyle: PanelStyle
  /** The accent of the interface, a per-browser preference. */
  accent: InterfaceAccent
  /** Whether the performance monitor is shown over the canvas, a per-browser preference. */
  performanceMonitor: boolean
  /** Whether the display settings that only affect the canvas are offered. */
  renderingSettings: boolean
  /** The gist project of the open graph, or null outside project mode. */
  project?: HeaderProject | null
  refs: DocumentHeaderRefs
  actions: DocumentHeaderActions
}>

/**
 * The application header: home link, algebra menu, and three command groups
 * for the open graph (name, Save, Library), the document file (Import,
 * Export, Copy link), and the display (theme and settings).
 */
export function DocumentHeader({
  algebraBadge,
  algebraChoices,
  selectedAlgebraId,
  graphName,
  temporarySession,
  unsavedChanges,
  libraryOpen,
  sharing,
  theme,
  display,
  panelStyle,
  accent,
  performanceMonitor,
  renderingSettings,
  project = null,
  refs,
  actions,
}: DocumentHeaderProps) {
  const importInputRef = useRef<HTMLInputElement>(null)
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
      <a
        className="app-title"
        href={import.meta.env.BASE_URL}
        aria-label="GAMUT home"
      >
        GAMUT
      </a>
      <span className="app-title-rule" aria-hidden="true" />
      <AlgebraMenu
        badge={algebraBadge}
        choices={algebraChoices}
        selectedAlgebraId={selectedAlgebraId}
        onSelect={actions.selectAlgebra}
        onInfo={actions.showAlgebraInfo}
        infoButtonRef={refs.algebraInfoButtonRef}
      />
      <input
        ref={importInputRef}
        className="document-file-input"
        type="file"
        accept="application/json,.json,.gamut.json,.multivector.json"
        aria-label="Import document file"
        onChange={importDocument}
      />
      {project && (
        // Project mode: the project's title, centred, over the name of the open graph.
        <div className="header-project-slot">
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
        </div>
      )}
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
            panelStyle={panelStyle}
            onPanelStyleChange={actions.changePanelStyle}
            accent={accent}
            onAccentChange={actions.changeAccent}
            renderingSettings={renderingSettings}
            performanceMonitor={performanceMonitor}
            onPerformanceMonitorChange={actions.changePerformanceMonitor}
          />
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
