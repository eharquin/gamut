import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { UNKEPT_STORED_DOCUMENT } from '../application/restoreActiveDocument'
import { toCanonicalDocument, type ThemeMode } from '../document/canonicalDocument'
import { browserDocumentStorage, keepUnreadableDocument } from '../document/documentStorage'
import { sameContentButViewport, type ExpressionDocument } from '../document/expressionDocument'

/**
 * During a gesture, a playback or a change of the viewport alone, the
 * document is written at most this often (PERF-004, #387): a reload in the
 * middle of a drag loses at most this much.
 */
export const AUTOSAVE_INTERVAL_MS = 500

export type AutosaveOptions = Readonly<{
  document: ExpressionDocument
  /** The document the editor opened with, which an unread stored one is not saved over for. */
  initialDocument: ExpressionDocument
  /** After a failed restore, how the stored document is protected (#275). */
  holdStored: 'until-edit' | null
  /** A temporary session writes nothing. */
  ephemeral: boolean
  theme: ThemeMode
  resolvedStyles: Parameters<typeof toCanonicalDocument>[2]
  resolvedOrientation: Parameters<typeof toCanonicalDocument>[3]
  /**
   * Whether a continuous gesture or a playback is in progress: a drag, a held
   * key, a playing slider (#387). Its changes are written when it ends, when
   * the page is hidden, and at most once per autosave interval meanwhile.
   */
  gestureActive: boolean
  /** The diagnostic shown now, which a successful write clears. */
  documentDiagnostic: string | null
  setDocumentDiagnostic: Dispatch<SetStateAction<string | null>>
}>

/**
 * Saves the open document as the active document (#173), except in a
 * temporary session or test mode. A write that fails keeps the last saved
 * revision and says so.
 *
 * A change made outside a gesture is written at once. During a gesture or a
 * playback, and for a change of the viewport alone, such as a pan or a zoom,
 * the document is written when the gesture ends, when the page is hidden, and
 * at most once per autosave interval meanwhile, so that a reload loses at most
 * that interval (PERF-004, #387).
 */
export function useAutosave({
  document: expressionDoc,
  initialDocument,
  holdStored: initialHold,
  ephemeral,
  theme,
  resolvedStyles,
  resolvedOrientation,
  gestureActive,
  documentDiagnostic,
  setDocumentDiagnostic,
}: AutosaveOptions) {
  // Read by the write without making it a dependency: a new diagnostic is not
  // a reason to write, nor to clear it at once.
  const diagnostic = useRef(documentDiagnostic)
  diagnostic.current = documentDiagnostic
  /**
   * After a failed restore the stored document is not saved over until the
   * graph is edited, then kept first; when it cannot be kept, it is never
   * saved over, and the status says so whenever it is free (#275).
   */
  const holdStored = useRef<'until-edit' | 'always' | null>(initialHold)
  /** The document last written, which tells a change of the viewport alone. */
  const written = useRef<ExpressionDocument | null>(null)
  /** The latest document a deferred write will store, and its timer. */
  const pending = useRef<ExpressionDocument | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** The write itself, read through a ref so that a deferred write uses the current settings. */
  const write = useRef<(document: ExpressionDocument) => void>(() => {})
  write.current = (document: ExpressionDocument) => {
    if (holdStored.current === 'until-edit') {
      if (document === initialDocument) return
      if (!keepUnreadableDocument(window.localStorage)) {
        holdStored.current = 'always'
        setDocumentDiagnostic(UNKEPT_STORED_DOCUMENT)
        return
      }
      holdStored.current = null
    }
    if (holdStored.current === 'always') {
      if (diagnostic.current === null) setDocumentDiagnostic((current) => current ?? UNKEPT_STORED_DOCUMENT)
      return
    }
    try {
      browserDocumentStorage(window.localStorage).save(toCanonicalDocument(document, theme, resolvedStyles, resolvedOrientation))
      written.current = document
      // Only a change schedules a render (#368).
      const shown = diagnostic.current
      if (shown !== null && !shown.startsWith('DOCUMENT_VIEW_UNSUPPORTED'))
        setDocumentDiagnostic((current) => current?.startsWith('DOCUMENT_VIEW_UNSUPPORTED') ? current : null)
    } catch {
      setDocumentDiagnostic('STORE_WRITE_FAILED: Changes remain open, but the last saved revision was retained.')
    }
  }
  const enabled = !ephemeral && import.meta.env.MODE !== 'test'
  /** Writes a deferred document now, if any. */
  const flush = useRef(() => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
    const document = pending.current
    pending.current = null
    if (document !== null) write.current(document)
  })
  useEffect(() => {
    if (!enabled) return
    const previous = written.current
    // A pan or a zoom moves the centre and zoom of a canvas already shown;
    // showing or hiding the canvas is a change of its own, written at once.
    const navigated = previous !== null && previous !== expressionDoc
      && previous.view.viewport.kind === 'two-dimensional' && expressionDoc.view.viewport.kind === 'two-dimensional'
      && sameContentButViewport(previous, expressionDoc)
    const deferred = gestureActive || navigated
    if (!deferred) {
      pending.current = expressionDoc
      flush.current()
      return
    }
    pending.current = expressionDoc
    if (timer.current === null) timer.current = setTimeout(() => flush.current(), AUTOSAVE_INTERVAL_MS)
  }, [expressionDoc, gestureActive, resolvedStyles, resolvedOrientation, theme, enabled, initialDocument, setDocumentDiagnostic])
  // A hidden page, a closed tab or an unmounted editor writes what is pending.
  useEffect(() => {
    if (!enabled) return
    const current = flush.current
    const hidden = () => { if (document.visibilityState === 'hidden') current() }
    window.addEventListener('pagehide', current)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('pagehide', current)
      document.removeEventListener('visibilitychange', hidden)
      current()
    }
  }, [enabled])
}
