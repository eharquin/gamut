import { pastedRows, type PastedRows } from '../application/pastedLines'
import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import type { AlgebraEngine } from '../algebra/algebraEngine'
import type { ItemAppearanceSources } from '../application/evaluateAppearanceSources'
import type { EvaluatedDocumentItem } from '../application/evaluateDocument'
import { elementPath } from '../domain/languageValue'
import { evaluateScalarControl, type ScalarControlEvaluation } from '../application/evaluateScalarControl'
import { effectiveNormalization, measuredNorm, normalizationModes, normalizeItemValue } from '../application/normalization'
import { DEFAULT_SCALAR_CONTROL, type ScalarPlayback } from '../hooks/useScalarPlayback'
import type { DocumentCommand } from '../document/documentCommands'
import type { HistoryAction } from '../document/documentHistory'
import type {
  ExpressionAppearance,
  ExpressionDocument,
  ExpressionItem,
} from '../document/expressionDocument'
import { appearanceKind, type AnyInterpretation } from '../geometry/interpretation'
import { type FrameDisplay } from '../presentation/displayFrame'
import { colorRowChoices, colorRowLookup } from '../application/colorRows'
import { colorRowSource } from '../application/colorSpace'
import { colorComponents, cssColor, cssColorStrip, inspectColor, type ColorFunctionName, type OwnedColor } from '../domain/color'
import { declaredName } from '../language/declaredName'
import { directScalarEdit } from '../language/directScalarEdit'
import {
  formatDisplayMultivector,
  formatDisplayNumber,
  formatDisplayValue,
} from '../presentation/formatNumber'
import { listPrimitiveTypes, pointListVertices } from '../visualization/layout'
import { AppearancePopover } from './AppearancePopover'
import { resolveItemAppearance } from './appearancePalette'
import { NormalizationPopover } from './NormalizationPopover'
import { NoteEditor } from './NoteEditor'
import { ScalarSliderControl } from './ScalarSliderControl'
import { FOLDER_TRIGGER, NOTE_TRIGGER, type SourceEditor } from './sourceEditor'
import { GamutIcon } from './icons/GamutIcon'

/** The row's normalization modes, by stored value; off is no mode (#185). */
const NORMALIZATION_TEXT = { off: 'off', natural: 'auto', euclidean: 'norm', ideal: 'inorm' } as const
const NORM_NAME = { euclidean: 'the Euclidean norm', ideal: 'the ideal norm', weight: 'the weight' } as const

/** The element registries and popover anchors that rows share with the panel. */

/** A value longer than this gets its full-text title on hover only (#390). */
const VALUE_TITLE_INLINE_LIMIT = 200

export type ExpressionRowRefs = Readonly<{
  /** Each row's article, for reordering and focus restoration. */
  expressionRowRefs: RefObject<Map<string, HTMLElement>>
  /** Each row's source editor, focused after creation, deletion, undo and redo. */
  inputRefs: RefObject<Map<string, SourceEditor>>
  /** Each row's norm button; a choice whose button is gone is closed. */
  normalizationToggleRefs: RefObject<Map<string, HTMLButtonElement>>
  /** The swatch that opened the appearance menu. */
  appearanceAnchorRef: RefObject<HTMLButtonElement | null>
  /** The norm button that opened the normalization choice. */
  normalizationAnchorRef: RefObject<HTMLButtonElement | null>
}>

/** What a row asks of the document session and of the panel around it. */
export type ExpressionRowActions = Readonly<{
  executeCommand(command: DocumentCommand, coalesceKey?: string): void
  dispatchHistory(action: HistoryAction): void
  /** Records the editor and selection that undo and redo return to. */
  rememberEditorFocus(element: SourceEditor): void
  /** Keyboard handling of the source editor: insertion, deletion, navigation. */
  handleItemKeyDown(event: KeyboardEvent<SourceEditor>, item: ExpressionItem, index: number): void
  insertExpression(anchorId: string, placement: 'before' | 'after'): void
  removeExpression(itemId: string): void
  beginRowReorder(event: ReactPointerEvent<HTMLButtonElement>, itemId: string): void
  reorderRowWithKeyboard(event: KeyboardEvent<HTMLButtonElement>, itemId: string): void
  /** Makes a folder of the row, named by `name`. */
  convertRowToFolder(itemId: string, name: string): void
  /** Writes the rows of a pasted block from this row on, in one step (#336). */
  pasteRows(itemId: string, pasted: PastedRows): void
  /** Focus entering or leaving the row. */
  focusRow(itemId: string): void
  blurRow(itemId: string): void
  /** The pointer entering or leaving the row. */
  hoverRow(itemId: string): void
  leaveRow(itemId: string): void
  toggleAppearance(itemId: string): void
  closeAppearance(): void
  toggleNormalizationChoice(itemId: string): void
  closeNormalizationChoice(): void
  toggleListExpanded(itemId: string): void
  /** Copies the row with its appearance to the clipboard (#465). */
  copyRow(itemId: string): void
}>

const COMPONENT_NAMES: Readonly<Record<ColorFunctionName, readonly [string, string, string]>> = {
  rgb: ['Red', 'Green', 'Blue'],
  hsv: ['Hue (rad)', 'Saturation', 'Value'],
  hsl: ['Hue (rad)', 'Saturation', 'Lightness'],
}

/**
 * What the appearance menu of a color row shows (#381): its color, its
 * components in the space it is written in, read only, and that space, which
 * the menu may rewrite. Numbers are converted, keeping the color; expressions
 * are kept and only the function is renamed, so that they stay live.
 */
