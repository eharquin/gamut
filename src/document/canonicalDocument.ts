import { defaultStyleForKind, STUDIO_COLORS } from '../components/appearancePalette'
import { CURRENT_LANGUAGE_VERSION, migrateLabelToVersion2, migrateSourceToVersion2 } from '../language/migrateLanguage'
import { declaredName } from '../language/declaredName'
import {
  FOLDER_OVERWRITE_SECTIONS,
  type ExpressionControl,
  type ExpressionDocument,
  type ExpressionItem,
  type ExpressionAppearance,
  type FolderOverwriteSection,
  type ItemNormalization,
  type LabelAnchor,
  type LinePrimitiveStyle,
  type PointPrimitiveStyle,
  type PointStyle,
  type StrokeStyle,
} from './expressionDocument'
import {
  folderKey,
  folderNameProblem,
  MAX_EXPRESSION_FOLDERS,
  MAX_FOLDER_DEPTH,
  parentPath,
  type FolderPath,
} from './folderModel'

export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024
export const MAX_SOURCE_LENGTH = 65_536
export const MAX_MIGRATION_STEPS = 32
/**
 * The theme of the interface, a preference of the person and not of a graph:
 * since format version 17 no document stores it (#595).
 */
export type ThemeMode = 'system' | 'light' | 'dark'
export const CURRENT_FORMAT_VERSION = 17
export type CanonicalPrimitiveStyles = Readonly<{ points: PointPrimitiveStyle; lines: LinePrimitiveStyle }>
export type CanonicalAppearance = Readonly<{
  visible: boolean
  labelVisible: boolean
  label: string
  style: string
  /** The item identity of a color row whose color overrides `style` (#416), or null. */
  colorItemId: string | null
  borderVisible: boolean
  orientationVisible: boolean
  bivectorShape: 'from-vectors' | 'disk' | 'square'
  idealPointDisplay: 'vector' | 'ideal' | 'both'
  strokeStyle: StrokeStyle
  strokeWidthSource: string
  pointStyle: PointStyle
  pointSizeSource: string
  opacitySource: string
  labelAngleSource: string
  labelSizeSource: string
  labelDistanceSource: string
  labelAnchor: LabelAnchor
  labelOnly: boolean
  draggable: boolean
  sliderInCanvas: boolean
  primitiveStyles: CanonicalPrimitiveStyles
}>
type Appearance = CanonicalAppearance
/** `folder` is present only for an item inside a folder (DOC-013, §2.4). */
type Item = Readonly<{ id: string; kind: 'expression' | 'annotation'; source: string; positionSource: string | null; normalization: ItemNormalization | null; control: ExpressionControl | null; folder?: FolderPath }>
/** A folder with its collapsed state, and its own appearance, which it may overwrite on its rows (§2.4). */
export type CanonicalFolder = Readonly<{ path: FolderPath; collapsed: boolean; overwrite: readonly FolderOverwriteSection[]; appearance: Appearance | null; before: string | null }>
export type CanonicalViewport = Readonly<{ kind: 'none' }> | Readonly<{ kind: 'two-dimensional'; centerX: number; centerY: number; zoom: number }>

export type CanonicalDocument = Readonly<{
  id: string
  formatVersion: typeof CURRENT_FORMAT_VERSION
  languageVersion: typeof CURRENT_LANGUAGE_VERSION
  algebra: Readonly<{ algebraId: string; definitionVersion: number; conventionVersion: number; parameters: Readonly<Record<string, unknown>> }>
  interpretation: Readonly<{ interpretationId: string; interpretationVersion: number }> | null
  metadata: Readonly<{ title: string; description: string }>
  items: readonly Item[]
  appearance: Readonly<Record<string, Appearance>>
  folders: readonly CanonicalFolder[]
  view: Readonly<{
    visualizerId: string | null
    positionEnabled: boolean
    /** Whether the canvas view is locked against panning and zooming (#521). */
    viewportLocked: boolean
    viewport: CanonicalViewport
    display: Readonly<{ decimalPlaces: number; axisLabelsVisible: boolean; graduationsVisible: boolean; gridVisible: boolean; objectScale: number; showApproximatedResidue: boolean; valuesVisible: boolean; labelsVisible: boolean }>
  }>
}>

export class DocumentFormatError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
    this.name = 'DocumentFormatError'
  }
}

const registeredStyles = new Set(STUDIO_COLORS.map(({ id }) => id))
export const STROKE_STYLES: readonly StrokeStyle[] = ['solid', 'dashed', 'dotted']
export const POINT_STYLES: readonly PointStyle[] = ['dot', 'ring', 'cross', 'plus', 'square', 'diamond']
export const LABEL_ANCHORS: readonly LabelAnchor[] = ['auto', 'top-left', 'top', 'top-right', 'left', 'right', 'bottom-left', 'bottom', 'bottom-right', 'center']
const POINT_LIST_DISPLAYS = ['none', 'open-polyline', 'closed-loop'] as const
const NORMALIZATIONS: readonly ItemNormalization[] = ['natural', 'euclidean', 'ideal']
/** Appearance sources: numeric settings stored as source text; empty selects the kind default. */
export const APPEARANCE_SOURCE_FIELDS = ['strokeWidthSource', 'pointSizeSource', 'opacitySource', 'labelAngleSource', 'labelSizeSource', 'labelDistanceSource'] as const
const APPEARANCE_FIELDS = ['visible', 'labelVisible', 'label', 'style', 'colorItemId', 'borderVisible', 'orientationVisible', 'bivectorShape', 'idealPointDisplay', 'strokeStyle', 'pointStyle', 'labelAnchor', 'labelOnly', 'draggable', 'sliderInCanvas', 'primitiveStyles', ...APPEARANCE_SOURCE_FIELDS]
const requiredRoot = ['id', 'formatVersion', 'languageVersion', 'algebra', 'interpretation', 'metadata', 'items', 'appearance', 'folders', 'view']

function fail(code: string, message: string): never {
  throw new DocumentFormatError(code, message)
}

function record(value: unknown, path: string, keys: readonly string[]): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    fail('DOCUMENT_SCHEMA', path + ' must be an object.')
  const result = value as Record<string, unknown>
  // The same keys, as many and each present, which two sorted copies told
  // at a cost on every record of every save and comparison (#446); the
  // sorted list is written only into the diagnostic.
  let count = 0
  for (const key in result) if (Object.hasOwn(result, key)) count += 1
  if (count !== keys.length || !keys.every((key) => Object.hasOwn(result, key)))
    fail('DOCUMENT_UNKNOWN_FIELD', path + ' must contain exactly: ' + [...keys].sort().join(', ') + '.')
  return result
}

function text(value: unknown, path: string, nonempty = false): string {
  if (typeof value !== 'string' || (nonempty && value.length === 0))
    fail('DOCUMENT_SCHEMA', path + ' must be a string' + (nonempty ? ' and cannot be empty.' : '.'))
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1)
      if (next < 0xdc00 || next > 0xdfff) fail('DOCUMENT_UNICODE', path + ' contains a lone surrogate.')
      index += 1
    } else if (code >= 0xdc00 && code <= 0xdfff) fail('DOCUMENT_UNICODE', path + ' contains a lone surrogate.')
  }
  return value
}

