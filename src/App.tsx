import type { PastedRows } from './application/pastedLines'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { createBuiltinAlgebraRegistry, DEFAULT_ALGEBRA_ID } from './algebra/builtinAlgebras'
import type { AlgebraDefinition } from './algebra/algebraDefinition'
import { evaluateDocument, type EvaluatedDocumentItem } from './application/evaluateDocument'
import {
  DocumentHeader,
  DocumentNotices,
  type DocumentHeaderActions,
  type DocumentHeaderRefs,
} from './components/DocumentHeader'
import { ExpressionReference } from './components/ExpressionReference'
import { EmbedControls, EmbeddedSceneUnavailable } from './components/EmbedControls'
import { embeddedSceneMessage, isFramed, resolveEmbedMode, type EmbedOptions } from './application/embedMode'
import type { ReferenceExample } from './language/expressionReference'
import type { PanelStyle } from './components/SettingsMenu'
import { PanelOptionsMenu } from './components/PanelOptionsMenu'
import { CanvasMenu } from './components/CanvasMenu'
import { AddMenu } from './components/AddMenu'
import { PerformanceMonitor } from './components/PerformanceMonitor'
import { createPerformanceProbe } from './presentation/performanceProbe'
import { ClearExpressionsButton } from './components/ClearExpressionsButton'
import { ExpressionRow, type ExpressionRowActions, type ExpressionRowRefs } from './components/ExpressionRow'
import type { SourceEditor } from './components/sourceEditor'
import { ExpressionTree } from './components/ExpressionTree'
import { GraphTextPanel } from './components/GraphTextPanel'
import type { GraphTextContext } from './document/graphText'
import { useExpressionFolders } from './hooks/useExpressionFolders'
import { documentFolders, drawnAppearances, expressionRows, folderItemIds, isFolderCollapsed, itemFolder, rowAppearance, rowOverwrite, wholeAppearanceSetter } from './document/expressionFolders'
import { folderKey, folderName, isWithin, samePath, type FolderPath } from './document/folderModel'
import { folderPlainName } from './presentation/annotationText'
import { AppearancePopover, FOLDER_STYLE_KINDS } from './components/AppearancePopover'
import { ZoomLevelField } from './components/ZoomLevelField'
import type { DisplaySettings } from './components/SettingsMenu'
import { colorRowChoices, colorRowLookup } from './application/colorRows'
import { defaultStyleForKind, resolveItemAppearance, STUDIO_COLORS } from './components/appearancePalette'
import { appearanceKind, OPAQUE_INTERPRETATION } from './geometry/interpretation'
import {
  expressionDocument,
  MAX_EXPRESSION_ITEMS,
  type ExpressionAppearance,
  type ExpressionDocument,
  type ExpressionItem,
} from './document/expressionDocument'
import { hasContent, keepExpressionRow, keptExpressionRowId, type DocumentCommand } from './document/documentCommands'
import {
  createDocumentHistory,
  documentHistoryReducer,
  type HistoryAction,
} from './document/documentHistory'
import {
  adaptiveGrid,
  clampZoom,
  DEFAULT_PIXELS_PER_UNIT,
  toMathematical,
  zoomAt,
  type Viewport2d,
} from './visualization/viewport'
import {
  creationSource,
  nextObjectName,
} from './visualization/viewportCreation'
import { describeViewport } from './visualization/viewportDescription'
import { collectRenderedPrimitives } from './visualization/layout'
import { requireAvailableAlgebra } from './application/algebraAvailability'
import {
  DocumentFormatError,
  fromCanonicalDocument,
  documentMigration,
  resolveCanonicalImport,
  type DocumentMigration,
  toCanonicalDocument,
  type ThemeMode,
} from './document/canonicalDocument'
import { documentFileDiagnostic, downloadDocumentFile, readDocumentFile } from './document/documentFile'
import { ACTIVE_DOCUMENT_KEY, browserDocumentStorage } from './document/documentStorage'
import { LibraryPanel } from './components/LibraryPanel'
import { SceneThumbnail } from './components/SceneThumbnail'
import { prepareSceneThumbnails } from './components/sceneThumbnailDrawing'
import { showcaseExample } from './examples'
import { logoExample } from './examples/logoGraphs'
import { matches } from './hooks/useMediaQuery'
import { selectDroppedDocument } from './document/droppedDocument'
import { MIGRATION_NOTICE_MS, migrationNotice } from './document/migrationNotice'
import { createSceneLink, decodeSceneFragment, hasSceneFragment, SHARE_URL_WARNING_LENGTH } from './document/sceneLink'
import { hasGistFragment, openGistFragment, type GistContent } from './document/gistLink'
import { formatDisplayNumber, formatDisplayValue, MAX_DECIMAL_PLACES } from './presentation/formatNumber'
import { chosenFrameDisplay } from './presentation/displayFrame'
import { evaluateSource } from './application/evaluateSource'
import { evaluateScalarControl } from './application/evaluateScalarControl'
import { DEFAULT_APPEARANCE_SOURCES, evaluateAppearanceSources } from './application/evaluateAppearanceSources'
import { CanvasBackground } from './visualization/CanvasBackground'
import { SceneGlyphs, type GlyphMovability } from './visualization/SceneGlyphs'
import { labelPlacementInputs, layoutScene } from './visualization/sceneLayout'
import { useLabelPlacement } from './hooks/useLabelPlacement'
import { directScalarEdit } from './language/directScalarEdit'
import { CanvasSliders } from './components/CanvasSliders'
import { useScalarPlayback } from './hooks/useScalarPlayback'
import { useViewportNavigation } from './hooks/useViewportNavigation'
import { useObjectSelection } from './hooks/useObjectSelection'
import { useManipulation } from './hooks/useManipulation'
import { useLibrarySession } from './hooks/useLibrarySession'
import { useHistoryFocus } from './hooks/useHistoryFocus'
import { useAutosave } from './hooks/useAutosave'
import { MAX_REFERENCE_HEIGHT, MIN_PANEL_WIDTH, MIN_REFERENCE_HEIGHT, usePanelResize } from './hooks/usePanelResize'
import { useFolderClipboard } from './hooks/useFolderClipboard'
import { restoreActiveDocument } from './application/restoreActiveDocument'
import { algebraSwitchQuestion, usesOuterOrRegressive, expressionsBrokenBySwitch } from './application/algebraSwitch'
import { changesSharedLink, reloadPage } from './application/linkNavigation'
import { declaredName } from './language/declaredName'
import { dragTargets, type ManipulationContext } from './application/viewportManipulation'
import {
  ACCENT_TOKEN_NAMES,
  DEFAULT_INTERFACE_ACCENT,
  accentTokens,
  isInterfaceAccent,
  type InterfaceAccent,
} from './presentation/interfaceAccent'
import { algebraShortName } from './presentation/algebraName'
import { AlgebraMenu } from './components/AlgebraMenu'
import { DiscardConfirm } from './components/DiscardConfirm'
import './App.css'
import { GamutIcon } from './components/icons/GamutIcon'

// Composition root: the runtime's registered definitions. A document's
// algebra record is resolved against it whenever a document is restored,
// imported, or evaluated (ALG-004, ALG-005).
const algebraRegistry = createBuiltinAlgebraRegistry()
const restoreOptions = {
  visualizerAvailable: (visualizerId: string) => algebraRegistry.resolveVisualizer(visualizerId) !== null,
}

/**
 * The showcase example of an algebra as a new document, unbound from the
 * library like any opened example (#217), or null when it is not shipped.
 */
function showcaseDocument(definition: AlgebraDefinition): ExpressionDocument | null {
  const example = showcaseExample(definition)
  if (!example) return null
  try {
    return fromCanonicalDocument({ ...example.document, id: crypto.randomUUID() }, restoreOptions).document
  } catch {
    return null
  }
}

/** The document of a first run: the showcase example of the default algebra. */
function firstRunDocument(): ExpressionDocument {
  const definition = algebraRegistry.definitions().find((candidate) => candidate.algebraId === DEFAULT_ALGEBRA_ID)
  return (definition && showcaseDocument(definition)) ?? expressionDocument([{ id: 'item-1', source: '' }])
}

/** The standard visualizer of an algebra, so that undo and redo keep each algebra's own visualizer. */
function standardVisualizerId(algebra: ExpressionDocument['algebra']): string | null {
  const resolution = algebraRegistry.resolve(algebra)
  return resolution.status === 'resolved' ? resolution.definition.standardVisualizerId : null
}

const defaultViewport: Viewport2d = {
  width: 640,
  height: 480,
  centerX: 0,
  centerY: 0,
  pixelsPerUnit: 72,
}
/**
 * Whether the expression panel is collapsed is a local view preference, kept
 * like the viewport lock; it is never part of the document (#234).
 */
const PANEL_COLLAPSED_STORAGE_KEY = 'gamut.expressionPanelCollapsed'

function restoredPanelCollapsed(): boolean {
  try {
    return window.localStorage.getItem(PANEL_COLLAPSED_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function persistPanelCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(PANEL_COLLAPSED_STORAGE_KEY, String(collapsed))
  } catch {
    // The panel still collapses for this session when browser storage is unavailable.
  }
}


/** Per-browser preference: how the rows of the expression panel are drawn. */
const PANEL_STYLE_STORAGE_KEY = 'gamut.panelStyle'

/** The colors a `style` line of the Text panel may name. */
const GRAPH_TEXT_STYLES: ReadonlySet<string> = new Set(STUDIO_COLORS.map(({ id }) => id))

function restoredPanelStyle(): PanelStyle {
  try {
    const stored = window.localStorage.getItem(PANEL_STYLE_STORAGE_KEY)
    return stored === 'cards' || stored === 'text' ? stored : 'lines'
  } catch {
    return 'lines'
  }
}

function persistPanelStyle(style: PanelStyle): void {
  try {
    window.localStorage.setItem(PANEL_STYLE_STORAGE_KEY, style)
  } catch {
    // The style still applies for this visit when browser storage is unavailable.
  }
}

/** An expression row with nothing in it: no source, position, or control, such as the row of a new graph. */
function isBlankRow(item: ExpressionItem | undefined): item is ExpressionItem {
  return item !== undefined && item.kind !== 'annotation' && item.source.trim() === '' &&
    !item.positionSource?.trim() && !item.control
}

/** Per-browser preference: the accent of the interface, ink when none is chosen. */
const ACCENT_STORAGE_KEY = 'gamut.accent'

function restoredAccent(): InterfaceAccent {
  try {
    const stored = window.localStorage.getItem(ACCENT_STORAGE_KEY)
    return isInterfaceAccent(stored) ? stored : DEFAULT_INTERFACE_ACCENT
  } catch {
    return DEFAULT_INTERFACE_ACCENT
  }
}

function persistAccent(accent: InterfaceAccent): void {
  try {
    if (accent === DEFAULT_INTERFACE_ACCENT) window.localStorage.removeItem(ACCENT_STORAGE_KEY)
    else window.localStorage.setItem(ACCENT_STORAGE_KEY, accent)
  } catch {
    // The accent still applies for this visit when browser storage is unavailable.
  }
}

/**
 * Per-browser preference: the display frame chosen for each algebra that
 * declares several (ALG-038), by algebra identifier. It is a reading
 * preference: a document and its links hold the same values for every reader.
 */
const DISPLAY_FRAME_STORAGE_KEY = 'gamut.displayFrames'

function restoredDisplayFrames(): Readonly<Record<string, string>> {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(DISPLAY_FRAME_STORAGE_KEY) ?? '{}')
    if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return {}
    return Object.fromEntries(Object.entries(stored).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  } catch {
    return {}
  }
}

function persistDisplayFrames(frames: Readonly<Record<string, string>>): void {
  try {
    if (Object.keys(frames).length === 0) window.localStorage.removeItem(DISPLAY_FRAME_STORAGE_KEY)
    else window.localStorage.setItem(DISPLAY_FRAME_STORAGE_KEY, JSON.stringify(frames))
  } catch {
    // The frame still applies for this visit when browser storage is unavailable.
  }
}

/**
 * Per-browser preference: the theme of the interface (#595). A graph stores
 * no theme since format version 17; a first visit opens light (#536).
 */
const THEME_STORAGE_KEY = 'gamut.theme'
const DEFAULT_THEME: ThemeMode = 'light'

const isThemeMode = (value: unknown): value is ThemeMode =>
  value === 'light' || value === 'dark' || value === 'system'

/**
 * The stored theme. Up to format version 16 the theme lived only in the
 * autosaved active document: while no preference is stored, the theme that
 * document holds is taken, so that nobody loses theirs.
 */
function restoredTheme(): Readonly<{ theme: ThemeMode; stored: boolean }> {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (isThemeMode(stored)) return { theme: stored, stored: true }
    const active: unknown = JSON.parse(window.localStorage.getItem(ACTIVE_DOCUMENT_KEY) ?? 'null')
    const former = (active as { view?: { display?: { theme?: unknown } } } | null)?.view?.display?.theme
    return { theme: isThemeMode(former) ? former : DEFAULT_THEME, stored: false }
  } catch {
    return { theme: DEFAULT_THEME, stored: false }
  }
}

