import { cleanup, renderHook } from '@testing-library/react'
import { useCallback, useState, type SetStateAction } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ACTIVE_DOCUMENT_KEY } from '../document/documentStorage'
import { expressionDocument, type ExpressionDocument } from '../document/expressionDocument'
import { AUTOSAVE_INTERVAL_MS, useAutosave } from './useAutosave'

beforeEach(() => {
  // The document is saved outside the test mode only.
  vi.stubEnv('MODE', 'development')
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  window.localStorage.clear()
})

const doc = (source: string): ExpressionDocument => expressionDocument([{ id: 'a', source }], {}, { id: 'autosave', title: 'Autosave' })

/** The hook with a real diagnostic state, and a count of the updates it schedules. */
function setup(initialDiagnostic: string | null) {
  const initial = doc('a = 1')
  const updates = { count: 0 }
  const hook = renderHook(({ document, shown, gestureActive = false }: { document: ExpressionDocument; shown: string | null; gestureActive?: boolean }) => {
    const [documentDiagnostic, setState] = useState<string | null>(initialDiagnostic)
    const [lastShown, setLastShown] = useState(shown)
    // Another part of the editor sets a diagnostic, as the history does for a refused command.
    if (shown !== lastShown) { setLastShown(shown); setState(shown) }
    // Stable, as the state setter of the editor is.
    const setDocumentDiagnostic = useCallback((next: SetStateAction<string | null>) => { updates.count += 1; setState(next) }, [])
    useAutosave({
      document, initialDocument: initial, holdStored: null, ephemeral: false, theme: 'light',
      resolvedStyles: undefined, resolvedOrientation: undefined, gestureActive, documentDiagnostic,
      setDocumentDiagnostic,
    })
    return documentDiagnostic
  }, { initialProps: { document: initial, shown: initialDiagnostic, gestureActive: false } as { document: ExpressionDocument; shown: string | null; gestureActive?: boolean } })
  return { ...hook, updates, initial }
}

describe('autosave (#173)', () => {
  it('saves each change without a state update when no diagnostic is shown (#368)', () => {
    const { rerender, updates } = setup(null)
    updates.count = 0
    for (let move = 2; move <= 5; move += 1) rerender({ document: doc(`a = ${move}`), shown: null })
    expect(window.localStorage.getItem(ACTIVE_DOCUMENT_KEY)).toContain('a = 5')
    expect(updates.count).toBe(0)
  })

  it('clears a shown diagnostic once a write succeeds, but keeps an unsupported view', () => {
    const failed = 'STORE_WRITE_FAILED: Changes remain open, but the last saved revision was retained.'
    const cleared = setup(failed)
    cleared.rerender({ document: doc('a = 2'), shown: failed })
    expect(cleared.result.current).toBeNull()
    cleanup()
    const kept = setup('DOCUMENT_VIEW_UNSUPPORTED: kept')
    kept.rerender({ document: doc('a = 2'), shown: 'DOCUMENT_VIEW_UNSUPPORTED: kept' })
    expect(kept.result.current).toBe('DOCUMENT_VIEW_UNSUPPORTED: kept')
  })

  it('does not write again, nor clear it, when only the diagnostic changes', () => {
    const { rerender, result, updates, initial } = setup(null)
    window.localStorage.removeItem(ACTIVE_DOCUMENT_KEY)
    updates.count = 0
    rerender({ document: initial, shown: 'COMMAND_INVALID: refused' })
    expect(result.current).toBe('COMMAND_INVALID: refused')
    expect(window.localStorage.getItem(ACTIVE_DOCUMENT_KEY)).toBeNull()
    expect(updates.count).toBe(0)
  })
})

describe('autosave during gestures (#387, PERF-004)', () => {
  const stored = () => window.localStorage.getItem(ACTIVE_DOCUMENT_KEY) ?? ''
  const panned = (document: ExpressionDocument, centerX: number): ExpressionDocument => ({
    ...document,
    view: { ...document.view, viewport: { kind: 'two-dimensional', centerX, centerY: 0, zoom: 1 } },
  })

  afterEach(() => { vi.useRealTimers() })

  it('writes a gesture when it ends, and at most once per interval meanwhile', () => {
    vi.useFakeTimers()
    const { rerender } = setup(null)
    for (let move = 2; move <= 6; move += 1) rerender({ document: doc(`a = ${move}`), shown: null, gestureActive: true })
    expect(stored()).not.toContain('a = 6')
    vi.advanceTimersByTime(AUTOSAVE_INTERVAL_MS)
    expect(stored()).toContain('a = 6')
    rerender({ document: doc('a = 7'), shown: null, gestureActive: true })
    expect(stored()).toContain('a = 6')
    rerender({ document: doc('a = 7'), shown: null, gestureActive: false })
    expect(stored()).toContain('a = 7')
  })

  it('defers a change of the viewport alone, and writes a change of content at once', () => {
    vi.useFakeTimers()
    const { rerender, initial } = setup(null)
    const moved = panned(initial, 3)
    rerender({ document: moved, shown: null })
    expect(stored()).not.toContain('"centerX":3')
    vi.advanceTimersByTime(AUTOSAVE_INTERVAL_MS)
    expect(stored()).toContain('"centerX":3')
    rerender({ document: doc('a = 9'), shown: null })
    expect(stored()).toContain('a = 9')
  })

  it('writes what is pending when the page is hidden', () => {
    vi.useFakeTimers()
    const { rerender } = setup(null)
    rerender({ document: doc('a = 4'), shown: null, gestureActive: true })
    expect(stored()).not.toContain('a = 4')
    window.dispatchEvent(new Event('pagehide'))
    expect(stored()).toContain('a = 4')
  })
})