function truth(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') fail('DOCUMENT_SCHEMA', path + ' must be a boolean.')
  return value
}

function finite(value: unknown, path: string, positive = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || (positive && value <= 0))
    fail('DOCUMENT_NUMBER', path + ' must be a finite' + (positive ? ' positive' : '') + ' number.')
  if (Number.isInteger(value) && !Number.isSafeInteger(value))
    fail('DOCUMENT_NUMBER', path + ' is outside the safe integer range.')
  return Object.is(value, -0) ? 0 : value
}

function positiveInteger(value: unknown, path: string): number {
  const result = finite(value, path, true)
  if (!Number.isSafeInteger(result)) fail('DOCUMENT_SCHEMA', path + ' must be a positive integer.')
  return result
}

function jsonValue(value: unknown, path: string): unknown {
  if (value === null || typeof value === 'boolean') return value
  if (typeof value === 'string') return text(value, path)
  if (typeof value === 'number') return finite(value, path)
  if (Array.isArray(value)) return value.map((entry, index) => jsonValue(entry, path + '[' + index + ']'))
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(
      ([key, entry]) => [text(key, path + ' key'), jsonValue(entry, path + '.' + key)],
    ))
  }
  fail('DOCUMENT_SCHEMA', path + ' is not a JSON value.')
}

function control(value: unknown, path: string): ExpressionControl | null {
  if (value === null) return null
  const item = record(value, path, ['mode', 'minimumSource', 'maximumSource', 'stepSource', 'animation'])
  if (item.mode !== 'number' && item.mode !== 'slider')
    fail('DOCUMENT_SCHEMA', path + '.mode is invalid.')
  const sources = ['minimumSource', 'maximumSource', 'stepSource'] as const
  const parsedSources = Object.fromEntries(sources.map((key) => {
    const source = text(item[key], path + '.' + key)
    if (source.length > MAX_SOURCE_LENGTH) fail('LIMIT_SOURCE_LENGTH', path + '.' + key + ' exceeds the source limit.')
    return [key, source]
  })) as Pick<ExpressionControl, typeof sources[number]>
  let animation: ExpressionControl['animation'] = null
  if (item.animation !== null) {
    const value = record(item.animation, path + '.animation', ['mode', 'direction', 'durationSeconds'])
    if (value.mode !== 'once' && value.mode !== 'loop' && value.mode !== 'ping-pong')
      fail('DOCUMENT_SCHEMA', path + '.animation.mode is invalid.')
    if (value.direction !== 'forward' && value.direction !== 'reverse')
      fail('DOCUMENT_SCHEMA', path + '.animation.direction is invalid.')
    animation = {
      mode: value.mode,
      direction: value.direction,
      durationSeconds: finite(value.durationSeconds, path + '.animation.durationSeconds', true),
    }
  }
  return { mode: item.mode, ...parsedSources, animation }
}

// JSON.parse does not expose duplicate members. Scan the bounded input first,
// then let JSON.parse enforce the remaining JSON grammar.
export function rejectDuplicateKeys(source: string): void {
  const stack: Array<{ keys: Set<string>; expectsKey: boolean }> = []
  let inString = false
  let escaped = false
  let start = 0
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') {
        inString = false
        const frame = stack.at(-1)
        let cursor = index + 1
        while (/\s/.test(source[cursor] ?? '')) cursor += 1
        if (frame?.expectsKey && source[cursor] === ':') {
          const key = JSON.parse(source.slice(start, index + 1)) as string
          if (frame.keys.has(key)) fail('DOCUMENT_DUPLICATE_KEY', 'Duplicate object key “' + key + '”.')
          frame.keys.add(key)
          frame.expectsKey = false
        }
      }
      continue
    }
    if (char === '"') { inString = true; start = index }
    else if (char === '{') stack.push({ keys: new Set(), expectsKey: true })
    else if (char === '}') stack.pop()
    else if (char === ',' && stack.length > 0) stack[stack.length - 1].expectsKey = true
  }
}

/**
 * What opening a document written by an earlier GAMUT changed (#343): the
 * versions it was written in, and how many rows the language migration
 * rewrote. A document already in the current versions has none.
 */
export type DocumentMigration = Readonly<{
  formatVersion: number
  languageVersion: number
  /**
   * The rows and folders whose sources the language migration rewrote, named
   * as the panel shows them: the declared name, `row N`, or `folder A/B`.
   */
  rewritten: readonly string[]
}>

const migrations = new WeakMap<CanonicalDocument, DocumentMigration>()

/** The migration that produced a parsed document, or null when it was current. */
export function documentMigration(document: CanonicalDocument): DocumentMigration | null {
  return migrations.get(document) ?? null
}

/**
 * The rows and folders of a raw document, by a name the reader recognizes,
 * as comparable text: an item with its appearance, a folder with its own.
 */
function rowTexts(value: unknown): Map<string, string> {
  const document = value as { items?: unknown; appearance?: unknown; folders?: unknown }
  const texts = new Map<string, string>()
  const appearance = (document.appearance ?? {}) as Record<string, unknown>
  if (Array.isArray(document.items)) {
    (document.items as { id?: unknown; source?: unknown }[]).forEach((item, index) => {
      if (typeof item?.id !== 'string') return
      const name = typeof item.source === 'string' ? declaredName(item.source) : null
      texts.set(`${item.id}\u0000${name ?? `row ${index + 1}`}`, JSON.stringify([item, appearance[item.id]]))
    })
  }
  if (Array.isArray(document.folders)) {
    for (const folder of document.folders as { path?: unknown }[]) {
      if (Array.isArray(folder?.path)) texts.set(`\u0000folder ${folder.path.join('/')}`, JSON.stringify(folder))
    }
  }
  return texts
}

export function parseCanonicalDocument(source: string): CanonicalDocument {
  if (new TextEncoder().encode(source).byteLength > MAX_DOCUMENT_BYTES)
    fail('LIMIT_DOCUMENT_DECODED_SIZE', 'Document exceeds the 4 MiB limit.')
  rejectDuplicateKeys(source)
  let value: unknown
  try { value = JSON.parse(source) } catch { fail('DOCUMENT_JSON', 'Document is not valid JSON.') }
  const raw = value as { formatVersion?: unknown; languageVersion?: unknown }
  const formatMigrated = migrateDocument(value)
  const languageMigrated = migrateLanguage(formatMigrated)
  const document = validateCanonicalDocument(languageMigrated)
  if (raw.formatVersion !== CURRENT_FORMAT_VERSION || raw.languageVersion !== CURRENT_LANGUAGE_VERSION) {
    const before = rowTexts(formatMigrated)
    const after = rowTexts(languageMigrated)
    migrations.set(document, {
      formatVersion: Number(raw.formatVersion),
      languageVersion: Number(raw.languageVersion),
      rewritten: [...after].filter(([key, text]) => before.get(key) !== text).map(([key]) => key.split('\u0000')[1]),
    })
  }
  return document
}