function persistTheme(theme: ThemeMode): void {
  try {
    // Always written, even the default: an absent preference would let the
    // theme of a document saved by an earlier version come back.
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // The theme still applies for this visit when browser storage is unavailable.
  }
}

/** Per-browser preference: whether the performance monitor is shown over the canvas. */
const PERFORMANCE_MONITOR_STORAGE_KEY = 'gamut.performanceMonitor'

function restoredPerformanceMonitor(): boolean {
  try {
    return window.localStorage.getItem(PERFORMANCE_MONITOR_STORAGE_KEY) === 'on'
  } catch {
    return false
  }
}

function persistPerformanceMonitor(shown: boolean): void {
  try {
    if (shown) window.localStorage.setItem(PERFORMANCE_MONITOR_STORAGE_KEY, 'on')
    else window.localStorage.removeItem(PERFORMANCE_MONITOR_STORAGE_KEY)
  } catch {
    // The monitor still shows for this visit when browser storage is unavailable.
  }
}


type SharedDocument = ReturnType<typeof fromCanonicalDocument>

/** Throws for a document whose algebra this build cannot open. */
const requireOpenableDocument = (document: Parameters<typeof fromCanonicalDocument>[0]) =>
  requireAvailableAlgebra(algebraRegistry, fromCanonicalDocument(document, restoreOptions).document.algebra)

/**
 * A scene link (`#scene=`) or a gist link (`#gist=`, #422, #428), opened in a
 * temporary session that touches no storage until an explicit save.
 */
function SharedScene({ embed, source }: { embed: EmbedOptions | null; source: 'scene' | 'gist' }) {
  const [result, setResult] = useState<{
    document?: SharedDocument; diagnostic?: string; code?: string; migrationNotice?: string | null; gist?: GistContent
  } | null>(null)
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const gist = source === 'gist' ? await openGistFragment(window.location.hash, { validate: requireOpenableDocument }) : undefined
        const canonical = gist ? gist.initial.document : await decodeSceneFragment(window.location.hash)
        const restored = fromCanonicalDocument(canonical, restoreOptions)
        requireAvailableAlgebra(algebraRegistry, restored.document.algebra)
        if (!cancelled) setResult({ document: restored, migrationNotice: migrationNotice(documentMigration(canonical)), gist })
      } catch (error) {
        const code = error instanceof DocumentFormatError ? error.code : 'SHARE_LOAD_FAILED'
        if (!cancelled) setResult({ code, diagnostic: error instanceof DocumentFormatError
          ? error.code + ': ' + error.message
          : source === 'gist' ? 'SHARE_LOAD_FAILED: The gist could not be opened.' : 'SHARE_LOAD_FAILED: The scene link could not be opened.' })
      }
    }
    void load()
    return () => { cancelled = true }
  }, [source])
  if (!result) return <p role="status">{source === 'gist' ? 'Opening the shared gist…' : 'Opening shared scene…'}</p>
  // The editor falls back on the active document, which embed mode never reads.
  if (embed && !result.document) {
    return <EmbeddedSceneUnavailable message={source === 'gist'
      ? `This gist could not be opened. ${result.diagnostic ?? ''}`
      : embeddedSceneMessage(result.code ?? 'SHARE_LOAD_FAILED', result.diagnostic, Boolean(globalThis.crypto?.subtle))} />
  }
  return <Editor sharedDocument={result.document} sceneDiagnostic={result.diagnostic}
    sharedMigrationNotice={result.migrationNotice ?? null} sharedSession embed={embed}
    sharedGist={embed ? null : result.gist ?? null} />
}

function App() {
  const [embed] = useState(() => resolveEmbedMode(window.location.hash, isFramed(window)))
  // The page-level minimum width would overflow a small frame.
  useEffect(() => {
    if (!embed) return
    const root = document.documentElement
    root.classList.add('is-embedded')
    // The background is a validated color or `transparent`, never text from the link as written.
    if (embed.background) {
      root.classList.add('has-embed-background')
      root.style.setProperty('--embed-background', embed.background)
    }
    return () => {
      root.classList.remove('is-embedded', 'has-embed-background')
      root.style.removeProperty('--embed-background')
    }
  }, [embed])
  if (hasGistFragment(window.location.hash)) return <SharedScene embed={embed} source="gist" />
  if (hasSceneFragment(window.location.hash)) return <SharedScene embed={embed} source="scene" />
  // Without a scene, embed mode shows the default example and stores nothing.
  return embed ? <Editor embed={embed} /> : <Editor />
}

