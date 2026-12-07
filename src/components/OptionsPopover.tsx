import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

type OptionsPopoverProps = Readonly<{
  /** The accessible name of the trigger and of the dialog it opens. */
  label: string
  /** The trigger's icon, a 16 px SVG drawn with `currentColor`. */
  icon: ReactNode
  className?: string
  /** The control that takes the focus when the popover opens. */
  firstControlRef: RefObject<HTMLElement | null>
  children: ReactNode
}>

/**
 * A trigger and the popover of options it opens below it, at its right edge:
 * the focus moves to the first control, and Escape, or a press outside,
 * closes it; Escape gives the focus back to the trigger.
 */
export function OptionsPopover({ label, icon, className, firstControlRef, children }: OptionsPopoverProps) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const restoreFocusOnClose = useRef(false)

  useEffect(() => {
    if (!open) return
    const returnFocusTarget = triggerRef.current
    firstControlRef.current?.focus()
    const onPointerDown = (event: PointerEvent) => {
      if (wrapperRef.current?.contains(event.target as Node)) return
      restoreFocusOnClose.current = false
      setOpen(false)
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        restoreFocusOnClose.current = true
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
      if (restoreFocusOnClose.current) returnFocusTarget?.focus()
    }
  }, [open, firstControlRef])

  return (
    <div className={`settings-menu${className ? ` ${className}` : ''}`} ref={wrapperRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`settings-menu-button${open ? ' is-open' : ''}`}
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((current) => {
          restoreFocusOnClose.current = current
          return !current
        })}
      >
        {icon}
      </button>
      {open && (
        <div className="settings-menu-popover" role="dialog" aria-label={label}>
          {children}
        </div>
      )}
    </div>
  )
}

type SwitchRowProps = Readonly<{
  label: string
  checked: boolean
  inputRef?: React.Ref<HTMLInputElement>
  onChange(checked: boolean): void
}>

/** An option that is on or off, as a labelled switch. */
export function SwitchRow({ label, checked, inputRef, onChange }: SwitchRowProps) {
  return (
    <label className="settings-row">
      <span className="settings-row-label">{label}</span>
      <span className="settings-switch">
        <input
          ref={inputRef}
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="settings-switch-track" aria-hidden="true">
          <span className="settings-switch-thumb" />
        </span>
      </span>
    </label>
  )
}
