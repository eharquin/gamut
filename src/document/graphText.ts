import { declaredName } from '../language/declaredName'
import {
  appearanceLines,
  folderPathText,
  isAppearanceKey,
  parseAppearanceValue,
  parseBoolean,
  parseChoice,
  parseFolderPathText,
  setAt,
  type AppearanceTextDefaults,
  type SettingValue,
} from './appearanceText'
import {
  FOLDER_OVERWRITE_SECTIONS,
  MAX_EXPRESSION_ITEMS,
  type ExpressionAppearance,
  type ExpressionControl,
  type ExpressionDocument,
  type ExpressionFolder,
  type ExpressionItem,
  type FolderOverwriteSection,
} from './expressionDocument'
import { documentFolders, itemFolder } from './expressionFolders'
import { folderKey, isWithin, MAX_EXPRESSION_FOLDERS, withAncestors, type FolderPath } from './folderModel'

/**
 * A whole graph as text (#491), the Text style of the expression panel.
 *
 * ```
 * @algebra: PGA
 * @view.display.decimalPlaces: 2
 * @folder Curves
 *   collapsed: true
 *
 * A = (1, 2)
 *   pointStyle: square
 *   folder: Curves/G
 * " A note,
 *   " on two lines
 * t = 0.5
 *   control.maximumSource: 2
 * ```
 *
 * Lines that start with `@` describe the graph: its algebra, its view, and
 * the folders that have settings of their own or hold no row. Every other
 * line that does not start with a space is a row, a note when it starts with
 * `"`. The indented `key: value` lines under a row or a folder are its
 * settings, written only when they differ from their defaults; an indented
 * line that starts with `"` continues a note. The row's folder is its
 * `folder` setting. Blank lines are ignored.
 */

/** An algebra a graph text may name, with what choosing it sets. */
export type GraphTextAlgebra = Readonly<{
  name: string
  algebra: ExpressionDocument['algebra']
  interpretation: ExpressionDocument['interpretation']
  visualizerId: string | null
}>

export type GraphTextContext = Readonly<{
  algebras: readonly GraphTextAlgebra[]
  /** The colors a `style` may name. */
  styles: ReadonlySet<string>
  /** The defaults of a row that depend on the kind of its object. */
  defaultsOf(item: ExpressionItem): AppearanceTextDefaults
}>

export type GraphTextLineError = Readonly<{ line: number; message: string }>

export type ParsedGraphText =
  | Readonly<{ status: 'valid'; document: ExpressionDocument }>
  | Readonly<{ status: 'invalid'; errors: readonly GraphTextLineError[] }>

/** The text of a graph, and the line of each row in it, counted from 1. */
export type GraphText = Readonly<{ text: string; lines: ReadonlyMap<string, number> }>

const INDENT = '  '
const FOLDER_DEFAULTS: AppearanceTextDefaults = { style: null, orientationVisible: true, linesOrientationVisible: false }
const NORMALIZATIONS = ['natural', 'euclidean', 'ideal'] as const
const DEFAULT_CONTROL = {
  mode: 'slider',
  minimumSource: '',
  maximumSource: '',
  stepSource: '',
  animation: { mode: 'ping-pong', direction: 'forward', durationSeconds: 2 },
} as const satisfies ExpressionControl

/** The defaults of the view, those of a new graph. */
const VIEW_DEFAULTS = {
  positionEnabled: true,
  viewportLocked: false,
  viewport: { centerX: 0, centerY: 0, zoom: 72 },
  display: {
    decimalPlaces: 4,
    axisLabelsVisible: true,
    graduationsVisible: true,
    gridVisible: true,
    objectScale: 1,
    showApproximatedResidue: false,
    valuesVisible: true,
    labelsVisible: true,
  },
} as const

