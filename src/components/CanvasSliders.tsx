import { useId, useRef, useState, type RefObject } from 'react'
import { colorRowLookup } from '../application/colorRows'
import type { AlgebraEngine } from '../algebra/algebraEngine'
import type { EvaluatedDocumentItem } from '../application/evaluateDocument'
import { evaluateScalarControl, type ScalarControlEvaluation } from '../application/evaluateScalarControl'
import type { DocumentCommand } from '../document/documentCommands'
import type { HistoryAction } from '../document/documentHistory'
import type { ExpressionAppearance } from '../document/expressionDocument'
import { DEFAULT_SCALAR_CONTROL, type ScalarPlayback } from '../hooks/useScalarPlayback'
import { declaredName } from '../language/declaredName'
import { directScalarEdit } from '../language/directScalarEdit'
import { formatDisplayNumber } from '../presentation/formatNumber'
import { resolveItemAppearance } from './appearancePalette'
import { ScalarSliderControl } from './ScalarSliderControl'

type CanvasSlidersProps = Readonly<{
  evaluatedItems: readonly EvaluatedDocumentItem[]
  /** The appearance each row stores; a folder does not overwrite this setting. */
  appearanceOf(itemId: string): ExpressionAppearance | undefined
  scalarControlEvaluations: ReadonlyMap<string, ScalarControlEvaluation>
  engine: AlgebraEngine
  decimalPlaces: number
  playback: Pick<ScalarPlayback, 'start' | 'stop' | 'forgetPaused' | 'isPlaying'>
  executeCommand(command: DocumentCommand, coalesceKey?: string): void
  dispatchHistory(action: HistoryAction): void
  /**
   * Takes a slider off the canvas (#479), as unchecking *Slider on the canvas*
   * does; absent where the sliders cannot be taken off, in an embedded scene.
   */
  onRemove?(itemId: string): void
  /** The canvas, which takes the focus when the last slider is taken off. */
  canvasRef?: RefObject<SVGSVGElement | null>
}>

/** A number as the language writes a literal: `0.25`, `-3`, `.5`, `1e-3`. */
const NUMERIC_LITERAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/

/**
 * The value after `t =` on a canvas slider (#478): a click, Enter or F2 turns
 * it into a field holding the literal of the row, selected. Enter or leaving
 * the field writes it as the row's slider does, as one history step; Escape
 * restores it. A text that is not a finite number is refused in place.
 */
function CanvasSliderValue({ name, literal, shown, onOpen, onCommit }: Readonly<{
  name: string
  /** The literal as the row writes it. */
  literal: string
  /** The value as the canvas shows it, at the display precision. */
  shown: string
  onOpen(): void
  onCommit(value: number): void
}>) {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const errorId = useId()
  const open = () => {
    onOpen()
    setError(null)
    setDraft(literal)
  }
  const close = (focusButton: boolean) => {
    setDraft(null)
    setError(null)
    if (focusButton) requestAnimationFrame(() => buttonRef.current?.focus())
  }
  /** Writes the draft, or refuses it and keeps the field open; returns whether it closed. */
  const commit = (focusButton: boolean): boolean => {
    const text = (draft ?? '').trim()
    const value = Number(text)
    if (!NUMERIC_LITERAL.test(text) || !Number.isFinite(value)) {
      setError(`Enter a number for ${name}.`)
      return false
    }
    if (text !== literal) onCommit(value)
    close(focusButton)
    return true
  }
  if (draft === null) {
    return (
      <button
        ref={buttonRef}
        type="button"
        className="canvas-slider-value"
        aria-label={`Value of ${name}, ${shown}. Edit`}
        title="Click to type a value (F2)"
        onClick={open}
        onKeyDown={(event) => {
          if (event.key !== 'F2') return
          event.preventDefault()
          open()
        }}
      >{shown}</button>
    )
  }
  return (
    <>
      <input
        className="canvas-slider-value-field"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        aria-label={`Value of ${name}`}
        aria-invalid={error !== null}
        aria-describedby={error ? errorId : undefined}
        value={draft}
        size={Math.max(4, draft.length + 1)}
        ref={(element) => {
          // Opened, the field holds the value selected.
          if (element && document.activeElement !== element) { element.focus(); element.select() }
        }}
        onChange={(event) => { setDraft(event.target.value); setError(null) }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); commit(true) }
          else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true) }
        }}
        // Leaving the field writes it; a refused text is dropped, the row keeps its value.
        onBlur={() => { if (!commit(false)) close(false) }}
      />
      {error && <span id={errorId} className="canvas-slider-value-error" role="alert">{error}</span>}
    </>
  )
}