/** A copy of `record` without `key`. */
function withoutKey(record: Record<string, unknown>, key: string): Record<string, unknown> {
  const { [key]: _dropped, ...rest } = record
  return rest
}

/**
 * Version-selection boundary. Older formats migrate one deterministic step at
 * a time, looping until the current version is reached, bounded by
 * `MAX_MIGRATION_STEPS` before schema evaluation.
 */
export function migrateDocument(value: unknown): unknown {
  let current = value
  for (let step = 0; step < MAX_MIGRATION_STEPS; step += 1) {
    if (current === null || typeof current !== 'object' || Array.isArray(current))
      fail('DOCUMENT_SCHEMA', 'document must be an object.')
    const document = current as Record<string, unknown>
    const version = document.formatVersion
    if (version === CURRENT_FORMAT_VERSION) return current
    if (version === 1) {
      const appearance = document.appearance as Record<string, Record<string, unknown>>
      current = {
        ...document,
        formatVersion: 3,
        appearance: Object.fromEntries(Object.entries(appearance).map(
          ([id, entry]) => [id, { ...entry, borderVisible: false, orientationVisible: true, bivectorShape: 'from-vectors' }],
        )),
      }
      continue
    }
    if (version === 2) {
      const appearance = document.appearance as Record<string, Record<string, unknown>>
      current = {
        ...document,
        formatVersion: 3,
        appearance: Object.fromEntries(Object.entries(appearance).map(
          ([id, entry]) => [id, { ...entry, orientationVisible: true, bivectorShape: 'from-vectors' }],
        )),
      }
      continue
    }
    if (version === 3) {
      const view = document.view as Record<string, unknown>
      const display = view.display as Record<string, unknown>
      current = {
        ...document,
        formatVersion: 4,
        // Preserves the pre-existing document's exact prior appearance:
        // format version 3 always showed residue, since the toggle did not
        // exist yet.
        view: { ...view, display: { ...display, showApproximatedResidue: true } },
      }
      continue
    }
    if (version === 4) {
      // Version 4 drew ideal points only as edge markers; PGA documents did
      // not exist yet, so the new default applies to every record.
      const appearance = document.appearance as Record<string, Record<string, unknown>>
      current = {
        ...document,
        formatVersion: 5,
        appearance: Object.fromEntries(Object.entries(appearance).map(
          ([id, entry]) => [id, { ...entry, idealPointDisplay: 'vector' }],
        )),
      }
      continue
    }
    if (version === 5) {
      // Version 5 drew every point list as independent, visible markers.
      const appearance = document.appearance as Record<string, Record<string, unknown>>
      current = {
        ...document,
        formatVersion: 6,
        appearance: Object.fromEntries(Object.entries(appearance).map(
          ([id, entry]) => [id, { ...entry, pointListDisplay: 'none', pointMarkersVisible: true }],
        )),
      }
      continue
    }
    if (version === 6) {
      current = { ...document, formatVersion: 7, appearance: migrateVersion6Appearance(document.appearance) }
      continue
    }
    if (version === 7) {
      const view = document.view as Record<string, unknown>
      const display = view.display as Record<string, unknown>
      current = {
        ...document,
        formatVersion: 8,
        // Format version 7 always showed the values under the expressions,
        // since the setting did not exist yet (#191), and had no folders, so
        // every item stays at the top level in its order (#83).
        view: { ...view, display: { ...display, valuesVisible: true } },
        folders: [],
      }
      continue
    }
    if (version === 8) {
      current = {
        ...document,
        formatVersion: 9,
        // Version 8 was never released, and a document written before folders joined it has none (#83).
        folders: 'folders' in document ? document.folders : [],
        // A version 8 annotation kept its `#` marker in its source. A note now
        // stores its text only, where a leading `#` would be a heading.
        items: Array.isArray(document.items) ? document.items.map(migrateVersion8Item) : document.items,
      }
      continue
    }
    if (version === 9) {
      current = {
        ...document,
        formatVersion: 10,
        // Version 9 folders had no appearance of their own and overwrote nothing.
        folders: Array.isArray(document.folders)
          ? document.folders.map((folder: unknown) => folder !== null && typeof folder === 'object' && !Array.isArray(folder)
            ? { ...folder, overwriteAppearance: false, appearance: null }
            : folder)
          : document.folders,
      }
      continue
    }
    if (version === 10) {
      current = {
        ...document,
        formatVersion: 11,
        // Version 10 showed every empty folder after the rows of its parent.
        folders: Array.isArray(document.folders)
          ? document.folders.map((folder: unknown) => folder !== null && typeof folder === 'object' && !Array.isArray(folder)
            ? { ...folder, before: null }
            : folder)
          : document.folders,
      }
      continue
    }
    if (version === 11) {
      // Version 11 labels were never drawn alone.
      const withLabelSettings = (appearance: unknown) => {
        if (appearance === null || typeof appearance !== 'object' || Array.isArray(appearance)) return appearance
        const { labelAngleSource } = appearance as Record<string, unknown>
        return {
          ...appearance,
          labelOnly: false,
          // Every object that could be dragged was.
          draggable: true,
          // Scalars were only controlled from their rows.
          sliderInCanvas: false,
          // Label angles were in degrees and are now in radians: the source is
          // converted in place, so that the label keeps its angle.
          ...(typeof labelAngleSource === 'string' && labelAngleSource.trim() !== ''
            ? { labelAngleSource: degreesToRadiansSource(labelAngleSource) }
            : {}),
        }
      }
      const appearance = document.appearance
      const view = document.view
      const display = view !== null && typeof view === 'object' ? (view as Record<string, unknown>).display : undefined
      current = {
        ...document,
        formatVersion: 12,
        // Version 11 always drew the labels its objects showed.
        view: display !== null && typeof display === 'object'
          ? { ...(view as Record<string, unknown>), display: { ...display, labelsVisible: true } }
          : view,
        appearance: appearance !== null && typeof appearance === 'object' && !Array.isArray(appearance)
          ? Object.fromEntries(Object.entries(appearance).map(([id, entry]) => [id, withLabelSettings(entry)]))
          : appearance,
        folders: Array.isArray(document.folders)
          ? document.folders.map((folder: unknown) => folder !== null && typeof folder === 'object' && !Array.isArray(folder) &&
            'appearance' in folder
            ? { ...folder, appearance: withLabelSettings((folder as Record<string, unknown>).appearance) }
            : folder)
          : document.folders,
      }
      continue
    }
    if (version === 12) {
      // Version 12 lists never filled the polygon of their points.
      const withFill = (appearance: unknown) => {
        if (appearance === null || typeof appearance !== 'object' || Array.isArray(appearance)) return appearance
        const styles = (appearance as Record<string, unknown>).primitiveStyles
        if (styles === null || typeof styles !== 'object' || Array.isArray(styles)) return appearance
        const points = (styles as Record<string, unknown>).points
        if (points === null || typeof points !== 'object' || Array.isArray(points)) return appearance
        return {
          ...appearance,
          primitiveStyles: { ...styles, points: { ...points, fill: false, fillOpacitySource: '' } },
        }
      }
      const appearance = document.appearance
      current = {
        ...document,
        formatVersion: 13,
        appearance: appearance !== null && typeof appearance === 'object' && !Array.isArray(appearance)
          ? Object.fromEntries(Object.entries(appearance).map(([id, entry]) => [id, withFill(entry)]))
          : appearance,
        folders: Array.isArray(document.folders)
          ? document.folders.map((folder: unknown) => folder !== null && typeof folder === 'object' && !Array.isArray(folder) &&
            'appearance' in folder
            ? { ...folder, appearance: withFill((folder as Record<string, unknown>).appearance) }
            : folder)
          : document.folders,
      }
      continue
    }
    if (version === 13) {
      // A version 13 folder overwrote all of its rows' appearance or none of it:
      // all of it is every section (#376).
      current = {
        ...document,
        formatVersion: 14,
        folders: Array.isArray(document.folders)
          ? document.folders.map((folder: unknown, index: number) => {
            if (folder === null || typeof folder !== 'object' || Array.isArray(folder)) return folder
            // A version 13 folder has the boolean, and not the field that replaces it.
            const { overwriteAppearance, ...rest } = folder as Record<string, unknown>
            const path = 'folders[' + index + ']'
            if (typeof overwriteAppearance !== 'boolean') fail('DOCUMENT_SCHEMA', path + '.overwriteAppearance must be a boolean in format version 13.')
            if ('overwrite' in rest) fail('DOCUMENT_UNKNOWN_FIELD', path + '.overwrite is not a field of format version 13.')
            return { ...rest, overwrite: overwriteAppearance ? [...FOLDER_OVERWRITE_SECTIONS] : [] }
          })
          : document.folders,
      }
      continue
    }
    if (version === 14) {
      // Version 14 objects took their color from their style alone (#416).
      const withColorRow = (appearance: unknown) =>
        appearance === null || typeof appearance !== 'object' || Array.isArray(appearance)
          ? appearance
          : { ...appearance, colorItemId: null }
      const appearance = document.appearance
      current = {
        ...document,
        formatVersion: 15,
        appearance: appearance !== null && typeof appearance === 'object' && !Array.isArray(appearance)
          ? Object.fromEntries(Object.entries(appearance).map(([id, entry]) => [id, withColorRow(entry)]))
          : appearance,
        folders: Array.isArray(document.folders)
          ? document.folders.map((folder: unknown) => folder !== null && typeof folder === 'object' && !Array.isArray(folder) &&
            'appearance' in folder
            ? { ...folder, appearance: withColorRow((folder as Record<string, unknown>).appearance) }
            : folder)
          : document.folders,
      }
      continue
    }
    if (version === 15) {
      // The lock of the canvas view was a preference of the browser (#521):
      // a version 15 document opens unlocked.
      const view = document.view
      current = {
        ...document,
        formatVersion: 16,
        view: view !== null && typeof view === 'object' && !Array.isArray(view) ? { ...view, viewportLocked: false } : view,
      }
      continue
    }
    if (version === 16) {
      // The theme was a setting of each graph; it is a preference of the
      // person (#595), so the theme a version 16 document stores is dropped.
      const view = document.view
      const display = view !== null && typeof view === 'object' && !Array.isArray(view)
        ? (view as Record<string, unknown>).display
        : undefined
      current = {
        ...document,
        formatVersion: 17,
        view: display !== null && typeof display === 'object' && !Array.isArray(display)
          ? { ...view as Record<string, unknown>, display: withoutKey(display as Record<string, unknown>, 'theme') }
          : view,
      }
      continue
    }
    fail('DOCUMENT_FORMAT_VERSION', 'Unsupported format version ' + String(version) + '.')
  }
  fail('DOCUMENT_FORMAT_VERSION', 'Migration exceeded the maximum number of steps.')
}