type ViewKey = Readonly<{ key: string; type: 'boolean' | 'number' | 'decimals' | 'positive' }>
const VIEW_KEYS: readonly ViewKey[] = [
  { key: 'positionEnabled', type: 'boolean' },
  { key: 'viewportLocked', type: 'boolean' },
  { key: 'viewport.centerX', type: 'number' },
  { key: 'viewport.centerY', type: 'number' },
  { key: 'viewport.zoom', type: 'positive' },
  { key: 'display.decimalPlaces', type: 'decimals' },
  { key: 'display.axisLabelsVisible', type: 'boolean' },
  { key: 'display.graduationsVisible', type: 'boolean' },
  { key: 'display.gridVisible', type: 'boolean' },
  { key: 'display.objectScale', type: 'positive' },
  { key: 'display.showApproximatedResidue', type: 'boolean' },
  { key: 'display.valuesVisible', type: 'boolean' },
  { key: 'display.labelsVisible', type: 'boolean' },
]

function pathValue(record: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((value, part) =>
    value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[part] : undefined, record)
}

/** The name of the algebra of a document, as the algebra menu shows it. */
function algebraName(document: ExpressionDocument, algebras: readonly GraphTextAlgebra[]): string {
  return algebras.find(({ algebra }) => algebra.algebraId === document.algebra.algebraId)?.name ??
    document.algebra.algebraId
}

/** A row's own settings, other than its appearance: position, normalization, slider. */
function itemLines(item: ExpressionItem): string[] {
  const lines: string[] = []
  if (item.positionSource && item.positionSource.trim() !== '') lines.push(`positionSource: ${item.positionSource}`)
  if (item.normalization) lines.push(`normalization: ${item.normalization}`)
  const control = item.control
  if (control) {
    for (const key of ['mode', 'minimumSource', 'maximumSource', 'stepSource'] as const) {
      if (control[key] !== DEFAULT_CONTROL[key]) lines.push(`control.${key}: ${control[key]}`)
    }
    if (control.animation === null) lines.push('control.animation: none')
    else {
      for (const key of ['mode', 'direction', 'durationSeconds'] as const) {
        if (control.animation[key] !== DEFAULT_CONTROL.animation[key])
          lines.push(`control.animation.${key}: ${control.animation[key]}`)
      }
    }
  }
  return lines
}

/** The name a row is referred to by in a `colorItemId` line: its declared name, else its identity. */
function rowName(document: ExpressionDocument): (itemId: string) => string {
  return (itemId) => {
    const item = document.items.find(({ id }) => id === itemId)
    return (item && item.kind !== 'annotation' ? declaredName(item.source) : null) ?? itemId
  }
}

/** The text of a graph. */
export function graphText(document: ExpressionDocument, context: GraphTextContext): GraphText {
  const out: string[] = [`@algebra: ${algebraName(document, context.algebras)}`]
  for (const { key } of VIEW_KEYS) {
    if (key.startsWith('viewport.') && document.view.viewport.kind !== 'two-dimensional') continue
    // A view that never set a setting has its default.
    const value = pathValue(document.view, key) ?? pathValue(VIEW_DEFAULTS, key)
    if (value !== pathValue(VIEW_DEFAULTS, key)) out.push(`@view.${key}: ${String(value)}`)
  }
  const named = rowName(document)
  const holds = (path: FolderPath) => document.items.some((item) => isWithin(itemFolder(item), path))
  for (const folder of documentFolders(document)) {
    const settings = [
      ...(folder.collapsed ? ['collapsed: true'] : []),
      ...(folder.overwrite && folder.overwrite.length > 0 ? [`overwrite: ${folder.overwrite.join(', ')}`] : []),
      ...appearanceLines(folder.appearance, FOLDER_DEFAULTS, named),
    ]
    // A folder that holds rows is named by their folder lines.
    if (settings.length === 0 && holds(folder.path)) continue
    out.push(`@folder ${folderPathText(folder.path)}`, ...settings.map((line) => INDENT + line))
  }
  out.push('')
  const lines = new Map<string, number>()
  for (const item of document.items) {
    if (item.kind !== 'annotation' && item.source.trim() === '' && !item.positionSource) continue
    lines.set(item.id, out.length + 1)
    if (item.kind === 'annotation') {
      const [first, ...rest] = item.source.split('\n')
      out.push(`"${first}`, ...rest.map((line) => `${INDENT}"${line}`))
    } else out.push(item.source.trim())
    const folder = itemFolder(item)
    out.push(...[
      ...appearanceLines(document.appearance[item.id], context.defaultsOf(item), named),
      ...itemLines(item),
      ...(folder.length > 0 ? [`folder: ${folderPathText(folder)}`] : []),
    ].map((line) => INDENT + line))
  }
  return { text: out.join('\n'), lines }
}

