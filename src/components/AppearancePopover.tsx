import type { ColorRowChoice } from '../application/colorRows'
import { COLOR_FUNCTIONS, colorFromHex, cssColor, cssColorStrip, inspectColor, sameDisplayedColor, type ColorFunctionName, type OwnedColor } from '../domain/color'
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useHoldToConfirm } from '../hooks/useHoldToConfirm'
import { paletteEntry, RAMP_ORDER, STUDIO_COLORS, studioColor, type PaletteEntry } from './appearancePalette'
import { keptPopoverTop, popoverPosition } from './popoverPosition'
import {
  FOLDER_OVERWRITE_SECTIONS,
  type ExpressionAppearance,
  type ExpressionControl,
  type FolderOverwriteSection,
  type LabelAnchor,
  type PointListDisplay,
  type PointStyle,
  type StrokeStyle,
} from '../document/expressionDocument'
import { kindSection } from '../document/expressionFolders'
import { folderContentsText } from '../presentation/folderContents'
import {
  APPEARANCE_SETTING_RANGES,
  DEFAULT_APPEARANCE_SOURCES,
  type AppearanceSetting,
  type ItemAppearanceSources,
} from '../application/evaluateAppearanceSources'
import { DEFAULT_FILL_OPACITY, DEFAULT_POINT_SIZE, DEFAULT_STROKE_WIDTHS, POINT_OUTER_SCALE } from '../visualization/stroke'
import { PointShape } from '../visualization/PointShape'
import { DEFAULT_LABEL_DISTANCE, DEFAULT_LABEL_SIZE } from '../visualization/labels'
import { ColorPicker } from './ColorPicker'
import { AppearanceTextEditor, type AppearanceRawText } from './AppearanceTextEditor'

/** Whether the menus of rows open as text (#491), kept while the page stays open. */
let textModeChosen = false

const POPOVER_WIDTH = 272
/** Height assumed before the menu is measured, and where layout is unavailable. */
const ESTIMATED_POPOVER_HEIGHT = 300

type AppearancePopoverProps = Readonly<{
  kind: string
  styleId: string
  visible: boolean
  labelVisible: boolean
  /** The graph's Labels setting is off: the label switch is greyed out and the settings hidden. */
  labelsDisabled?: boolean
  /** Whether a drag on the canvas moves the object; undefined when no drag can. */
  draggable?: boolean
  onDraggableChange?(draggable: boolean): void
  /** Whether a scalar's slider is also drawn on the canvas; offered with a control only. */
  sliderInCanvas?: boolean
  onSliderInCanvasChange?(sliderInCanvas: boolean): void
  borderVisible?: boolean
  orientationVisible?: boolean
  bivectorShape?: 'from-vectors' | 'disk' | 'square'
  parallelogramAvailable?: boolean
  idealPointDisplay?: 'vector' | 'ideal' | 'both'
  pointListDisplay?: PointListDisplay
  /** The evaluated item is a list of finite and ideal points holding at least one finite point. */
  pointListDisplayAvailable?: boolean
  pointMarkersVisible?: boolean
  /** Whether a list of points fills the polygon they bound. */
  pointListFilled?: boolean
  /** Whether the list holds more than two points, so that it bounds a polygon to fill. */
  pointListFillable?: boolean
  /** Primitive types the evaluated list holds; each gets its own section. */
  listPrimitives?: Readonly<{ points: boolean; lines: boolean }>
  linesVisible?: boolean
  /** Stored appearance, for the version 7 settings edited as source text. */
  appearance?: ExpressionAppearance
  /** Resolved orientation of the lines a list holds. */
  linesOrientationVisible?: boolean
  /** The evaluated appearance sources, whose errors show under their fields. */
  sources?: ItemAppearanceSources
  colorOnly?: boolean
  /** In a row's menu: copies the row with its appearance (#465). */
  onCopy?(): void
  /** The raw text mode of a row's menu (#491); absent for a folder. */
  rawText?: AppearanceRawText
  /**
   * The menu of a folder (DOC-013): one section for each kind of object the
   * folder holds, and no label or animation, which belong to each row.
   */
  folder?: Readonly<{
    kinds: readonly string[]
    /** The rows the folder holds, in it or in a subfolder, and its own subfolders (#490). */
    contents: Readonly<{ rows: number; folders: number }>
    /** The sections of the folder's appearance that overwrite those of its rows (#376). */
    overwrite: ReadonlySet<FolderOverwriteSection>
    onOverwriteChange(overwrite: readonly FolderOverwriteSection[]): void
    /** Copies the folder with its rows to the clipboard (#366). */
    onCopy?(): void
    /** Deletes the folder with what it holds, after a hold; absent for an empty folder. */
    deleteWithContents?: Readonly<{ label: string; onConfirm(): void }>
  }>
  control?: ExpressionControl
  /**
   * In a row's menu, the folders that overwrite its color and the settings
   * of its kind (#376), by name: those sections are disabled.
   */
  locked?: Readonly<{ color?: string; style?: string }>
  reducedMotion?: boolean
  anchorRef: RefObject<HTMLButtonElement | null>
  /** The color drawn, when a color row gives it (#416); the style's otherwise. */
  color?: string
  /** The document's color rows, offered after the ramps (#416). */
  colorRows?: readonly ColorRowChoice[]
  /** The color row the object takes its color from, or null. */
  colorItemId?: string | null
  /** Why the object falls back from its color row to its style. */
  colorError?: string | null
  onColorRowChange?(itemId: string): void
  /**
   * The menu of a color row (#381): its color and components, read only,
   * and the space it is written in, which it may rewrite.
   */
  colorValue?: Readonly<{
    color: string
    space: ColorFunctionName
    components: readonly Readonly<{ name: string; text: string }>[]
    /** Why the space cannot be changed here, or null when it can. */
    fixedBecause: string | null
    /** The tooltip of the button of each space. */
    spaceTitle(space: ColorFunctionName): string
    onSpaceChange(space: ColorFunctionName): void
    /** The color of the row, which the palette shows as chosen when it holds it. */
    value: OwnedColor
    /** Writes the row as this color, in its space: the palette and the color rows choose one. */
    setColor(color: OwnedColor): void
    /** The picker of the color in its space, which writes numbers. */
    picker: Readonly<{
      components: readonly [number, number, number]
      names: readonly [string, string, string]
      /** Why the picker cannot write the row, or null when it can. */
      disabledBecause: string | null
      onChange(components: readonly [number, number, number]): void
    }>
  }>
  /**
   * The menu of a row holding a list of colors (#415): the colors, read
   * only, as a strip and one by one.
   */
  colorList?: Readonly<{
    strip: string
    colors: readonly Readonly<{ color: string; text: string }>[]
  }>
  onStyleChange(style: string): void
  onVisibleChange(visible: boolean): void
  onLabelVisibleChange(visible: boolean): void
  onBorderVisibleChange?(visible: boolean): void
  onOrientationVisibleChange?(visible: boolean): void
  onBivectorShapeChange?(shape: 'from-vectors' | 'disk' | 'square'): void
  onIdealPointDisplayChange?(display: 'vector' | 'ideal' | 'both'): void
  onPointListDisplayChange?(display: PointListDisplay): void
  onPointMarkersVisibleChange?(visible: boolean): void
  onLinesVisibleChange?(visible: boolean): void
  /** Writes version 7 settings; typing in one field coalesces under `coalesceKey`. */
  onAppearanceChange?(appearance: ExpressionAppearance, coalesceKey?: string): void
  onControlChange?(control: ExpressionControl): void
  onClose(): void
}>