/**
 * Language migration, after the format migration: a document of language
 * version 1 has every expression source rewritten in version 2 (`A.norm`
 * becomes `norm(A)`), in its items, slider bounds, appearance sources and
 * label insertions. Annotations are text and stay unchanged. A version newer
 * than this build is refused.
 */
export function migrateLanguage(value: unknown): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  const document = value as Record<string, unknown>
  const version = document.languageVersion
  if (typeof version === 'number' && Number.isInteger(version) && version > CURRENT_LANGUAGE_VERSION)
    fail('DOCUMENT_LANGUAGE_VERSION', 'Unsupported language version ' + String(version) + '.')
  // Version 2 to 3 only reserves names (#381): nothing is rewritten.
  if (version === 2) return { ...document, languageVersion: CURRENT_LANGUAGE_VERSION }
  if (version !== 1) return value
  // A source the rewrite would take over the source limit keeps its version 1
  // text, which reports the function form instead of refusing the document.
  const bounded = (text: string, migrated: string) => migrated.length > MAX_SOURCE_LENGTH ? text : migrated
  const source = (text: string) => bounded(text, migrateSourceToVersion2(text))
  const sources = (entry: unknown): unknown => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return entry
    return Object.fromEntries(Object.entries(entry as Record<string, unknown>).map(([key, field]) => [key,
      typeof field === 'string' && key.endsWith('Source') ? source(field)
        : typeof field === 'string' && key === 'label' ? bounded(field, migrateLabelToVersion2(field))
          : key === 'primitiveStyles' || key === 'points' || key === 'lines' || key === 'control' ? sources(field)
            : field]))
  }
  const item = (entry: unknown): unknown => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return entry
    const record = sources(entry) as Record<string, unknown>
    return record.kind === 'expression' && typeof record.source === 'string'
      ? { ...record, source: source(record.source) }
      : record
  }
  const appearance = document.appearance
  return {
    ...document,
    languageVersion: CURRENT_LANGUAGE_VERSION,
    items: Array.isArray(document.items) ? document.items.map(item) : document.items,
    appearance: appearance !== null && typeof appearance === 'object' && !Array.isArray(appearance)
      ? Object.fromEntries(Object.entries(appearance).map(([id, entry]) => [id, sources(entry)]))
      : appearance,
    folders: Array.isArray(document.folders)
      ? document.folders.map((folder: unknown) => folder !== null && typeof folder === 'object' && !Array.isArray(folder) &&
        'appearance' in folder
        ? { ...folder, appearance: sources((folder as Record<string, unknown>).appearance) }
        : folder)
      : document.folders,
  }
}

/**
 * Version 11 to 12: a label angle source in degrees, as the same angle in
 * radians. A plain number keeps its digits (`30` becomes `30 * pi / 180`); an
 * expression is put in parentheses.
 */
function degreesToRadiansSource(source: string): string {
  const trimmed = source.trim()
  return /^-?\d+(\.\d+)?$/.test(trimmed) ? `${trimmed} * pi / 180` : `(${trimmed}) * pi / 180`
}

/**
 * Version 8 to 9, for one item: the source of an annotation loses its first
 * `#` and the whitespace around the text, which is what version 8 displayed.
 */
function migrateVersion8Item(item: unknown): unknown {
  if (item === null || typeof item !== 'object' || Array.isArray(item)) return item
  const { kind, source } = item as Record<string, unknown>
  if (kind !== 'annotation' || typeof source !== 'string') return item
  const marker = source.indexOf('#')
  const text = marker >= 0 && source.slice(0, marker).trim() === '' ? source.slice(marker + 1) : source
  return { ...item, source: text.trim() }
}

