import { useEffect, useRef } from 'react'

type DiscardConfirmProps = Readonly<{
  /** The question, which names where the changes are not saved. */
  question: string
  /** The label of the destructive action: `Discard and open`. */
  confirmLabel: string
  onConfirm(): void
  /** Called by Cancel, Escape, or a press outside the dialog. */
  onCancel(): void
  className?: string
}>

/**
 * Asks before an action replaces a graph whose changes are not saved, with the
 * question and the actions of the library's confirmation, outside the library:
 * the long press on the logo (#489). Cancel takes the focus, so that a key
 * pressed by mistake keeps the changes.
 */
export function DiscardConfirm({ question, confirmLabel, onConfirm, onCancel, className }: DiscardConfirmProps) {
  const ref = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const cancel = useRef(onCancel)
  cancel.current = onCancel

  useEffect(() => {
    cancelRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      cancel.current()
    }
    // In the capture phase, as the appearance menu does: the canvas prevents
    // the default of its pointerdown.
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && ref.current?.contains(event.target)) return
      cancel.current()
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [])

  return (
    <div
      ref={ref}
      className={`library-confirm discard-confirm${className ? ` ${className}` : ''}`}
      role="alertdialog"
      aria-label="Confirm"
      aria-describedby="discard-confirm-question"
    >
      <p id="discard-confirm-question">{question}</p>
      <div className="library-confirm-actions">
        <button type="button" className="is-destructive" onClick={onConfirm}>{confirmLabel}</button>
        <button ref={cancelRef} type="button" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}
