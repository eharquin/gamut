import { useEffect, useId, useRef, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'

type DiscardConfirmProps = Readonly<{
  /** The title of the dialog: `Unsaved changes` unless given. */
  title?: string
  /**
   * The question, which names where the changes are not saved. Paragraphs
   * are separated by blank lines, and lines that start with `• ` are a list.
   */
  question: string
  /** The label of the destructive action: `Discard and open`. */
  confirmLabel: string
  onConfirm(): void
  /** Called by Cancel, Escape, or a press on the backdrop. */
  onCancel(): void
}>

type QuestionBlock = Readonly<{ kind: 'text'; text: string }> | Readonly<{ kind: 'list'; items: readonly string[] }>

/** A question as paragraphs and lists, in order: lines that start with `• ` make a list. */
function questionBlocks(question: string): readonly QuestionBlock[] {
  const blocks: QuestionBlock[] = []
  for (const paragraph of question.split('\n\n')) {
    for (const line of paragraph.split('\n')) {
      const last = blocks.at(-1)
      if (line.startsWith('• ')) {
        if (last?.kind === 'list') blocks[blocks.length - 1] = { kind: 'list', items: [...last.items, line.slice(2)] }
        else blocks.push({ kind: 'list', items: [line.slice(2)] })
      } else {
        blocks.push({ kind: 'text', text: line })
      }
    }
  }
  return blocks
}

/**
 * Asks before an action replaces a graph whose changes are not saved: in the
 * library, on the long press of the logo (#489) and for a pasted link (#477);
 * and before an algebra switch, with its own title (#582).
 * A modal dialog centered in the window, in front of everything, so that the
 * question cannot be missed (#526). Cancel takes the focus, so that a key
 * pressed by mistake keeps the changes; Tab stays in the dialog, and the focus
 * goes back where it was when the dialog closes, unless the action moved it.
 */
export function DiscardConfirm({ title = 'Unsaved changes', question, confirmLabel, onConfirm, onCancel }: DiscardConfirmProps) {
  const ref = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const cancel = useRef(onCancel)
  cancel.current = onCancel
  const titleId = useId()
  const questionId = useId()

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    cancelRef.current?.focus()
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      cancel.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      const focused = document.activeElement
      if (previous?.isConnected && (focused === null || focused === document.body)) previous.focus()
    }
  }, [])

  /** Keeps Tab between the buttons of the dialog. */
  const trapTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return
    const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    if (buttons.length === 0) return
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.shiftKey ? (index <= 0 ? buttons.length - 1 : index - 1) : (index + 1) % buttons.length
    event.preventDefault()
    buttons[next].focus()
  }

  return createPortal(
    <div
      className="modal-overlay"
      // A press on the backdrop, not in the dialog, cancels.
      onPointerDown={(event) => { if (event.target === event.currentTarget) cancel.current() }}
    >
      <div
        ref={ref}
        className="discard-confirm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={questionId}
        onKeyDown={trapTab}
      >
        <h2 id={titleId}>{title}</h2>
        <div id={questionId} className="discard-confirm-question">
          {questionBlocks(question).map((block, index) => block.kind === 'list'
            ? <ul key={index}>{block.items.map((item, at) => <li key={at}><code>{item}</code></li>)}</ul>
            : <p key={index}>{block.text}</p>)}
        </div>
        <div className="discard-confirm-actions">
          <button ref={cancelRef} type="button" onClick={onCancel}>Cancel</button>
          <button type="button" className="is-destructive" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
