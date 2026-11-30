import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

/*
 * The resizing of the expression panel, extracted from App.tsx (#359): its
 * width, by pointer and keyboard, clamped to the workspace, and the share of
 * its height that the open expression reference takes.
 */

export const MIN_PANEL_WIDTH = 240
/** Keeps the `.panel-resize` separator reachable at any panel width. */
export const PANEL_RESIZE_WIDTH = 6

/**
 * Share of the expression panel's height that the open expression reference
 * takes, a local view preference kept like the viewport lock (#259).
 */
const REFERENCE_HEIGHT_STORAGE_KEY = 'gamut.expressionReferenceHeight'
export const DEFAULT_REFERENCE_HEIGHT = 0.58
export const MIN_REFERENCE_HEIGHT = 0.25
export const MAX_REFERENCE_HEIGHT = 0.85
const REFERENCE_HEIGHT_STEP = 0.05

function clampedReferenceHeight(height: number): number {
  return Math.round(Math.min(MAX_REFERENCE_HEIGHT, Math.max(MIN_REFERENCE_HEIGHT, height)) * 100) / 100
}

function restoredReferenceHeight(): number {
  try {
    const stored = Number(window.localStorage.getItem(REFERENCE_HEIGHT_STORAGE_KEY) ?? Number.NaN)
    return Number.isFinite(stored) ? clampedReferenceHeight(stored) : DEFAULT_REFERENCE_HEIGHT
  } catch {
    return DEFAULT_REFERENCE_HEIGHT
  }
}

function persistReferenceHeight(height: number): void {
  try {
    window.localStorage.setItem(REFERENCE_HEIGHT_STORAGE_KEY, String(height))
  } catch {
    // The height still applies for this session when browser storage is unavailable.
  }
}

export type PanelResizeOptions = Readonly<{
  /** The workspace the panel shares with the canvas. */
  workspaceRef: RefObject<HTMLElement | null>
  /** The expression panel, whose height the reference shares. */
  expressionPanelRef: RefObject<HTMLElement | null>
  /** The measured workspace width, or 0 before the first measure. */
  workspaceWidth: number
  /** A temporary session reads no stored height. */
  temporary: boolean
  /** A temporary session writes none. */
  ephemeral: boolean
}>

export function usePanelResize({ workspaceRef, expressionPanelRef, workspaceWidth, temporary, ephemeral }: PanelResizeOptions) {
  const resizeDrag = useRef<Readonly<{ startX: number; startWidth: number }> | null>(
    null,
  )
  const [panelWidth, setPanelWidth] = useState(340)
  const maximumPanelWidth = Math.max(
    MIN_PANEL_WIDTH,
    (workspaceWidth || window.innerWidth) - PANEL_RESIZE_WIDTH,
  )
  const [referenceHeight, setReferenceHeight] = useState(() => temporary ? DEFAULT_REFERENCE_HEIGHT : restoredReferenceHeight())

  useEffect(() => {
    const resize = (clientX: number) => {
      const drag = resizeDrag.current
      if (!drag) return
      const maximum = Math.max(
        MIN_PANEL_WIDTH,
        (workspaceRef.current?.getBoundingClientRect().width ??
          window.innerWidth) - PANEL_RESIZE_WIDTH,
      )
      setPanelWidth(
        Math.max(
          MIN_PANEL_WIDTH,
          Math.min(maximum, drag.startWidth + clientX - drag.startX),
        ),
      )
    }
    const handlePointerMove = (event: PointerEvent) => resize(event.clientX)
    const handlePointerUp = () => {
      resizeDrag.current = null
      document.body.classList.remove('resizing-panel')
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      document.body.classList.remove('resizing-panel')
    }
  }, [workspaceRef])

  const beginPanelResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    resizeDrag.current = {
      startX: event.clientX,
      startWidth: panelWidth,
    }
    document.body.classList.add('resizing-panel')
    event.currentTarget.setPointerCapture?.(event.pointerId)
    event.preventDefault()
  }

  const resizePanelWithKeyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    let next = panelWidth
    if (event.key === 'ArrowLeft') next -= 16
    else if (event.key === 'ArrowRight') next += 16
    else if (event.key === 'Home') next = MIN_PANEL_WIDTH
    else if (event.key === 'End') next = maximumPanelWidth
    else return

    event.preventDefault()
    setPanelWidth(Math.max(MIN_PANEL_WIDTH, Math.min(maximumPanelWidth, next)))
  }

  /**
   * Widens the expression panel until the remaining canvas is as wide as it is
   * tall. The panel cap does not apply: squaring needs the exact width the
   * workspace geometry demands.
   */
  const squareCanvas = () => {
    const workspace = workspaceRef.current?.getBoundingClientRect()
    if (!workspace || workspace.width <= 0) return
    const available = workspace.width - PANEL_RESIZE_WIDTH
    setPanelWidth(
      Math.max(MIN_PANEL_WIDTH, Math.min(available, available - workspace.height)),
    )
  }

  const changeReferenceHeight = (height: number) => {
    const next = clampedReferenceHeight(height)
    setReferenceHeight(next)
    if (!ephemeral) persistReferenceHeight(next)
  }

  const resizeReferenceWithKeyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    changeReferenceHeight(referenceHeight + (event.key === 'ArrowUp' ? REFERENCE_HEIGHT_STEP : -REFERENCE_HEIGHT_STEP))
  }

  /** Dragging the handle shares the panel height between the list and the reference. */
  const beginReferenceResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    const panel = expressionPanelRef.current
    if (!panel || event.button !== 0) return
    event.preventDefault()
    const handle = event.currentTarget
    handle.setPointerCapture?.(event.pointerId)
    const band = panel.querySelector<HTMLElement>('.expression-panel-footer')?.offsetHeight ?? 0
    const heightAt = (clientY: number) => {
      const box = panel.getBoundingClientRect()
      return box.height > 0 ? (box.bottom - band - clientY) / box.height : referenceHeight
    }
    let latest = referenceHeight
    const move = (moveEvent: PointerEvent) => {
      latest = clampedReferenceHeight(heightAt(moveEvent.clientY))
      setReferenceHeight(latest)
    }
    const end = () => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', end)
      handle.removeEventListener('pointercancel', end)
      if (!ephemeral) persistReferenceHeight(latest)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', end)
    handle.addEventListener('pointercancel', end)
  }

  return {
    panelWidth,
    maximumPanelWidth,
    beginPanelResize,
    resizePanelWithKeyboard,
    squareCanvas,
    referenceHeight,
    resizeReferenceWithKeyboard,
    beginReferenceResize,
  }
}