/**
 * Version 6 to 7. Every new appearance source is empty (the kind default), so
 * drawings are unchanged. The fixed label position of version 6 becomes the
 * explicit `top-right` anchor. The list fields move into the points block:
 * `pointListDisplay` becomes `points.connection` and `pointMarkersVisible`
 * becomes `points.visible`; an unconnected list always drew its markers, so it
 * keeps them visible. The lines block copies the item's orientation, which
 * list lines used in version 6. Item normalization is unchanged.
 */
function migrateVersion6Appearance(value: unknown): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([id, entry]) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return [id, entry]
    const { pointListDisplay, pointMarkersVisible, ...rest } = entry as Record<string, unknown>
    return [id, {
      ...rest,
      strokeStyle: 'solid',
      strokeWidthSource: '',
      pointStyle: 'dot',
      pointSizeSource: '',
      opacitySource: '',
      labelAngleSource: '',
      labelSizeSource: '',
      labelDistanceSource: '',
      labelAnchor: 'top-right',
      primitiveStyles: {
        points: {
          visible: pointListDisplay === 'none' && typeof pointMarkersVisible === 'boolean' ? true : pointMarkersVisible,
          pointStyle: 'dot',
          pointSizeSource: '',
          connection: pointListDisplay,
          strokeStyle: 'solid',
          strokeWidthSource: '',
        },
        lines: {
          visible: true,
          strokeStyle: 'solid',
          strokeWidthSource: '',
          orientationVisible: rest.orientationVisible,
        },
      },
    }]
  }))
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], path: string): T {
  if (!allowed.includes(value as T)) fail('DOCUMENT_SCHEMA', path + ' is invalid.')
  return value as T
}

function appearanceSource(value: unknown, path: string): string {
  const source = text(value, path)
  if (source.length > MAX_SOURCE_LENGTH) fail('LIMIT_SOURCE_LENGTH', path + ' exceeds the source limit.')
  return source
}

function primitiveStyles(value: unknown, path: string): CanonicalPrimitiveStyles {
  const styles = record(value, path, ['points', 'lines'])
  const points = record(styles.points, path + '.points', ['visible', 'pointStyle', 'pointSizeSource', 'connection', 'strokeStyle', 'strokeWidthSource', 'fill', 'fillOpacitySource'])
  const lines = record(styles.lines, path + '.lines', ['visible', 'strokeStyle', 'strokeWidthSource', 'orientationVisible'])
  return {
    points: {
      visible: truth(points.visible, path + '.points.visible'),
      pointStyle: oneOf(points.pointStyle, POINT_STYLES, path + '.points.pointStyle'),
      pointSizeSource: appearanceSource(points.pointSizeSource, path + '.points.pointSizeSource'),
      connection: oneOf(points.connection, POINT_LIST_DISPLAYS, path + '.points.connection'),
      strokeStyle: oneOf(points.strokeStyle, STROKE_STYLES, path + '.points.strokeStyle'),
      strokeWidthSource: appearanceSource(points.strokeWidthSource, path + '.points.strokeWidthSource'),
      fill: truth(points.fill, path + '.points.fill'),
      fillOpacitySource: appearanceSource(points.fillOpacitySource, path + '.points.fillOpacitySource'),
    },
    lines: {
      visible: truth(lines.visible, path + '.lines.visible'),
      strokeStyle: oneOf(lines.strokeStyle, STROKE_STYLES, path + '.lines.strokeStyle'),
      strokeWidthSource: appearanceSource(lines.strokeWidthSource, path + '.lines.strokeWidthSource'),
      orientationVisible: truth(lines.orientationVisible, path + '.lines.orientationVisible'),
    },
  }
}

function appearanceRecord(value: unknown, path: string): Appearance {
  const item = record(value, path, APPEARANCE_FIELDS)
  const style = text(item.style, path + '.style', true)
  if (!registeredStyles.has(style)) fail('DOCUMENT_STYLE', 'Unknown style “' + style + '”.')
  return {
    visible: truth(item.visible, path + '.visible'),
    labelVisible: truth(item.labelVisible, path + '.labelVisible'),
    label: text(item.label, path + '.label'),
    style,
    // Any identity is kept: a deleted color row falls back to the style
    // with a diagnostic, and undoing the deletion brings its color back.
    colorItemId: item.colorItemId === null ? null : text(item.colorItemId, path + '.colorItemId', true),
    borderVisible: truth(item.borderVisible, path + '.borderVisible'),
    orientationVisible: truth(item.orientationVisible, path + '.orientationVisible'),
    bivectorShape: oneOf(item.bivectorShape, ['from-vectors', 'disk', 'square'] as const, path + '.bivectorShape'),
    idealPointDisplay: oneOf(item.idealPointDisplay, ['vector', 'ideal', 'both'] as const, path + '.idealPointDisplay'),
    strokeStyle: oneOf(item.strokeStyle, STROKE_STYLES, path + '.strokeStyle'),
    strokeWidthSource: appearanceSource(item.strokeWidthSource, path + '.strokeWidthSource'),
    pointStyle: oneOf(item.pointStyle, POINT_STYLES, path + '.pointStyle'),
    pointSizeSource: appearanceSource(item.pointSizeSource, path + '.pointSizeSource'),
    opacitySource: appearanceSource(item.opacitySource, path + '.opacitySource'),
    labelAngleSource: appearanceSource(item.labelAngleSource, path + '.labelAngleSource'),
    labelSizeSource: appearanceSource(item.labelSizeSource, path + '.labelSizeSource'),
    labelDistanceSource: appearanceSource(item.labelDistanceSource, path + '.labelDistanceSource'),
    labelAnchor: oneOf(item.labelAnchor, LABEL_ANCHORS, path + '.labelAnchor'),
    labelOnly: truth(item.labelOnly, path + '.labelOnly'),
    draggable: truth(item.draggable, path + '.draggable'),
    sliderInCanvas: truth(item.sliderInCanvas, path + '.sliderInCanvas'),
    primitiveStyles: primitiveStyles(item.primitiveStyles, path + '.primitiveStyles'),
  }
}

export function parseCanonicalDocumentBytes(bytes: Uint8Array): CanonicalDocument {
  if (bytes.byteLength > MAX_DOCUMENT_BYTES)
    fail('LIMIT_DOCUMENT_DECODED_SIZE', 'Document exceeds the 4 MiB limit.')
  let source: string
  try {
    source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    fail('DOCUMENT_UTF8', 'Document is not valid UTF-8.')
  }
  if (source.charCodeAt(0) === 0xfeff)
    fail('DOCUMENT_BOM', 'A canonical document cannot contain a byte-order mark.')
  return parseCanonicalDocument(source)
}