type Setting = Readonly<{ key: string; value: string; line: number }>
type RowBlock = { kind: 'expression' | 'annotation'; source: string; line: number; settings: Setting[] }
type FolderBlock = { path: FolderPath; line: number; settings: Setting[] }

/**
 * The document a graph text describes, from `document`, or the errors of its
 * lines. A row keeps the identity of the row of `document` with the same
 * source, else of an unmatched row in order, else gets one from `newId`.
 * A setting whose line is absent takes its default; without an `@algebra`
 * line the algebra is kept. `base`, the text the edit started from, keeps
 * the current view when the edit did not change the view's lines, so that
 * moving the canvas while typing is not undone.
 */
export function parseGraphText(
  text: string,
  document: ExpressionDocument,
  context: GraphTextContext,
  newId: () => string,
  base?: string,
): ParsedGraphText {
  const errors: GraphTextLineError[] = []
  const fail = (line: number, message: string) => { errors.push({ line, message }) }
  const rows: RowBlock[] = []
  const folderBlocks: FolderBlock[] = []
  const header = new Map<string, Setting>()
  let current: RowBlock | FolderBlock | null = null

  text.split('\n').forEach((raw, index) => {
    const line = index + 1
    const content = raw.replace(/\r$/, '')
    if (content.trim() === '') return
    if (/^\s/.test(content)) {
      const trimmed = content.trim()
      if (current === null) return fail(line, 'An indented line belongs to the row or the folder above it.')
      if (trimmed.startsWith('"')) {
        if (!('kind' in current) || current.kind !== 'annotation' || current.settings.length > 0)
          return fail(line, 'Only a note continues on a line that starts with ".')
        current.source += '\n' + trimmed.slice(1)
        return
      }
      const setting = keyValue(trimmed, line)
      if (typeof setting === 'string') return fail(line, setting)
      if (current.settings.some(({ key }) => key === setting.key))
        return fail(line, `“${setting.key}” is already set above.`)
      current.settings.push(setting)
      return
    }
    if (content.startsWith('@folder')) {
      const path = parseFolderPathText(content.slice('@folder'.length).trim())
      current = null
      if (typeof path === 'string') return fail(line, path)
      if (path.length === 0) return fail(line, 'Name the folder: @folder Curves/G.')
      if (folderBlocks.some((block) => folderKey(block.path) === folderKey(path)))
        return fail(line, `The folder “${folderPathText(path)}” is already described above.`)
      current = { path, line, settings: [] }
      folderBlocks.push(current)
      return
    }
    if (content.startsWith('@')) {
      current = null
      const setting = keyValue(content.slice(1), line)
      if (typeof setting === 'string') return fail(line, setting)
      if (setting.key !== 'algebra' && !VIEW_KEYS.some(({ key }) => setting.key === `view.${key}`))
        return fail(line, `Unknown graph setting “@${setting.key}”.`)
      if (header.has(setting.key)) return fail(line, `“@${setting.key}” is already set above.`)
      header.set(setting.key, setting)
      return
    }
    current = content.startsWith('"')
      ? { kind: 'annotation', source: content.slice(1), line, settings: [] }
      : { kind: 'expression', source: content.trimEnd(), line, settings: [] }
    rows.push(current)
  })
  if (rows.length > MAX_EXPRESSION_ITEMS)
    fail(rows[MAX_EXPRESSION_ITEMS].line, `A graph may contain at most ${MAX_EXPRESSION_ITEMS} rows.`)

  // Identities: the same source first, then the unmatched rows in order.
  const ids = new Array<string | undefined>(rows.length)
  const unused = [...document.items]
  rows.forEach((row, index) => {
    const match = unused.findIndex((item) => (item.kind ?? 'expression') === row.kind && item.source === row.source)
    if (match >= 0) ids[index] = unused.splice(match, 1)[0].id
  })
  rows.forEach((_row, index) => {
    if (ids[index] !== undefined) return
    const reused = unused.shift()
    ids[index] = reused ? reused.id : newId()
  })
  const byName = new Map<string, string>()
  rows.forEach((row, index) => {
    const name = row.kind === 'expression' ? declaredName(row.source) : null
    if (name !== null && !byName.has(name)) byName.set(name, ids[index]!)
  })
  const colorRow = (name: string) => byName.get(name) ?? (ids.includes(name) ? name : null)

  // The view and the algebra.
  const view = parseView(header, document, fail)
  let algebra: Pick<ExpressionDocument, 'algebra' | 'interpretation'> & { visualizerId?: string | null } = document
  const algebraLine = header.get('algebra')
  if (algebraLine) {
    const chosen = context.algebras.find(({ name, algebra: candidate }) =>
      name.toLowerCase() === algebraLine.value.toLowerCase() || candidate.algebraId === algebraLine.value)
    if (!chosen) fail(algebraLine.line, `“@algebra” is one of ${context.algebras.map(({ name }) => name).join(', ')}.`)
    else if (chosen.algebra.algebraId !== document.algebra.algebraId) algebra = chosen
  }

  // The rows.
  const appearance: Record<string, ExpressionAppearance> = {}
  const items: (ExpressionItem & { line: number })[] = rows.map((row, index) => {
    const id = ids[index]!
    const item: Record<string, unknown> = { id, source: row.source, line: row.line }
    if (row.kind === 'annotation') item.kind = 'annotation'
    const stored: Record<string, unknown> = {}
    const control: Record<string, unknown> = {}
    let controlNone = false
    for (const { key, value, line } of row.settings) {
      if (key === 'folder') {
        const path = parseFolderPathText(value)
        if (typeof path === 'string') fail(line, path)
        else if (path.length > 0) item.folder = path
      } else if (key === 'positionSource') {
        if (value !== '') item.positionSource = value
      } else if (key === 'normalization') {
        report(parseChoice(key, value, NORMALIZATIONS), line, (parsed) => { if (parsed !== undefined) item.normalization = parsed })
      } else if (key === 'control.animation') {
        if (value === 'none') controlNone = true
        else fail(line, '“control.animation” is none; its settings are control.animation.mode, direction and durationSeconds.')
      } else if (key.startsWith('control.')) {
        report(parseControlValue(key, value), line, (parsed) => { if (parsed !== undefined) setAt(control, key.slice('control.'.length), parsed) })
      } else if (isAppearanceKey(key)) {
        report(parseAppearanceValue(key, value, context.styles, colorRow), line, (parsed) => { if (parsed !== undefined) setAt(stored, key, parsed) })
      } else fail(line, `Unknown setting “${key}”.`)
    }
    if (controlNone || Object.keys(control).length > 0) {
      const animation = control.animation as Record<string, unknown> | undefined
      if (controlNone && animation) fail(row.line, 'A slider without animation has no animation settings.')
      item.control = {
        ...DEFAULT_CONTROL,
        ...control,
        animation: controlNone ? null : { ...DEFAULT_CONTROL.animation, ...animation },
      }
    }
    if (Object.keys(stored).length > 0) appearance[id] = stored as ExpressionAppearance
    return item as ExpressionItem & { line: number }
  })

  // The folders: those of the rows and of the folder lines, in the order of the text.
  const settingsOf = new Map(folderBlocks.map((block) => [folderKey(block.path), block]))
  const firstSeen: { path: FolderPath; line: number }[] = []
  for (const entry of [...folderBlocks, ...items.map((item) => ({ path: itemFolder(item), line: item.line }))]
    .sort((left, right) => left.line - right.line)) {
    if (entry.path.length > 0) firstSeen.push(entry)
  }
  const previous = new Map(documentFolders(document).map((folder) => [folderKey(folder.path), folder]))
  const previousIndex = new Map(documentFolders(document).map((folder, index) => [folderKey(folder.path), index]))
  // The folders already there keep their order, which places the empty ones; new ones follow.
  const paths = withAncestors(firstSeen.map(({ path }) => path))
    .map((path, index) => ({ path, rank: previousIndex.get(folderKey(path)) ?? previous.size + index }))
    .sort((left, right) => left.rank - right.rank)
    .map(({ path }) => path)
  if (paths.length > MAX_EXPRESSION_FOLDERS)
    fail(firstSeen[firstSeen.length - 1].line, `There may be at most ${MAX_EXPRESSION_FOLDERS} folders.`)
  const folders: ExpressionFolder[] = paths.map((path) => {
    const block = settingsOf.get(folderKey(path))
    const before = previous.get(folderKey(path))?.before
    const folder: { path: FolderPath; collapsed: boolean; appearance?: ExpressionAppearance; overwrite?: FolderOverwriteSection[]; before?: string } =
      { path, collapsed: false, ...(before !== undefined ? { before } : {}) }
    const stored: Record<string, unknown> = {}
    for (const { key, value, line } of block?.settings ?? []) {
      if (key === 'collapsed') report(parseBoolean(key, value), line, (parsed) => { folder.collapsed = parsed as boolean })
      else if (key === 'overwrite') report(parseOverwrite(value), line, (parsed) => { if ((parsed as FolderOverwriteSection[]).length > 0) folder.overwrite = parsed as FolderOverwriteSection[] })
      else if (isAppearanceKey(key))
        report(parseAppearanceValue(key, value, context.styles, colorRow), line, (parsed) => { if (parsed !== undefined) setAt(stored, key, parsed) })
      else fail(line, `Unknown folder setting “${key}”.`)
    }
    if (Object.keys(stored).length > 0) folder.appearance = stored as ExpressionAppearance
    return folder
  })

  if (errors.length > 0) return { status: 'invalid', errors: errors.sort((left, right) => left.line - right.line) }

  // The view is kept when the edit did not touch its lines.
  let nextView = view
  if (base !== undefined) {
    const before = parseGraphText(base, document, context, () => '')
    if (before.status === 'valid' && JSON.stringify(before.document.view) === JSON.stringify(view)) nextView = document.view
  }
  const { folders: _previousFolders, ...rest } = document
  return {
    status: 'valid',
    document: {
      ...rest,
      algebra: algebra.algebra,
      interpretation: algebra.interpretation,
      view: { ...nextView, ...(algebra.visualizerId !== undefined ? { visualizerId: algebra.visualizerId } : {}) },
      items: arrangeByFolder(items.map(({ line: _line, ...item }) => item)),
      appearance,
      ...(folders.length > 0 ? { folders } : {}),
    },
  }

  function report(parsed: SettingValue, line: number, keep: (value: unknown) => void) {
    if ('error' in parsed) fail(line, parsed.error)
    else keep(parsed.value)
  }
}