/**
 * The sliders of the scalars whose appearance asks for them on the canvas,
 * stacked in the bottom-left corner in document order. Each one drives its
 * scalar like the slider of its row, play included; its interval is edited
 * in the row.
 */
export function CanvasSliders({
  evaluatedItems,
  appearanceOf,
  scalarControlEvaluations,
  engine,
  decimalPlaces,
  playback,
  executeCommand,
  dispatchHistory,
  onRemove,
  canvasRef,
}: CanvasSlidersProps) {
  const cardRefs = useRef(new Map<string, HTMLDivElement>())
  const sliders = evaluatedItems.flatMap((entry, index) => {
    const appearance = appearanceOf(entry.item.id)
    if (!appearance?.sliderInCanvas) return []
    const { evaluation } = entry
    // Like the row's slider, it acts only on a declared numeric literal.
    if (evaluation?.status !== 'valid' || evaluation.valueType !== 'single' ||
        evaluation.entity.kind !== 'scalar') return []
    const scalarEdit = directScalarEdit(entry.item.source)
    if (!scalarEdit) return []
    return [{ entry, index, appearance, scalarEdit }]
  })
  if (sliders.length === 0) return null
  /** Takes a slider off, then gives the focus to the next one, else the previous one, else the canvas. */
  const remove = (itemId: string) => {
    const ids = sliders.map(({ entry }) => entry.item.id)
    const index = ids.indexOf(itemId)
    const neighbor = ids[index + 1] ?? ids[index - 1] ?? null
    if (playback.isPlaying(itemId)) playback.stop(itemId)
    onRemove?.(itemId)
    requestAnimationFrame(() => {
      const card = neighbor === null ? null : cardRefs.current.get(neighbor)
      // Its slider, or its first control when the slider is disabled.
      const target = card?.querySelector<HTMLElement>('input[type="range"]:not(:disabled)') ??
        card?.querySelector<HTMLElement>('button:not(:disabled)')
      if (target) target.focus()
      else canvasRef?.current?.focus()
    })
  }
  return (
    <div
      className="canvas-sliders"
      role="group"
      aria-label="Canvas sliders"
      // A press on a slider is not a press on the canvas, which would pan it.
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      {sliders.map(({ entry, index, appearance, scalarEdit }) => {
        const { item } = entry
        const name = declaredName(item.source) ?? `Scalar ${index + 1}`
        const { color } = resolveItemAppearance(appearance, 'Scalar', name, colorRowLookup(evaluatedItems))
        const control = item.control ?? DEFAULT_SCALAR_CONTROL
        const controlEvaluation = scalarControlEvaluations.get(item.id) ??
          evaluateScalarControl(control, evaluatedItems, engine, scalarEdit.value)
        return (
          <div
            key={item.id}
            className="canvas-slider"
            ref={(element) => {
              if (element) cardRefs.current.set(item.id, element)
              else cardRefs.current.delete(item.id)
            }}
          >
            <ScalarSliderControl
              item={item}
              position={index + 1}
              objectName={name}
              color={color}
              scalarEdit={scalarEdit}
              control={control}
              controlEvaluation={controlEvaluation}
              isPlaying={playback.isPlaying(item.id)}
              playback={playback}
              decimalPlaces={decimalPlaces}
              executeCommand={executeCommand}
              dispatchHistory={dispatchHistory}
              placement="canvas"
            >
              <span className="canvas-slider-name">
                <span>{name}</span> = <CanvasSliderValue
                  name={name}
                  literal={item.source.slice(scalarEdit.span.start, scalarEdit.span.end)}
                  shown={formatDisplayNumber(scalarEdit.value, decimalPlaces)}
                  // Typing a value stops the playback, as editing the row does.
                  onOpen={() => { if (playback.isPlaying(item.id)) playback.stop(item.id) }}
                  onCommit={(value) => {
                    dispatchHistory({ type: 'boundary' })
                    executeCommand({ kind: 'set-scalar-value', itemId: item.id, value })
                    dispatchHistory({ type: 'boundary' })
                  }}
                />
                {onRemove && (
                  <button
                    type="button"
                    className="canvas-slider-remove"
                    aria-label={`Remove the slider of ${name} from the canvas`}
                    title={`Remove the slider of ${name} from the canvas`}
                    onClick={() => remove(item.id)}
                  >×</button>
                )}
              </span>
            </ScalarSliderControl>
          </div>
        )
      })}
    </div>
  )
}