function folderPath(value: unknown, path: string): FolderPath {
  if (!Array.isArray(value)) fail('DOCUMENT_SCHEMA', path + ' must be an array of folder names.')
  if (value.length > MAX_FOLDER_DEPTH)
    fail('LIMIT_FOLDER_DEPTH', path + ' is nested deeper than ' + MAX_FOLDER_DEPTH + ' folders.')
  return value.map((name, index) => {
    const problem = folderNameProblem(typeof name === 'string' ? text(name, path + '[' + index + ']') : name)
    if (problem) fail(problem.code === 'FOLDER_NAME_EMPTY' ? 'DOCUMENT_FOLDER_NAME' : problem.code, path + '[' + index + ']: ' + problem.message)
    return name as string
  })
}

/**
 * The folders of a document (§2.4): closed records, each path declared once
 * with its parent, within the folder limits.
 */
/** The sections a folder overwrites: distinct, known, in canonical order (#376). */
function overwriteSections(value: unknown, path: string): FolderOverwriteSection[] {
  if (!Array.isArray(value)) fail('DOCUMENT_SCHEMA', path + ' must be an array.')
  const sections = value.map((section, index) => oneOf(section, FOLDER_OVERWRITE_SECTIONS, path + '[' + index + ']'))
  const canonical = FOLDER_OVERWRITE_SECTIONS.filter((section) => sections.includes(section))
  if (canonical.length !== sections.length || canonical.some((section, index) => section !== sections[index]))
    fail('DOCUMENT_SCHEMA', path + ' must list distinct sections in the order ' + FOLDER_OVERWRITE_SECTIONS.join(', ') + '.')
  return canonical
}

function folderList(value: unknown): CanonicalFolder[] {
  if (!Array.isArray(value)) fail('DOCUMENT_SCHEMA', 'folders must be an array.')
  if (value.length > MAX_EXPRESSION_FOLDERS)
    fail('LIMIT_FOLDER_COUNT', 'A document may contain at most ' + MAX_EXPRESSION_FOLDERS + ' folders.')
  const folders = value.map((entry, index): CanonicalFolder => {
    const path = 'folders[' + index + ']'
    const folder = record(entry, path, ['path', 'collapsed', 'overwrite', 'appearance', 'before'])
    const parsed = folderPath(folder.path, path + '.path')
    if (parsed.length === 0) fail('DOCUMENT_FOLDER_NAME', path + '.path cannot be empty.')
    return {
      path: parsed,
      collapsed: truth(folder.collapsed, path + '.collapsed'),
      overwrite: overwriteSections(folder.overwrite, path + '.overwrite'),
      appearance: folder.appearance === null ? null : appearanceRecord(folder.appearance, path + '.appearance'),
      // An item identity; one that names no item shows the empty folder last.
      before: folder.before === null ? null : text(folder.before, path + '.before', true),
    }
  })
  const keys = new Set<string>()
  for (const { path } of folders) {
    const key = folderKey(path)
    if (keys.has(key)) fail('DOCUMENT_DUPLICATE_FOLDER', 'Duplicate folder “' + path.join(' › ') + '”.')
    keys.add(key)
  }
  for (const { path } of folders) {
    if (path.length > 1 && !keys.has(folderKey(parentPath(path))))
      fail('DOCUMENT_ORPHAN_FOLDER', 'Folder “' + path.join(' › ') + '” has no declared parent.')
  }
  return folders
}

function languageVersion(value: unknown): typeof CURRENT_LANGUAGE_VERSION {
  const version = positiveInteger(value, 'languageVersion')
  if (version !== CURRENT_LANGUAGE_VERSION) fail('DOCUMENT_LANGUAGE_VERSION', 'Unsupported language version ' + String(version) + '.')
  return CURRENT_LANGUAGE_VERSION
}

