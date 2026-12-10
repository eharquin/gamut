import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import type { AlgebraRegistry } from '../algebra/registry'
import { requireAvailableAlgebra } from '../application/algebraAvailability'
import { LIBRARY_OVERLAY_QUERY, type LibraryArchiveReport, type SharedProject } from '../components/LibraryPanel'
import {
  addProjectGraph,
  createProjectFolder,
  deleteProjectFolder,
  moveProjectGraph,
  removeProjectGraph,
  renameProject,
  renameProjectFolder,
  renameProjectGraph,
  reorderProjectGraph,
  saveProjectGraph,
} from '../document/gistProjectEdits'
import { useGistProject } from './useGistProject'
import {
  documentMigration,
  DocumentFormatError,
  fromCanonicalDocument,
  parseCanonicalDocument,
  toCanonicalDocument,
  type CanonicalDocument,
  type DocumentMigration,
  type RestoreOptions,
  type ThemeMode,
} from '../document/canonicalDocument'
import { hasContent } from '../document/documentCommands'
import { downloadBytes } from '../document/documentFile'
import type { HistoryAction } from '../document/documentHistory'
import {
  addCopyToLibrary,
  browserLibraryStorage,
  comparableSource,
  duplicateInLibrary,
  importGraphsToLibrary,
  LIBRARY_DOCUMENT_PREFIX,
  LIBRARY_FOLDERS_KEY,
  LIBRARY_INDEX_KEY,
  LIBRARY_OPEN_KEY,
  libraryDocumentKey,
  LibraryError,
  loadFromLibrary,
  prepareLibrary,
  readLibrary,
  removeFromLibrary,
  renameInLibrary,
  saveToLibrary,
  type LibraryEntry,
  type LibraryRead,
} from '../document/documentLibrary'
import { ACTIVE_DOCUMENT_KEY, discardKeptDocument, readKeptDocument } from '../document/documentStorage'
import { createGistLink, gistFragment, type GistContent, type GistGraph } from '../document/gistLink'
import { sameContentButViewport, type ExpressionDocument } from '../document/expressionDocument'
import { describeArchiveImport, exportLibraryArchive, importLibraryArchive } from '../document/libraryArchive'
import { MIGRATION_NOTICE_MS } from '../document/migrationNotice'
import { ArchiveError } from '../document/zipArchive'
import type { LibraryExample } from '../examples'
import { useLibraryFolderActions } from './useLibraryFolderActions'
import { matches, useMediaQuery } from './useMediaQuery'
import type { ScalarPlayback } from './useScalarPlayback'

/** Save asking for the name of a graph never saved, in the header (#542). */
export type NameRequest = Readonly<{ id: number; initialName: string }>

/** The titles of a document that was never named: a new document's, and a new graph's. */
const UNTITLED_TITLES = new Set(['Untitled document', 'Untitled graph'])

/**
 * The name Save offers a graph without a title: Untitled graph, then
 * Untitled graph 1, 2… while the library holds that name (#542).
 */
export function nextUntitledName(names: readonly string[]): string {
  const taken = new Set(names)
  if (!taken.has('Untitled graph')) return 'Untitled graph'
  let count = 1
  while (taken.has(`Untitled graph ${count}`)) count += 1
  return `Untitled graph ${count}`
}

type CopyNotice = Readonly<{ message: string; durationMs: number; kind?: 'migration' }>

export type LibrarySessionOptions = Readonly<{
  registry: AlgebraRegistry
  restoreOptions: RestoreOptions
  /** A scene link or embed mode: nothing is read or written until an explicit save. */
  temporary: boolean
  ephemeral: boolean
  endTemporarySession: () => void
  /** The document the editor opened with. */
  initialDocument: ExpressionDocument
  /** Whether that document is the stored active document, restored. */
  restored: boolean
  document: ExpressionDocument
  theme: ThemeMode
  resolvedStyles: Parameters<typeof toCanonicalDocument>[2]
  resolvedOrientation: Parameters<typeof toCanonicalDocument>[3]
  playback: ScalarPlayback
  dispatchHistory: (action: HistoryAction) => void
  /** Replaces the open document in the editor, with its theme and diagnostic. */
  replaceDocument: (document: ExpressionDocument, theme: ThemeMode, diagnostic: string | null) => void
  setDocumentDiagnostic: (diagnostic: string | null) => void
  setCopyNotice: Dispatch<SetStateAction<CopyNotice | null>>
  showMigrationNotice: (migration: DocumentMigration | null) => void
  /** Where a dropped library archive is imported. */
  importDroppedArchive: MutableRefObject<(file: File) => void>
  /** The gist the editor opened from (#422, #428), whose other graphs stay one click away. */
  sharedGist?: GistContent | null
  /** The address of the application, which links to a gist start from. */
  applicationUrl?: string
}>

/**
 * The library session of the editor (#212, #173): My graphs as last read,
 * the library graph the open document is and its saved revision, the panel,
 * and every library action. Only an explicit action writes the library.
 */