/** The section of a folder menu for each kind of object it holds. */
const FOLDER_SECTION_TITLES: Readonly<Record<string, string>> = {
  Vector: 'Vectors', Line: 'Lines', Bivector: 'Bivectors', Point: 'Points', 'Ideal point': 'Ideal points',
}

/** The kinds whose style a folder menu shows, in this order. */

/** How many colors of a list its menu writes out (#415). */
const COLOR_LIST_SHOWN = 12
export const FOLDER_STYLE_KINDS = ['Point', 'Ideal point', 'Vector', 'Line', 'Bivector'] as const

export function AppearancePopover({
  kind,
  styleId,
  colorValue,
  colorList,
  color,
  colorRows,
  colorItemId = null,
  colorError = null,
  onColorRowChange,
  visible,
  labelVisible,
  labelsDisabled = false,
  draggable,
  onDraggableChange,
  sliderInCanvas,
  onSliderInCanvasChange,
  borderVisible = false,
  orientationVisible = true,
  bivectorShape = 'from-vectors',
  parallelogramAvailable = false,
  idealPointDisplay = 'vector',
  pointListDisplay = 'none',
  pointListDisplayAvailable = false,
  pointMarkersVisible = true,
  pointListFilled = false,
  pointListFillable = false,
  listPrimitives,
  linesVisible = true,
  appearance = {},
  linesOrientationVisible = false,
  sources = DEFAULT_APPEARANCE_SOURCES,
  colorOnly = false,
  onCopy,
  rawText,
  folder,
  control,
  locked,
  reducedMotion = false,
  anchorRef,
  onStyleChange,
  onVisibleChange,
  onLabelVisibleChange,
  onBorderVisibleChange,
  onOrientationVisibleChange,
  onBivectorShapeChange,
  onIdealPointDisplayChange,
  onPointListDisplayChange,
  onPointMarkersVisibleChange,
  onLinesVisibleChange,
  onAppearanceChange,
  onControlChange,
  onClose,
}: AppearancePopoverProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [textMode, setTextMode] = useState(() => rawText !== undefined && textModeChosen)
  const showText = rawText !== undefined && textMode
  const visibilityRef = useRef<HTMLButtonElement>(null)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  const fold = (title: string) => setCollapsed((current) => {
    const next = new Set(current)
    if (!next.delete(title)) next.add(title)
    return next
  })
  const section = (title: string, children: ReactNode, toggle?: SectionToggle) => (
    <AppearanceSection
      title={title}
      open={!collapsed.has(title)}
      onFold={() => fold(title)}
      toggle={toggle}
    >{children}</AppearanceSection>
  )
  const closeRef = useRef<HTMLButtonElement>(null)
  const [placement, setPlacement] = useState(() => popoverPosition(
    anchorRef.current,
    POPOVER_WIDTH,
    ESTIMATED_POPOVER_HEIGHT,
  ))
  // The menu's height depends on the object kind and its current settings, so
  // it is measured rather than estimated; scrollHeight is the full content
  // height even when the menu is capped to the window and scrolls.
  const place = useCallback(() => {
    const measured = ref.current?.scrollHeight ?? 0
    const next = popoverPosition(
      anchorRef.current,
      POPOVER_WIDTH,
      measured > 0 ? measured : ESTIMATED_POPOVER_HEIGHT,
    )
    setPlacement((current) =>
      current.top === next.top && current.left === next.left ? current : next)
  }, [anchorRef])

  // Placed once against its anchor when it opens, the menu then stays where it
  // is while its content changes height (a section folds, options appear with
  // a setting), moving up only as far as it needs to stay inside the window.
  const placedRef = useRef(false)
  useLayoutEffect(() => {
    if (!placedRef.current) {
      placedRef.current = true
      place()
      return
    }
    const measured = ref.current?.scrollHeight ?? 0
    if (measured <= 0) return
    setPlacement((current) => {
      const top = keptPopoverTop(current.top, measured)
      return top === current.top ? current : { ...current, top }
    })
  })

  // Follow the anchor when the window is resized or any container scrolls.
  useEffect(() => {
    window.addEventListener('resize', place)
    document.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      document.removeEventListener('scroll', place, true)
    }
  }, [place])

  // The focus moves into the menu once, when it opens (#476): a caller that
  // passes a new onClose on every render must not run this again after each
  // change, which would take the focus from the field being typed in.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    const anchor = anchorRef.current
    // Opened from the keyboard, the menu gives the focus back to its swatch;
    // opened with the pointer, it leaves the row unfocused.
    const returnFocusTarget = anchor !== null && anchor === document.activeElement ? anchor : null
    ;(visibilityRef.current ?? closeRef.current)?.focus()
    const onPointerDown = (event: PointerEvent) => {
      if (ref.current?.contains(event.target as Node)) return
      if (anchor?.contains(event.target as Node)) return
      onCloseRef.current()
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    // Pointer events, in the capture phase: the canvas prevents the default of
    // its pointerdown, which suppresses the mousedown that would follow.
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
      returnFocusTarget?.focus()
    }
  }, [anchorRef])

  const title = folder ? kind : kind.startsWith('List') ? 'List' : kind
  const list = kind.startsWith('List')
  const selected = paletteEntry(styleId) ?? paletteEntry('blue-4')!
  const shade = Number(selected.id.slice(selected.ramp.length + 1))
  // A color row shows the palette color it holds; otherwise the hue last chosen.
  const heldEntry = colorValue
    ? STUDIO_COLORS.find((candidate) => { const color = colorFromHex(candidate.hex); return color !== null && sameDisplayedColor(color, colorValue.value) })
    : undefined
  const [colorRamp, setColorRamp] = useState(selected.ramp)
  /**
   * The hues, the shades of the chosen hue, and, given `pickRow`, the
   * document's color rows, as every object's Color section shows them: an
   * object takes the color as its style, a color row as its value.
   */
  const palette = (choice: Readonly<{
    ramp: string
    shade: number
    huePressed(ramp: string): boolean
    shadePressed(entry: PaletteEntry): boolean
    pick(entry: PaletteEntry): void
    rowPressed(row: ColorRowChoice): boolean
    pickRow?(row: ColorRowChoice): void
    disabledBecause?: string | null
  }>) => (
    <fieldset className="appearance-palette" disabled={Boolean(choice.disabledBecause)} title={choice.disabledBecause ?? undefined}>
      <div className="appearance-hues" role="group" aria-label="Hue">
        {RAMP_ORDER.map((ramp) => (
          <button
            key={ramp}
            type="button"
            className="appearance-hue"
            style={{ backgroundColor: hueSwatch(ramp, choice.shade) }}
            aria-label={capitalized(ramp)}
            title={capitalized(ramp)}
            aria-pressed={choice.huePressed(ramp)}
            onClick={() => choice.pick(paletteEntry(`${ramp}-${choice.shade}`)!)}
          />
        ))}
      </div>
      <div className="appearance-shades" role="group" aria-label={`${capitalized(choice.ramp)} shade`}>
        {STUDIO_COLORS.filter((candidate) => candidate.ramp === choice.ramp).map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            className="appearance-shade"
            style={{ backgroundColor: candidate.hex }}
            title={candidate.hex}
            aria-label={`Use color ${candidate.name}`}
            aria-pressed={choice.shadePressed(candidate)}
            onClick={() => choice.pick(candidate)}
          />
        ))}
      </div>
      {choice.pickRow && colorRows && colorRows.length > 0 && (
        <div className="appearance-color-rows" role="group" aria-label="Color rows">
          {colorRows.map((row) => (
            <button
              key={row.id}
              type="button"
              className="appearance-shade appearance-color-row"
              // A list of colors shows them as a strip, one color per element (#415).
              style={row.colors
                ? { backgroundImage: cssColorStrip(row.colors) }
                : { backgroundColor: cssColor(row.color) }}
              title={row.colors
                ? `${row.name}: ${row.colors.length} ${row.colors.length === 1 ? 'color' : 'colors'}, one per element`
                : `${row.name}: ${inspectColor(row.color)}`}
              aria-label={`Use the color of row ${row.name}`}
              aria-pressed={choice.rowPressed(row)}
              onClick={() => choice.pickRow?.(row)}
            />
          ))}
        </div>
      )}
    </fieldset>
  )
  const animated = control?.mode === 'slider' && control.animation !== null
  const connected = pointListDisplayAvailable && pointListDisplay !== 'none'
  const change = (update: ExpressionAppearance, coalesceKey?: string) => onAppearanceChange?.(update, coalesceKey)
  // The item's own stroke: lines, vectors, bivector outlines, ideal-point arrows.
  const strokeStyleField = (
    <Segmented label="Stroke style" value={appearance.strokeStyle ?? 'solid'} options={STROKE_OPTIONS}
      onChange={(strokeStyle) => change({ strokeStyle })} />
  )
  const strokeRow = (defaultWidth: number) => onAppearanceChange && (
    <SourceFields leading={strokeStyleField} fields={[{
      setting: 'strokeWidth',
      label: 'Width',
      source: appearance.strokeWidthSource ?? '',
      placeholder: defaultWidth,
      error: sources.strokeWidth.error,
      onChange: (strokeWidthSource) => change({ strokeWidthSource }, 'strokeWidth'),
    }]} />
  )
  // A vector has a size, as a point has: its anchor is the point of that
  // size, and its shaft and arrowhead grow with it. Setting it clears the
  // width a document may keep from before sizes existed.
  const vectorRow = () => onAppearanceChange && (
    <SourceFields leading={strokeStyleField} fields={[{
      setting: 'pointSize',
      label: 'Size',
      source: appearance.pointSizeSource ?? '',
      placeholder: DEFAULT_POINT_SIZE,
      error: sources.pointSize.error,
      onChange: (pointSizeSource) => change(
        appearance.strokeWidthSource ? { pointSizeSource, strokeWidthSource: '' } : { pointSizeSource }, 'pointSize'),
    }]} />
  )
  const styleFor = (kind: string) => kind === 'Bivector' ? (
    <>
      {onBivectorShapeChange && <>
        <Segmented label="Bivector shape" value={bivectorShape === 'from-vectors' && !parallelogramAvailable ? 'disk' : bivectorShape} onChange={onBivectorShapeChange} options={[
          ['from-vectors', 'From vectors', SHAPE_ICONS['from-vectors'], !parallelogramAvailable],
          ['disk', 'Disk', SHAPE_ICONS.disk],
          ['square', 'Square', SHAPE_ICONS.square],
        ]} />
        {!parallelogramAvailable && <p className="appearance-note">From vectors unavailable for this expression.</p>}
      </>}
      {onBorderVisibleChange && (
        <label className="appearance-switch">
          <span>Outline</span>
          <input type="checkbox" role="switch" checked={borderVisible}
            onChange={(event) => onBorderVisibleChange(event.target.checked)} />
        </label>
      )}
      {/* The stroke row sets the outline, so it shows only with one. */}
      {borderVisible && strokeRow(DEFAULT_STROKE_WIDTHS.outline)}
      {onOrientationVisibleChange && <div className="appearance-pair">
        <OrientationField checked={orientationVisible} onChange={onOrientationVisibleChange} />
      </div>}
    </>
  ) : kind === 'Line' ? (
    <>
      {strokeRow(DEFAULT_STROKE_WIDTHS.line)}
      {onOrientationVisibleChange && <div className="appearance-pair">
        <OrientationField checked={orientationVisible} onChange={onOrientationVisibleChange} />
      </div>}
    </>
  ) : kind === 'Vector' ? (
    vectorRow() ?? null
  ) : kind === 'Ideal point' && onIdealPointDisplayChange ? (
    <>
      <Segmented label="Ideal point display" value={idealPointDisplay} onChange={onIdealPointDisplayChange} options={[
        ['vector', 'As a vector', IDEAL_ICONS.vector],
        ['ideal', 'At infinity', IDEAL_ICONS.ideal],
        ['both', 'Both', IDEAL_ICONS.both],
      ]} />
      {/* The stroke row sets the arrow, drawn while the direction shows. */}
      {idealPointDisplay !== 'ideal' && vectorRow()}
    </>
  ) : kind === 'Point' && onAppearanceChange ? (
    <>
      <Segmented label="Point style" value={appearance.pointStyle ?? 'dot'} options={POINT_OPTIONS}
        onChange={(pointStyle) => change({ pointStyle })} />
      <SourceFields fields={[{
        setting: 'pointSize',
        label: 'Size',
        source: appearance.pointSizeSource ?? '',
        placeholder: DEFAULT_POINT_SIZE,
        error: sources.pointSize.error,
        onChange: (pointSizeSource) => change({ pointSizeSource }, 'pointSize'),
      }]} />
    </>
  ) : null
  const styleContent = folder ? null : styleFor(kind)
  const pointsBlock = appearance.primitiveStyles?.points
  // A list holding other entities than points always draws its points.
  const markersShown = pointMarkersVisible || !pointListDisplayAvailable
  const filled = pointListDisplayAvailable && pointListFillable && pointListFilled

  // A folder overwrites its rows section by section (#376): a switch at the
  // end of each section title, and the master switch above them.
  const shownSections = folder ? [
    'color' as const,
    ...folder.kinds.filter((each) => styleFor(each) !== null).map(kindSection).filter((section) => section !== null),
  ] : []
  const overwrittenShown = shownSections.filter((section) => folder?.overwrite.has(section)).length
  const overwriteToggle = (section: FolderOverwriteSection, title: string): SectionToggle | undefined => folder && {
    label: `Overwrite ${title}`,
    checked: folder.overwrite.has(section),
    onChange: (checked) => {
      // The sections the menu does not show follow the master switch: on
      // only while every section shown is, so that it being on always means
      // every section, the folder's whole appearance included.
      const shown = new Set<FolderOverwriteSection>(shownSections)
      const on = (each: FolderOverwriteSection) => each === section ? checked : folder.overwrite.has(each)
      const all = shownSections.every(on)
      folder.onOverwriteChange(FOLDER_OVERWRITE_SECTIONS.filter((each) => shown.has(each) ? on(each) : all))
    },
  }
  // In a row's menu, a section a folder overwrites shows the folder's settings, disabled.
  const lockedBody = (by: string | undefined, children: ReactNode) => by === undefined ? children : (
    // The legend names the group of disabled controls, so that it is read with them.
    <fieldset className="appearance-locked" disabled>
      <legend className="appearance-note">Set by the folder {by}</legend>
      {children}
    </fieldset>
  )

  return createPortal(
    <div
      ref={ref}
      className="appearance-popover"
      role="dialog"
      aria-label={title}
      style={{ top: placement.top, left: placement.left, width: POPOVER_WIDTH }}
    >
      <header className="appearance-header">
        {/* The kind in the object's color; a folder keeps its name in the text color. */}
        <strong style={folder ? undefined : { color: color ?? studioColor(styleId) }}>{title}</strong>
        {folder && <span className="appearance-contents">{folderContentsText(folder.contents)}</span>}
        {(!colorOnly || (onDraggableChange && draggable !== undefined) || onCopy) && (
          // Under the kind: the same settings as the eye and the drag button of the expression row.
          <div className="appearance-header-toggles">
            {!colorOnly && (
              <button
                ref={visibilityRef}
                type="button"
                className="appearance-visible"
                role="switch"
                aria-checked={visible}
                aria-label="Visible"
                title={visible ? 'Hide' : 'Show'}
                onClick={() => onVisibleChange(!visible)}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z" />
                  <circle cx="8" cy="8" r="2" />
                  {!visible && <path d="M2.5 13.5 13.5 2.5" />}
                </svg>
                <span aria-hidden="true">Visible</span>
              </button>
            )}
            {onDraggableChange && draggable !== undefined && (
              <button
                type="button"
                className="appearance-visible"
                role="switch"
                aria-checked={draggable}
                aria-label="Draggable"
                title={draggable ? 'Hold in place' : 'Make draggable'}
                onClick={() => onDraggableChange(!draggable)}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M8 2v12M2 8h12M6.2 3.8 8 2l1.8 1.8M6.2 12.2 8 14l1.8-1.8M3.8 6.2 2 8l1.8 1.8M12.2 6.2 14 8l-1.8 1.8" />
                  {!draggable && <path d="M2.5 13.5 13.5 2.5" />}
                </svg>
                <span aria-hidden="true">Draggable</span>
              </button>
            )}
            {(folder?.onCopy ?? onCopy) && (
              <button
                type="button"
                className="appearance-copy"
                title={folder ? 'Copy the folder and its rows, to paste into any graph' : 'Copy the expression with its appearance, to paste into any graph'}
                onClick={folder?.onCopy ?? onCopy}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
                  <path d="M10.5 3.5v-.5a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5" />
                </svg>
                <span>{folder ? 'Copy folder' : 'Copy expression'}</span>
              </button>
            )}
            {rawText && (
              <button
                type="button"
                className="appearance-visible appearance-text-mode"
                role="switch"
                aria-checked={textMode}
                aria-label="Edit as text"
                title={textMode ? 'Show the controls' : 'Edit the appearance as key: value lines'}
                onClick={() => {
                  textModeChosen = !textMode
                  setTextMode(!textMode)
                }}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3 4h10M3 8h10M3 12h6" />
                </svg>
                <span aria-hidden="true">Text</span>
              </button>
            )}
            {folder?.deleteWithContents && <HoldToDeleteButton {...folder.deleteWithContents} />}
          </div>
        )}
        {/* Last in the tab order, drawn at the top right. */}
        <button ref={closeRef} type="button" className="appearance-close" onClick={onClose}
          aria-label={`Close ${title} menu`} title="Close">×</button>
      </header>
      {showText ? <AppearanceTextEditor {...rawText} /> : <>
      {folder && (
        <div className="appearance-overwrite">
          <label className="appearance-switch">
            <span>Overwrite appearance</span>
            {/* Every section, or none; mixed while only some of those shown overwrite. */}
            <input type="checkbox" className="appearance-master-switch" checked={overwrittenShown === shownSections.length}
              ref={(element) => { if (element) element.indeterminate = overwrittenShown > 0 && overwrittenShown < shownSections.length }}
              onChange={(event) => folder.onOverwriteChange(event.target.checked ? FOLDER_OVERWRITE_SECTIONS : [])} />
          </label>
        </div>
      )}
      {colorList ? section('Colors', (
        <div className="appearance-color-value">
          <span className="appearance-color-list-strip" style={{ background: colorList.strip }} aria-hidden="true" />
          <ol className="appearance-color-list" start={0}>
            {colorList.colors.slice(0, COLOR_LIST_SHOWN).map(({ color, text }, index) => (
              <li key={index}>
                <span className="appearance-color-list-swatch" style={{ backgroundColor: color }} aria-hidden="true" />
                <span>{text}</span>
              </li>
            ))}
          </ol>
          {colorList.colors.length > COLOR_LIST_SHOWN && (
            <p className="appearance-color-note">and {colorList.colors.length - COLOR_LIST_SHOWN} more.</p>
          )}
        </div>
      )) : colorValue ? section('Color', (
        <div className="appearance-color-value">
          {palette({
            ramp: heldEntry?.ramp ?? colorRamp,
            shade: heldEntry ? Number(heldEntry.id.slice(heldEntry.ramp.length + 1)) : shade,
            huePressed: (ramp) => ramp === heldEntry?.ramp,
            shadePressed: (entry) => entry.id === heldEntry?.id,
            pick: (entry) => {
              setColorRamp(entry.ramp)
              const color = colorFromHex(entry.hex)
              if (color) colorValue.setColor(color)
            },
            // A color row offers the palette only, not the other color rows.
            rowPressed: () => false,
            disabledBecause: colorValue.picker.disabledBecause,
          })}
          <div className="appearance-color-value-row">
            <span className="appearance-color-value-swatch" style={{ backgroundColor: colorValue.color }} aria-hidden="true" />
            <dl className="appearance-color-components">
              {colorValue.components.map(({ name, text }) => (
                <div key={name}><dt>{name}</dt><dd>{text}</dd></div>
              ))}
            </dl>
          </div>
          <div className="appearance-segmented appearance-color-spaces" role="group" aria-label="Color space">
            {COLOR_FUNCTIONS.map((space) => (
              <button
                key={space}
                type="button"
                aria-pressed={space === colorValue.space}
                disabled={colorValue.fixedBecause !== null && space !== colorValue.space}
                title={colorValue.fixedBecause ?? colorValue.spaceTitle(space)}
                onClick={() => { if (space !== colorValue.space) colorValue.onSpaceChange(space) }}
              >{space}</button>
            ))}
          </div>
          {colorValue.fixedBecause && <p className="appearance-color-note">{colorValue.fixedBecause}</p>}
          <ColorPicker space={colorValue.space} {...colorValue.picker} />
        </div>
      )) : section('Color', lockedBody(locked?.color, <>
        {palette({
          ramp: selected.ramp,
          shade,
          huePressed: (ramp) => ramp === selected.ramp && !colorItemId,
          // A color row overrides the style (#416): no shade is chosen then.
          shadePressed: (entry) => entry.id === styleId && !colorItemId,
          pick: (entry) => onStyleChange(entry.id),
          rowPressed: (row) => row.id === colorItemId,
          pickRow: onColorRowChange && ((row) => onColorRowChange(row.id)),
        })}
        {colorError && <p className="appearance-color-error" role="status">{colorError}</p>}
        {!colorOnly && onAppearanceChange && <SourceFields className="appearance-opacity" fields={[{
          setting: 'opacity',
          label: 'Opacity',
          source: appearance.opacitySource ?? '',
          placeholder: 100,
          error: sources.opacity.error,
          onChange: (opacitySource) => change({ opacitySource }, 'opacity'),
        }]} />}
      </>), overwriteToggle('color', 'Color'))}
      {styleContent && section('Style', lockedBody(locked?.style, styleContent))}
      {folder?.kinds.map((each) => {
        const content = styleFor(each)
        const title = FOLDER_SECTION_TITLES[each] ?? each
        const kindOverwrite = kindSection(each)
        return content && <Fragment key={each}>{section(title, content, kindOverwrite ? overwriteToggle(kindOverwrite, title) : undefined)}</Fragment>
      })}
      {list && listPrimitives?.points && onPointMarkersVisibleChange && section('Points', <>
        {/* A list of points only draws its points, its border and its fill independently. */}
        {pointListDisplayAvailable && <>
          <ChoiceRow label="Points">
            <Segmented label="Points" value={pointMarkersVisible ? 'shown' : 'hidden'} options={[
              ['shown', 'Show the points', POINT_PART_ICONS.shown],
              ['hidden', 'Hide the points', POINT_PART_ICONS.hidden],
            ]} onChange={(shown) => onPointMarkersVisibleChange(shown === 'shown')} />
          </ChoiceRow>
          {onPointListDisplayChange && <ChoiceRow label="Border">
            <Segmented label="Border" value={pointListDisplay} onChange={onPointListDisplayChange} options={[
              ['closed-loop', 'Closed border', POINT_PART_ICONS.loop],
              ['open-polyline', 'Open border', POINT_PART_ICONS.open],
              ['none', 'No border', POINT_PART_ICONS.noBorder],
            ]} />
          </ChoiceRow>}
          {/* Only more than two points bound a polygon. */}
          {onAppearanceChange && pointListFillable && <ChoiceRow label="Fill">
            <Segmented label="Fill" value={filled ? 'filled' : 'empty'} options={[
              ['filled', 'Fill the polygon', POINT_PART_ICONS.filled],
              ['empty', 'No fill', POINT_PART_ICONS.empty],
            ]} onChange={(fill) => change({ primitiveStyles: { points: { fill: fill === 'filled' } } })} />
          </ChoiceRow>}
        </>}
        {/* The style of each part drawn: markers, border, fill. */}
        {onAppearanceChange && (markersShown || connected || filled) && <div className="appearance-sub">
          <h4>Style</h4>
          {markersShown && <>
            <Segmented label="Point style" value={pointsBlock?.pointStyle ?? 'dot'} options={POINT_OPTIONS}
              onChange={(pointStyle) => change({ primitiveStyles: { points: { pointStyle } } })} />
            <SourceFields fields={[{
              setting: 'pointSize',
              label: 'Size',
              source: pointsBlock?.pointSizeSource ?? '',
              placeholder: DEFAULT_POINT_SIZE,
              error: sources.points.pointSize.error,
              onChange: (pointSizeSource) => change(
                { primitiveStyles: { points: { pointSizeSource } } }, 'points.pointSize'),
            }]} />
          </>}
          {connected && <SourceFields leading={
            <Segmented label="Border style" value={pointsBlock?.strokeStyle ?? 'solid'} options={STROKE_OPTIONS}
              onChange={(strokeStyle) => change({ primitiveStyles: { points: { strokeStyle } } })} />
          } fields={[{
            setting: 'strokeWidth',
            label: 'Width',
            source: pointsBlock?.strokeWidthSource ?? '',
            placeholder: DEFAULT_STROKE_WIDTHS.connection,
            error: sources.points.strokeWidth.error,
            onChange: (strokeWidthSource) => change(
              { primitiveStyles: { points: { strokeWidthSource } } }, 'points.strokeWidth'),
          }]} />}
          {filled && <SourceFields fields={[{
            setting: 'opacity',
            label: 'Fill opacity',
            source: pointsBlock?.fillOpacitySource ?? '',
            placeholder: DEFAULT_FILL_OPACITY,
            error: sources.points.fillOpacity.error,
            onChange: (fillOpacitySource) => change(
              { primitiveStyles: { points: { fillOpacitySource } } }, 'points.fillOpacity'),
          }]} />}
        </div>}
      </>)}
      {list && listPrimitives?.lines && onLinesVisibleChange && section('Lines',
        linesVisible && onAppearanceChange ? (
          <div className="appearance-sub">
            <h4>Style</h4>
            <SourceFields leading={
              <Segmented label="Line style" value={appearance.primitiveStyles?.lines?.strokeStyle ?? 'solid'}
                options={STROKE_OPTIONS}
                onChange={(strokeStyle) => change({ primitiveStyles: { lines: { strokeStyle } } })} />
            } fields={[{
              setting: 'strokeWidth',
              label: 'Width',
              source: appearance.primitiveStyles?.lines?.strokeWidthSource ?? '',
              placeholder: DEFAULT_STROKE_WIDTHS.line,
              error: sources.lines.strokeWidth.error,
              onChange: (strokeWidthSource) => change(
                { primitiveStyles: { lines: { strokeWidthSource } } }, 'lines.strokeWidth'),
            }]} />
            <div className="appearance-pair">
              <OrientationField checked={linesOrientationVisible}
                onChange={(orientationVisible) => change({ primitiveStyles: { lines: { orientationVisible } } })} />
            </div>
          </div>
        ) : null,
        { label: 'Show lines', checked: linesVisible, onChange: onLinesVisibleChange },
      )}
      {control && onControlChange && section('Animate', animated ? <>
        {reducedMotion && <p className="appearance-note">Motion starts only with Play.</p>}
        <Segmented label="Animation mode" value={control.animation?.mode ?? 'ping-pong'} options={[
          ['once', 'Once', PLAYBACK_ICONS.once],
          ['loop', 'Loop', PLAYBACK_ICONS.loop],
          ['ping-pong', 'Ping-pong', PLAYBACK_ICONS['ping-pong']],
        ]} onChange={(mode) => onControlChange({
          ...control,
          animation: { ...(control.animation ?? DEFAULT_ANIMATION), mode },
        })} />
        <SpeedField
          durationSeconds={(control.animation ?? DEFAULT_ANIMATION).durationSeconds}
          onChange={(durationSeconds) => onControlChange({
            ...control,
            animation: { ...(control.animation ?? DEFAULT_ANIMATION), durationSeconds },
          })}
        />
      </> : null, {
        label: 'Animate',
        checked: animated,
        // On: an animated slider. Off: a number field; the animation settings
        // are kept for the next time the scalar is animated.
        onChange: (checked) => onControlChange(checked
          ? { ...control, mode: 'slider', animation: control.animation ?? DEFAULT_ANIMATION }
          : { ...control, mode: 'number' }),
      })}
      {control && onSliderInCanvasChange && section('Canvas', null, {
        label: 'Slider on the canvas',
        checked: sliderInCanvas ?? false,
        onChange: onSliderInCanvasChange,
      })}
      {/* A list has no label. The text is edited under the expression (#226). */}
      {!colorOnly && !list && !folder && section('Label', labelsDisabled ? (
        <p className="appearance-note">Expression labels are off for the whole graph in Settings.</p>
      ) : labelVisible && onAppearanceChange ? <>
        <SourceFields fields={[{
          setting: 'labelAngle',
          label: 'Angle',
          source: appearance.labelAngleSource ?? '',
          placeholder: 0,
          error: sources.labelAngle.error,
          onChange: (labelAngleSource) => change({ labelAngleSource }, 'labelAngle'),
        }, {
          setting: 'labelSize',
          label: 'Size',
          source: appearance.labelSizeSource ?? '',
          placeholder: DEFAULT_LABEL_SIZE,
          error: sources.labelSize.error,
          onChange: (labelSizeSource) => change({ labelSizeSource }, 'labelSize'),
        }]} />
        <SourceFields className="appearance-pair-anchor" fields={[{
          setting: 'labelDistance',
          label: 'Distance',
          source: appearance.labelDistanceSource ?? '',
          placeholder: DEFAULT_LABEL_DISTANCE,
          error: sources.labelDistance.error,
          onChange: (labelDistanceSource) => change({ labelDistanceSource }, 'labelDistance'),
        }]} trailing={
          <AnchorGrid value={appearance.labelAnchor ?? 'auto'} onChange={(labelAnchor) => change({ labelAnchor })} />
        } />
        <label className="appearance-switch">
          <span>Only label</span>
          <input type="checkbox" role="switch" aria-label="Only label"
            title="Draw the label without its object, which can still be moved"
            checked={appearance.labelOnly ?? false}
            onChange={(event) => change({ labelOnly: event.target.checked })} />
        </label>
      </> : null, { label: 'Show label', checked: labelVisible, disabled: labelsDisabled, onChange: onLabelVisibleChange })}
      </>}
    </div>,
    document.body,
  )
}