/** A `key: value` line, or why it is not one. */
function keyValue(content: string, line: number): Setting | string {
  const colon = content.indexOf(':')
  if (colon < 0) return 'Write a setting as “key: value”.'
  return { key: content.slice(0, colon).trim(), value: content.slice(colon + 1).trim(), line }
}

function parseControlValue(key: string, value: string): SettingValue {
  switch (key) {
    case 'control.mode': return parseChoice(key, value, ['number', 'slider'])
    case 'control.minimumSource': case 'control.maximumSource': case 'control.stepSource': return { value }
    case 'control.animation.mode': return parseChoice(key, value, ['once', 'loop', 'ping-pong'])
    case 'control.animation.direction': return parseChoice(key, value, ['forward', 'reverse'])
    case 'control.animation.durationSeconds': {
      const seconds = Number(value)
      return value !== '' && Number.isFinite(seconds) && seconds > 0
        ? { value: seconds }
        : { error: '“control.animation.durationSeconds” is a number of seconds above 0.' }
    }
    default: return { error: `Unknown setting “${key}”.` }
  }
}

function parseOverwrite(value: string): SettingValue {
  if (value === '') return { value: [] }
  const sections = value.split(',').map((section) => section.trim())
  const unknown = sections.find((section) => !(FOLDER_OVERWRITE_SECTIONS as readonly string[]).includes(section))
  if (unknown !== undefined) return { error: `“overwrite” lists sections among ${FOLDER_OVERWRITE_SECTIONS.join(', ')}.` }
  return { value: FOLDER_OVERWRITE_SECTIONS.filter((section) => sections.includes(section)) }
}