export function useLibrarySession(options: LibrarySessionOptions) {
  const {
    registry: algebraRegistry,
    restoreOptions,
    temporary,
    ephemeral,
    initialDocument,
    restored,
    document: expressionDoc,
    theme,
    resolvedStyles,
    resolvedOrientation,
    playback,
    dispatchHistory,
    replaceDocument,
    setDocumentDiagnostic,
    setCopyNotice,
    showMigrationNotice,
    importDroppedArchive,
    endTemporarySession,
    sharedGist = null,
    applicationUrl = window.location.href,
  } = options
  // The local library of named graphs (#212). Reading the library never
  // writes; a write reads the index again first, and only then migrates the
  // former active document. That document is read here, during the first
  // render and so before the first autosave, so that only a document saved by
  // an earlier visit is migrated. A temporary scene-link session reads nothing
  // until the user opens the library or saves, and reads the former active
  // document at its first write instead.
  const [libraryStart] = useState(() => {
    if (temporary) return { migrationSource: undefined, library: null, boundId: null, saved: null }
    const storage = browserLibraryStorage()
    let migrationSource: string | null = null
    let indexMissing = false
    let openKey: string | null = null
    try {
      migrationSource = storage?.getItem(ACTIVE_DOCUMENT_KEY) ?? null
      indexMissing = storage?.getItem(LIBRARY_INDEX_KEY) === null
      openKey = storage?.getItem(LIBRARY_OPEN_KEY) ?? null
    } catch {
      // Unavailable storage: the library read below reports it.
    }
    const library = readLibrary(storage, { migrationSource })
    // The open graph is a library graph only when it was restored from the
    // active document and that document was recorded as this graph, or is
    // the former active document awaiting migration. A default, recovery, or
    // imported document with a library identity is not that graph.
    const id = initialDocument.id
    const bound = restored && library.entries.some((entry) => entry.id === id) &&
      (openKey === id || indexMissing)
    let saved: CanonicalDocument | null = null
    if (bound) {
      try {
        saved = indexMissing && migrationSource !== null
          ? parseCanonicalDocument(migrationSource)
          : loadFromLibrary(storage, id)
      } catch {
        saved = null
      }
    }
    return { migrationSource, library, boundId: bound ? id : null, saved }
  })
  const libraryOptions = () => ({ migrationSource: libraryStart.migrationSource })
  // A document an earlier version could not restore, and kept (#275), goes
  // to My graphs once a version that reads it opens, and the reader is told.
  useEffect(() => {
    if (temporary || import.meta.env.MODE === 'test') return
    const storage = browserLibraryStorage()
    if (storage === null) return
    const kept = readKeptDocument(storage, (document) => {
      requireAvailableAlgebra(algebraRegistry, fromCanonicalDocument(document, restoreOptions).document.algebra)
    })
    // Still the stored document, restored here: nothing was saved over it.
    if (kept.status === 'unchanged' && restored) discardKeptDocument(storage)
    if (kept.status !== 'readable') return
    try {
      // Already in My graphs as it is, as when the version that wrote it
      // saved it there: nothing to add.
      let stored: CanonicalDocument | null = null
      try {
        stored = loadFromLibrary(storage, kept.document.id)
      } catch {
        // Not a library graph, or unreadable: the copy is added.
      }
      if (stored !== null && comparableSource(stored) === comparableSource(kept.document)) {
        discardKeptDocument(storage)
        return
      }
      const added = addCopyToLibrary(storage, kept.document, libraryOptions())
      discardKeptDocument(storage)
      reportLibrary(added.entries, null)
      const message = `“${added.name}”, which an earlier version of GAMUT could not open, was added to My graphs.`
      // After the notice of a migrated working copy (#343), not instead of it.
      setCopyNotice((current) => ({
        message: current?.kind === 'migration' ? current.message + ' ' + message : message,
        durationMs: MIGRATION_NOTICE_MS,
        kind: current?.kind,
      }))
    } catch (error) {
      reportLibraryFailure(error, 'LIBRARY_WRITE_FAILED: A graph kept from an earlier visit could not be added to the library; it stays kept.')
    }
    // Once, as the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [library, setLibrary] = useState<LibraryRead | null>(libraryStart.library)
  /** The library graph the open document is, or `null` for a graph not saved there. */
  const [boundId, setBoundId] = useState<string | null>(libraryStart.boundId)
  /** The last saved revision of the open graph, which unsaved changes are measured against. */
  const [savedRevision, setSavedRevision] = useState<CanonicalDocument | null>(libraryStart.saved)
  // A graph of a gist is its own saved revision too, which an editable project measures changes against (#460).
  const markSavedOnRender = useRef(sharedGist !== null)
  /**
   * The example the open graph was opened from, as rendered, while the graph is
   * not in the library: leaving it asks for confirmation only once it differs.
   */
  const [exampleRevision, setExampleRevision] = useState<CanonicalDocument | null>(null)
  // A graph of a gist opened unchanged can be left without confirmation, as an example can.
  const markExampleOnRender = useRef(sharedGist !== null)
  /** The gist file of the open graph, while it is the graph of a shared gist as it opened. */
  const [gistFile, setGistFile] = useState<string | null>(sharedGist?.initial.file ?? null)
  // The project of the gist, which its owner can edit with a token (#460).
  const gistProject = useGistProject(sharedGist, {
    validate: (document) => requireAvailableAlgebra(algebraRegistry, fromCanonicalDocument(document, restoreOptions).document.algebra),
  })
  /** Whether the open graph is a graph of a project its owner edits: Save writes it to the gist. */
  const projectBound = gistProject.editable && gistFile !== null
  // A shared project opens with the library on its Project section, docked
  // beside the graph; below 720 px, where the panel would cover it, it stays closed.
  const [libraryOpen, setLibraryOpen] = useState(() => !!sharedGist?.project && !matches(LIBRARY_OVERLAY_QUERY))
  const libraryOverlay = useMediaQuery(LIBRARY_OVERLAY_QUERY)
  /**
   * Set when Save asks for the name of a graph never saved: the name field of
   * the header takes the focus with this draft (#542). Each request is new.
   */
  const [nameRequest, setNameRequest] = useState<NameRequest | null>(null)
  const nameRequestCount = useRef(0)
  /** The name typed while Save asks for it: a second Save confirms it. */
  const nameDraft = useRef('')
  const saveButtonRef = useRef<HTMLButtonElement | null>(null)
  const libraryButtonRef = useRef<HTMLButtonElement | null>(null)
  const libraryReturnFocusRef = useRef<HTMLButtonElement | null>(null)
  const currentCanonical = useMemo(
    () => toCanonicalDocument(expressionDoc, theme, resolvedStyles, resolvedOrientation),
    [expressionDoc, theme, resolvedStyles, resolvedOrientation],
  )
  // A graph just opened is its own saved revision, as the canonical document
  // of the render that shows it, once its appearance is resolved.
  useLayoutEffect(() => {
    if (!markSavedOnRender.current) return
    markSavedOnRender.current = false
    setSavedRevision(currentCanonical)
  }, [currentCanonical])
  useLayoutEffect(() => {
    if (!markExampleOnRender.current) return
    markExampleOnRender.current = false
    setExampleRevision(currentCanonical)
  }, [currentCanonical])
  /**
   * The comparable source of the open graph, serialized once per change of
   * content (#386): a change of the viewport alone, such as a pan or a zoom,
   * keeps the previous source, since comparable sources leave the viewport out.
   */
  const comparableCache = useRef<Readonly<{ document: typeof expressionDoc; source: string }> | null>(null)
  const comparesCurrent = boundId !== null || exampleRevision !== null || projectBound
  const currentSource = useMemo(() => {
    if (!comparesCurrent) return null
    const cached = comparableCache.current
    if (cached && sameContentButViewport(cached.document, expressionDoc)) return cached.source
    const source = comparableSource(currentCanonical)
    comparableCache.current = { document: expressionDoc, source }
    return source
  }, [comparesCurrent, currentCanonical, expressionDoc])
  // A saved or example revision is serialized once, when it changes, not on every frame (#386).
  const savedSource = useMemo(() => savedRevision === null ? null : comparableSource(savedRevision), [savedRevision])
  const exampleSource = useMemo(() => exampleRevision === null ? null : comparableSource(exampleRevision), [exampleRevision])
  /**
   * Whether the open graph differs from its last saved revision; a graph that
   * was never saved has changes once it has content. The viewport centre and
   * zoom are view settings and do not count.
   */
  const unsavedChanges = useMemo(() => {
    if (projectBound) return savedSource !== null && currentSource !== savedSource
    if (boundId === null || savedSource === null) return hasContent(expressionDoc)
    return currentSource !== savedSource
  }, [projectBound, boundId, savedSource, currentSource, expressionDoc])
  /**
   * Whether leaving the open graph discards work: its unsaved changes, except
   * that an example opened unchanged can be left without confirmation, although
   * Save still shows it as unsaved until it is in the library.
   */
  const discardableChanges = projectBound ? unsavedChanges : boundId === null && exampleSource !== null
    ? currentSource !== exampleSource
    : unsavedChanges
  // A graph of a shared project is named, since the project has several (#428).
  const graphName = projectBound ? expressionDoc.title.trim() || 'Untitled graph' : ephemeral ? (sharedGist?.project ? `${expressionDoc.title.trim() || 'Untitled graph'} (temporary)` : 'Shared scene (temporary)') : boundId === null ? '' : expressionDoc.title.trim() || 'Untitled graph'
  useEffect(() => {
    document.title = `${graphName || 'Untitled graph'} · GAMUT`
  }, [graphName])
  // The gist is the only storage of an editable project: leaving the page with changes asks,
  // unless GAMUT has just asked itself, as before opening a pasted link (#477).
  const leaving = useRef(false)
  const leaveWithoutAsking = () => { leaving.current = true }
  useEffect(() => {
    if (!projectBound || !unsavedChanges) return
    const ask = (event: BeforeUnloadEvent) => {
      if (leaving.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [projectBound, unsavedChanges])
  // Records which library graph the autosaved active document is, so that a
  // reload binds it again; nothing is written in a temporary session.
  useEffect(() => {
    if (ephemeral || import.meta.env.MODE === 'test') return
    try {
      window.localStorage.setItem(LIBRARY_OPEN_KEY, boundId ?? '')
    } catch {
      // The binding is a convenience; without it Save asks for a name again.
    }
  }, [boundId, ephemeral])
  // Another tab may change the library: its list follows, and so does the
  // saved revision of the open graph.
  const storageListener = useRef<(event: StorageEvent) => void>(() => {})
  useEffect(() => {
    storageListener.current = (event: StorageEvent) => {
      if (event.key !== null && event.key !== LIBRARY_INDEX_KEY && event.key !== LIBRARY_FOLDERS_KEY
        && !event.key.startsWith(LIBRARY_DOCUMENT_PREFIX)) return
      if (library === null && !libraryOpen) return
      setLibrary(readLibrary(browserLibraryStorage(), libraryOptions()))
      if (boundId !== null && (event.key === null || event.key === libraryDocumentKey(boundId))) {
        try {
          setSavedRevision(loadFromLibrary(browserLibraryStorage(), boundId))
        } catch {
          setSavedRevision(null)
        }
      }
    }
  })
  useEffect(() => {
    const listener = (event: StorageEvent) => storageListener.current(event)
    window.addEventListener('storage', listener)
    return () => window.removeEventListener('storage', listener)
  }, [])

  /** Shows the library after a write; its folders are read again with it. */
  const reportLibrary = (entries: readonly LibraryEntry[], diagnostic: string | null) =>
    setLibrary({ entries, folders: readLibrary(browserLibraryStorage(), libraryOptions()).folders, diagnostic })
  const reportLibraryFailure = (error: unknown, fallback: string) => {
    setLibrary({
      ...readLibrary(browserLibraryStorage(), libraryOptions()),
      diagnostic: error instanceof LibraryError || error instanceof ArchiveError ? error.diagnostic : fallback,
    })
  }
  /** What the last library export or import did, shown in the panel until dismissed. */
  const [archiveReport, setArchiveReport] = useState<LibraryArchiveReport | null>(null)
  /** Downloads the whole library as one archive (STORE-017); it reads storage only. */
  const exportLibrary = async () => {
    try {
      const exported = await exportLibraryArchive(browserLibraryStorage(), libraryOptions())
      downloadBytes(exported.bytes, exported.fileName, 'application/zip')
      setLibrary((current) => current && { ...current, diagnostic: null })
      setArchiveReport({
        message: `Exported ${exported.count} ${exported.count === 1 ? 'graph' : 'graphs'} to ${exported.fileName}.${
          exported.skipped.length === 0 ? '' : ` ${exported.skipped.length} could not be read and ${exported.skipped.length === 1 ? 'is' : 'are'} not in the archive.`}`,
        details: [...exported.skipped.map(({ name, diagnostic }) => `${name} — ${diagnostic}`), ...exported.warnings],
      })
    } catch (error) {
      setArchiveReport(null)
      reportLibraryFailure(error, 'LIBRARY_EXPORT_FAILED: The library could not be exported.')
    }
  }
  /**
   * Imports a chosen or dropped library archive into a new folder
   * (STORE-018). A temporary session writes no storage, so it imports nothing.
   */
  const importLibrary = async (file: File) => {
    setArchiveReport(null)
    if (ephemeral) {
      reportLibraryFailure(null, 'LIBRARY_IMPORT_TEMPORARY: A library cannot be imported in a temporary shared scene, which does not use browser storage. Add the scene to your library first, or open GAMUT without a scene link.')
      return
    }
    try {
      const imported = await importLibraryArchive(browserLibraryStorage(), file, {
        ...libraryOptions(),
        validate: (document) => requireAvailableAlgebra(algebraRegistry, fromCanonicalDocument(document, restoreOptions).document.algebra),
      })
      setLibrary({ entries: imported.entries, folders: imported.folders, diagnostic: null })
      setArchiveReport({
        message: describeArchiveImport(imported),
        details: [...imported.skipped.map(({ path, diagnostic }) => `${path} — ${diagnostic}`), ...imported.warnings],
      })
    } catch (error) {
      reportLibraryFailure(error, 'ARCHIVE_IMPORT_FAILED: The archive could not be imported. Nothing was imported.')
    }
  }
  const libraryFolderActions = useLibraryFolderActions({
    library,
    libraryOptions,
    setLibrary,
    reportLibraryFailure,
    // The open graph stays open, as a graph that is no longer saved.
    onGraphsDeleted: (ids) => {
      if (boundId === null || !ids.includes(boundId)) return
      setBoundId(null)
      setSavedRevision(null)
    },
  })
  // A dropped archive takes the path of Import library, with its summary in the panel.
  useEffect(() => {
    importDroppedArchive.current = (file) => {
      if (!libraryOpen) {
        libraryReturnFocusRef.current = libraryButtonRef.current
        setLibraryOpen(true)
      }
      void importLibrary(file)
    }
  })
  /**
   * The stored document of a graph for its card, read once per revision: a
   * card redraws when its graph is saved again, not on every render.
   */
  const thumbnailDocuments = useRef(new Map<string, CanonicalDocument | null>())
  const libraryThumbnailDocument = (entry: LibraryEntry): CanonicalDocument | null => {
    const key = `${entry.id}\u0000${entry.updatedAt}`
    const cached = thumbnailDocuments.current.get(key)
    if (cached !== undefined) return cached
    let document: CanonicalDocument | null
    try {
      document = loadFromLibrary(browserLibraryStorage(), entry.id)
    } catch {
      document = null
    }
    thumbnailDocuments.current.set(key, document)
    return document
  }
  const closeLibrary = useCallback(() => {
    setLibraryOpen(false)
  }, [])
  /**
   * After a graph is opened from the panel: the docked panel stays open, so
   * that the next graph is one click away; the overlay of a narrow window
   * covers the graph, so it closes.
   */
  const afterOpeningGraph = () => {
    if (libraryOverlay) closeLibrary()
  }
  const toggleLibrary = () => {
    if (libraryOpen) {
      closeLibrary()
      return
    }
    // Opening the panel reads the library again and writes nothing.
    setLibrary(readLibrary(browserLibraryStorage(), libraryOptions()))
    libraryReturnFocusRef.current = libraryButtonRef.current
    setLibraryOpen(true)
  }
  /**
   * Stores the former active document in the library, if it still has to be,
   * before an action replaces it. Returns false, with the problem reported in
   * the menu, when that failed and the action must not go on.
   */
  const keepFormerDocument = (): boolean => {
    try {
      reportLibrary(prepareLibrary(browserLibraryStorage(), libraryOptions()), library?.diagnostic ?? null)
      return true
    } catch (error) {
      reportLibraryFailure(error, 'LIBRARY_WRITE_FAILED: The library could not be written.')
      return false
    }
  }
  /**
   * Stores the open graph under `name`. A graph that is not already this
   * library graph takes a fresh identity when its own is taken. In a
   * temporary scene-link session the graph takes a new identity, keeping its
   * undo history, and the session ends.
   */
  const commitLibrarySave = (name: string, asNew = false): boolean => {
    // Save as new graph stores a fresh identity and leaves the bound graph as saved.
    // The graph is saved with the values the sliders stop on, and stays saved.
    if (playback.anyPlaying) playback.stopAll('the graph was saved')
    const candidate = ephemeral || asNew ? crypto.randomUUID() : expressionDoc.id
    let id: string
    try {
      const saved = saveToLibrary(
        browserLibraryStorage(),
        toCanonicalDocument({ ...expressionDoc, id: candidate, title: name }, theme, resolvedStyles, resolvedOrientation),
        name,
        { ...libraryOptions(), boundId: ephemeral || asNew ? null : boundId },
      )
      reportLibrary(saved.entries, null)
      id = saved.id
    } catch (error) {
      reportLibraryFailure(error, 'LIBRARY_WRITE_FAILED: The graph could not be saved to the library.')
      setLibraryOpen(true)
      return false
    }
    if (id !== expressionDoc.id) dispatchHistory({ type: 'update-identity', id })
    if (name !== expressionDoc.title) dispatchHistory({ type: 'update-title', title: name })
    setBoundId(id)
    // A saved graph of a project is a library graph from now on.
    setGistFile(null)
    setSavedRevision(toCanonicalDocument({ ...expressionDoc, id, title: name }, theme, resolvedStyles, resolvedOrientation))
    if (ephemeral) {
      // Reloading must reopen the saved copy, not the original shared scene.
      endTemporarySession()
      setDocumentDiagnostic(null)
    }
    setNameRequest(null)
    if (libraryOpen) saveButtonRef.current?.focus()
    setCopyNotice({ message: `Saved “${name}” to the library.`, durationMs: 2500 })
    return true
  }
  const saveToLibraryRequest = () => {
    if (projectBound) {
      saveOpenProjectGraph()
      return
    }
    if (boundId !== null && !ephemeral) {
      commitLibrarySave(expressionDoc.title.trim() || 'Untitled graph')
      return
    }
    // The first save asks for a name in the name field of the header (#542);
    // Save again while it asks saves under the name typed.
    if (nameRequest) {
      confirmNameRequest(nameDraft.current.trim() || nameRequest.initialName)
      return
    }
    const title = expressionDoc.title.trim()
    const names = (library ?? readLibrary(browserLibraryStorage(), libraryOptions())).entries.map((entry) => entry.name)
    nameRequestCount.current += 1
    setNameRequest({
      id: nameRequestCount.current,
      initialName: title && !UNTITLED_TITLES.has(title) ? title : nextUntitledName(names),
    })
  }
  /** The name asked for by Save, confirmed with Enter: the graph is saved and the library opens on it. */
  const confirmNameRequest = (name: string) => {
    setNameRequest(null)
    if (!commitLibrarySave(name)) return
    if (!libraryOpen) {
      libraryReturnFocusRef.current = saveButtonRef.current
      setLibraryOpen(true)
    }
  }
  const cancelNameRequest = () => setNameRequest(null)
  const draftName = (name: string) => { nameDraft.current = name }
  /** Replaces the open graph, as opening a file does, and ends a temporary session. */
  const openGraph = (
    document: ExpressionDocument,
    nextTheme: ThemeMode,
    diagnostic: string | null,
    libraryId: string | null,
  ) => {
    replaceDocument(document, nextTheme, diagnostic)
    setBoundId(libraryId)
    setGistFile(null)
    setExampleRevision(null)
    setSavedRevision(null)
    markSavedOnRender.current = libraryId !== null
    if (ephemeral) endTemporarySession()
    afterOpeningGraph()
  }
  const openLibraryEntry = (entry: LibraryEntry) => {
    // The open graph is already there: reopening it would discard its changes.
    if (entry.id === boundId && !ephemeral) {
      afterOpeningGraph()
      return
    }
    try {
      const stored = loadFromLibrary(browserLibraryStorage(), entry.id)
      const restored = fromCanonicalDocument(stored, restoreOptions)
      requireAvailableAlgebra(algebraRegistry, restored.document.algebra)
      if (!keepFormerDocument()) return
      openGraph(restored.document, restored.theme, restored.recoveryDiagnostic, entry.id)
      // The entry stays in its stored format until it is saved; a current one withdraws an earlier notice.
      showMigrationNotice(documentMigration(stored))
    } catch (error) {
      reportLibraryFailure(error, error instanceof DocumentFormatError
        ? `LIBRARY_ENTRY_INVALID: “${entry.name}” could not be opened. ${error.code}: ${error.message}`
        : `LIBRARY_ENTRY_INVALID: “${entry.name}” could not be opened.`)
    }
  }
  /**
   * A new empty graph in the current algebra and view, unlocked: the lock
   * belongs to the graph that was open (#521, #524).
   */
  const newLibraryGraph = () => {
    if (!keepFormerDocument()) return
    showMigrationNotice(null)
    openGraph({
      ...expressionDoc,
      view: { ...expressionDoc.view, viewportLocked: false },
      id: crypto.randomUUID(),
      title: 'Untitled graph',
      description: '',
      items: [{ id: 'item-1', source: '' }],
      appearance: {},
      folders: [],
    }, theme, null, null)
  }
  const renameLibraryEntry = (id: string, name: string) => {
    try {
      reportLibrary(renameInLibrary(browserLibraryStorage(), id, name, libraryOptions()), null)
    } catch (error) {
      reportLibraryFailure(error, 'LIBRARY_WRITE_FAILED: The graph could not be renamed.')
      return false
    }
    if (id === boundId && !ephemeral) {
      setSavedRevision((saved) => saved && { ...saved, metadata: { ...saved.metadata, title: name } })
      dispatchHistory({ type: 'update-title', title: name })
    }
    return true
  }
  /**
   * Renames the open graph from the header. A graph not yet in the library is
   * saved there under that name, as its first save would.
   */
  const renameOpenGraph = (name: string) => {
    if (projectBound && gistFile !== null) {
      if (name.trim() && name !== graphName) renameGistGraph(gistFile, name)
      return
    }
    if (ephemeral || name === graphName) return
    if (boundId === null) {
      if (!commitLibrarySave(name)) libraryReturnFocusRef.current = libraryButtonRef.current
      return
    }
    if (!renameLibraryEntry(boundId, name)) {
      libraryReturnFocusRef.current = libraryButtonRef.current
      setLibraryOpen(true)
    }
  }
  const duplicateLibraryEntry = (entry: LibraryEntry) => {
    try {
      reportLibrary(duplicateInLibrary(browserLibraryStorage(), entry.id, libraryOptions()).entries, null)
    } catch (error) {
      reportLibraryFailure(error, `LIBRARY_WRITE_FAILED: “${entry.name}” could not be duplicated.`)
    }
  }
  const deleteLibraryEntry = (entry: LibraryEntry) => {
    try {
      reportLibrary(removeFromLibrary(browserLibraryStorage(), entry.id, libraryOptions()), null)
    } catch (error) {
      reportLibraryFailure(error, 'LIBRARY_WRITE_FAILED: The graph could not be deleted.')
      return
    }
    // The open graph stays open, as a graph that is no longer saved.
    if (entry.id === boundId) {
      setBoundId(null)
      setSavedRevision(null)
    }
  }
  /** Opens a shipped example unbound from the library, as a new graph with its own identity (#266). */
  const openExample = (example: LibraryExample) => {
    const restored = fromCanonicalDocument({ ...example.document, id: crypto.randomUUID() }, restoreOptions)
    try {
      requireAvailableAlgebra(algebraRegistry, restored.document.algebra)
    } catch (error) {
      reportLibraryFailure(error, `EXAMPLE_INVALID: “${example.name}” could not be opened.${
        error instanceof DocumentFormatError ? ` ${error.code}: ${error.message}` : ''}`)
      return
    }
    if (!keepFormerDocument()) return
    // An example stores the system theme only because a canonical document
    // needs one; it is not a choice of its author, so the reader's theme stays.
    openGraph(restored.document, theme, restored.recoveryDiagnostic, null)
    showMigrationNotice(null)
    markExampleOnRender.current = true
  }
  const addExampleToLibrary = (example: LibraryExample) => {
    try {
      // The copy keeps the example's folder path, created when missing (STORE-015).
      const added = addCopyToLibrary(browserLibraryStorage(), example.document, { ...libraryOptions(), folder: example.folder })
      reportLibrary(added.entries, null)
      setCopyNotice({ message: `Added “${added.name}” to my library.`, durationMs: 2500 })
    } catch (error) {
      reportLibraryFailure(error, `LIBRARY_WRITE_FAILED: “${example.name}” could not be added to the library.`)
    }
  }

  /**
   * Opens another graph of a shared gist project (#428). While the session is
   * temporary it stays temporary: nothing is read from or written to storage,
   * and the address names the graph, so that a reload or a copied address
   * shows it again.
   */
  const projectGraphs: readonly GistGraph[] = gistProject.model?.graphs ?? sharedGist?.graphs ?? []
  const openGistGraph = (file: string, graphs: readonly GistGraph[] = projectGraphs) => {
    const graph = graphs.find((candidate) => candidate.file === file)
    if (!graph || !sharedGist) return
    const restored = fromCanonicalDocument(graph.document, restoreOptions)
    try {
      requireAvailableAlgebra(algebraRegistry, restored.document.algebra)
    } catch (error) {
      reportLibraryFailure(error, `GIST_FILE_INVALID: “${graph.name}” could not be opened.`)
      return
    }
    if (!ephemeral && !keepFormerDocument()) return
    replaceDocument(restored.document, restored.theme, restored.recoveryDiagnostic)
    setBoundId(null)
    setSavedRevision(null)
    markExampleOnRender.current = true
    markSavedOnRender.current = true
    setGistFile(graph.file)
    showMigrationNotice(documentMigration(graph.document))
    if (ephemeral) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search
        // A link that offered editing keeps `edit=1`, so a reload still offers it (#477).
        + gistFragment({ ...sharedGist.reference, file: graph.file },
          new URLSearchParams(window.location.hash.replace(/^#/, '')).get('edit') === '1'))
    }
    afterOpeningGraph()
  }
  const addGistGraphToLibrary = (file: string) => {
    const graph = projectGraphs.find((candidate) => candidate.file === file)
    if (!graph || !sharedGist) return
    try {
      // The copy goes into a folder named after the project, as Save project would put it.
      const added = addCopyToLibrary(browserLibraryStorage(), graph.document, { ...libraryOptions(), folder: [sharedGist.title, ...graph.folder] })
      reportLibrary(added.entries, null)
      setCopyNotice({ message: `Added “${added.name}” to my library.`, durationMs: 2500 })
    } catch (error) {
      reportLibraryFailure(error, `LIBRARY_WRITE_FAILED: “${graph.name}” could not be added to the library.`)
    }
  }
  /** Copies every graph of a shared project into a new folder of My graphs, overwriting nothing (#428). */
  /**
   * Copies every graph of the project into a new folder of My graphs, the
   * open graph with its changes. A reader then goes on with the library copy
   * of the open graph, so that its changes are kept locally from now on; the
   * owner editing the project stays on the gist. Returns whether it was saved.
   */
  const saveGistProject = (): boolean => {
    const project = gistProject.model
    if (!sharedGist || !project) return false
    if (playback.anyPlaying) playback.stopAll('the project was saved')
    const openIndex = gistFile === null ? -1 : project.graphs.findIndex((graph) => graph.file === gistFile)
    const openName = expressionDoc.title.trim() || (openIndex >= 0 ? project.graphs[openIndex].name : 'Untitled graph')
    const current = toCanonicalDocument(expressionDoc, theme, resolvedStyles, resolvedOrientation)
    let written: ReturnType<typeof importGraphsToLibrary>
    try {
      written = importGraphsToLibrary(
        browserLibraryStorage(),
        project.title,
        project.graphs.map((graph, index) => index === openIndex
          ? { document: current, name: openName, folder: graph.folder }
          : { document: graph.document, name: graph.name, folder: graph.folder }),
        project.folders,
        libraryOptions(),
      )
    } catch (error) {
      reportLibraryFailure(error, 'LIBRARY_WRITE_FAILED: The project could not be saved to the library. Nothing was saved.')
      return false
    }
    setLibrary({ entries: written.entries, folders: written.folders, diagnostic: null })
    const count = project.graphs.length
    let rest = ''
    if (openIndex >= 0 && !projectBound) {
      // The graphs were added at the end of the library, in project order.
      const id = written.entries[written.entries.length - count + openIndex].id
      if (id !== expressionDoc.id) dispatchHistory({ type: 'update-identity', id })
      if (openName !== expressionDoc.title) dispatchHistory({ type: 'update-title', title: openName })
      setBoundId(id)
      setGistFile(null)
      setSavedRevision(toCanonicalDocument({ ...expressionDoc, id, title: openName }, theme, resolvedStyles, resolvedOrientation))
      // Reloading must reopen the saved copy, not the shared project.
      if (ephemeral) endTemporarySession()
      setDocumentDiagnostic(null)
      rest = ` “${openName}” is now open from My graphs.`
    }
    setCopyNotice({
      message: `Saved ${count} ${count === 1 ? 'graph' : 'graphs'} of “${project.title}” to the folder “${written.folder.join(' / ')}” of My graphs.${rest}`,
      durationMs: 5000,
    })
    return true
  }
  /** Saves the open graph of an editable project to its gist file (STORE-022). */
  const saveOpenProjectGraph = () => {
    const file = gistFile
    if (file === null) return
    if (playback.anyPlaying) playback.stopAll('the graph was saved')
    const document = toCanonicalDocument(expressionDoc, theme, resolvedStyles, resolvedOrientation)
    const name = expressionDoc.title.trim() || 'Untitled graph'
    void gistProject.commit((model) => saveProjectGraph(model, file, document), () => {
      setSavedRevision(document)
      setCopyNotice({ message: `Saved “${name}” to the gist.`, durationMs: 2500 })
    })
  }
  const renameGistGraph = (file: string, name: string) => {
    void gistProject.commit((model) => renameProjectGraph(model, file, name), () => {
      if (file !== gistFile) return
      setSavedRevision((saved) => saved && { ...saved, metadata: { ...saved.metadata, title: name.trim() } })
      dispatchHistory({ type: 'update-title', title: name.trim() })
    })
  }
  /** A new empty graph of the current algebra, added to the project and opened. */
  const newGistGraph = (name: string) => {
    const document = toCanonicalDocument({
      ...expressionDoc,
      id: crypto.randomUUID(),
      title: name.trim() || 'Untitled graph',
      description: '',
      items: [{ id: 'item-1', source: '' }],
      appearance: {},
      folders: [],
    }, theme)
    void gistProject.commit((model) => addProjectGraph(model, document), (next) => {
      const added = next.graphs[next.graphs.length - 1]
      if (added) openGistGraph(added.file, next.graphs)
    })
  }
  /** Adds a copy of a graph of My graphs to the project, with a new identity. */
  const copyToGistProject = (entry: LibraryEntry) => {
    let document: CanonicalDocument
    try {
      const stored = loadFromLibrary(browserLibraryStorage(), entry.id)
      document = { ...stored, id: crypto.randomUUID(), metadata: { ...stored.metadata, title: entry.name } }
    } catch (error) {
      reportLibraryFailure(error, `LIBRARY_ENTRY_INVALID: “${entry.name}” could not be read.`)
      return
    }
    void gistProject.commit((model) => addProjectGraph(model, document), () => {
      setCopyNotice({ message: `Copied “${entry.name}” to the project.`, durationMs: 2500 })
    })
  }
  const removeGistGraph = (file: string) => {
    void gistProject.commit((model) => removeProjectGraph(model, file), () => {
      // The open graph stays open, as a graph that is no longer saved anywhere.
      if (file === gistFile) setGistFile(null)
    })
  }
  /** Reads the latest revision again, and shows the open graph as it is there. */
  const reloadGistProject = async () => {
    const content = await gistProject.reload()
    if (!content || gistFile === null) return
    if (content.graphs.some((graph) => graph.file === gistFile)) openGistGraph(gistFile, content.graphs)
    else setGistFile(null)
  }

  const sharedProject: SharedProject | null = sharedGist?.project && gistProject.model ? {
    title: gistProject.model.title,
    graphs: gistProject.model.graphs.map((graph) => ({
      id: graph.file,
      name: graph.name,
      description: graph.document.metadata.description,
      algebraId: graph.document.algebra.algebraId,
      folder: graph.folder,
      document: graph.document,
    })),
    folders: gistProject.model.folders,
    openId: gistFile,
    notes: [...sharedGist.skipped.map(({ file, diagnostic }) => `${file} — ${diagnostic}`), ...sharedGist.warnings],
    link: createGistLink({ ...sharedGist.reference, revision: null, file: null }, applicationUrl),
    onOpen: (graph) => openGistGraph(graph.id),
    onAdd: (graph) => addGistGraphToLibrary(graph.id),
    onSave: saveGistProject,
    editing: {
      access: gistProject.access,
      offered: gistProject.offered,
      login: gistProject.login,
      owner: gistProject.owner,
      busy: gistProject.busy,
      diagnostic: gistProject.diagnostic,
      conflict: gistProject.conflict,
      onToken: gistProject.giveToken,
      onForget: gistProject.forgetToken,
      onOverwrite: () => { void gistProject.overwrite() },
      onReload: () => { void reloadGistProject() },
      onDismiss: gistProject.dismiss,
      onNew: newGistGraph,
      onRename: renameGistGraph,
      onRemove: removeGistGraph,
      onMove: (file, folder) => { void gistProject.commit((model) => moveProjectGraph(model, file, folder)) },
      onReorder: (file, direction) => { void gistProject.commit((model) => reorderProjectGraph(model, file, direction)) },
      onCreateFolder: (parent) => { void gistProject.commit((model) => createProjectFolder(model, parent)) },
      onRenameFolder: (path, name) => { void gistProject.commit((model) => renameProjectFolder(model, path, name)) },
      onDeleteFolder: (path) => { void gistProject.commit((model) => deleteProjectFolder(model, path)) },
      onRenameProject: (title) => { void gistProject.commit((model) => renameProject(model, title)) },
      onCopy: copyToGistProject,
    },
  } : null

  return {
    library,
    boundId,
    /** Lets the next unload go without the browser's question, which GAMUT has just asked itself. */
    leaveWithoutAsking,
    sharedProject,
    libraryOpen,
    nameRequest,
    confirmNameRequest,
    cancelNameRequest,
    draftName,
    saveButtonRef,
    libraryButtonRef,
    libraryReturnFocusRef,
    unsavedChanges,
    discardableChanges,
    graphName,
    /** Where the open graph is saved: in My graphs, in the open project, or nowhere yet. */
    savedIn: (projectBound ? 'project' : !ephemeral && boundId !== null ? 'library' : null) as 'project' | 'library' | null,
    /** The header names a temporary graph, which cannot be renamed there. */
    temporaryName: ephemeral && !projectBound,
    archiveReport,
    dismissArchiveReport: () => setArchiveReport(null),
    exportLibrary,
    importLibrary,
    libraryFolderActions,
    libraryThumbnailDocument,
    closeLibrary,
    toggleLibrary,
    keepFormerDocument,
    commitLibrarySave,
    saveToLibraryRequest,
    openLibraryEntry,
    newLibraryGraph,
    renameLibraryEntry,
    renameOpenGraph,
    duplicateLibraryEntry,
    deleteLibraryEntry,
    openExample,
    addExampleToLibrary,
    /** The open graph is no longer a library graph, as after an import. */
    unbind: () => {
      setBoundId(null)
      setSavedRevision(null)
      setExampleRevision(null)
    },
  }
}