export function validateCanonicalDocument(value: unknown): CanonicalDocument {
  const root = record(value, 'document', requiredRoot)
  if (root.formatVersion !== CURRENT_FORMAT_VERSION) fail('DOCUMENT_FORMAT_VERSION', 'Unsupported format version ' + String(root.formatVersion) + '.')
  const algebra = record(root.algebra, 'algebra', ['algebraId', 'definitionVersion', 'conventionVersion', 'parameters'])
  if (algebra.parameters === null || typeof algebra.parameters !== 'object' || Array.isArray(algebra.parameters))
    fail('DOCUMENT_SCHEMA', 'algebra.parameters must be an object.')
  const parameters = jsonValue(algebra.parameters, 'algebra.parameters') as Record<string, unknown>
  const metadata = record(root.metadata, 'metadata', ['title', 'description'])
  if (!Array.isArray(root.items)) fail('DOCUMENT_SCHEMA', 'items must be an array.')
  if (root.items.length > 1_000) fail('LIMIT_ITEM_COUNT', 'A document may contain at most 1000 items.')
  const folders = folderList(root.folders)
  const folderKeys = new Set(folders.map(({ path }) => folderKey(path)))
  const ids = new Set<string>()
  const items = root.items.map((entry, index): Item => {
    const path = 'items[' + index + ']'
    const hasFolderField = entry !== null && typeof entry === 'object' && !Array.isArray(entry) && 'folder' in entry
    const item = record(entry, path, ['id', 'kind', 'source', 'positionSource', 'normalization', 'control', ...(hasFolderField ? ['folder'] : [])])
    const folder = hasFolderField ? folderPath(item.folder, path + '.folder') : []
    if (folder.length > 0 && !folderKeys.has(folderKey(folder)))
      fail('DOCUMENT_ORPHAN_FOLDER', path + '.folder names an undeclared folder.')
    const id = text(item.id, path + '.id', true)
    if (ids.has(id)) fail('DOCUMENT_DUPLICATE_ID', 'Duplicate item identity “' + id + '”.')
    ids.add(id)
    if (item.kind !== 'expression' && item.kind !== 'annotation') fail('DOCUMENT_SCHEMA', path + '.kind is invalid.')
    const source = text(item.source, path + '.source')
    if (source.length > MAX_SOURCE_LENGTH) fail('LIMIT_SOURCE_LENGTH', path + '.source exceeds the source limit.')
    const positionSource = item.positionSource === null ? null : text(item.positionSource, path + '.positionSource')
    if (positionSource !== null && positionSource.length > MAX_SOURCE_LENGTH) fail('LIMIT_SOURCE_LENGTH', path + '.positionSource exceeds the source limit.')
    if (item.normalization !== null && !NORMALIZATIONS.includes(item.normalization as ItemNormalization)) fail('DOCUMENT_SCHEMA', path + '.normalization is invalid.')
    const parsedControl = control(item.control, path + '.control')
    if (item.kind === 'annotation' && (positionSource !== null || item.normalization !== null || parsedControl !== null))
      fail('DOCUMENT_SCHEMA', 'Annotations cannot have position, normalization, or controls.')
    return {
      id, kind: item.kind, source, positionSource, normalization: item.normalization as ItemNormalization | null, control: parsedControl,
      // An empty list means the top level, written without the field.
      ...(folder.length > 0 ? { folder } : {}),
    }
  })
  if (root.appearance === null || typeof root.appearance !== 'object' || Array.isArray(root.appearance))
    fail('DOCUMENT_SCHEMA', 'appearance must be an object.')
  const appearance: Record<string, Appearance> = {}
  for (const [id, entry] of Object.entries(root.appearance as Record<string, unknown>)) {
    if (!ids.has(id)) fail('DOCUMENT_ORPHAN_APPEARANCE', 'Appearance refers to unknown item “' + id + '”.')
    appearance[id] = appearanceRecord(entry, 'appearance.' + id)
  }
  if (Object.keys(appearance).length !== items.length) fail('DOCUMENT_SCHEMA', 'Every item requires one appearance record.')
  const interpretation = root.interpretation === null ? null : record(root.interpretation, 'interpretation', ['interpretationId', 'interpretationVersion'])
  const view = record(root.view, 'view', ['visualizerId', 'positionEnabled', 'viewportLocked', 'viewport', 'display'])
  if (view.viewport === null || typeof view.viewport !== 'object' || Array.isArray(view.viewport))
    fail('DOCUMENT_VIEWPORT', 'view.viewport must be a closed viewport object.')
  const viewportKind = (view.viewport as Record<string, unknown>).kind
  let viewport: CanonicalViewport
  if (viewportKind === 'none') {
    record(view.viewport, 'view.viewport', ['kind'])
    viewport = { kind: 'none' }
  } else if (viewportKind === 'two-dimensional') {
    const value = record(view.viewport, 'view.viewport', ['kind', 'centerX', 'centerY', 'zoom'])
    viewport = {
      kind: 'two-dimensional',
      centerX: finite(value.centerX, 'view.viewport.centerX'),
      centerY: finite(value.centerY, 'view.viewport.centerY'),
      zoom: finite(value.zoom, 'view.viewport.zoom', true),
    }
  } else {
    fail('DOCUMENT_VIEWPORT', 'view.viewport.kind must be “none” or “two-dimensional”.')
  }
  const display = record(view.display, 'view.display', ['decimalPlaces', 'axisLabelsVisible', 'graduationsVisible', 'gridVisible', 'objectScale', 'showApproximatedResidue', 'valuesVisible', 'labelsVisible'])
  const decimalPlaces = finite(display.decimalPlaces, 'view.display.decimalPlaces')
  if (!Number.isInteger(decimalPlaces) || decimalPlaces < 0 || decimalPlaces > 15)
    fail('DOCUMENT_SCHEMA', 'decimalPlaces must be an integer from 0 through 15.')
  return {
    id: text(root.id, 'document.id', true), formatVersion: CURRENT_FORMAT_VERSION,
    languageVersion: languageVersion(root.languageVersion),
    algebra: { algebraId: text(algebra.algebraId, 'algebra.algebraId', true), definitionVersion: positiveInteger(algebra.definitionVersion, 'algebra.definitionVersion'), conventionVersion: positiveInteger(algebra.conventionVersion, 'algebra.conventionVersion'), parameters },
    interpretation: interpretation && { interpretationId: text(interpretation.interpretationId, 'interpretation.interpretationId', true), interpretationVersion: positiveInteger(interpretation.interpretationVersion, 'interpretation.interpretationVersion') },
    metadata: { title: text(metadata.title, 'metadata.title'), description: text(metadata.description, 'metadata.description') },
    items, appearance, folders,
    view: {
      visualizerId: view.visualizerId === null ? null : text(view.visualizerId, 'view.visualizerId', true),
      positionEnabled: truth(view.positionEnabled, 'view.positionEnabled'),
      viewportLocked: truth(view.viewportLocked, 'view.viewportLocked'),
      viewport,
      display: { decimalPlaces, axisLabelsVisible: truth(display.axisLabelsVisible, 'view.display.axisLabelsVisible'), graduationsVisible: truth(display.graduationsVisible, 'view.display.graduationsVisible'), gridVisible: truth(display.gridVisible, 'view.display.gridVisible'), objectScale: finite(display.objectScale, 'view.display.objectScale', true), showApproximatedResidue: truth(display.showApproximatedResidue, 'view.display.showApproximatedResidue'), valuesVisible: truth(display.valuesVisible, 'view.display.valuesVisible'), labelsVisible: truth(display.labelsVisible, 'view.display.labelsVisible') },
    },
  }
}

function compareCodePointArrays(left: string, right: string): number {
  const leftPoints = Array.from(left, (value) => value.codePointAt(0) as number)
  const rightPoints = Array.from(right, (value) => value.codePointAt(0) as number)
  for (let index = 0; index < Math.min(leftPoints.length, rightPoints.length); index += 1) {
    if (leftPoints[index] !== rightPoints[index]) return leftPoints[index] - rightPoints[index]
  }
  return leftPoints.length - rightPoints.length
}

const isSurrogate = (unit: number): boolean => unit >= 0xd800 && unit <= 0xdfff

/**
 * Orders keys by Unicode code point, as the canonical format requires (#385).
 * Code-unit order is the same up to the first differing unit unless that unit
 * is half of a surrogate pair; only then are the code points compared.
 */
export function compareCodePoints(left: string, right: string): number {
  const length = Math.min(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    const leftUnit = left.charCodeAt(index)
    const rightUnit = right.charCodeAt(index)
    if (leftUnit === rightUnit) continue
    if (isSurrogate(leftUnit) || isSurrogate(rightUnit)) return compareCodePointArrays(left, right)
    return leftUnit - rightUnit
  }
  return left.length - right.length
}

export function serializeCanonicalDocument(document: CanonicalDocument): string {
  const source = canonicalJson(validateCanonicalDocument(document))
  if (new TextEncoder().encode(source).byteLength > MAX_DOCUMENT_BYTES)
    fail('LIMIT_DOCUMENT_DECODED_SIZE', 'Document exceeds the 4 MiB limit.')
  return source
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string')
    return JSON.stringify(value)
  if (typeof value === 'number')
    return Object.is(value, -0) ? '0' : JSON.stringify(value)
  if (Array.isArray(value))
    return '[' + value.map(canonicalJson).join(',') + ']'
  const object = value as Record<string, unknown>
  return '{' + Object.keys(object).sort(compareCodePoints).map(
    (key) => JSON.stringify(key) + ':' + canonicalJson(object[key]),
  ).join(',') + '}'
}

/**
 * The orientation an item without a stored one is saved with, from its kind:
 * the item's, and the one of a list's lines when it differs (#440).
 */
export type ResolvedOrientation = boolean | Readonly<{ item: boolean; lines: boolean }>

/**
 * A complete appearance record from a sparse one: what is not stored takes
 * `style` and `orientation` when given, else the defaults of the format.
 */