/** The view an `@view` header gives: each line absent takes the default of a new graph. */
function parseView(
  header: ReadonlyMap<string, Setting>,
  document: ExpressionDocument,
  fail: (line: number, message: string) => void,
): ExpressionDocument['view'] {
  const values: Record<string, unknown> = {}
  for (const { key, type } of VIEW_KEYS) {
    const setting = header.get(`view.${key}`)
    let value: unknown = pathValue(VIEW_DEFAULTS, key)
    if (setting) {
      if (type === 'boolean') {
        const parsed = parseBoolean(`@view.${key}`, setting.value)
        if ('error' in parsed) fail(setting.line, parsed.error)
        else value = parsed.value
      } else {
        const number = Number(setting.value)
        const valid = setting.value !== '' && Number.isFinite(number) &&
          (type !== 'positive' || number > 0) &&
          (type !== 'decimals' || (Number.isInteger(number) && number >= 0 && number <= 15))
        if (valid) value = number
        else fail(setting.line, type === 'decimals'
          ? `“@view.${key}” is a whole number from 0 through 15.`
          : `“@view.${key}” is a number${type === 'positive' ? ' above 0' : ''}.`)
      }
    }
    setAt(values, key, value)
  }
  const viewport = values.viewport as { centerX: number; centerY: number; zoom: number }
  const display = values.display as ExpressionDocument['view']['display']
  return {
    ...document.view,
    positionEnabled: values.positionEnabled as boolean,
    viewportLocked: values.viewportLocked as boolean,
    viewport: document.view.viewport.kind === 'two-dimensional' || header.has('view.viewport.centerX') ||
      header.has('view.viewport.centerY') || header.has('view.viewport.zoom')
      ? { kind: 'two-dimensional', ...viewport }
      : document.view.viewport,
    display,
  }
}

/** The items in their text order, the rows of each folder brought together at its first row. */
function arrangeByFolder(items: readonly ExpressionItem[], depth = 0): ExpressionItem[] {
  const arranged: ExpressionItem[] = []
  const placed = new Set<string>()
  for (const item of items) {
    const folder = itemFolder(item)
    if (folder.length <= depth) {
      arranged.push(item)
      continue
    }
    const name = folder[depth]
    if (placed.has(name)) continue
    placed.add(name)
    arranged.push(...arrangeByFolder(items.filter((candidate) => {
      const path = itemFolder(candidate)
      return path.length > depth && path[depth] === name
    }), depth + 1))
  }
  return arranged
}