function Editor({ sharedDocument, sceneDiagnostic, sharedMigrationNotice = null, sharedSession = false, embed = null, sharedGist = null }: {
  sharedDocument?: SharedDocument
  /** The gist the shared document comes from, with the other graphs of its project (#422, #428). */
  sharedGist?: GistContent | null
  sceneDiagnostic?: string
  /** What a scene link written by an earlier version changed as it opened (#343). */
  sharedMigrationNotice?: string | null
  sharedSession?: boolean
  /** Embed mode (#215): the canvas alone, in a session that never touches storage. */
  embed?: EmbedOptions | null
}) {
  // The time from the start of each render to its commit, for the performance monitor.
  const [performanceProbe] = useState(createPerformanceProbe)
  const renderStarted = performance.now()
  useLayoutEffect(() => {
    performanceProbe.render.record(performance.now() - renderStarted)
  })
  /**
   * A shared scene and embed mode never read or write browser storage until
   * an explicit save; embed mode offers none, so it never touches storage.
   */
  const temporary = sharedSession || embed !== null
  const [ephemeral, setEphemeral] = useState(temporary)
  const [initial] = useState(() => {
    if (sharedDocument) return { ...sharedDocument, diagnostic: sharedDocument.recoveryDiagnostic }
    const fallback = {
      document: import.meta.env.MODE === 'test'
        ? expressionDocument([{ id: 'item-1', source: 'vector(2, 1)' }])
        : firstRunDocument(),
      diagnostic: (sceneDiagnostic ?? null) as string | null,
    }
    if (import.meta.env.MODE === 'test' || embed !== null) return fallback
    const stored = restoreActiveDocument(
      () => browserDocumentStorage(window.localStorage).load(), algebraRegistry, restoreOptions,
    )
    if (stored.status === 'none') return fallback
    if (stored.status === 'held') return {
      ...fallback,
      diagnostic: sceneDiagnostic ? sceneDiagnostic + ' ' + stored.diagnostic : stored.diagnostic,
      holdStored: 'until-edit' as const,
    }
    return {
      ...stored.restored, diagnostic: sceneDiagnostic ?? stored.restored.recoveryDiagnostic, restored: true,
      // The working copy an earlier version autosaved says so too (#343).
      migrationNotice: stored.migrationNotice,
    }
  })
  const [history, dispatchDocumentHistory] = useReducer(
    documentHistoryReducer,
    initial.document,
    // A graph restored without an expression row shows an empty one (#475).
    (document: ExpressionDocument) => createDocumentHistory(keepExpressionRow(document, document)),
  )
  /**
   * The visualizer and viewport left for NoViz, restored on the way back
   * (#55). It belongs to the open document only.
   */
  const retainedVisualView = useRef<Readonly<{
    algebraId: string
    visualizerId: string
    viewport: Extract<ExpressionDocument['view']['viewport'], { kind: 'two-dimensional' }>
  }> | null>(null)
  // Every document replacement (import, drop, and any later open or new)
  // goes through `replace`, which forgets the view kept for the previous one.
  const dispatchHistory = useCallback((action: HistoryAction) => {
    if (action.type === 'replace') retainedVisualView.current = null
    dispatchDocumentHistory(action)
  }, [])
  const expressionDoc = history.present
  // Documents entering the history are checked at restore and import, so a
  // failed resolution here is a programming error, not a user-facing state.
  const algebraResolution = useMemo(
    () => algebraRegistry.resolve(expressionDoc.algebra),
    [expressionDoc.algebra],
  )
  if (algebraResolution.status !== 'resolved') {
    throw new Error(`${algebraResolution.code}: ${algebraResolution.message}`)
  }
  const { engine, definition: algebraDefinition } = algebraResolution
  // The interpretation may be unavailable without blocking evaluation: values
  // still evaluate and inspect, only geometry and visualization are withheld.
  const interpretationResolution = useMemo(
    () => algebraRegistry.resolveInterpretation(expressionDoc.interpretation),
    [expressionDoc.interpretation],
  )
  const interpretation = interpretationResolution.status === 'resolved'
    ? interpretationResolution.interpretation
    : OPAQUE_INTERPRETATION
  const evaluationContext = useMemo(() => ({ engine, interpretation }), [engine, interpretation])
  const executeCommand = useCallback((
    command: DocumentCommand,
    coalesceKey?: string,
  ) => dispatchHistory({ type: 'execute', command, coalesceKey }), [dispatchHistory])
  const nextId = useRef(2)
  const inputRefs = useRef(new Map<string, SourceEditor>())
  const viewportCreatedItemIds = useRef(new Set<string>())
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const expressionReferenceButtonRef = useRef<HTMLButtonElement>(null)
  const expressionRowRefs = useRef(new Map<string, HTMLElement>())
  const appearanceAnchorRef = useRef<HTMLButtonElement | null>(null)
  const viewportSvgRef = useRef<SVGSVGElement>(null)
  const canvasFrameRef = useRef<HTMLDivElement>(null)
  const workspaceRef = useRef<HTMLElement>(null)
  const objectSelection = useObjectSelection(expressionDoc.items)
  const { selectedObjectId } = objectSelection
  const handleController = objectSelection.handleController(
    (event, itemId, kind) => manipulation.beginManipulation(event, itemId, kind),
    (event, itemId, kind, current) => manipulation.manipulateWithKeyboard(event, itemId, kind, current),
  )
  const [workspaceWidth, setWorkspaceWidth] = useState(0)
  const [viewportSize, setViewportSize] = useState({
    width: defaultViewport.width,
    height: defaultViewport.height,
  })
  const [appearanceItemId, setAppearanceItemId] = useState<string | null>(null)
  /** The folder whose appearance menu is open (DOC-013). */
  const [folderMenuPath, setFolderMenuPath] = useState<FolderPath | null>(null)
  const folderMenuAnchorRef = useRef<HTMLButtonElement | null>(null)
  /** The row whose normalization choice is open under its expression. */
  const [normalizationChoiceId, setNormalizationChoiceId] = useState<string | null>(null)
  // The popover closes itself on a choice, Escape, or a click outside; it is
  // also closed when its row can no longer be normalized (its button is gone).
  useEffect(() => {
    if (normalizationChoiceId !== null && !normalizationToggleRefs.current.has(normalizationChoiceId))
      setNormalizationChoiceId(null)
  }, [normalizationChoiceId, expressionDoc])
  const closeNormalizationChoice = useCallback(() => setNormalizationChoiceId(null), [])
  // Only one normalization popover is open at a time: the button that opened it.
  const normalizationAnchorRef = useRef<HTMLButtonElement | null>(null)
  const normalizationToggleRefs = useRef(new Map<string, HTMLButtonElement>())
  const [expandedListIds, setExpandedListIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  // The theme is the reader's (#595). A temporary session reads no storage,
  // as for the accent: embed mode takes its `theme` option, and a shared scene
  // or gist opens in the default theme.
  const [initialTheme] = useState(() => temporary
    ? { theme: embed?.theme ?? DEFAULT_THEME, stored: true }
    : restoredTheme())
  const [theme, setTheme] = useState<ThemeMode>(initialTheme.theme)
  useEffect(() => {
    // The theme of a document saved by an earlier version becomes the preference once.
    if (!initialTheme.stored && !temporary) persistTheme(initialTheme.theme)
  }, [initialTheme, temporary])
  const changeTheme = (next: ThemeMode) => {
    setTheme(next)
    if (!ephemeral) persistTheme(next)
  }
  const [documentDiagnostic, setDocumentDiagnostic] = useState<string | null>(
    initial.diagnostic,
  )
  const [viewportAnnouncement, setViewportAnnouncement] = useState('')
  const [reorderAnnouncement, setReorderAnnouncement] = useState('')
  const folders = useExpressionFolders({
    document: expressionDoc,
    executeCommand,
    dispatchHistory,
    rowElements: expressionRowRefs,
    announce: setReorderAnnouncement,
    // Called at event time, once the playback and focus state below exist.
    forgetRows: (itemIds, path) => {
      // Any playing slider is stopped, as for every broad edit: a playback
      // left open would take the deletion into its own history step.
      if (playback.anyPlaying) playback.stopAll()
      setAppearanceItemId((current) => current !== null && itemIds.includes(current) ? null : current)
      setFolderMenuPath((current) => current !== null && isWithin(current, path) ? null : current)
      setExpandedListIds((current) => itemIds.some((id) => current.has(id))
        ? new Set([...current].filter((id) => !itemIds.includes(id))) : current)
    },
    focusRow: (itemId) => {
      pendingFocus.current = itemId
      if (itemId === null) requestAnimationFrame(() => addButtonRef.current?.focus())
    },
  })
  // The lock of the canvas view is the graph's (#521); `lock=1` locks an embedded scene whatever it says.
  const viewportLocked = (embed?.viewportLocked ?? false) || (expressionDoc.view.viewportLocked ?? false)
  const [panelCollapsed, setPanelCollapsed] = useState(() => temporary ? false : restoredPanelCollapsed())
  const collapsePanelButtonRef = useRef<HTMLButtonElement | null>(null)
  const expandPanelButtonRef = useRef<HTMLButtonElement | null>(null)
  const expressionPanelRef = useRef<HTMLElement | null>(null)
  const {
    panelWidth,
    maximumPanelWidth,
    beginPanelResize,
    resizePanelWithKeyboard,
    referenceHeight,
    resizeReferenceWithKeyboard,
    beginReferenceResize,
  } = usePanelResize({ workspaceRef, expressionPanelRef, workspaceWidth, temporary, ephemeral })
  /** The button that receives focus after the user collapses or expands the panel. */
  const panelToggleFocus = useRef<'collapse' | 'expand' | null>(null)
  const [shareResult, setShareResult] = useState<{ content: string; label: string; message: string } | null>(null)
  // A copied link is confirmed briefly; the panel with the text only appears
  // when the clipboard refuses the copy.
  const [copyNotice, setCopyNotice] = useState<Readonly<{
    message: string
    durationMs: number
    /** A migration notice describes the open graph and goes when another opens. */
    kind?: 'migration'
  }> | null>(null)
  /**
   * Tells the reader that the graph just opened was migrated from an earlier
   * version (#343), or withdraws the notice of a previous graph.
   */
  const showMigrationNotice = (migration: DocumentMigration | null) => {
    const message = migrationNotice(migration)
    if (message) setCopyNotice({ message, durationMs: MIGRATION_NOTICE_MS, kind: 'migration' })
    else setCopyNotice((current) => current?.kind === 'migration' ? null : current)
  }
  // A scene link or a restored working copy written by an earlier version
  // says so once the page is there, so that the status is announced.
  useEffect(() => {
    const message = embed ? null : sharedMigrationNotice ?? ('migrationNotice' in initial ? initial.migrationNotice : null)
    // A shared project says where its other graphs are (#428), before a migration notice.
    if (sharedGist?.project) {
      const count = sharedGist.graphs.length
      setCopyNotice({
        message: `Opened “${sharedGist.title}”, a shared project of ${count} ${count === 1 ? 'graph' : 'graphs'}: Library › Project lists them.${
          sharedGist.skipped.length ? ` ${sharedGist.skipped.length} ${sharedGist.skipped.length === 1 ? 'file' : 'files'} could not be opened.` : ''}${
          message ? ` ${message}` : ''}`,
        durationMs: MIGRATION_NOTICE_MS,
      })
    } else if (message) setCopyNotice({ message, durationMs: MIGRATION_NOTICE_MS, kind: 'migration' })
    // Once, as the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // The Project section shows every graph of a shared project: their drawings
  // are made while the page is idle, so that the library opens at once.
  useEffect(() => sharedGist?.project
    ? prepareSceneThumbnails(sharedGist.graphs.map((graph) => graph.document), algebraRegistry)
    : undefined, [sharedGist])
  useEffect(() => {
    if (!copyNotice) return
    const timer = window.setTimeout(() => setCopyNotice(null), copyNotice.durationMs)
    return () => window.clearTimeout(timer)
  }, [copyNotice])
  const [sharing, setSharing] = useState(false)
  const [fileDragActive, setFileDragActive] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  )
  const [referenceOpen, setReferenceOpen] = useState(false)
  // A temporary session reads no browser storage and writes none.
  const [panelStyle, setPanelStyle] = useState<PanelStyle>(() => temporary ? 'lines' : restoredPanelStyle())
  const changePanelStyle = (style: PanelStyle) => {
    setPanelStyle(style)
    if (!ephemeral) persistPanelStyle(style)
  }
  const [accent, setAccent] = useState<InterfaceAccent>(() => temporary ? DEFAULT_INTERFACE_ACCENT : restoredAccent())
  const changeAccent = (next: InterfaceAccent) => {
    setAccent(next)
    if (!ephemeral) persistAccent(next)
  }
  const [displayFrames, setDisplayFrames] = useState<Readonly<Record<string, string>>>(() => temporary ? {} : restoredDisplayFrames())
  const changeDisplayFrame = (frameId: string) => {
    const algebraId = algebraDefinition.algebraId
    const next = { ...displayFrames, [algebraId]: frameId }
    // The default frame is stored as no choice, so that a later default applies.
    if (frameId === algebraDefinition.displayFrames?.defaultId) delete next[algebraId]
    setDisplayFrames(next)
    if (!ephemeral) persistDisplayFrames(next)
  }
  // Values are written in the chosen frame, or as always without one (ALG-038).
  const displayFrame = useMemo(
    () => chosenFrameDisplay(algebraDefinition.displayFrames, displayFrames[algebraDefinition.algebraId] ?? null, engine.basis),
    [algebraDefinition, displayFrames, engine],
  )
  /**
   * The result of a reference example, canonical text, rewritten in the
   * chosen frame: it is read again as source and written in the frame.
   */
  const referenceResult = useMemo(() => {
    if (!displayFrame) return undefined
    const context = { engine, interpretation: OPAQUE_INTERPRETATION }
    return (inspection: string) => {
      const state = evaluateSource(inspection, context)
      return state.status === 'valid' && (state.valueType === 'single' || state.valueType === 'list')
        ? formatDisplayValue(state.value, MAX_DECIMAL_PLACES, null, displayFrame)
        : inspection
    }
  }, [displayFrame, engine])
  const [performanceMonitor, setPerformanceMonitor] = useState(() => !temporary && restoredPerformanceMonitor())
  const changePerformanceMonitor = (shown: boolean) => {
    setPerformanceMonitor(shown)
    if (!ephemeral) persistPerformanceMonitor(shown)
  }
  const closeAppearance = useCallback(() => {
    setAppearanceItemId(null)
    dispatchHistory({ type: 'boundary' })
  }, [dispatchHistory])

  const viewport: Viewport2d = expressionDoc.view.viewport.kind === 'two-dimensional'
    ? {
        ...viewportSize,
        centerX: expressionDoc.view.viewport.centerX,
        centerY: expressionDoc.view.viewport.centerY,
        pixelsPerUnit: clampZoom(expressionDoc.view.viewport.zoom),
      }
    : { ...defaultViewport, ...viewportSize }
  const visualizer = algebraRegistry.resolveVisualizer(expressionDoc.view.visualizerId)
  const visualizerActive = interpretationResolution.status === 'resolved' &&
    visualizer !== null &&
    expressionDoc.view.viewport.kind === 'two-dimensional'
  // Without a canvas there is nothing to give the room to, so the panel stays open.
  const panelHidden = panelCollapsed && visualizerActive
  // A collapsed panel shows no values, so its rows format none (#390).
  const documentDisplay = expressionDoc.view.display
  const rowDisplay = useMemo(
    () => panelHidden ? { ...documentDisplay, valuesVisible: false } : documentDisplay,
    [panelHidden, documentDisplay],
  )
  /**
   * The NoViz calculator (#55): the document has no visualizer, so nothing is
   * drawn, positions are off, and the panel takes the whole width. Any
   * document without a canvas is shown this way, so that **Show canvas** is
   * always offered: besides the NoViz state itself (`visualizerId: null` and
   * viewport `none`), a document with only one of the two markers, an unknown
   * visualizer, or an unavailable interpretation.
   */
  const noViz = !visualizerActive
  /** The button that receives focus after the user enters or leaves NoViz. */
  const workspaceModeFocus = useRef<'show-canvas' | 'hide-canvas' | null>(null)
  const showCanvasButtonRef = useRef<HTMLButtonElement | null>(null)
  const hideCanvasButtonRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    const target = workspaceModeFocus.current
    workspaceModeFocus.current = null
    if (target === 'show-canvas') showCanvasButtonRef.current?.focus()
    else if (target === 'hide-canvas') hideCanvasButtonRef.current?.focus()
  }, [noViz])
  const grid = adaptiveGrid(viewport)
  const updateView = useCallback((view: typeof expressionDoc.view) => {
    dispatchHistory({ type: 'update-view', view, standardVisualizerId })
  }, [dispatchHistory])
  const updateDisplay = useCallback((change: Partial<DisplaySettings>) => {
    updateView({
      ...expressionDoc.view,
      display: { ...expressionDoc.view.display, ...change },
    })
  }, [expressionDoc.view, updateView])
  const updateViewport = useCallback((next: Viewport2d) => {
    updateView({
      ...expressionDoc.view,
      viewport: {
        kind: 'two-dimensional',
        centerX: next.centerX,
        centerY: next.centerY,
        zoom: next.pixelsPerUnit,
      },
    })
  }, [expressionDoc.view, updateView])
  const navigation = useViewportNavigation({
    viewport,
    locked: viewportLocked,
    updateViewport,
    announce: setViewportAnnouncement,
    svgRef: viewportSvgRef,
  })
  const { screenPoint, guardGestureSelection } = navigation
  const beginViewportPan = (event: ReactPointerEvent<SVGSVGElement>) => {
    setAppearanceItemId(null)
    manipulation.deselectLine()
    navigation.beginPan(event)
  }
  // Looked up once per rendered element and per check: a map, not a scan (#391).
  const itemsById = useMemo(() => new Map(expressionDoc.items.map((item) => [item.id, item])), [expressionDoc.items])
  const itemOf = (id: string) => itemsById.get(id)
  /** What the glyph of a rendered element offers: nothing to an element that is no item, such as a list element. */
  const glyphMovability: GlyphMovability = {
    present: (id) => !!itemOf(id),
    head: (id, entity) => { const item = itemOf(id); return !!item && targets.headMovable(item, entity) },
    base: (id, entity) => { const item = itemOf(id); return !!item && targets.baseMovable(item, entity) },
    line: (id, entity) => { const item = itemOf(id); return !!item && targets.lineMovable(item, entity) },
    radius: (id, entity) => { const item = itemOf(id); return !!item && targets.radiusMovable(item, entity) },
  }
  const moveViewportPan = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!manipulation.movePointer(event)) navigation.movePan(event)
  }
  const endViewportPan = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!manipulation.endPointer(event)) navigation.endPan(event)
  }
  const cancelViewportPan = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!manipulation.cancelPointer(event)) navigation.cancelPan(event.pointerId)
  }
  const loseViewportCapture = () => {
    if (!manipulation.loseCapture()) navigation.cancelPan(null)
  }

  const togglePanelCollapsed = () => {
    const collapsed = !panelCollapsed
    panelToggleFocus.current = collapsed ? 'expand' : 'collapse'
    setPanelCollapsed(collapsed)
    if (!ephemeral) persistPanelCollapsed(collapsed)
  }
  useEffect(() => {
    const target = panelToggleFocus.current
    panelToggleFocus.current = null
    if (target === 'expand') expandPanelButtonRef.current?.focus()
    else if (target === 'collapse') collapsePanelButtonRef.current?.focus()
  }, [panelCollapsed])
  // A document without a canvas (imported, dropped, restored or linked)
  // reopens a collapsed panel: nothing would be left on screen to expand it
  // from, and it must not collapse again when a canvas comes back. Focus left
  // in the removed canvas moves to Show canvas (or the panel) instead of the page.
  const hadCanvas = useRef(visualizerActive)
  useEffect(() => {
    const lostCanvas = hadCanvas.current && !visualizerActive
    hadCanvas.current = visualizerActive
    if (visualizerActive) return
    if (panelCollapsed) {
      setPanelCollapsed(false)
      if (!ephemeral) persistPanelCollapsed(false)
    }
    const focused = document.activeElement
    if (lostCanvas && (focused === null || focused === document.body || !focused.isConnected)) {
      const target = showCanvasButtonRef.current ?? expressionPanelRef.current
      target?.focus()
    }
  }, [visualizerActive, panelCollapsed, ephemeral])

  /** Collapses the canvas to the right into the NoViz calculator (#55). */
  const enterNoViz = () => {
    const { visualizerId, viewport: currentViewport } = expressionDoc.view
    if (visualizerId === null || currentViewport.kind !== 'two-dimensional') return
    retainedVisualView.current = {
      algebraId: expressionDoc.algebra.algebraId, visualizerId, viewport: currentViewport,
    }
    navigation.forgetPan()
    manipulation.forget()
    setAppearanceItemId(null)
    // A collapsed panel reopens with every loss of the canvas (#234).
    workspaceModeFocus.current = 'show-canvas'
    // NoViz is the only state in which positions are off (#248).
    updateView({ ...expressionDoc.view, visualizerId: null, positionEnabled: false, viewport: { kind: 'none' } })
  }
  /**
   * Brings the canvas back with the visualizer and viewport NoViz left, or
   * the algebra's standard visualizer at the stored or default view. It also
   * repairs a document that cannot be displayed (one NoViz marker only, an
   * unknown visualizer, or an unavailable interpretation, which takes the
   * algebra's standard interpretation in an undoable step).
   */
  const leaveNoViz = () => {
    const retained = retainedVisualView.current?.algebraId === expressionDoc.algebra.algebraId
      ? retainedVisualView.current
      : null
    const storedViewport = expressionDoc.view.viewport.kind === 'two-dimensional' ? expressionDoc.view.viewport : null
    workspaceModeFocus.current = 'hide-canvas'
    updateView({
      ...expressionDoc.view,
      visualizerId: retained?.visualizerId ?? algebraDefinition.standardVisualizerId,
      positionEnabled: true,
      viewport: retained?.viewport ?? storedViewport ?? {
        kind: 'two-dimensional', centerX: 0, centerY: 0, zoom: DEFAULT_PIXELS_PER_UNIT,
      },
    })
    if (interpretationResolution.status !== 'resolved') {
      dispatchHistory({ type: 'boundary' })
      executeCommand({
        kind: 'update-algebra',
        algebra: expressionDoc.algebra,
        interpretation: { interpretationId: algebraDefinition.standardInterpretationId, interpretationVersion: 1 },
      })
    }
  }

  const toggleViewportLock = () => {
    const locked = !viewportLocked
    navigation.forgetPan()
    updateView({ ...expressionDoc.view, viewportLocked: locked })
    setViewportAnnouncement(locked ? 'Viewport locked.' : 'Viewport unlocked.')
  }

  const createVectorFromViewport = (event: ReactMouseEvent<SVGSVGElement>) => {
    if (event.target !== event.currentTarget) return
    if (expressionDoc.items.length >= MAX_EXPRESSION_ITEMS) {
      setViewportAnnouncement(
        `${interpretation.creation.objectName} not created. The document already contains the maximum of ${MAX_EXPRESSION_ITEMS} expressions.`,
      )
      return
    }
    let id = `item-${nextId.current++}`
    while (expressionDoc.items.some((item) => item.id === id)) {
      id = `item-${nextId.current++}`
    }
    const point = toMathematical(
      viewport,
      screenPoint(event.clientX, event.clientY),
    )
    // An annotation has no name and takes no letter (#187).
    const name = nextObjectName(expressionDoc.items
      .filter((item) => item.kind !== 'annotation').map(({ source }) => source))
    const source = creationSource(interpretation.creation.constructor, name, point, viewport.pixelsPerUnit, engine.tuple ?? null)
    const [lone] = expressionDoc.items
    if (expressionDoc.items.length === 1 && isBlankRow(lone)) {
      // A new or cleared graph holds one empty row: the point takes its place
      // and a new empty row follows it, ready for typing, in one step (#584).
      viewportCreatedItemIds.current.add(lone.id)
      pendingFocus.current = lone.id
      dispatchHistory({ type: 'begin-transaction' })
      executeCommand({ kind: 'update-source', itemId: lone.id, source })
      executeCommand({ kind: 'insert-item', item: { id, source: '' }, anchorId: lone.id, placement: 'after' })
      dispatchHistory({ type: 'commit-transaction' })
    } else {
      viewportCreatedItemIds.current.add(id)
      pendingFocus.current = id
      // A graph that ends with an empty row keeps it last: the point goes before it.
      const last = expressionDoc.items.at(-1)
      executeCommand(isBlankRow(last)
        ? { kind: 'insert-item', item: { id, source }, anchorId: last.id, placement: 'before' }
        : { kind: 'insert-item', item: { id, source } })
    }
    setViewportAnnouncement(`${name} created at ${
      source.slice(source.indexOf('(') + 1, -1)
    }.`)
  }

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!query) return
    const change = () => setReducedMotion(query.matches)
    query.addEventListener?.('change', change)
    return () => query.removeEventListener?.('change', change)
  }, [])

  useEffect(() => {
    const element = workspaceRef.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) =>
      setWorkspaceWidth(Math.max(0, Math.round(entry.contentRect.width))),
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = canvasFrameRef.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.max(1, Math.round(entry.contentRect.width))
      const height = Math.max(1, Math.round(entry.contentRect.height))
      setViewportSize((current) => current.width === width && current.height === height
        ? current
        : { width, height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [visualizerActive])

  // Evaluation depends on the items and on whether positions are on, not on
  // the viewport or the display: a pan or a zoom evaluates nothing (PERF-001, #388).
  const documentItems = expressionDoc.items
  const positionEnabled = expressionDoc.view.positionEnabled
  // The previous evaluation, whose unaffected rows the next one reuses (#392).
  const previousEvaluation = useRef<readonly EvaluatedDocumentItem[] | undefined>(undefined)
  const evaluatedItems = useMemo(() => {
    const started = performance.now()
    const evaluated = evaluateDocument(
      { items: documentItems, view: { positionEnabled } },
      evaluationContext,
      previousEvaluation.current,
    )
    previousEvaluation.current = evaluated
    performanceProbe.evaluation.record(performance.now() - started)
    return evaluated
  }, [documentItems, positionEnabled, evaluationContext, performanceProbe])
  const scalarControlEvaluations = useMemo(
    () => new Map(evaluatedItems.flatMap((evaluated) => evaluated.item.control
      ? [[evaluated.item.id, evaluateScalarControl(
          evaluated.item.control,
          evaluatedItems,
          engine,
          directScalarEdit(evaluated.item.source)?.value ?? null,
        )] as const]
      : [])),
    [evaluatedItems],
  )
  // Rows are drawn with the appearance their folders overwrite and hidden
  // with their folders; the stored appearance of each row is unchanged (DOC-013).
  // The kind of each row with one value decides which sections of a folder overwrite it (#376).
  const rowKinds = useMemo(() => new Map(evaluatedItems.flatMap(({ item, evaluation }) =>
    evaluation?.status === 'valid' && evaluation.valueType === 'single'
      ? [[item.id, appearanceKind(interpretation, evaluation.entity)] as const]
      : [])), [evaluatedItems, interpretation])
  const drawnDocument = useMemo(() => {
    const appearance = drawnAppearances(expressionDoc, rowKinds)
    return appearance === expressionDoc.appearance ? expressionDoc : { ...expressionDoc, appearance }
  }, [expressionDoc, rowKinds])
  const appearanceSources = useMemo(
    () => evaluateAppearanceSources(drawnDocument, evaluatedItems, engine, interpretation, displayFrame),
    [evaluatedItems, drawnDocument, engine, interpretation, displayFrame],
  )

  const playback = useScalarPlayback({
    items: expressionDoc.items,
    scalarControlEvaluations,
    executeCommand,
    dispatchHistory,
    reducedMotion,
  })

  const resolvedAppearances = useMemo(
    () => evaluatedItems.map(({ item, evaluation }) => {
      const kind = evaluation?.status === 'valid'
        ? evaluation.valueType === 'list'
          ? 'List'
          : evaluation.valueType === 'color' || evaluation.valueType === 'colors'
            ? 'Color'
            : appearanceKind(interpretation, evaluation.entity)
        : 'Object'
      return [item.id, resolveItemAppearance(expressionDoc.appearance[item.id], kind, declaredName(item.source))] as const
    }),
    [evaluatedItems, expressionDoc.appearance],
  )
  const resolvedStyles = useMemo(
    () => Object.fromEntries(resolvedAppearances.map(([id, resolved]) => [id, resolved.styleId])),
    [resolvedAppearances],
  )
  // A line with no stored orientation is saved without it, as it is drawn,
  // and so are the lines of a list (#440).
  const resolvedOrientation = useMemo(
    () => Object.fromEntries(resolvedAppearances.map(([id, resolved]) => [id,
      resolved.linesOrientationVisible === resolved.orientationVisible
        ? resolved.orientationVisible
        : { item: resolved.orientationVisible, lines: resolved.linesOrientationVisible }])),
    [resolvedAppearances],
  )
  const notifyStatus = useCallback((message: string, durationMs: number) => setCopyNotice({ message, durationMs }), [])
  const folderClipboard = useFolderClipboard({
    document: expressionDoc,
    toCanonical: (fragment) => toCanonicalDocument(fragment, resolvedStyles, resolvedOrientation),
    executeCommand,
    newItemIds: (count) => {
      const taken = new Set(expressionDoc.items.map((item) => item.id))
      return Array.from({ length: count }, () => {
        let id = `item-${nextId.current++}`
        while (taken.has(id)) id = `item-${nextId.current++}`
        taken.add(id)
        return id
      })
    },
    // A playing slider keeps a transaction open: the paste is its own step.
    beforeEdit: () => { if (playback.anyPlaying) playback.stopAll() },
    notify: notifyStatus,
    algebraLabel: (algebraId) => algebraRegistry.definitions().find((candidate) => candidate.algebraId === algebraId)?.badge ?? algebraId,
    evaluatedItems,
    rowElements: expressionRowRefs,
    folderRowElements: folders.folderRowRefs,
  })

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    const root = document.documentElement
    for (const name of ACCENT_TOKEN_NAMES) root.style.removeProperty(name)
    if (accent === DEFAULT_INTERFACE_ACCENT) {
      delete root.dataset.accent
      return
    }
    root.dataset.accent = accent
    for (const [name, value] of Object.entries(accentTokens(accent))) root.style.setProperty(name, value)
  }, [accent])

  useEffect(() => {
    const result = history.lastResult
    if (result && result.status !== 'applied') {
      setDocumentDiagnostic(`COMMAND_${result.status.toUpperCase()}: ${result.reason}`)
    }
  }, [history.lastResult])

  useAutosave({
    document: expressionDoc,
    initialDocument: initial.document,
    holdStored: 'holdStored' in initial ? initial.holdStored : null,
    ephemeral,
    resolvedStyles,
    resolvedOrientation,
    // A drag, a held key or a playing slider keeps a history transaction open (#387).
    gestureActive: history.transaction !== null,
    documentDiagnostic,
    setDocumentDiagnostic,
  })

  // The Studio-sized glyphs are the 1× baseline exposed to users. The
  // historical renderer used 1.5 as that baseline, so keep the visual size
  // while restoring a meaningful multiplicative setting.
  const objectRenderScale = expressionDoc.view.display.objectScale * 1.5
  // What a drag can move, and the edits it writes (#173).
  const manipulationContext: ManipulationContext = {
    document: expressionDoc,
    evaluatedItems,
    interpretation,
    tuple: engine.tuple ?? null,
    pixelsPerUnit: viewport.pixelsPerUnit,
  }
  const targets = dragTargets(manipulationContext)
  // NoViz builds no render primitives (#55).
  const { rendered: renderedPrimitives, connections: renderedConnections, omitted: omittedRenderElements } = noViz
    ? { rendered: [], connections: [], omitted: 0 }
    : collectRenderedPrimitives(
        evaluatedItems, drawnDocument.appearance, interpretation, declaredName, appearanceSources,
        expressionDoc.view.display.labelsVisible,
      )
  const manipulation = useManipulation({
    document: expressionDoc,
    evaluationContext,
    evaluated: evaluatedItems,
    rendered: renderedPrimitives,
    context: manipulationContext,
    targets,
    viewport,
    objectRenderScale,
    svgRef: viewportSvgRef,
    screenPoint,
    guardGestureSelection,
    beginDrag: objectSelection.beginDrag,
    endDrag: objectSelection.endDrag,
    executeCommand,
    dispatchHistory,
    announce: setViewportAnnouncement,
  })
  const { selectedLine, anchorPreview } = manipulation
  const scene = layoutScene(renderedPrimitives, renderedConnections, viewport, objectRenderScale)
  // Labels are placed together, so that an automatic label can avoid the
  // other labels and the points and handles of other objects (#226).
  const placedLabel = useLabelPlacement(
    labelPlacementInputs(scene, renderedPrimitives, viewport, objectRenderScale),
    expressionDoc.view.display.objectScale,
  )

  const {
    pendingFocus, lastEditorFocus, pendingHistoryFocus, removedEditorFallbacks,
    rememberEditorFocus, dispatchHistoryWithFocus,
  } = useHistoryFocus({
    history,
    document: expressionDoc,
    dispatchHistory,
    inputRefs,
    viewportSvgRef,
    viewportCreatedItemIds,
  })


  const insertExpression = (
    anchorId?: string,
    placement: 'before' | 'after' = 'after',
    content: Readonly<{ source: string; positionSource?: string; folder?: FolderPath; kind?: 'annotation' }> = { source: '' },
  ) => {
    if (expressionDoc.items.length >= MAX_EXPRESSION_ITEMS) return
    let id = `item-${nextId.current++}`
    while (expressionDoc.items.some((item) => item.id === id)) {
      id = `item-${nextId.current++}`
    }
    const originatingEditor = lastEditorFocus.current
    const fallbackItemId = anchorId ?? expressionDoc.items.at(-1)?.id
    if (originatingEditor) {
      removedEditorFallbacks.current.set(`expression-source-${id}`, originatingEditor)
    } else if (fallbackItemId) {
      removedEditorFallbacks.current.set(`expression-source-${id}`, {
        id: `expression-source-${fallbackItemId}`,
        start: 0,
        end: 0,
        direction: 'none',
      })
    }
    pendingFocus.current = id
    executeCommand({
      kind: 'insert-item', item: { id, ...content }, anchorId, placement,
    })
  }

  /**
   * Enter in the name field of a folder goes on to write in the folder: its
   * first row when that one is empty, as after `/`, or a new empty row at
   * the start of the folder, which opens if it is collapsed. The folder had
   * `path` before its name was validated, in the document this render shows,
   * and has `renamed` once the rename is applied, before this insertion.
   */
  const enterFolder = (path: FolderPath, renamed: FolderPath) => {
    if (isFolderCollapsed(expressionDoc, path)) dispatchHistory({ type: 'set-folder-collapsed', path: renamed, collapsed: false })
    const first = expressionDoc.items.find((item) => isWithin(itemFolder(item), path))
    if (first && first.kind !== 'annotation' && first.source === '') {
      requestAnimationFrame(() => document.getElementById(`expression-source-${first.id}`)?.focus())
      return
    }
    if (first) {
      insertExpression(first.id, 'before')
      return
    }
    // An empty folder shows before the row it names: the new row takes that place.
    const before = documentFolders(expressionDoc).find((folder) => samePath(folder.path, path))?.before
    const anchor = before !== undefined && expressionDoc.items.some((item) => item.id === before) ? before : undefined
    insertExpression(anchor, anchor === undefined ? 'after' : 'before', { source: '', folder: renamed })
  }

  /**
   * Writes the rows of a pasted block (#336): the first replaces the source of
   * the row pasted into, the others are new rows after it, in its folder. The
   * whole paste is one step, refused with a message when it would exceed the
   * item limit; the caret ends after the last line.
   */
  const pasteRows = (itemId: string, { rows, caret }: PastedRows) => {
    const added = rows.length - 1
    if (expressionDoc.items.length + added > MAX_EXPRESSION_ITEMS) {
      setCopyNotice({ message: `The paste would make more than ${MAX_EXPRESSION_ITEMS} rows; nothing was changed.`, durationMs: 6000 })
      return
    }
    // A playing slider keeps a transaction open: the paste is its own step.
    if (playback.anyPlaying) playback.stopAll()
    const taken = new Set(expressionDoc.items.map((item) => item.id))
    const ids = rows.slice(1).map(() => {
      let id = `item-${nextId.current++}`
      while (taken.has(id)) id = `item-${nextId.current++}`
      taken.add(id)
      return id
    })
    // Undoing the paste returns to the editor it was made in.
    const originatingEditor = lastEditorFocus.current ??
      { id: `expression-source-${itemId}`, start: 0, end: 0, direction: 'none' as const }
    ids.forEach((id) => removedEditorFallbacks.current.set(`expression-source-${id}`, originatingEditor))
    const [first, ...rest] = rows
    dispatchHistory({ type: 'begin-transaction' })
    executeCommand(first.kind === 'annotation'
      ? { kind: 'set-item-kind', itemId, itemKind: 'annotation', source: first.source }
      : { kind: 'update-source', itemId, source: first.source })
    rest.forEach((row, index) => executeCommand({
      kind: 'insert-item',
      item: { id: ids[index], source: row.source, ...(row.kind === 'annotation' ? { kind: 'annotation' as const } : {}) },
      anchorId: index === 0 ? itemId : ids[index - 1],
      placement: 'after',
    }))
    dispatchHistory({ type: 'commit-transaction' })
    if (added > 0) setReorderAnnouncement(`Pasted ${rows.length} rows.`)
    const lastId = ids.at(-1) ?? itemId
    requestAnimationFrame(() => {
      const editor = inputRefs.current.get(lastId)
      editor?.focus()
      editor?.setSelectionRange(caret, caret)
    })
  }

  /**
   * Turns an empty folder back into a row, where the folder shows, written
   * `source`, as Backspace turns a note back into an expression: one step.
   */
  const folderToRow = (path: FolderPath, source: string) => {
    if (expressionDoc.items.length >= MAX_EXPRESSION_ITEMS) return
    const before = documentFolders(expressionDoc).find((folder) => samePath(folder.path, path))?.before
    const anchor = before !== undefined && expressionDoc.items.some((item) => item.id === before) ? before : undefined
    let id = `item-${nextId.current++}`
    while (expressionDoc.items.some((item) => item.id === id)) id = `item-${nextId.current++}`
    // A playing slider keeps a transaction open: this change is its own step.
    if (playback.anyPlaying) playback.stopAll()
    dispatchHistory({ type: 'begin-transaction' })
    executeCommand({ kind: 'insert-item', item: { id, source }, anchorId: anchor, placement: anchor === undefined ? 'after' : 'before' })
    executeCommand({ kind: 'delete-folder', path })
    dispatchHistory({ type: 'commit-transaction' })
    // The caret goes before the text, where the slash was.
    requestAnimationFrame(() => {
      const editor = inputRefs.current.get(id)
      editor?.focus()
      editor?.setSelectionRange(0, 0)
    })
  }

  /** Adds a reference example as a new expression at the end of the list (#259). */
  const addReferenceExample = (example: ReferenceExample) => insertExpression(undefined, 'after', {
    source: example.source,
    ...(example.positionSource === undefined ? {} : { positionSource: example.positionSource }),
  })

  const closeReference = () => {
    setReferenceOpen(false)
    expressionReferenceButtonRef.current?.focus()
  }


  /**
   * Opens a chosen or dropped document file: size limit, parsing, migration,
   * validation, the replace or duplicate choice, and diagnostics. A temporary
   * scene-link session stays temporary.
   */
  const importDocumentFile = async (file: File) => {
    if (playback.anyPlaying) playback.stopAll()
    try {
      const parsed = await readDocumentFile(file)
      const collision = parsed.id === expressionDoc.id
      const choice = collision && !window.confirm(
        'A document with this identity is already open. Choose OK to replace it, or Cancel to duplicate the import with fresh identities.',
      ) ? 'duplicate' : 'replace'
      const imported = fromCanonicalDocument(
        resolveCanonicalImport(expressionDoc.id, parsed, choice),
        restoreOptions,
      )
      requireAvailableAlgebra(algebraRegistry, imported.document.algebra)
      // The import replaces the autosaved active document, which the library
      // keeps first if it still has to; a temporary session writes nothing.
      if (!ephemeral) keepFormerDocument()
      dispatchHistory({ type: 'replace', document: imported.document })
      // An imported graph is not a library graph, even with a library identity.
      librarySession.unbind()
      setAppearanceItemId(null)
      setExpandedListIds(new Set())
      viewportCreatedItemIds.current.clear()
      nextId.current = imported.document.items.length + 1
      setDocumentDiagnostic(imported.recoveryDiagnostic)
      showMigrationNotice(documentMigration(parsed))
    } catch (error) {
      setDocumentDiagnostic(
        documentFileDiagnostic(error, 'DOCUMENT_IMPORT_FAILED: The document could not be imported.'),
      )
    }
  }

  // Dropping a document file anywhere on the window opens it through the
  // import path. Only drags that carry files are handled, so text dragged
  // into an editor and the pointer-driven reordering and viewport drags are
  // unaffected.
  const importDroppedFile = useRef(importDocumentFile)
  const importDroppedArchive = useRef<(file: File) => void>(() => undefined)
  useEffect(() => { importDroppedFile.current = importDocumentFile })
  useEffect(() => {
    // An embedded scene opens no other document.
    if (embed) return
    let depth = 0
    const carriesFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files')
    const enter = (event: DragEvent) => {
      if (!carriesFiles(event)) return
      event.preventDefault()
      depth += 1
      setFileDragActive(true)
    }
    const over = (event: DragEvent) => {
      if (!carriesFiles(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    }
    const leave = (event: DragEvent) => {
      if (!carriesFiles(event)) return
      // Browsers may drop a nested dragleave, or skip it when the drag is
      // cancelled; leaving the window (no related target) always resets the
      // count so the overlay cannot stay stuck.
      depth = event.relatedTarget === null ? 0 : Math.max(0, depth - 1)
      if (depth === 0) setFileDragActive(false)
    }
    const drop = (event: DragEvent) => {
      if (!carriesFiles(event)) return
      event.preventDefault()
      depth = 0
      setFileDragActive(false)
      const dropped = selectDroppedDocument(event.dataTransfer?.files ?? [])
      if (dropped.status === 'rejected') setDocumentDiagnostic(dropped.diagnostic)
      else if (dropped.status === 'file') void importDroppedFile.current(dropped.file)
      else if (dropped.status === 'archive') importDroppedArchive.current(dropped.file)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [embed])

  const copyScene = async () => {
    setSharing(true)
    setShareResult(null)
    setCopyNotice(null)
    try {
      const url = await createSceneLink(toCanonicalDocument(expressionDoc, resolvedStyles, resolvedOrientation), new URL(import.meta.env.BASE_URL, window.location.href).href)
      let copied = false
      try { await navigator.clipboard.writeText(url); copied = true } catch { /* The selectable text remains available when clipboard access is blocked. */ }
      const warning = url.length > SHARE_URL_WARNING_LENGTH
        ? ' This link exceeds 8 KiB and some presentation tools may reject it. JSON export is also available.' : ''
      if (copied) {
        setCopyNotice({ message: 'Link copied.' + warning, durationMs: warning ? 8000 : 2500 })
      } else {
        setShareResult({ content: url, label: 'Scene link', message: 'Select and copy the text below.' + warning })
      }
    } catch (error) {
      setDocumentDiagnostic(documentFileDiagnostic(error, 'SHARE_EXPORT_FAILED: The scene link could not be created. Use JSON export instead.'))
    } finally { setSharing(false) }
  }

  /** The editor's part of opening another graph; the library session does the rest. */
  const replaceDocument = (document: ExpressionDocument, diagnostic: string | null) => {
    if (playback.anyPlaying) playback.stopAll()
    dispatchHistory({ type: 'replace', document })
    setAppearanceItemId(null)
    setExpandedListIds(new Set())
    viewportCreatedItemIds.current.clear()
    nextId.current = document.items.length + 1
    setDocumentDiagnostic(diagnostic)
  }
  // The local library of named graphs (#212).
  const librarySession = useLibrarySession({
    registry: algebraRegistry,
    restoreOptions,
    temporary,
    ephemeral,
    endTemporarySession: () => {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
      setEphemeral(false)
    },
    initialDocument: initial.document,
    restored: 'restored' in initial,
    document: expressionDoc,
    resolvedStyles,
    resolvedOrientation,
    playback,
    dispatchHistory,
    replaceDocument,
    setDocumentDiagnostic,
    setCopyNotice,
    showMigrationNotice,
    importDroppedArchive,
    sharedGist,
    applicationUrl: new URL(import.meta.env.BASE_URL, window.location.href).href,
  })
  const {
    library, boundId, libraryOpen, nameRequest, confirmNameRequest, cancelNameRequest, draftName, saveButtonRef, libraryButtonRef, libraryReturnFocusRef,
    unsavedChanges, discardableChanges, graphName, savedIn, archiveReport, libraryFolderActions,
    closeLibrary, toggleLibrary, keepFormerDocument, commitLibrarySave, saveToLibraryRequest,
    openLibraryEntry, newLibraryGraph, renameLibraryEntry, renameOpenGraph, duplicateLibraryEntry,
    deleteLibraryEntry, openExample, addExampleToLibrary, exportLibrary, importLibrary,
  } = librarySession
  // A long press on the header logo, which closes its G, opens the logo
  // graph of the theme on screen. Over a graph with changes it asks first, as
  // the library does before it opens an example (#489).
  // The action waiting under the logo for the changes of the open graph to be discarded.
  const [pendingDiscard, setPendingDiscard] = useState<Readonly<{ open(): void; cancel?(): void }> | null>(null)
  /** Runs `open` at once, or after asking when the open graph has changes. */
  const openDiscarding = (open: () => void, cancel?: () => void) => {
    if (discardableChanges) setPendingDiscard({ open, cancel })
    else open()
  }
  const openLogoGraph = () => openDiscarding(() => {
    const dark = theme === 'dark' || (theme === 'system' && matches('(prefers-color-scheme: dark)'))
    const example = logoExample(dark ? 'dark' : 'light')
    if (example) openExample(example)
  })
  // A scene or gist link pasted into the address bar of this tab (#477): the
  // page opens it as a new tab would, by reloading, after the same question.
  // Cancelling puts the former address back. GAMUT's own address rewrites use
  // replaceState, which fires no hashchange.
  const openPastedLink = useRef<(event: HashChangeEvent) => void>(() => undefined)
  openPastedLink.current = (event) => {
    if (!changesSharedLink(new URL(event.oldURL).hash, new URL(event.newURL).hash)) return
    openDiscarding(
      () => { librarySession.leaveWithoutAsking(); reloadPage() },
      () => window.history.replaceState(window.history.state, '', event.oldURL),
    )
  }
  useEffect(() => {
    if (embed) return
    const onHashChange = (event: HashChangeEvent) => openPastedLink.current(event)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [embed])
  const discardConfirm = pendingDiscard ? {
    question: savedIn === 'project'
      ? 'The open graph has changes that are not saved to the gist. Discard them?'
      : 'The open graph has changes that are not saved in the library. Discard them?',
    onConfirm: () => { setPendingDiscard(null); pendingDiscard.open() },
    onCancel: () => { setPendingDiscard(null); pendingDiscard.cancel?.() },
  } : null
  // Ctrl/Cmd+S saves the open graph as the Save button does, instead of the
  // browser's "Save page as". Embedded, there is no Save button and no shortcut.
  const saveShortcutAction = useRef(saveToLibraryRequest)
  saveShortcutAction.current = saveToLibraryRequest
  useEffect(() => {
    if (embed) return
    const handleSaveShortcut = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      if (event.key.toLowerCase() !== 's') return
      event.preventDefault()
      if (event.repeat) return
      saveShortcutAction.current()
    }
    window.addEventListener('keydown', handleSaveShortcut)
    return () => window.removeEventListener('keydown', handleSaveShortcut)
  }, [embed])
  /** The viewport the library panel is laid over on a narrow window. */
  const [viewportHost, setViewportHost] = useState<HTMLElement | null>(null)

  const exportDocument = () => {
    try {
      downloadDocumentFile(
        toCanonicalDocument(expressionDoc, resolvedStyles, resolvedOrientation),
        expressionDoc.title,
      )
      setDocumentDiagnostic(null)
    } catch (error) {
      setDocumentDiagnostic(
        documentFileDiagnostic(error, 'DOCUMENT_EXPORT_FAILED: The document could not be exported.'),
      )
    }
  }

  const removeExpression = (id: string) => {
    if (playback.isPlaying(id)) playback.stop(id)
    // Focus goes to a visible row: those of a collapsed folder cannot take it.
    const visible = expressionRows(expressionDoc).flatMap((row) => row.kind === 'entry' ? [row.entry.id] : [])
    const index = visible.indexOf(id)
    const neighbor = index < 0 ? null : visible[index - 1] ?? visible[index + 1] ?? null
    // The last expression gives way to an empty one, which takes the focus (#475).
    const kept = keptExpressionRowId(expressionDoc, { kind: 'delete-item', itemId: id, keepExpressionRow: true })
    pendingFocus.current = kept ?? neighbor
    setExpandedListIds((current) => {
      if (!current.has(id)) return current
      const next = new Set(current)
      next.delete(id)
      return next
    })
    executeCommand({ kind: 'delete-item', itemId: id, keepExpressionRow: true })
    if (!kept && !neighbor) {
      requestAnimationFrame(() => addButtonRef.current?.focus())
    }
  }

  /**
   * Applies a registered definition with its standard interpretation and
   * visualizer (ALG-004). The expressions stay as they are and are read again
   * in the new algebra: `A = (1, 1)` is a point of either. A graph saved in
   * My graphs or in a project asks first, since its next save stores it in
   * the new algebra; one undo restores the former algebra.
   */
  const selectAlgebra = (algebraId: string) => {
    const definition = algebraRegistry.definitions().find((candidate) => candidate.algebraId === algebraId)
    if (!definition || definition.algebraId === expressionDoc.algebra.algebraId) return
    const conventionVersion = definition.conventionVersions[definition.conventionVersions.length - 1]
    const validation = definition.validateParameters({})
    if (validation.status !== 'valid') return
    const from = algebraShortName(algebraDefinition.badge)
    const to = algebraShortName(definition.badge)
    const algebra = {
      algebraId: definition.algebraId,
      definitionVersion: definition.definitionVersion,
      conventionVersion,
      parameters: validation.parameters,
    }
    const targetInterpretation = { interpretationId: definition.standardInterpretationId, interpretationVersion: 1 }
    // The expressions read in the new algebra: those it would put in error are named first (#509).
    const targetEngine = algebraRegistry.resolve(algebra)
    const targetReading = algebraRegistry.resolveInterpretation(targetInterpretation)
    const broken = targetEngine.status === 'resolved'
      ? expressionsBrokenBySwitch(expressionDoc.items, evaluatedItems, expressionDoc.view.positionEnabled, {
          engine: targetEngine.engine,
          interpretation: targetReading.status === 'resolved' ? targetReading.interpretation : OPAQUE_INTERPRETATION,
        })
      : []
    const question = algebraSwitchQuestion({
      broken, from, to,
      outerProducts: algebraDefinition.outerProduct && definition.outerProduct && usesOuterOrRegressive(expressionDoc.items)
        ? { from: algebraDefinition.outerProduct, to: definition.outerProduct }
        : null,
      savedAs: savedIn === null ? null : { name: graphName, place: savedIn === 'project' ? 'in the project' : 'in My graphs' },
    })
    const apply = () => {
      if (playback.anyPlaying) playback.stopAll()
      setAppearanceItemId(null)
      executeCommand({
        kind: 'select-algebra',
        algebra,
        interpretation: targetInterpretation,
        // A NoViz document stays a calculator in the new algebra.
        visualizerId: noViz ? null : definition.standardVisualizerId,
      })
      setViewportAnnouncement(`${to} selected; the expressions were kept${broken.length === 0 ? '' : `, ${broken.length === 1 ? '1 of them' : `${broken.length} of them`} in error`}.`)
    }
    // The question is a dialog of the application, not the browser's (#582).
    if (question === null) apply()
    else setPendingAlgebraSwitch({ to, question, apply })
  }
  const [pendingAlgebraSwitch, setPendingAlgebraSwitch] = useState<Readonly<{ to: string; question: string; apply(): void }> | null>(null)
  /** Back to the algebra menu, which the switch was chosen from. */
  const focusAlgebraMenu = () => requestAnimationFrame(() =>
    document.querySelector<HTMLButtonElement>('.algebra-badge-select')?.focus())

  const clearAllExpressions = () => {
    if (playback.anyPlaying) playback.stopAll()
    setAppearanceItemId(null)
    setExpandedListIds(new Set())
    // The empty row left in the panel takes the focus (#475).
    const kept = keptExpressionRowId(expressionDoc, { kind: 'clear-items' })
    pendingFocus.current = kept
    executeCommand({ kind: 'clear-items' })
    if (!kept) requestAnimationFrame(() => addButtonRef.current?.focus())
  }

  /** Moves the row of a focused editor and restores its caret afterwards. */
  const moveItemFromEditor = (
    editor: SourceEditor,
    itemId: string,
    step: 'up' | 'down',
  ) => {
    rememberEditorFocus(editor)
    pendingHistoryFocus.current = lastEditorFocus.current
    // A refused move changes no document, so nothing would consume the focus.
    if (!folders.moveStep(itemId, step)) pendingHistoryFocus.current = null
  }

  const handleItemKeyDown = (
    event: KeyboardEvent<SourceEditor>,
    item: ExpressionItem,
    _index: number,
  ) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      insertExpression(item.id, event.shiftKey ? 'before' : 'after')
    } else if (event.key === 'Backspace' && item.source === '') {
      event.preventDefault()
      removeExpression(item.id)
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const up = event.key === 'ArrowUp'
      if (event.altKey) {
        event.preventDefault()
        moveItemFromEditor(event.currentTarget, item.id, up ? 'up' : 'down')
        return
      }
      // Focus moves through the visible rows: those of a collapsed folder are skipped.
      const visible = expressionRows(expressionDoc).flatMap((row) => row.kind === 'entry' ? [row.entry.id] : [])
      const neighbor = visible[visible.indexOf(item.id) + (up ? -1 : 1)]
      if (neighbor === undefined) return
      event.preventDefault()
      inputRefs.current.get(neighbor)?.focus()
    }
  }

  const displayedNumber = (value: number) => formatDisplayNumber(
    value,
    expressionDoc.view.display.decimalPlaces,
  )
  const canvasDescription = describeViewport({
    primitives: renderedPrimitives.map(({ primitive }) => primitive),
    describedKinds: visualizer?.describedKinds ?? [],
    expressionCount: expressionDoc.items.length,
    omittedElements: omittedRenderElements,
    creationObject: embed ? null : interpretation.creation.objectName.toLowerCase(),
    formatNumber: displayedNumber,
  })

  const expressionRowElementRefs: ExpressionRowRefs = {
    expressionRowRefs,
    inputRefs,
    normalizationToggleRefs,
    appearanceAnchorRef,
    normalizationAnchorRef,
  }
  /** The kinds of objects a folder holds, which its appearance menu shows a section for. */
  const folderKinds = (path: FolderPath): string[] => {
    const kinds = new Set<string>()
    for (const { item, evaluation } of evaluatedItems) {
      if (!isWithin(itemFolder(item), path) || evaluation?.status !== 'valid' || evaluation.valueType !== 'single') continue
      kinds.add(appearanceKind(interpretation, evaluation.entity))
    }
    return FOLDER_STYLE_KINDS.filter((kind) => kinds.has(kind))
  }
  /** The eye and the appearance swatch of a folder, before its remove button; Copy folder when it has no appearance menu. */
  const renderFolderActions = (path: FolderPath, name: string) => {
    const folder = documentFolders(expressionDoc).find((candidate) => samePath(candidate.path, path))
    const visible = folder?.appearance?.visible ?? true
    const menuOpen = folderMenuPath !== null && samePath(folderMenuPath, path)
    return <>
      <button
        type="button"
        className="folder-action folder-visibility"
        aria-label={`${visible ? 'Hide' : 'Show'} folder ${name}`}
        aria-pressed={visible}
        title={visible ? 'Hide the rows of the folder' : 'Show the rows of the folder'}
        onClick={() => executeCommand({ kind: 'update-folder-appearance', path, appearance: { visible: !visible } })}
      >
        <GamutIcon name={visible ? 'visible' : 'hidden'} className="visibility-icon" />
      </button>
      {!noViz && (
        <button
          type="button"
          className={`appearance-swatch folder-swatch${folder?.overwrite?.length ? '' : ' is-inactive'}`}
          aria-label={`Open appearance menu for folder ${name}`}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          title={folder?.overwrite?.length ? 'Appearance of the folder, overwriting its rows' : 'Appearance of the folder'}
          onClick={(event) => {
            folderMenuAnchorRef.current = event.currentTarget
            setFolderMenuPath(menuOpen ? null : path)
          }}
        >
          <span className="appearance-swatch-fill" style={{
            backgroundColor: resolveItemAppearance(folder?.appearance, 'Object', null, colorRowLookup(evaluatedItems)).color,
          }} aria-hidden="true" />
        </button>
      )}
      {/* Without a visualizer there is no appearance menu, which holds Copy folder. */}
      {noViz && <button
        type="button"
        className="folder-action folder-copy"
        aria-label={`Copy folder ${name}`}
        title="Copy the folder and its rows, to paste into any graph"
        onClick={() => folderClipboard.copyFolder(path)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
          <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
          <path d="M10.5 3.5v-.5a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5" />
        </svg>
      </button>}
    </>
  }
  /** The name of the hold that deletes folder `path` with what it holds, as on its row; null for an empty folder. */
  const deleteFolderLabel = (path: FolderPath): string | null => {
    const rows = expressionDoc.items.filter((item) => isWithin(itemFolder(item), path)).length
    const subfolders = documentFolders(expressionDoc).some((candidate) => candidate.path.length > path.length && isWithin(candidate.path, path))
    if (rows === 0 && !subfolders) return null
    const name = folderPlainName(folderName(path))
    return `Hold to delete folder ${name} and its ${rows > 0 ? `${rows} ${rows === 1 ? 'row' : 'rows'}` : 'subfolders'}`
  }
  const folderMenu = (() => {
    if (folderMenuPath === null || noViz) return null
    const folder = documentFolders(expressionDoc).find((candidate) => samePath(candidate.path, folderMenuPath))
    if (!folder) return null
    const path = folder.path
    const appearance = folder.appearance ?? {}
    const style = appearance.style ?? defaultStyleForKind('Object')
    const folderColor = resolveItemAppearance(appearance, 'Object', null, colorRowLookup(evaluatedItems))
    const update = (change: ExpressionAppearance, coalesceKey?: string) =>
      executeCommand({ kind: 'update-folder-appearance', path, appearance: change }, coalesceKey ? `folder-appearance:${folderKey(path)}:${coalesceKey}` : undefined)
    return (
      <AppearancePopover
        kind={`Folder ${folderName(path)}`}
        styleId={style}
        visible={appearance.visible ?? true}
        labelVisible={false}
        borderVisible={appearance.borderVisible ?? false}
        orientationVisible={appearance.orientationVisible ?? true}
        bivectorShape={appearance.bivectorShape ?? 'from-vectors'}
        parallelogramAvailable
        idealPointDisplay={appearance.idealPointDisplay ?? 'vector'}
        appearance={appearance}
        reducedMotion={reducedMotion}
        anchorRef={folderMenuAnchorRef}
        folder={{
          kinds: folderKinds(path),
          contents: {
            rows: folderItemIds(expressionDoc, path).length,
            folders: documentFolders(expressionDoc).filter((other) => other.path.length === path.length + 1 && isWithin(other.path, path)).length,
          },
          overwrite: new Set(folder.overwrite ?? []),
          // Turning it on fixes the color shown, so that every row takes it.
          onOverwriteChange: (overwrite) => executeCommand({
            kind: 'update-folder-appearance', path, overwrite,
            ...(overwrite.includes('color') && appearance.style === undefined ? { appearance: { style } } : {}),
          }),
          onCopy: () => folderClipboard.copyFolder(path),
          deleteWithContents: deleteFolderLabel(path) === null ? undefined : {
            label: deleteFolderLabel(path)!,
            onConfirm: () => folders.deleteFolderWithContents(path),
          },
        }}
        color={folderColor.color}
        colorRows={colorRowChoices(evaluatedItems)}
        colorItemId={folderColor.colorItemId}
        colorError={folderColor.colorError}
        onColorRowChange={(colorItemId) => update({ colorItemId })}
        // Choosing a shade takes the folder back from its color row (#416).
        onStyleChange={(style) => update({ style, colorItemId: null })}
        onVisibleChange={(visible) => update({ visible })}
        onLabelVisibleChange={() => undefined}
        onBorderVisibleChange={(borderVisible) => update({ borderVisible })}
        onOrientationVisibleChange={(orientationVisible) => update({ orientationVisible })}
        onBivectorShapeChange={(bivectorShape) => update({ bivectorShape })}
        onIdealPointDisplayChange={(idealPointDisplay) => update({ idealPointDisplay })}
        onAppearanceChange={(change, coalesceKey) => update(change, coalesceKey)}
        onClose={() => setFolderMenuPath(null)}
      />
    )
  })()

  const expressionRowActions: ExpressionRowActions = {
    executeCommand,
    dispatchHistory,
    rememberEditorFocus,
    handleItemKeyDown,
    insertExpression,
    removeExpression,
    beginRowReorder: folders.beginRowReorder,
    reorderRowWithKeyboard: folders.reorderRowWithKeyboard,
    convertRowToFolder: folders.convertRowToFolder,
    pasteRows,
    focusRow: objectSelection.row.focus,
    blurRow: objectSelection.row.blur,
    hoverRow: objectSelection.row.hover,
    leaveRow: objectSelection.row.leave,
    toggleAppearance: (itemId) => setAppearanceItemId((current) => current === itemId ? null : itemId),
    closeAppearance,
    toggleNormalizationChoice: (itemId) => setNormalizationChoiceId((current) => current === itemId ? null : itemId),
    closeNormalizationChoice,
    toggleListExpanded: (itemId) => setExpandedListIds((current) => {
      const next = new Set(current)
      if (next.has(itemId)) next.delete(itemId)
      else next.add(itemId)
      return next
    }),
    copyRow: folderClipboard.copyRow,
  }
  const algebraChoices = algebraRegistry.definitions().map((definition) => ({
    algebraId: definition.algebraId,
    badge: definition.badge,
    name: definition.info({}).name,
  }))
  // The Text style of the panel (#491): the algebras it may name, and the defaults of each row's kind.
  const graphTextContext: GraphTextContext = {
    algebras: algebraRegistry.definitions().flatMap((definition) => {
      const validation = definition.validateParameters({})
      if (validation.status !== 'valid') return []
      return [{
        name: algebraShortName(definition.badge),
        algebra: {
          algebraId: definition.algebraId,
          definitionVersion: definition.definitionVersion,
          conventionVersion: definition.conventionVersions[definition.conventionVersions.length - 1],
          parameters: validation.parameters,
        },
        interpretation: { interpretationId: definition.standardInterpretationId, interpretationVersion: 1 },
        // A NoViz document stays a calculator in the new algebra.
        visualizerId: noViz ? null : definition.standardVisualizerId,
      }]
    }),
    styles: GRAPH_TEXT_STYLES,
    defaultsOf: (item) => {
      const kind = rowKinds.get(item.id) ?? 'Object'
      const resolved = resolveItemAppearance(undefined, kind, null)
      return { style: defaultStyleForKind(kind), orientationVisible: resolved.orientationVisible, linesOrientationVisible: resolved.linesOrientationVisible }
    },
  }
  const rowErrors = new Map(evaluatedItems.flatMap(({ item, evaluation }) =>
    evaluation?.status === 'invalid' ? [[item.id, evaluation.diagnostic.message] as const] : []))
  const applyGraphText = (next: ExpressionDocument) => {
    if (playback.anyPlaying) playback.stopAll()
    setAppearanceItemId(null)
    // One history step for each applied text.
    dispatchHistory({ type: 'boundary' })
    executeCommand({ kind: 'replace-contents', document: next })
    dispatchHistory({ type: 'boundary' })
  }
  const newRowId = (taken: ReadonlySet<string>) => {
    let id = `item-${nextId.current++}`
    while (taken.has(id)) id = `item-${nextId.current++}`
    return id
  }
  const importInputRef = useRef<HTMLInputElement>(null)
  const documentHeaderRefs: DocumentHeaderRefs = {
    saveButtonRef,
    libraryButtonRef,
    importInputRef,
  }
  const documentHeaderActions: DocumentHeaderActions = {
    renameGraph: renameOpenGraph,
    saveToLibrary: saveToLibraryRequest,
    confirmName: confirmNameRequest,
    cancelName: cancelNameRequest,
    draftName,
    toggleLibrary,
    importFile: importDocumentFile,
    copyLink: () => void copyScene(),
    changeTheme,
    changeAccent,
    changeDisplayFrame,
    changePerformanceMonitor,
    showProject: () => {
      if (!libraryOpen) toggleLibrary()
      else document.getElementById('library-tab-project')?.click()
    },
    openLogoGraph,
  }
  // Project mode (#428): the open graph is a graph of a gist project.
  const sharedProject = librarySession.sharedProject
  const headerProject = sharedProject && sharedProject.openId !== null ? { title: sharedProject.title } : null
  // Read-only, in the corner of the canvas, unless the owner is editing the project.
  const projectReadOnly = headerProject !== null && sharedProject?.editing?.access !== 'editable'
  return (
    <div className={`app-shell${embed ? ' is-embedded' : ''}`}>
      {/* Embed mode (#215) keeps the canvas alone: no header, notices, or panels. */}
      {!embed && <>
      <DocumentHeader
        history={{
          canUndo: history.past.length > 0,
          canRedo: history.future.length > 0,
          onUndo: () => dispatchHistoryWithFocus('undo'),
          onRedo: () => dispatchHistoryWithFocus('redo'),
        }}
        graphName={graphName}
        temporarySession={librarySession.temporaryName}
        nameRequest={nameRequest}
        unsavedChanges={unsavedChanges}
        libraryOpen={libraryOpen}
        sharing={sharing}
        theme={theme}
        accent={accent}
        displayFrames={(algebraDefinition.displayFrames?.frames.length ?? 0) > 1 ? {
          choices: algebraDefinition.displayFrames!.frames.map(({ id, label }) => ({ id, label })),
          value: displayFrames[algebraDefinition.algebraId] ?? algebraDefinition.displayFrames!.defaultId,
        } : null}
        performanceMonitor={performanceMonitor}
        renderingSettings={!noViz}
        project={headerProject}
        discardConfirm={discardConfirm}
        refs={documentHeaderRefs}
        actions={documentHeaderActions}
      />

      <DocumentNotices
        copyNotice={copyNotice?.message ?? null}
        shareResult={shareResult}
        onCloseShare={() => setShareResult(null)}
        documentDiagnostic={documentDiagnostic}
      />
      {interpretationResolution.status === 'unavailable' && (
        <div className="document-diagnostic" role="alert">
          {interpretationResolution.code}: {interpretationResolution.message}
        </div>
      )}
      </>}

      <div className="workspace-frame">
      <main className="workspace" ref={workspaceRef}>
        {embed && noViz && <p className="embed-unavailable" role="status">
          This scene has no canvas to show. Open it in GAMUT to see its expressions.
        </p>}
        {!embed && <aside
          ref={expressionPanelRef}
          id="expression-panel"
          tabIndex={-1}
          className={`expression-panel${panelStyle === 'cards' ? ' is-cards' : ''}${panelHidden ? ' is-collapsed' : ''}${noViz ? ' is-full-width' : ''}${referenceOpen ? ' has-reference' : ''}`}
          aria-label="Expressions"
          style={noViz ? undefined : { width: panelWidth, '--panel-width': `${panelWidth}px` } as CSSProperties}
          inert={panelHidden}
          onPaste={folderClipboard.onPanelPaste}
        >
          <div className="expression-toolbar">
            <AddMenu
              addButtonRef={addButtonRef}
              full={expressionDoc.items.length >= MAX_EXPRESSION_ITEMS}
              onAddExpression={() => insertExpression()}
              onAddComment={() => insertExpression(undefined, 'after', { source: '', kind: 'annotation' })}
              onAddFolder={folders.createFolder}
            />
            {/* The panel's own options, beside the add button (#542). */}
            <PanelOptionsMenu
              display={expressionDoc.view.display}
              onDisplayChange={updateDisplay}
              panelStyle={panelStyle}
              onPanelStyleChange={changePanelStyle}
            />
            {/* The algebra the rows are read in, centred; undo and redo, in the header, can change it too. */}
            <div className="expression-toolbar-algebra">
              <AlgebraMenu
                badge={algebraDefinition.badge}
                choices={algebraChoices}
                selectedAlgebraId={algebraDefinition.algebraId}
                onSelect={selectAlgebra}
              />
              {pendingAlgebraSwitch && <DiscardConfirm
                title={`Switch to ${pendingAlgebraSwitch.to}?`}
                question={pendingAlgebraSwitch.question}
                confirmLabel="Switch"
                onConfirm={() => { setPendingAlgebraSwitch(null); pendingAlgebraSwitch.apply(); focusAlgebraMenu() }}
                onCancel={() => { setPendingAlgebraSwitch(null); focusAlgebraMenu() }}
              />}
            </div>
            {noViz && <>
              <span className="workspace-mode" role="status">NoViz calculator</span>
              <button
                ref={showCanvasButtonRef}
                type="button"
                className="panel-toggle show-canvas"
                aria-label="Show canvas"
                title="Show canvas"
                onClick={leaveNoViz}
              >
                {/* « : the divider moves left (#538). */}
                <GamutIcon name="collapse-panel" size={20} />
              </button>
            </>}
            {visualizerActive && <button
              ref={collapsePanelButtonRef}
              type="button"
              className="panel-toggle panel-collapse"
              aria-label="Collapse expression panel"
              title="Collapse expression panel"
              aria-expanded={!panelHidden}
              aria-controls="expression-panel"
              onClick={togglePanelCollapsed}
            >
              {/* « : the divider moves left (#538). */}
              <GamutIcon name="collapse-panel" size={20} />
            </button>}
          </div>

          {panelStyle === 'text' ? <div className="expression-list is-text">
            <GraphTextPanel
              document={expressionDoc}
              context={graphTextContext}
              newId={newRowId}
              rowErrors={rowErrors}
              onApply={applyGraphText}
            />
          </div> : <div className="expression-list">
            <ExpressionTree document={expressionDoc} folders={folders} folderActions={renderFolderActions}
              // Without a visualizer there is no appearance menu, which holds the deletion.
              deleteContentsOnRow={noViz} onEnterFolder={enterFolder} onFolderToRow={folderToRow} renderItem={(itemId) => {
              const index = evaluatedItems.findIndex((candidate) => candidate.item.id === itemId)
              const entry = evaluatedItems[index]
              if (!entry) return null
              const target = folders.dropTarget
              // Which folders overwrite the row's appearance, worked out once (#376).
              const overwrite = rowOverwrite(expressionDoc, entry.item, rowKinds.get(entry.item.id))
              const setBy = wholeAppearanceSetter(overwrite)
              return <ExpressionRow
                key={entry.item.id}
                entry={entry}
                index={index}
                evaluatedItems={evaluatedItems}
                scalarControlEvaluation={scalarControlEvaluations.get(entry.item.id)}
                appearance={rowAppearance(expressionDoc, entry.item, rowKinds.get(entry.item.id))}
                appearanceSetBy={setBy ? folderName(setBy.path) : undefined}
                appearanceLocks={{
                  color: overwrite.color ? folderName(overwrite.color.path) : undefined,
                  style: overwrite.style ? folderName(overwrite.style.path) : undefined,
                }}
                appearanceSources={appearanceSources.get(entry.item.id) ?? DEFAULT_APPEARANCE_SOURCES}
                displayFrame={displayFrame}
                engine={engine}
                interpretation={interpretation}
                display={rowDisplay}
                noViz={noViz}
                draggableAvailable={!noViz && entry.evaluation?.status === 'valid' &&
                  entry.evaluation.valueType === 'single' && entry.evaluation.primitive !== null &&
                  targets.draggableByConstruction(entry.item, entry.evaluation.entity)}
                reducedMotion={reducedMotion}
                dropBefore={target?.kind === 'before' && target.itemId === itemId}
                dropAfter={target?.kind === 'after' && target.itemId === itemId}
                listExpanded={expandedListIds.has(entry.item.id)}
                appearanceOpen={appearanceItemId === entry.item.id}
                normalizationChoiceActive={normalizationChoiceId === entry.item.id}
                isPlaying={playback.isPlaying(entry.item.id)}
                playback={playback}
                refs={expressionRowElementRefs}
                actions={expressionRowActions}
              />
            }} />
          </div>}
          <div className="expression-list-footer">
            <ClearExpressionsButton
              // A lone empty row is nothing to clear (#475).
              count={hasContent(expressionDoc) || expressionDoc.items.length > 1
                ? expressionDoc.items.length + documentFolders(expressionDoc).length : 0}
              onClear={clearAllExpressions}
            />
          </div>
          {referenceOpen && <div
            className="reference-resize"
            role="separator"
            aria-label="Resize the expression reference"
            aria-orientation="horizontal"
            aria-controls="expression-reference"
            aria-valuemin={Math.round(MIN_REFERENCE_HEIGHT * 100)}
            aria-valuemax={Math.round(MAX_REFERENCE_HEIGHT * 100)}
            aria-valuenow={Math.round(referenceHeight * 100)}
            aria-valuetext={`Reference ${Math.round(referenceHeight * 100)} % of the panel`}
            tabIndex={0}
            onPointerDown={beginReferenceResize}
            onKeyDown={resizeReferenceWithKeyboard}
          />}
          <div className="expression-panel-footer">
            <button
              ref={expressionReferenceButtonRef}
              type="button"
              className="expression-reference-button"
              aria-expanded={referenceOpen}
              aria-controls="expression-reference"
              onClick={() => setReferenceOpen((open) => !open)}
            >
              <span className="expression-reference-chevron" aria-hidden="true">▾</span>
              <span aria-hidden="true">?</span>
              <span>Expression reference</span>
            </button>
          </div>
          <section
            id="expression-reference"
            className="expression-reference"
            aria-label="Expression reference"
            hidden={!referenceOpen}
            style={{ flexBasis: `${Math.round(referenceHeight * 100)}%` }}
          >
            {referenceOpen && <ExpressionReference
              algebraBadge={algebraDefinition.badge}
              generalSections={algebraDefinition.generalReference}
              algebraSections={algebraDefinition.expressionReference}
              algebraTopics={algebraDefinition.algebraReference}
              canAdd={expressionDoc.items.length < MAX_EXPRESSION_ITEMS}
              onAdd={addReferenceExample}
              formatResult={referenceResult}
              onClose={closeReference}
            />}
          </section>
        </aside>}

        {!embed && !panelHidden && !noViz && <div
          className="panel-resize"
          role="separator"
          aria-label="Resize expression panel"
          aria-orientation="vertical"
          aria-valuemin={MIN_PANEL_WIDTH}
          aria-valuemax={maximumPanelWidth}
          aria-valuenow={panelWidth}
          tabIndex={0}
          onPointerDown={beginPanelResize}
          onKeyDown={resizePanelWithKeyboard}
        />}

        {visualizerActive && <section ref={setViewportHost} className="visualizer" aria-label={visualizer?.regionName}>
          <div ref={canvasFrameRef} className="canvas-frame">
            <CanvasSliders
              evaluatedItems={evaluatedItems}
              appearanceOf={(itemId) => expressionDoc.appearance[itemId]}
              scalarControlEvaluations={scalarControlEvaluations}
              engine={engine}
              decimalPlaces={expressionDoc.view.display.decimalPlaces}
              playback={playback}
              executeCommand={executeCommand}
              dispatchHistory={dispatchHistory}
              // An embedded scene shows no panel to put a slider back: it keeps them (#479).
              onRemove={embed ? undefined : (itemId) => executeCommand({ kind: 'update-appearance', itemId, appearance: { sliderInCanvas: false } })}
              canvasRef={viewportSvgRef}
            />
            {performanceMonitor && !embed && <PerformanceMonitor
              probe={performanceProbe}
              canvasRef={viewportSvgRef}
              expressionCount={expressionDoc.items.length}
            />}
            {!embed && <>
            {panelHidden && <button
              ref={expandPanelButtonRef}
              type="button"
              className="panel-toggle panel-expand"
              aria-label="Expand expression panel"
              title="Expand expression panel"
              aria-expanded={false}
              aria-controls="expression-panel"
              onClick={togglePanelCollapsed}
            >
              {/* » : the divider moves right (#538). */}
              <GamutIcon name="hide-canvas" size={20} />
            </button>}
            {/* One chevron on each side: with the panel collapsed, » expands it first (#538). */}
            {!panelHidden && <button
              ref={hideCanvasButtonRef}
              type="button"
              className="panel-toggle hide-canvas"
              aria-label="Hide canvas (NoViz calculator)"
              title="Hide canvas (NoViz calculator)"
              onClick={enterNoViz}
            >
              {/* » : the divider moves right (#538). */}
              <GamutIcon name="hide-canvas" size={20} />
            </button>}
            {projectReadOnly && <span
              className="canvas-read-only"
              title="You are in read-only mode for this project. Save the project to your library to keep your changes locally."
            >
              <GamutIcon name="view-locked" size={20} />
              Read-only
            </span>}
            </>}
            {/* Embed mode keeps zoom and the home view, for touch screens without pinch zoom, unless locked. */}
            {!embed?.viewportLocked && <div
              className="viewport-toolbar"
              role="toolbar"
              aria-label="Viewport controls"
            >
              {/* What the canvas draws and the lock of its view (#540). */}
              {!embed && <div className="viewport-options">
                <CanvasMenu
                  display={expressionDoc.view.display}
                  onDisplayChange={updateDisplay}
                  viewportLocked={viewportLocked}
                  onViewportLockChange={toggleViewportLock}
                />
                {/* While locked, a small padlock says so; the lock is set from the menu only (#553). */}
                {viewportLocked && <span
                  className="viewport-lock-mark"
                  role="img"
                  aria-label="Viewport locked"
                  title="The view is locked: unlock it in the canvas options"
                >
                  <GamutIcon name="view-locked" size={18} />
                </span>}
              </div>}
              <div className="viewport-navigation">
              {/* Locked, the view cannot move: its zoom buttons are not shown (#553). */}
              {!viewportLocked && <>
              <button
                type="button"
                className="viewport-command"
                onClick={() => navigation.zoom(1.25)}
                aria-label="Zoom in"
              >
                <GamutIcon name="zoom-in" />
              </button>
              <button
                type="button"
                className="viewport-command"
                onClick={() => navigation.zoom(0.8)}
                aria-label="Zoom out"
              >
                <GamutIcon name="zoom-out" />
              </button>
              </>}
              {/* Locked, the view keeps its zoom: no percentage is shown (#542). */}
              {!embed && !viewportLocked && <>
              <ZoomLevelField
                pixelsPerUnit={viewport.pixelsPerUnit}
                onZoom={(pixelsPerUnit) => updateViewport(zoomAt(
                  viewport, { x: viewport.width / 2, y: viewport.height / 2 }, pixelsPerUnit,
                ))}
              />
              </>}
              {/* Last, so that nothing moves when it hides at the home view (#539). */}
              {!viewportLocked && !navigation.atHome && <button
                type="button"
                className="viewport-command"
                onClick={() => {
                  navigation.reset()
                  // The button hides: the canvas keeps the focus.
                  viewportSvgRef.current?.focus()
                }}
                aria-label="Home view"
                title="Home view: the origin at 100 % (Home)"
              >
                <GamutIcon name="home-view" />
              </button>}
              </div>
            </div>}
            <svg
              ref={navigation.attachSvg}
              className={`canvas${viewportLocked ? ' is-viewport-locked' : ''}`}
              viewBox={`0 0 ${viewport.width} ${viewport.height}`}
              role="img"
              aria-label={visualizer?.canvasName}
              aria-describedby="canvas-description"
              tabIndex={0}
              onPointerDown={beginViewportPan}
              onPointerMove={moveViewportPan}
              onPointerUp={endViewportPan}
              onPointerCancel={cancelViewportPan}
              onLostPointerCapture={loseViewportCapture}
              onKeyDown={navigation.navigateWithKeyboard}
              onDoubleClick={embed ? undefined : createVectorFromViewport}
              onFocus={objectSelection.canvasFocus}
              onBlur={objectSelection.canvasBlur}
            >
              <desc id="canvas-description">{canvasDescription}</desc>
              <CanvasBackground
                viewport={viewport}
                grid={grid}
                display={expressionDoc.view.display}
                formatNumber={displayedNumber}
              />
              <SceneGlyphs
                scene={scene}
                viewport={viewport}
                scale={objectRenderScale}
                placedLabel={placedLabel}
                movability={glyphMovability}
                controller={handleController}
                selectedObjectId={selectedObjectId}
                selectedLine={selectedLine}
              />
              {anchorPreview && <g className="anchor-preview" aria-hidden="true">
                <circle cx={anchorPreview.point.x} cy={anchorPreview.point.y} r="12" />
                <circle cx={anchorPreview.point.x} cy={anchorPreview.point.y} r="3" />
              </g>}
            </svg>
            <output className="visually-hidden" aria-live="polite">
              {viewportAnnouncement}
            </output>
          </div>
        </section>}
      </main>
      {embed && <EmbedControls sceneLinked={!!sharedDocument} />}
      {libraryOpen && !embed && (
        <LibraryPanel
          returnFocusRef={libraryReturnFocusRef}
          overlayHost={viewportHost}
          entries={library?.entries ?? []}
          folders={library?.folders ?? []}
          folderActions={libraryFolderActions}
          algebras={algebraRegistry.definitions()}
          openId={ephemeral ? '' : boundId ?? ''}
          diagnostic={library?.diagnostic ?? null}
          unsavedChanges={discardableChanges}
          temporarySession={ephemeral}
          onSaveAsNew={(name) => { commitLibrarySave(name, true) }}
          currentName={expressionDoc.title.trim() || 'Untitled graph'}
          onNew={newLibraryGraph}
          onOpen={openLibraryEntry}
          onRename={(entry, name) => { renameLibraryEntry(entry.id, name) }}
          onDuplicate={duplicateLibraryEntry}
          onDelete={deleteLibraryEntry}
          onOpenExample={openExample}
          onAddExample={addExampleToLibrary}
          onAddScene={() => { commitLibrarySave(expressionDoc.title.trim() || 'Untitled graph') }}
          graphThumbnail={(entry) => {
            const document = librarySession.libraryThumbnailDocument(entry)
            return document && <SceneThumbnail document={document} registry={algebraRegistry} />
          }}
          exampleThumbnail={(example) => <SceneThumbnail document={example.document} registry={algebraRegistry} />}
          archiveReport={archiveReport}
          onDismissArchiveReport={librarySession.dismissArchiveReport}
          onImportGraph={() => importInputRef.current?.click()}
          onExportGraph={exportDocument}
          onExportLibrary={() => { void exportLibrary() }}
          onImportLibrary={(file) => { void importLibrary(file) }}
          project={librarySession.sharedProject}
          onClose={closeLibrary}
        />
      )}
      </div>
      {folderMenu}
      <output className="visually-hidden" aria-live="polite">
        {playback.announcement}
      </output>
      <output className="visually-hidden" aria-live="polite">
        {reorderAnnouncement}
      </output>
      <div className="file-drop-status" role="status">
        {fileDragActive && (
          <div className="file-drop-overlay">
            <p>Drop a JSON document to open it, or a library .zip to import it</p>
          </div>
        )}
      </div>
    </div>
  )
}

export default App