const DEFAULT_ANIMATION = { mode: 'ping-pong', direction: 'forward', durationSeconds: 2 } as const

/**
 * The speed of an animation, as a multiple of the default one, which crosses
 * the interval in 2 s. It is stored as the duration of one crossing.
 */
const speedOfDuration = (durationSeconds: number) => DEFAULT_ANIMATION.durationSeconds / durationSeconds
const durationOfSpeed = (speed: number) => DEFAULT_ANIMATION.durationSeconds / speed

function SpeedField({ durationSeconds, onChange }: Readonly<{
  durationSeconds: number
  onChange(durationSeconds: number): void
}>) {
  const id = useId()
  const shown = String(Number(speedOfDuration(durationSeconds).toPrecision(4)))
  // The text being typed; a value is stored only once it is a positive number.
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? shown
  const speed = Number(text)
  const error = text.trim() === '' || !Number.isFinite(speed) || speed <= 0
    ? 'Enter a number greater than 0.'
    : null
  // The arrows halve and double the speed shown, and end any typing.
  const scaled = (factor: number) => {
    const base = error ? speedOfDuration(durationSeconds) : speed
    setDraft(null)
    onChange(durationOfSpeed(base * factor))
  }
  return <>
    <div className="appearance-pair">
      <div className="appearance-field appearance-speed">
        <span aria-hidden="true">Speed</span>
        <span className="appearance-speed-row">
          <button type="button" className="appearance-speed-step" aria-label="Halve speed" title="Half as fast"
            onClick={() => scaled(0.5)}>
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M6.5 1.5 3 5l3.5 3.5" /></svg>
          </button>
          <span className={`appearance-source${error ? ' is-invalid' : ''}`}>
            <input
              type="text"
              inputMode="decimal"
              spellCheck={false}
              autoComplete="off"
              value={text}
              aria-label="Speed"
              title="1 crosses the interval in 2 s; 2 is twice as fast"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={(event) => {
                const value = event.target.value
                setDraft(value)
                const next = Number(value)
                if (value.trim() !== '' && Number.isFinite(next) && next > 0) onChange(durationOfSpeed(next))
              }}
              onBlur={() => setDraft(null)}
            />
            <span className="appearance-unit appearance-speed-unit" aria-hidden="true">×</span>
          </span>
          <button type="button" className="appearance-speed-step" aria-label="Double speed" title="Twice as fast"
            onClick={() => scaled(2)}>
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M3.5 1.5 7 5 3.5 8.5" /></svg>
          </button>
        </span>
      </div>
    </div>
    {error && <p id={`${id}-error`} className="appearance-error">Speed: {error}</p>}
  </>
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * A hue's swatch shows the selected shade, so the row previews the color a
 * click picks; the two lightest shades and neutral show shade 4 to stay legible.
 */
function hueSwatch(ramp: string, shade: number): string {
  const shown = ramp === 'neutral' || shade < 3 ? 4 : shade
  return paletteEntry(`${ramp}-${shown}`)?.hex ?? '#1482C8'
}

type SectionToggle = Readonly<{ label: string; checked: boolean; disabled?: boolean; onChange(checked: boolean): void }>

/** A titled section, folded by a chevron on its title, with an optional switch beside the title. */
function AppearanceSection({ title, open, onFold, toggle, children }: Readonly<{
  title: string
  open: boolean
  onFold(): void
  toggle?: SectionToggle
  children: ReactNode
}>) {
  const bodyId = useId()
  const hasBody = children !== null && children !== undefined && children !== false
  return (
    <section className="appearance-group">
      <h3>
        {hasBody ? (
          <button type="button" className="appearance-fold" aria-expanded={open} aria-controls={bodyId} onClick={onFold}>
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2.5 3.75 5 6.25 7.5 3.75" /></svg>
            <span>{title}</span>
          </button>
        ) : <span className="appearance-group-title">{title}</span>}
        {toggle && (
          <input type="checkbox" role="switch" aria-label={toggle.label} checked={toggle.checked}
            disabled={toggle.disabled} onChange={(event) => toggle.onChange(event.target.checked)} />
        )}
      </h3>
      {hasBody && <div id={bodyId} className="appearance-group-body" hidden={!open}>{children}</div>}
    </section>
  )
}

/** An exclusive choice drawn as icon-only buttons, each named and with a tooltip. */
function Segmented<T extends string>({ label, value, options, onChange }: Readonly<{
  label: string
  value: T
  options: readonly (readonly [T, string, ReactNode, boolean?])[]
  onChange(value: T): void
}>) {
  return (
    <div className="appearance-segmented" role="group" aria-label={label}>
      {options.map(([option, name, icon, disabled]) => (
        <button key={option} type="button" aria-label={name} title={name}
          aria-pressed={value === option} disabled={disabled} onClick={() => onChange(option)}>
          <svg viewBox="0 0 28 20" aria-hidden="true">{icon}</svg>
        </button>
      ))}
    </div>
  )
}

/** A named row holding one choice, its name on the left. */
function ChoiceRow({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="appearance-choice-row">
      <span aria-hidden="true">{label}</span>
      {children}
    </div>
  )
}

type SourceFieldSpec = Readonly<{
  setting: AppearanceSetting
  label: string
  source: string
  /** The kind default, shown while the field is empty. */
  placeholder: number
  error: string | null
  onChange(source: string): void
}>

/**
 * Numeric settings typed as a number or a scalar expression: small boxes with
 * their caption above and their unit inside, after an optional choice on the
 * same row (`leading`), or in two equal columns. A refused value shows one
 * red line under the row; a valid one shows nothing.
 */
function SourceFields({ fields, leading, trailing, className }: Readonly<{
  fields: readonly SourceFieldSpec[]
  leading?: ReactNode
  /** A control in the column after the fields. */
  trailing?: ReactNode
  className?: string
}>) {
  const id = useId()
  const errors = fields.flatMap((field, index) => field.error
    ? [{ id: `${id}-error-${index}`, text: `${field.label}: ${field.error}` }]
    : [])
  return <>
    <div className={[leading ? 'appearance-row' : 'appearance-pair', className].filter(Boolean).join(' ')}>
      {leading}
      {fields.map((field, index) => {
        const { minimum, maximum, unit, open, periodic } = APPEARANCE_SETTING_RANGES[field.setting]
        return (
          <label key={field.setting} className={`appearance-field${leading ? ' is-narrow' : ''}`}>
            <span>{field.label}</span>
            <span className={`appearance-source${field.error ? ' is-invalid' : ''}`}>
              <input
                type="text"
                inputMode="decimal"
                spellCheck={false}
                autoComplete="off"
                value={field.source}
                placeholder={String(Number(field.placeholder.toFixed(2)))}
                title={periodic
                  ? `Any angle in ${unit}, or a scalar expression such as pi / 4; 2π apart, angles are the same`
                  : open
                    ? `Any number of ${unit} or scalar expression; below ${minimum} draws as ${minimum}`
                    : `${minimum} to ${maximum} ${unit}, or a scalar expression`}
                aria-invalid={field.error ? true : undefined}
                aria-describedby={field.error ? `${id}-error-${index}` : undefined}
                onChange={(event) => field.onChange(event.target.value)}
              />
              <span className="appearance-unit" aria-hidden="true">{unit}</span>
            </span>
          </label>
        )
      })}
      {trailing}
    </div>
    {errors.map((error) => <p key={error.id} id={error.id} className="appearance-error">{error.text}</p>)}
  </>
}

const ANCHOR_GRID: readonly LabelAnchor[] = [
  'top-left', 'top', 'top-right',
  'left', 'center', 'right',
  'bottom-left', 'bottom', 'bottom-right',
]

/** The label's position around its anchor: eight places and the center, and Auto beside them. */
function AnchorGrid({ value, onChange }: Readonly<{ value: LabelAnchor; onChange(anchor: LabelAnchor): void }>) {
  return (
    <div className="appearance-anchor" role="group" aria-label="Label position">
      <div className="appearance-anchor-grid">
        {ANCHOR_GRID.map((anchor) => {
          const name = capitalized(anchor.replace('-', ' '))
          return <button key={anchor} type="button" aria-label={name} title={name}
            aria-pressed={value === anchor} onClick={() => onChange(anchor)} />
        })}
      </div>
      <button type="button" className="appearance-anchor-auto" aria-label="Automatic position"
        title="Auto: first position without collision"
        aria-pressed={value === 'auto'} onClick={() => onChange('auto')}>Auto</button>
    </div>
  )
}

/** A switch laid out like a field: small caption above, switch below. */
function OrientationField({ checked, onChange }: Readonly<{ checked: boolean; onChange(checked: boolean): void }>) {
  return (
    <label className="appearance-field appearance-field-toggle">
      <span>Orientation</span>
      <input type="checkbox" role="switch" aria-label="Orientation visible" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  )
}

/**
 * A point style's icon, from the mock-up: the outer shape at 20 % opacity and
 * the core, which grows into it while the button is hovered.
 */
function pointIcon(pointStyle: PointStyle): ReactNode {
  const core = pointStyle === 'diamond' || pointStyle === 'plus' ? 3.1 : 3.6
  return <>
    <PointShape pointStyle={pointStyle} x={14} y={10} radius={core * POINT_OUTER_SCALE}
      fill="currentColor" stroke="none" opacity={0.2} />
    <g className="point-icon-core">
      <PointShape pointStyle={pointStyle} x={14} y={10} radius={core} fill="currentColor" stroke="none" />
    </g>
  </>
}

const POINT_OPTIONS: readonly (readonly [PointStyle, string, ReactNode])[] = (
  [['dot', 'Dot'], ['ring', 'Ring'], ['cross', 'Cross'], ['plus', 'Plus'], ['square', 'Square'], ['diamond', 'Diamond']] as const
).map(([pointStyle, name]) => [pointStyle, name, pointIcon(pointStyle)] as const)

// Icons drawn in a 28 × 20 box, copied from the validated mock-up (#216).
const STROKE_OPTIONS: readonly (readonly [StrokeStyle, string, ReactNode])[] = [
  ['solid', 'Solid', <path key="solid" d="M3 10 H25" fill="none" strokeWidth="2.2" />],
  ['dashed', 'Dashed', <path key="dashed" d="M3 10 H25" fill="none" strokeWidth="2.2" strokeDasharray="4 3" />],
  ['dotted', 'Dotted', <path key="dotted" d="M4 10 H25" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="0 4.2" />],
]

const SHAPE_ICONS = {
  'from-vectors': <polygon points="3,17 9,3 25,3 19,17" />,
  disk: <circle cx="14" cy="10" r="7.5" />,
  square: <rect x="7" y="2.5" width="14" height="14" />,
}

// One origin (5, 16) and one direction (38° up) shared by the three icons.
const IDEAL_ICONS = {
  vector: <>
    <circle cx="5" cy="16" r="1.6" fill="currentColor" stroke="none" />
    <path d="M5 16 L12.5 10.2" fill="none" />
    <polygon points="16.03,7.38 14.09,12.2 10.89,8.1" fill="currentColor" />
  </>,
  ideal: <>
    <circle cx="5" cy="16" r="1.4" fill="currentColor" stroke="none" opacity=".45" />
    <path d="M9.14 0.55 A16 16 0 0 1 20.76 13.22" fill="none" strokeDasharray="2.2 2" />
    <circle cx="17.61" cy="6.15" r="2.5" fill="currentColor" stroke="none" />
  </>,
  both: <>
    <circle cx="5" cy="16" r="1.6" fill="currentColor" stroke="none" />
    <path d="M9.14 0.55 A16 16 0 0 1 20.76 13.22" fill="none" strokeDasharray="2.2 2" />
    <path d="M5 16 L10.5 11.7" fill="none" />
    <polygon points="13.6,9.3 11.9,13.1 9.4,9.9" fill="currentColor" />
    <circle cx="17.61" cy="6.15" r="2.5" fill="currentColor" stroke="none" />
  </>,
}

/** The three parts of a list of points, drawn or not: its points, its border, its fill. */
const POINT_PART_ICONS = {
  shown: <><circle cx="6" cy="14" r="2.3" fill="currentColor" /><circle cx="14" cy="5" r="2.3" fill="currentColor" /><circle cx="22" cy="14" r="2.3" fill="currentColor" /></>,
  hidden: <g opacity=".45" fill="none" strokeDasharray="1.6 1.6"><circle cx="6" cy="14" r="2.3" /><circle cx="14" cy="5" r="2.3" /><circle cx="22" cy="14" r="2.3" /></g>,
  loop: <path d="M6 14 L14 5 L22 14 Z" fill="none" />,
  open: <path d="M6 14 L14 5 L22 14" fill="none" />,
  noBorder: <path d="M6 14 L14 5 L22 14 Z" fill="none" opacity=".45" strokeDasharray="1.6 2" />,
  filled: <path d="M6 14 L14 5 L22 14 Z" fill="currentColor" fillOpacity=".4" stroke="none" />,
  empty: <path d="M6 14 L14 5 L22 14 Z" fill="none" opacity=".45" strokeDasharray="1.6 2" />,
}

const PLAYBACK_ICONS = {
  once: <><path d="M4 10 H20" fill="none" /><path d="M16 6 L20 10 L16 14" fill="none" /><path d="M24 4 V16" fill="none" /></>,
  loop: <><path d="M20 6 A7 6 0 1 0 21 13" fill="none" /><path d="M17 3 L21 6.5 L17 9" fill="none" /></>,
  'ping-pong': <>
    <path d="M5 7 H22" fill="none" /><path d="M18 3.5 L22 7 L18 10.5" fill="none" />
    <path d="M23 13 H6" fill="none" /><path d="M10 9.5 L6 13 L10 16.5" fill="none" />
  </>,
}

/**
 * Deletes a folder with its contents from its menu, after the same sustained
 * hold as the trash of its row (#364), the fill sweeping across the button.
 */
function HoldToDeleteButton({ label, onConfirm }: Readonly<{ label: string; onConfirm(): void }>) {
  const hold = useHoldToConfirm(onConfirm)
  return (
    <button
      type="button"
      className={`appearance-delete hold-action${hold.holding ? ' is-holding' : ''}`}
      aria-label={label}
      title="Hold to delete the folder and what it holds"
      {...hold.props}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M2.5 4h11M6.5 4V2.5h3V4M4 4l.7 9.5h6.6L12 4M6.8 6.5v4.5M9.2 6.5v4.5" />
      </svg>
      <span aria-hidden="true">Delete folder</span>
    </button>
  )
}