function colorValueMenu(
  source: string,
  value: OwnedColor,
  decimalPlaces: number,
  /** `coalesce` merges the writes of one picker gesture into one undo entry. */
  writeSource: (source: string, coalesce?: boolean) => void,
) {
  const written = colorRowSource(source)
  const space = written.kind === 'other' ? 'rgb' : written.space
  const components = colorComponents(value, space)
  return {
    color: cssColor(value),
    space,
    components: COMPONENT_NAMES[space].map((name, index) => ({
      name, text: formatDisplayNumber(components[index], decimalPlaces),
    })),
    fixedBecause: written.kind === 'other' ? 'It names another color row: change the space of that row.' : null,
    spaceTitle: (target: ColorFunctionName) => written.kind === 'expressions'
      ? `Keep the components and read them as ${target}(…)`
      : `Write the color as ${target}(…)`,
    onSpaceChange: (target: ColorFunctionName) => {
      if (written.kind === 'numbers') writeSource(written.rewrite(target, value, decimalPlaces))
      else if (written.kind === 'expressions') writeSource(written.rename(target))
    },
    value,
    // The palette and the picker write numbers in the same space; they would
    // erase expressions, and an alias has none.
    setColor: (color: OwnedColor) => {
      if (written.kind === 'numbers') writeSource(written.rewrite(space, color, decimalPlaces))
    },
    picker: {
      components: written.kind === 'numbers' ? written.components : components,
      names: COMPONENT_NAMES[space],
      disabledBecause: written.kind === 'numbers' ? null
        : written.kind === 'expressions'
          ? 'Its components are expressions: edit them in the expression.'
          : 'It names another color row: pick the color of that row.',
      onChange: (next: readonly [number, number, number]) => {
        if (written.kind === 'numbers') writeSource(written.write(next, decimalPlaces), true)
      },
    },
  }
}

type ExpressionRowProps = Readonly<{
  entry: EvaluatedDocumentItem
  index: number
  /** Every evaluated item, which the bounds of a scalar control may reference. */
  evaluatedItems: readonly EvaluatedDocumentItem[]
  /** The evaluation of the item's stored control, absent when it has none. */
  scalarControlEvaluation: ScalarControlEvaluation | undefined
  /** The appearance the row is drawn with: its own, or the one a folder overwrites. */
  appearance: ExpressionAppearance | undefined
  /** The folder whose appearance overwrites that of the row, which then has no menu of its own. */
  appearanceSetBy?: string
  /** The folders that overwrite the row's color and the settings of its kind, by name, whose sections its menu disables (#376). */
  appearanceLocks?: Readonly<{ color?: string; style?: string }>
  appearanceSources: ItemAppearanceSources
  engine: AlgebraEngine
  interpretation: AnyInterpretation
  display: ExpressionDocument['view']['display']
  /** The display frame values are written in, or `null` for the canonical basis (ALG-038). */
  displayFrame?: FrameDisplay | null
  /** The document has no visualizer: appearance is kept but dormant. */
  noViz: boolean
  /** A drag on the canvas can move the object: its row offers to hold it in place. */
  draggableAvailable: boolean
  reducedMotion: boolean
  dropBefore: boolean
  dropAfter: boolean
  listExpanded: boolean
  appearanceOpen: boolean
  /** This row's normalization choice is the open one. */
  normalizationChoiceActive: boolean
  /** Whether this row's scalar is playing, read by the panel at render. */
  isPlaying: boolean
  /** The playback actions a row starts, stops or resets. */
  playback: Pick<ScalarPlayback, 'start' | 'stop' | 'forgetPaused'>
  refs: ExpressionRowRefs
  actions: ExpressionRowActions
}>

/**
 * One row of the expression panel: the source editor with its visibility,
 * appearance and normalization controls, the value or diagnostics, the scalar
 * slider with playback and interval, the list inspection, and the position.
 */
/** The parts of a row that hold no control and no text: a press there edits the row (#593). */
const ROW_BLANK_PARTS = [
  '.expression-input-row', '.expression-actions', '.expression-action-spacer',
  '.expression-status-pastille', '.expression-body', '.expression-editor-row',
].join(', ')