function canonicalAppearance(stored: ExpressionAppearance | undefined, style?: string, orientation?: ResolvedOrientation): Appearance {
    const itemOrientation = typeof orientation === 'object' ? orientation.item : orientation
    const orientationVisible = stored?.orientationVisible ?? itemOrientation ?? true
    const points = stored?.primitiveStyles?.points
    const lines = stored?.primitiveStyles?.lines
    const canonical: Appearance = {
      visible: stored?.visible ?? true,
      labelVisible: stored?.labelVisible ?? false,
      label: stored?.label ?? '',
      style: stored?.style ?? style ?? defaultStyleForKind('Object'),
      colorItemId: stored?.colorItemId ?? null,
      borderVisible: stored?.borderVisible ?? false,
      orientationVisible,
      bivectorShape: stored?.bivectorShape ?? 'from-vectors',
      idealPointDisplay: stored?.idealPointDisplay ?? 'vector',
      strokeStyle: stored?.strokeStyle ?? 'solid',
      strokeWidthSource: stored?.strokeWidthSource ?? '',
      pointStyle: stored?.pointStyle ?? 'dot',
      pointSizeSource: stored?.pointSizeSource ?? '',
      opacitySource: stored?.opacitySource ?? '',
      labelAngleSource: stored?.labelAngleSource ?? '',
      labelSizeSource: stored?.labelSizeSource ?? '',
      labelDistanceSource: stored?.labelDistanceSource ?? '',
      labelOnly: stored?.labelOnly ?? false,
      draggable: stored?.draggable ?? true,
      sliderInCanvas: stored?.sliderInCanvas ?? false,
      // New objects place their label automatically; migrated documents
      // store the version 6 position explicitly.
      labelAnchor: stored?.labelAnchor ?? 'auto',
      primitiveStyles: {
        points: {
          visible: points?.visible ?? true,
          pointStyle: points?.pointStyle ?? 'dot',
          pointSizeSource: points?.pointSizeSource ?? '',
          connection: points?.connection ?? 'none',
          strokeStyle: points?.strokeStyle ?? 'solid',
          strokeWidthSource: points?.strokeWidthSource ?? '',
          fill: points?.fill ?? false,
          fillOpacitySource: points?.fillOpacitySource ?? '',
        },
        lines: {
          visible: lines?.visible ?? true,
          strokeStyle: lines?.strokeStyle ?? 'solid',
          strokeWidthSource: lines?.strokeWidthSource ?? '',
          // A list's lines take the item's orientation when it is stored, and
          // else their own default: a new list of lines starts without it (#440).
          orientationVisible: lines?.orientationVisible ??
            (stored?.orientationVisible === undefined && typeof orientation === 'object' ? orientation.lines : orientationVisible),
        },
      },
    }
  return canonical
}

export function toCanonicalDocument(
  document: ExpressionDocument,
  resolvedStyles: Readonly<Record<string, string>> = {},
  /** Orientation of items that store none, from their kind: a new line starts without it. */
  resolvedOrientation: Readonly<Record<string, ResolvedOrientation>> = {},
): CanonicalDocument {
  const appearance = Object.fromEntries(document.items.map((item) => [
    item.id,
    canonicalAppearance(document.appearance[item.id], resolvedStyles[item.id], resolvedOrientation[item.id]),
  ]))
  return validateCanonicalDocument({
    id: document.id, formatVersion: CURRENT_FORMAT_VERSION, languageVersion: CURRENT_LANGUAGE_VERSION,
    algebra: document.algebra,
    interpretation: document.interpretation,
    metadata: { title: document.title, description: document.description },
    items: document.items.map((item) => ({
      id: item.id, kind: item.kind ?? 'expression', source: item.source, positionSource: item.positionSource ?? null, normalization: item.normalization ?? null, control: item.control ?? null,
      ...(item.folder && item.folder.length > 0 ? { folder: item.folder } : {}),
    })),
    appearance,
    folders: (document.folders ?? []).map((folder) => ({
      path: folder.path,
      collapsed: folder.collapsed,
      overwrite: folder.overwrite ?? [],
      appearance: folder.appearance ? canonicalAppearance(folder.appearance) : null,
      before: folder.before ?? null,
    })),
    view: {
      ...document.view,
      viewportLocked: document.view.viewportLocked ?? false,
      display: document.view.display,
    },
  })
}

export type RestoredCanonicalDocument = Readonly<{
  document: ExpressionDocument
  recoveryDiagnostic: string | null
}>

export type RestoreOptions = Readonly<{
  /** Whether this runtime can display a visualizer; the registry answers in production. */
  visualizerAvailable?: (visualizerId: string) => boolean
}>

export function fromCanonicalDocument(
  document: CanonicalDocument,
  options: RestoreOptions = {},
): RestoredCanonicalDocument {
  const visualizerAvailable = options.visualizerAvailable ??
    ((visualizerId: string) => visualizerId === 'org.multivector.vga-2d')
  const items: ExpressionItem[] = document.items.map((item) => ({
    id: item.id, ...(item.kind === 'annotation' ? { kind: item.kind } : {}), source: item.source,
    ...(item.positionSource === null ? {} : { positionSource: item.positionSource }),
    ...(item.normalization === null ? {} : { normalization: item.normalization }),
    ...(item.control === null ? {} : { control: item.control }),
    ...(item.folder === undefined ? {} : { folder: item.folder }),
  }))
  const { display } = document.view
  return {
    document: {
      id: document.id,
      title: document.metadata.title,
      description: document.metadata.description,
      languageVersion: document.languageVersion,
      algebra: document.algebra,
      interpretation: document.interpretation,
      // Positions only switch off without a visualizer (NoViz, #55): a document
      // drawn on a canvas always applies its positions, whatever it stored.
      view: { ...document.view, display, positionEnabled: document.view.visualizerId !== null || document.view.positionEnabled },
      items,
      appearance: document.appearance,
      folders: document.folders.map(({ path, collapsed, overwrite, appearance, before }) => ({
        path, collapsed,
        ...(overwrite.length > 0 ? { overwrite } : {}),
        ...(appearance ? { appearance } : {}),
        ...(before !== null ? { before } : {}),
      })),
    },
    recoveryDiagnostic: document.view.viewport.kind === 'none' && document.view.visualizerId === null
      ? null
      : document.view.viewport.kind === 'two-dimensional' &&
          document.view.visualizerId !== null &&
          visualizerAvailable(document.view.visualizerId)
        ? null
        : 'DOCUMENT_VIEW_UNSUPPORTED: The document was preserved, but its visualizer and viewport combination cannot be displayed by this runtime.',
  }
}

export type ImportCollisionChoice = 'replace' | 'duplicate'

/** Resolves STORE-007 without mutating the validated imported revision. */
export function resolveCanonicalImport(
  currentDocumentId: string,
  imported: CanonicalDocument,
  choice: ImportCollisionChoice,
  createId: () => string = () => crypto.randomUUID(),
): CanonicalDocument {
  if (currentDocumentId !== imported.id || choice === 'replace') return imported

  const reserved = new Set([currentDocumentId, imported.id, ...imported.items.map((item) => item.id)])
  const freshId = (): string => {
    for (let attempt = 0; attempt < 1_000; attempt += 1) {
      const id = createId()
      if (id.length > 0 && !reserved.has(id)) {
        reserved.add(id)
        return id
      }
    }
    fail('DOCUMENT_ID_GENERATION', 'Fresh identities could not be generated for the duplicated document.')
  }
  const documentId = freshId()
  const itemIds = new Map(imported.items.map((item) => [item.id, freshId()]))
  return validateCanonicalDocument({
    ...imported,
    id: documentId,
    items: imported.items.map((item) => ({ ...item, id: itemIds.get(item.id)! })),
    appearance: Object.fromEntries(Object.entries(imported.appearance).map(
      ([id, appearance]) => [itemIds.get(id)!, appearance],
    )),
  })
}