export function ExpressionRow({
  entry: { item, position, evaluation, positionEvaluation },
  index,
  evaluatedItems,
  scalarControlEvaluation,
  appearance,
  appearanceSetBy,
  appearanceLocks,
  appearanceSources,
  engine,
  interpretation,
  display,
  displayFrame = null,
  noViz,
  draggableAvailable,
  reducedMotion,
  dropBefore,
  dropAfter,
  listExpanded,
  appearanceOpen,
  normalizationChoiceActive,
  isPlaying,
  playback,
  refs: {
    expressionRowRefs,
    inputRefs,
    normalizationToggleRefs,
    appearanceAnchorRef,
    normalizationAnchorRef,
  },
  actions: {
    executeCommand,
    dispatchHistory,
    rememberEditorFocus,
    handleItemKeyDown,
    insertExpression,
    removeExpression,
    beginRowReorder,
    reorderRowWithKeyboard,
    convertRowToFolder,
    pasteRows,
    focusRow,
    blurRow,
    hoverRow,
    leaveRow,
    toggleAppearance,
    closeAppearance,
    toggleNormalizationChoice,
    closeNormalizationChoice,
    toggleListExpanded,
    copyRow,
  },
}: ExpressionRowProps) {
  const annotation = item.kind === 'annotation'
  // A row that changes kind gets another editor element: the new one takes
  // the focus and the caret that the conversion asked for.
  const pendingCaret = useRef<number | null>(null)
  useLayoutEffect(() => {
    const caret = pendingCaret.current
    pendingCaret.current = null
    const editor = inputRefs.current.get(item.id)
    if (caret === null || !editor) return
    editor.focus()
    editor.setSelectionRange(caret, caret)
    rememberEditorFocus(editor)
    // Runs when the kind changes only.
  }, [annotation]) // eslint-disable-line react-hooks/exhaustive-deps
  const feedbackId = `expression-feedback-${item.id}`
  const inputId = `expression-source-${item.id}`
  const invalid = evaluation?.status === 'invalid'
  const invalidPosition =
    positionEvaluation?.status === 'invalid'
  const supportsPosition =
    evaluation?.status === 'valid' &&
    evaluation.valueType === 'single' &&
    interpretation.supportsPosition(evaluation.entity)
  const supportsNormalization =
    evaluation?.status === 'valid' &&
    evaluation.valueType === 'single' &&
    evaluation.entity.kind !== 'scalar'
  const normalizationUnavailable =
    supportsNormalization &&
    item.normalization !== undefined &&
    normalizeItemValue(item.normalization, evaluation.value, engine, interpretation).status === 'unavailable'
  // The norm the mode applies, named in the norm button's tooltip (#185).
  const unitNorm = supportsNormalization
    ? measuredNorm(item.normalization, evaluation.value, engine, interpretation)
    : null
  // A mode the algebra does not offer, from an imported document, reads as auto.
  const normalizationMode = effectiveNormalization(item.normalization, engine)
  const normalizationText = NORMALIZATION_TEXT[normalizationMode ?? 'off']
  const normalizationChoiceOpen = supportsNormalization && normalizationChoiceActive
  const normalizationOptions = normalizationModes(engine)
  // With more than off and auto, the norm button opens a choice.
  const normalizationChoice = normalizationOptions.length > 2
  const kind = evaluation?.status === 'valid'
    ? evaluation.valueType === 'list'
      ? evaluation.value.groups
        ? `List (${evaluation.value.groups.length} ${evaluation.value.groups.length === 1 ? 'list' : 'lists'}, ${evaluation.value.elements.length} ${evaluation.value.elements.length === 1 ? 'element' : 'elements'})`
        : `List (${evaluation.value.elements.length})`
      : evaluation.valueType === 'color'
        ? 'Color'
        : evaluation.valueType === 'colors'
          ? `Colors (${evaluation.value.colors.length})`
          : interpretation.describe(evaluation.entity)
    : 'Object'
  // The kind the row is styled as, which may differ from the kind it shows:
  // a CGA circle takes the settings of a line.
  const styleKind = evaluation?.status === 'valid' && evaluation.valueType === 'single'
    ? appearanceKind(interpretation, evaluation.entity)
    : kind
  const drawable = evaluation?.status === 'valid' &&
    (evaluation.valueType === 'list'
      ? evaluation.elements.some((element) => element.primitive)
      : evaluation.primitive !== null)
  const {
    visible,
    styleId,
    color,
    labelVisible,
    label,
    displayLabel,
    draggable,
    sliderInCanvas,
    colorItemId,
    colorError,
    elementColors,
  } = resolveItemAppearance(
    appearance,
    styleKind,
    declaredName(item.source),
    colorRowLookup(evaluatedItems),
    evaluation?.status === 'valid' && evaluation.valueType === 'list' ? evaluation.value.elements.length : undefined,
  )
  // A label with `${…}` insertions is named by the text it shows.
  const labelText = appearanceSources.label
  const objectName = annotation ? `Comment ${position}` : labelText?.text ?? displayLabel ?? kind
  const labelErrorId = `label-error-${item.id}`
  const noteTextId = `annotation-text-${item.id}`
  // Every object that can have a label shows its switch under the
  // expression; the text field follows while the label is shown (#226).
  const labelRowShown = drawable && evaluation?.status === 'valid' &&
    evaluation.valueType !== 'list'
  const labelFieldShown = labelRowShown && labelVisible
  const valid = evaluation?.status === 'valid'
  const approximated = valid && evaluation.valueType === 'single' &&
    evaluation.entity.kind !== 'mixed-multivector' &&
    evaluation.entity.approximated
  const scalar = valid && evaluation.valueType === 'single' &&
    evaluation.entity.kind === 'scalar'
  const scalarEdit = scalar ? directScalarEdit(item.source) : null
  // A control only acts on a declared numeric literal. On a computed
  // scalar the stored control stays dormant in the document and
  // returns with the literal.
  const effectiveControl = scalarEdit
    ? item.control ?? DEFAULT_SCALAR_CONTROL
    : undefined
  const controlEvaluation = effectiveControl
    ? scalarControlEvaluation ?? evaluateScalarControl(
        effectiveControl, evaluatedItems, engine, scalarEdit?.value ?? null,
      )
    : null
  const scalarControlAvailable = effectiveControl !== undefined
  const empty = item.source.trim() === ''
  const listDetailsId = `list-details-${item.id}`

  // A slider row shows its kind and value first, then the slider under them.
  const sliderShown = Boolean(scalar && effectiveControl?.mode === 'slider' && controlEvaluation)
  // A color row's swatch and kind are its color; its swatch is a rounded
  // square instead of the round swatch of its style (#381).
  const colorValue = evaluation?.status === 'valid' && evaluation.valueType === 'color'
    ? cssColor(evaluation.value)
    : null
  // A list of colors shows them as a strip of swatches (#415).
  const colorStrip = evaluation?.status === 'valid' && evaluation.valueType === 'colors'
    ? cssColorStrip(evaluation.value.colors)
    : null
  // A list object colored element by element shows its colors in its
  // swatch, as a strip across it (#415).
  const elementStrip = elementColors ? cssColorStrip(elementColors) : null
  const kindLabel = (
    <span className="object-kind" style={{ color: colorStrip || elementStrip ? undefined : colorValue ?? color }}>
      {kind}
      {/* The description ("at (1, 2)", "direction (0, 1)") is read out, not shown. */}
      {evaluation?.status === 'valid' && evaluation.valueType === 'single' &&
        interpretation.detail(evaluation.entity) && (
        <span className="visually-hidden"> {interpretation.detail(evaluation.entity)}</span>
      )}
      {approximated && (
        <span
          className="approximated-indicator"
          title="A negligible coefficient was ignored when classifying this object"
        >
          <span aria-hidden="true">≈</span>
          <span className="visually-hidden">
            {' '}(approximated; a negligible coefficient was ignored)
          </span>
        </span>
      )}
    </span>
  )
  // With residue hidden, the display omits what the classification ignored (#68).
  const residue = display.showApproximatedResidue ? null : interpretation.residue
  // Only a value shown is formatted (#390): a hidden value, or a collapsed
  // panel, which hides values too, formats nothing.
  const displayedValue = evaluation?.status === 'valid' && display.valuesVisible
    ? formatDisplayValue(evaluation.value, display.decimalPlaces, residue, displayFrame)
    : ''
  // A value cut short at the end of its line shows in full on hover. A long
  // one, such as a list of hundreds of points, gets its title on hover only,
  // not on every frame of a drag (#390).
  const inlineTitle = displayedValue.length <= VALUE_TITLE_INLINE_LIMIT
  const swatchFill = {
    className: `appearance-swatch-fill${colorValue ? ' is-color-value' : ''}${colorStrip ? ' is-color-list' : ''}`,
    style: colorStrip ?? elementStrip ? { backgroundImage: colorStrip ?? elementStrip! } : { backgroundColor: colorValue ?? color },
  }
  const valueOutput = evaluation?.status === 'valid' && (display.valuesVisible ? (
    <output
      title={inlineTitle ? displayedValue : undefined}
      onPointerEnter={inlineTitle ? undefined : (event) => { event.currentTarget.title = displayedValue }}
    >{displayedValue}</output>
  ) : (
    // A hidden value is announced as hidden, never read out (#191).
    <span className="visually-hidden">Value hidden</span>
  ))
  // The norm button ends the value's line; its choice opens in a popover anchored to it.
  const normControl = supportsNormalization && (
    <span className="normalize-control">
      <button
        ref={(element) => {
          if (element) normalizationToggleRefs.current.set(item.id, element)
          else normalizationToggleRefs.current.delete(item.id)
        }}
        type="button"
        className={`normalize-toggle${item.normalization ? ' active' : ''}`}
        aria-label={`Normalization: ${normalizationText}`}
        // With one norm (VGA) the button switches off and auto
        // directly; with norm and inorm (PGA) it opens the choice.
        aria-pressed={normalizationChoice ? undefined : Boolean(normalizationMode)}
        aria-expanded={normalizationChoice ? normalizationChoiceOpen : undefined}
        aria-haspopup={normalizationChoice ? 'dialog' : undefined}
        title={!normalizationMode
          ? 'Not normalized'
          : normalizationUnavailable
            ? 'Normalization unavailable: the value is unchanged'
            : `Normalized by ${NORM_NAME[unitNorm!]}${normalizationMode === 'natural' ? ' (automatic)' : ''}`}
        onClick={(event) => {
          if (!normalizationChoice) {
            executeCommand({
              kind: 'update-normalization', itemId: item.id,
              normalization: normalizationMode ? undefined : 'natural',
            })
            return
          }
          normalizationAnchorRef.current = event.currentTarget
          toggleNormalizationChoice(item.id)
        }}
      >{item.normalization ? normalizationText : 'norm'}</button>
    </span>
  )
  const feedback = evaluation || positionEvaluation ? (
    <div
      id={feedbackId}
      className="expression-feedback"
      role={invalid || invalidPosition ? 'alert' : 'status'}
    >
      {evaluation?.status === 'valid' ? (
        <>
          {/* The kind, followed by the value in a read-only field and the norm button. */}
          <div className="expression-kind-line">
          {evaluation.valueType === 'list' ? (
            <button
              type="button"
              className="list-inspection-toggle object-kind"
              style={{ color }}
              aria-expanded={listExpanded}
              aria-controls={listDetailsId}
              onClick={() => toggleListExpanded(item.id)}
            >
              <span aria-hidden="true">{listExpanded ? '▾' : '▸'}</span>
              {kind}
            </button>
          ) : (
            kindLabel
          )}
          {valueOutput}
          {normControl}
          </div>
          {normalizationUnavailable && <>
            <span className="feedback-label">Normalization unavailable</span>
            <span>This multivector has zero {
              item.normalization === 'natural' ? 'natural norm'
                : item.normalization === 'ideal' ? 'ideal norm' : 'Euclidean norm'
            } and was left unchanged.</span>
          </>}
        </>
      ) : evaluation?.status === 'function' ? (
        // A declared function has no value: its signature stands for it (#340).
        <div className="expression-kind-line">
          <span className="object-kind">Function</span>
          <code className="function-signature">{evaluation.signature}</code>
        </div>
      ) : evaluation?.status === 'invalid' ? (
        <>
          <span className="feedback-label">
            {evaluation.diagnostic.code}
          </span>
          <span>{evaluation.diagnostic.message}</span>
          <span className="source-location">
            Source characters{' '}
            {evaluation.diagnostic.span.start + 1}–
            {Math.max(
              evaluation.diagnostic.span.start + 1,
              evaluation.diagnostic.span.end,
            )}
          </span>
        </>
      ) : null}
      {positionEvaluation?.status === 'invalid' && (
        <>
          <span className="feedback-label">
            {positionEvaluation.diagnostic.code}
          </span>
          <span>{positionEvaluation.diagnostic.message}</span>
          <span className="source-location">
            Position characters{' '}
            {positionEvaluation.diagnostic.span.start + 1}–
            {Math.max(
              positionEvaluation.diagnostic.span.start + 1,
              positionEvaluation.diagnostic.span.end,
            )}
          </span>
        </>
      )}
    </div>
  ) : null

  return (
    <article
      ref={(element) => {
        if (element) expressionRowRefs.current.set(item.id, element)
        else expressionRowRefs.current.delete(item.id)
      }}
      onFocus={(event) => {
        // A control pressed with the pointer (the slider) does not focus the row.
        if (event.target instanceof HTMLElement && event.target.dataset.pointerFocus !== undefined) return
        focusRow(item.id)
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          blurRow(item.id)
      }}
      onMouseDown={(event) => {
        // A press on the blank parts of the row, not on one of its controls or
        // its text, goes to the row's editor, with the caret at the end (#593).
        if (event.button !== 0 || !(event.target instanceof Element)) return
        if (event.target !== event.currentTarget && !event.target.matches(ROW_BLANK_PARTS)) return
        const editor = inputRefs.current.get(item.id)
        if (!editor) return
        event.preventDefault()
        editor.focus()
        editor.setSelectionRange(editor.value.length, editor.value.length)
        rememberEditorFocus(editor)
      }}
      onPointerEnter={() => hoverRow(item.id)}
      onPointerLeave={() => leaveRow(item.id)}
      className={`expression-item${visible || noViz || annotation ? '' : ' is-hidden'}${
        empty ? ' is-empty-expression' : ''
      }${annotation ? ' is-annotation' : ''}${dropBefore ? ' drop-before' : ''}${dropAfter ? ' drop-after' : ''} ${
        invalid || invalidPosition ? 'has-error' : ''
      }`}
    >
      <button
        type="button"
        className="reorder-handle"
        aria-label={`Reorder ${objectName}. Alt plus arrow keys to move.`}
        onPointerDown={(event) => beginRowReorder(event, item.id)}
        onKeyDown={(event) => reorderRowWithKeyboard(event, item.id)}
      >
      </button>
      <div className="expression-input-row">
        <div className="expression-actions">
          {/* Above the swatch: whether a drag on the canvas moves the object. */}
          {draggableAvailable && valid && (
              <button
                type="button"
                className={`drag-toggle${draggable ? '' : ' is-held'}`}
                aria-label={`Drag ${objectName} on the canvas`}
                aria-pressed={draggable}
                title={draggable ? 'Draggable: click to hold in place' : 'Held in place: click to make draggable'}
                onClick={() => executeCommand({
                  kind: 'update-appearance', itemId: item.id, appearance: { draggable: !draggable },
                })}
              >
                <svg className="drag-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M8 2v12M2 8h12M6.2 3.8 8 2l1.8 1.8M6.2 12.2 8 14l1.8-1.8M3.8 6.2 2 8l1.8 1.8M12.2 6.2 14 8l-1.8 1.8" />
                  {!draggable && <path className="drag-icon-slash" d="M2.5 13.5 13.5 2.5" />}
                </svg>
              </button>
          )}
          {valid && !draggableAvailable && (
            <span className="expression-action-spacer" aria-hidden="true" />
          )}
          {valid && noViz ? (
              // Appearance is kept in the document but dormant
              // without a canvas: the swatch only shows the color.
              <span className="appearance-swatch is-dormant" aria-hidden="true">
                <span {...swatchFill} />
              </span>
          ) : valid && appearanceSetBy !== undefined ? (
              // The folder overwrites the appearance: it is changed in the folder's menu.
              <span className="appearance-swatch is-dormant" title={`Appearance set by the folder ${appearanceSetBy}`}>
                <span {...swatchFill} />
                <span className="visually-hidden">Appearance set by the folder {appearanceSetBy}</span>
              </span>
          ) : valid ? (
              <button
                type="button"
                className="appearance-swatch"
                aria-label={`Open ${kind} menu for ${objectName}`}
                title={`Appearance of ${objectName}`}
                aria-haspopup="dialog"
                aria-expanded={appearanceOpen}
                // A click opens the menu without focusing the row; the menu
                // then returns the focus to the swatch only if it had it.
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.stopPropagation()
                  appearanceAnchorRef.current = event.currentTarget
                  toggleAppearance(item.id)
                }}
              >
                <span {...swatchFill} aria-hidden="true" />
              </button>
          ) : evaluation?.status === 'function' ? (
            // A declared function is valid but draws nothing: no swatch, no error.
            <span className="expression-action-spacer" aria-hidden="true" />
          ) : !annotation && !empty && (
            // A note has no status, nor has an empty row, which may yet become an
            // expression, a note or a folder: their column stays, so that their
            // text lines up with the sources.
            <span className="expression-status-pastille is-error" aria-hidden="true" />
          )}
        </div>
        <div className="expression-body">
          <div className="expression-editor-row">
            {annotation ? (
              <NoteEditor
                id={inputId}
                textId={noteTextId}
                position={position}
                source={item.source}
                editorRef={(element) => {
                  if (element) inputRefs.current.set(item.id, element)
                  else if (inputRefs.current.get(item.id) instanceof HTMLTextAreaElement) inputRefs.current.delete(item.id)
                }}
                onChange={(source) => executeCommand({ kind: 'update-source', itemId: item.id, source }, `source:${item.id}`)}
                onConvertToExpression={() => {
                  pendingCaret.current = 0
                  // An expression is one line.
                  executeCommand({ kind: 'set-item-kind', itemId: item.id, itemKind: 'expression', source: item.source.replace(/\s*\n\s*/g, ' ') })
                }}
                onInsertAfter={() => insertExpression(item.id, 'after')}
                onRowKeyDown={(event) => handleItemKeyDown(event, item, index)}
                onFocus={rememberEditorFocus}
                onSelect={rememberEditorFocus}
                onBlur={() => dispatchHistory({ type: 'boundary' })}
              />
            ) : (
            <input
              ref={(element) => {
                if (element) inputRefs.current.set(item.id, element)
                else if (inputRefs.current.get(item.id) instanceof HTMLInputElement) inputRefs.current.delete(item.id)
              }}
              id={inputId}
              className="expression-source"
              aria-label={`Expression ${position}`}
              value={item.source}
              onChange={(event) => {
                if (isPlaying) playback.stop(item.id)
                playback.forgetPaused(item.id)
                const { value } = event.target
                // A quotation mark typed or pasted at the start of an expression
                // makes the row a note and is not stored (language §3).
                if (value.startsWith(NOTE_TRIGGER)) {
                  pendingCaret.current = Math.max(0, (event.target.selectionStart ?? 1) - 1)
                  executeCommand({ kind: 'set-item-kind', itemId: item.id, itemKind: 'annotation', source: value.slice(1) })
                  return
                }
                // A slash typed or pasted at the start makes a folder of the row,
                // named by what follows it; no expression starts with a division.
                // Only a slash typed first: a row that already starts with
                // one, as a pasted line may, stays an expression when edited.
                if (value.startsWith(FOLDER_TRIGGER) && !item.source.startsWith(FOLDER_TRIGGER)) {
                  convertRowToFolder(item.id, value.slice(1))
                  return
                }
                executeCommand({
                  kind: 'update-source', itemId: item.id,
                  source: value,
                }, `source:${item.id}`)
              }}
              onPaste={(event) => {
                // A block of several lines makes one row per line, and a paste
                // never makes a folder (#336).
                const editor = event.currentTarget
                const pasted = pastedRows(
                  item.source,
                  editor.selectionStart ?? item.source.length,
                  editor.selectionEnd ?? item.source.length,
                  event.clipboardData.getData('text/plain'),
                )
                if (!pasted) return
                event.preventDefault()
                playback.forgetPaused(item.id)
                pasteRows(item.id, pasted)
              }}
              onBlur={() => dispatchHistory({ type: 'boundary' })}
              onFocus={(event) => rememberEditorFocus(event.currentTarget)}
              onSelect={(event) => rememberEditorFocus(event.currentTarget)}
              onKeyDown={(event) =>
                handleItemKeyDown(event, item, index)
              }
              aria-describedby={evaluation ? feedbackId : undefined}
              aria-invalid={invalid}
              spellCheck={false}
              autoComplete="off"
            />
            )}
          </div>
          {/* The mode is chosen in a popover anchored to the norm button, like the appearance menu. */}
          {normalizationChoiceOpen && (
            <NormalizationPopover
              anchorRef={normalizationAnchorRef}
              mode={normalizationMode ?? 'off'}
              options={normalizationOptions}
              onChoose={(option) => {
                executeCommand({
                  kind: 'update-normalization', itemId: item.id,
                  normalization: option === 'off' ? undefined : option,
                })
                closeNormalizationChoice()
              }}
              onClose={closeNormalizationChoice}
            />
          )}
          {sliderShown && effectiveControl && controlEvaluation ? (
            <ScalarSliderControl
              item={item}
              position={position}
              objectName={objectName}
              color={color}
              scalarEdit={scalarEdit}
              control={effectiveControl}
              controlEvaluation={controlEvaluation}
              isPlaying={isPlaying}
              playback={playback}
              decimalPlaces={display.decimalPlaces}
              executeCommand={executeCommand}
              dispatchHistory={dispatchHistory}
            >
              {feedback}
            </ScalarSliderControl>
          ) : feedback}

          {evaluation?.status === 'valid' &&
            evaluation.valueType === 'list' &&
            listExpanded && (
              <ol
                id={listDetailsId}
                className="list-inspection"
                aria-label={`Elements of ${objectName}`}
              >
                {evaluation.elements.map((element, elementIndex) => (
                  <li key={elementIndex} className="list-inspection-item">
                    <span
                      className="list-element-index"
                      aria-label={`Element ${elementPath(evaluation.value, elementIndex).join(', ')}`}
                    >
                      {elementPath(evaluation.value, elementIndex).join(', ')}
                    </span>
                    <span className="list-element-kind">
                      {interpretation.describe(element.entity)}
                    </span>
                    {element.entity.kind !== 'mixed-multivector' &&
                      element.entity.approximated && (
                        <span
                          className="approximated-indicator"
                          title="A negligible coefficient was ignored when classifying this object"
                        >
                          <span aria-hidden="true">≈</span>
                          <span className="visually-hidden">
                            {' '}(approximated; a negligible coefficient was ignored)
                          </span>
                        </span>
                      )}
                    {display.valuesVisible ? (
                      <code>{formatDisplayMultivector(
                        element.value,
                        display.decimalPlaces,
                        residue,
                        displayFrame,
                      )}</code>
                    ) : (
                      <span className="visually-hidden">Value hidden</span>
                    )}
                    {element.positionConflict ? (
                      <span className="list-element-position is-error">
                        position conflict
                      </span>
                    ) : element.position ? (
                      <span className="list-element-position">
                        position ({formatDisplayNumber(
                          element.position.x,
                          display.decimalPlaces,
                        )}, {formatDisplayNumber(
                          element.position.y,
                          display.decimalPlaces,
                        )})
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
          )}

          {supportsPosition && !noViz && (
            <div className="position-input-row">
              <span className="position-prefix" aria-hidden="true">position</span>
              <input
                id={`position-source-${item.id}`}
                className="position-source"
                aria-label={`Position ${position}`}
                placeholder="(0, 0)"
                value={item.positionSource ?? ''}
                size={Math.max(1, (item.positionSource || '(0, 0)').length)}
                onChange={(event) => executeCommand({
                  kind: 'update-position', itemId: item.id,
                  positionSource: event.target.value,
                }, `position:${item.id}`)}
                onBlur={() => dispatchHistory({ type: 'boundary' })}
                onFocus={(event) => rememberEditorFocus(event.currentTarget)}
                onSelect={(event) => rememberEditorFocus(event.currentTarget)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  insertExpression(
                    item.id,
                    event.shiftKey ? 'before' : 'after',
                  )
                }}
                aria-invalid={invalidPosition}
                aria-describedby={
                  positionEvaluation ? feedbackId : undefined
                }
                spellCheck={false}
                autoComplete="off"
              />
            </div>
          )}
          {/* The switch does what the Label switch of the menu does; the text
              is edited beside it while the label is shown (#226). It comes last
              in the row, after the value and the position. */}
          {/* Hidden while the graph's Labels setting is off, which draws no label. */}
          {labelRowShown && !noViz && display.labelsVisible && (
            <div className={`expression-label-row${labelVisible ? '' : ' is-off'}`}>
              <label className="expression-label-toggle">
                <input
                  type="checkbox"
                  aria-label={`Show label of ${objectName}`}
                  checked={labelVisible}
                  onChange={(event) => executeCommand({
                    kind: 'update-appearance', itemId: item.id,
                    appearance: { labelVisible: event.target.checked },
                  })}
                />
                <span aria-hidden="true">Label</span>
              </label>
              {labelFieldShown && <input
                className="expression-label-input"
                aria-label={`Label of ${annotation ? 'comment' : 'expression'} ${position}`}
                value={label}
                placeholder={declaredName(item.source) ?? ''}
                title="Insert a value with ${expression}, as in A = ${t}"
                aria-invalid={labelText?.error ? true : undefined}
                aria-describedby={labelText?.error ? labelErrorId : undefined}
                onChange={(event) => executeCommand({
                  kind: 'update-appearance', itemId: item.id, appearance: { label: event.target.value },
                }, `appearance-label:${item.id}`)}
                onBlur={() => dispatchHistory({ type: 'boundary' })}
                spellCheck={false}
                autoComplete="off"
              />}
            </div>
          )}
          {labelRowShown && !noViz && display.labelsVisible && labelVisible && labelText?.error && (
            <p id={labelErrorId} className="expression-label-error" role="status">{labelText.error}</p>
          )}
          {colorError && valid && (
            <p className="expression-label-error" role="status">{colorError}</p>
          )}
        </div>
        <div className="expression-end-actions">
          {/* In the top right corner, at the same place in every row, so that
              several rows can be deleted in a row without moving the pointer (#555). */}
          <button
            type="button"
            className="delete-expression"
            onClick={() => removeExpression(item.id)}
            aria-label={`Delete ${annotation ? 'comment' : 'expression'} ${position}`}
            title={`Delete the ${annotation ? 'comment' : 'expression'}`}
          >
            ×
          </button>
          {/* Under the ×: whether the object is drawn. */}
          {drawable && valid && !noViz && (
              <button
                type="button"
                className="visibility-toggle"
                aria-label={`${visible ? 'Hide' : 'Show'} ${objectName}`}
                title={visible ? 'Hide the object' : 'Show the object'}
                aria-pressed={visible}
                onClick={() => executeCommand({
                  kind: 'update-appearance', itemId: item.id,
                  appearance: { visible: !visible },
                })}
              >
                <GamutIcon name={visible ? 'visible' : 'hidden'} className="visibility-icon" />
              </button>
          )}
        </div>
      </div>
      {appearanceOpen && valid && (
        <AppearancePopover
          kind={styleKind}
          styleId={styleId}
          visible={visible}
          labelVisible={labelVisible}
          labelsDisabled={!display.labelsVisible}
          sliderInCanvas={sliderInCanvas}
          // The canvas slider needs a canvas: none in NoViz.
          onSliderInCanvasChange={scalarControlAvailable && !noViz ? (next) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { sliderInCanvas: next },
          }) : undefined}
          draggable={draggableAvailable ? draggable : undefined}
          onDraggableChange={draggableAvailable ? (nextDraggable) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { draggable: nextDraggable },
          }) : undefined}
          borderVisible={appearance?.borderVisible ?? false}
          orientationVisible={resolveItemAppearance(appearance, styleKind, null).orientationVisible}
          bivectorShape={appearance?.bivectorShape ?? 'from-vectors'}
          idealPointDisplay={appearance?.idealPointDisplay ?? 'vector'}
          pointListDisplay={appearance?.primitiveStyles?.points?.connection ?? 'none'}
          pointMarkersVisible={appearance?.primitiveStyles?.points?.visible ?? true}
          pointListFilled={appearance?.primitiveStyles?.points?.fill ?? false}
          pointListDisplayAvailable={evaluation?.status === 'valid' &&
            evaluation.valueType === 'list' &&
            pointListVertices(evaluation.elements) !== null}
          pointListFillable={evaluation?.status === 'valid' &&
            evaluation.valueType === 'list' &&
            pointListVertices(evaluation.elements) !== null &&
            // A list of lists (#360) fills each inner list of three points or more.
            (evaluation.value.groups ?? [evaluation.elements.length]).some((length) => length > 2)}
          listPrimitives={evaluation?.status === 'valid' && evaluation.valueType === 'list'
            ? listPrimitiveTypes(evaluation.elements)
            : undefined}
          linesVisible={appearance?.primitiveStyles?.lines?.visible ?? true}
          appearance={appearance}
          linesOrientationVisible={resolveItemAppearance(appearance, styleKind, null).linesOrientationVisible}
          sources={appearanceSources}
          parallelogramAvailable={evaluation?.status === 'valid' &&
            evaluation.valueType === 'single' &&
            evaluation.primitive?.kind === 'oriented-area' &&
            evaluation.primitive.shape.kind === 'parallelogram'}
          colorOnly={!drawable}
          onCopy={() => copyRow(item.id)}
          control={scalarControlAvailable ? effectiveControl : undefined}
          locked={appearanceLocks}
          reducedMotion={reducedMotion}
          anchorRef={appearanceAnchorRef}
          colorValue={evaluation.valueType === 'color'
            ? colorValueMenu(item.source, evaluation.value, display.decimalPlaces, (source, coalesce) => executeCommand({
              kind: 'update-source', itemId: item.id, source,
            }, coalesce ? `color-picker:${item.id}` : undefined))
            : undefined}
          colorList={evaluation.valueType === 'colors'
            ? {
                strip: cssColorStrip(evaluation.value.colors),
                colors: evaluation.value.colors.map((entry) => ({
                  color: cssColor(entry),
                  text: inspectColor(entry, (component) => formatDisplayNumber(component, display.decimalPlaces)),
                })),
              }
            : undefined}
          color={color}
          // A row does not take its own color (#416).
          // Only a list object takes a list of colors, one per element (#415).
          colorRows={colorRowChoices(evaluatedItems).filter((row) => row.id !== item.id &&
            (!row.colors || (evaluation?.status === 'valid' && evaluation.valueType === 'list')))}
          colorItemId={colorItemId}
          colorError={colorError}
          onColorRowChange={(nextColorItemId) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { colorItemId: nextColorItemId },
          })}
          // Choosing a shade takes the object back from its color row.
          onStyleChange={(style) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { style, colorItemId: null },
          })}
          onVisibleChange={(nextVisible) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { visible: nextVisible },
          })}
          onLabelVisibleChange={(nextVisible) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { labelVisible: nextVisible },
          })}
          onBorderVisibleChange={(borderVisible) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { borderVisible },
          })}
          onOrientationVisibleChange={(orientationVisible) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { orientationVisible },
          })}
          onBivectorShapeChange={(bivectorShape) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { bivectorShape },
          })}
          onIdealPointDisplayChange={(idealPointDisplay) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { idealPointDisplay },
          })}
          onPointListDisplayChange={(pointListDisplay) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { primitiveStyles: { points: { connection: pointListDisplay } } },
          })}
          onPointMarkersVisibleChange={(pointMarkersVisible) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { primitiveStyles: { points: { visible: pointMarkersVisible } } },
          })}
          onLinesVisibleChange={(linesVisible) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: { primitiveStyles: { lines: { visible: linesVisible } } },
          })}
          onAppearanceChange={(nextAppearance, coalesceKey) => executeCommand({
            kind: 'update-appearance', itemId: item.id, appearance: nextAppearance,
          }, coalesceKey === undefined ? undefined : `appearance-${coalesceKey}:${item.id}`)}
          onControlChange={(control) => {
            // A new speed changes a playing animation without stopping it;
            // typing a speed is one undo step.
            const speedOnly = effectiveControl !== undefined && control.animation !== null &&
              JSON.stringify({ ...control, animation: { ...control.animation, durationSeconds: 0 } }) ===
              JSON.stringify({ ...effectiveControl, animation: effectiveControl.animation && { ...effectiveControl.animation, durationSeconds: 0 } })
            if (isPlaying && !speedOnly) playback.stop(item.id)
            playback.forgetPaused(item.id)
            executeCommand({ kind: 'update-control', itemId: item.id, control },
              speedOnly ? `control-speed:${item.id}` : undefined)
          }}
          onClose={closeAppearance}
        />
      )}
    </article>
  )
}
