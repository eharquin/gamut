import { LABEL_ANCHORS, POINT_STYLES, STROKE_STYLES } from './canonicalDocument'
import type { ExpressionAppearance } from './expressionDocument'
import { folderNameProblem, MAX_FOLDER_DEPTH, type FolderPath } from './folderModel'

/**
 * The appearance of a row as text (#491), the raw text mode of its Appearance
 * menu: one `key: value` line for each setting that differs from its default,
 * the keys those of the stored appearance (`.gamut.json`), the settings of a
 * list's primitives under `primitiveStyles.points.` and `primitiveStyles.lines.`,
 * and the row's folder as `folder: Curves/G`. A `/` inside a folder name is
 * written `\/`, a `\` is written `\\`. Deleting a line brings the setting back
 * to its default; `folder:` with no value is the top level.
 */

/** The defaults of a row that depend on the kind of its object. */
export type AppearanceTextDefaults = Readonly<{
  style: string
  orientationVisible: boolean
  /** The orientation of a list's lines, when neither it nor the row's orientation is set. */
  linesOrientationVisible: boolean
}>

export type AppearanceTextLineError = Readonly<{ line: number; message: string }>

export type ParsedAppearanceText =
  | Readonly<{ status: 'valid'; appearance: ExpressionAppearance; folder: FolderPath }>
  | Readonly<{ status: 'invalid'; errors: readonly AppearanceTextLineError[] }>

type Field =
  | Readonly<{ type: 'boolean'; default: boolean }>
  | Readonly<{ type: 'choice'; choices: readonly string[]; default: string }>
  | Readonly<{ type: 'text'; default: string }>
  | Readonly<{ type: 'source' }>
  | Readonly<{ type: 'style' }>
  | Readonly<{ type: 'color-row' }>
  | Readonly<{ type: 'orientation' }>
  | Readonly<{ type: 'lines-orientation' }>

const boolean = (value: boolean): Field => ({ type: 'boolean', default: value })
const choice = (choices: readonly string[], value: string): Field => ({ type: 'choice', choices, default: value })
const source: Field = { type: 'source' }
const POINTS = 'primitiveStyles.points.'
const LINES = 'primitiveStyles.lines.'

/** The keys in the order the text lists them, the order of the menu's sections. */
const FIELDS: ReadonlyArray<readonly [string, Field]> = [
  ['visible', boolean(true)],
  ['draggable', boolean(true)],
  ['sliderInCanvas', boolean(false)],
  ['style', { type: 'style' }],
  ['colorItemId', { type: 'color-row' }],
  ['opacitySource', source],
  ['pointStyle', choice(POINT_STYLES, 'dot')],
  ['pointSizeSource', source],
  ['idealPointDisplay', choice(['vector', 'ideal', 'both'], 'vector')],
  ['strokeStyle', choice(STROKE_STYLES, 'solid')],
  ['strokeWidthSource', source],
  ['orientationVisible', { type: 'orientation' }],
  ['borderVisible', boolean(false)],
  ['bivectorShape', choice(['from-vectors', 'disk', 'square'], 'from-vectors')],
  [POINTS + 'visible', boolean(true)],
  [POINTS + 'pointStyle', choice(POINT_STYLES, 'dot')],
  [POINTS + 'pointSizeSource', source],
  [POINTS + 'connection', choice(['none', 'open-polyline', 'closed-loop'], 'none')],
  [POINTS + 'strokeStyle', choice(STROKE_STYLES, 'solid')],
  [POINTS + 'strokeWidthSource', source],
  [POINTS + 'fill', boolean(false)],
  [POINTS + 'fillOpacitySource', source],
  [LINES + 'visible', boolean(true)],
  [LINES + 'strokeStyle', choice(STROKE_STYLES, 'solid')],
  [LINES + 'strokeWidthSource', source],
  [LINES + 'orientationVisible', { type: 'lines-orientation' }],
  ['labelVisible', boolean(false)],
  ['label', { type: 'text', default: '' }],
  ['labelAnchor', choice(LABEL_ANCHORS, 'auto')],
  ['labelAngleSource', source],
  ['labelSizeSource', source],
  ['labelDistanceSource', source],
  ['labelOnly', boolean(false)],
]
const FIELD_BY_KEY = new Map(FIELDS)
const FOLDER_KEY = 'folder'

type Values = Record<string, unknown>

/** The stored value of `key`, a dotted path into the appearance record. */
function valueAt(appearance: ExpressionAppearance, key: string): unknown {
  return key.split('.').reduce<unknown>((value, part) =>
    value !== null && typeof value === 'object' ? (value as Values)[part] : undefined, appearance)
}

/** The value `key` takes when its line is absent, or undefined when nothing written is a default. */
function defaultOf(field: Field, values: (key: string) => unknown, defaults: AppearanceTextDefaults): unknown {
  switch (field.type) {
    case 'boolean': case 'choice': case 'text': return field.default
    case 'source': return ''
    case 'style': return defaults.style
    case 'color-row': return null
    case 'orientation': return defaults.orientationVisible
    case 'lines-orientation': return values('orientationVisible') ?? defaults.linesOrientationVisible
  }
}

/** `Curves/G` from `['Curves', 'G']`, a `/` or `\` of a name escaped. */
export function folderPathText(path: FolderPath): string {
  return path.map((name) => name.replace(/\\/g, '\\\\').replace(/\//g, '\\/')).join('/')
}

/** The folder names of a `folder:` value, or the reason it is not a folder path. */
export function parseFolderPathText(text: string): FolderPath | string {
  if (text === '') return []
  const names: string[] = []
  let name = ''
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (character === '\\' && (text[index + 1] === '/' || text[index + 1] === '\\')) {
      name += text[index + 1]
      index += 1
    } else if (character === '/') {
      names.push(name)
      name = ''
    } else name += character
  }
  names.push(name)
  for (const folderName of names) {
    const problem = folderNameProblem(folderName)
    if (problem) return problem.message
  }
  if (names.length > MAX_FOLDER_DEPTH) return `Folders may be nested at most ${MAX_FOLDER_DEPTH} levels deep.`
  return names
}

/** The text of a row's appearance and folder: the lines of what differs from the defaults. */
export function appearanceText(
  appearance: ExpressionAppearance | undefined,
  folder: FolderPath,
  defaults: AppearanceTextDefaults,
): string {
  const stored = appearance ?? {}
  const lines: string[] = []
  for (const [key, field] of FIELDS) {
    const value = valueAt(stored, key)
    if (value === undefined || value === null) continue
    if (value === defaultOf(field, (other) => valueAt(stored, other), defaults)) continue
    lines.push(`${key}: ${String(value)}`)
  }
  if (folder.length > 0) lines.push(`${FOLDER_KEY}: ${folderPathText(folder)}`)
  return lines.join('\n')
}

/** Sets `value` at the dotted `key` of a sparse appearance record. */
function setAt(record: Values, key: string, value: unknown): void {
  const parts = key.split('.')
  let target = record
  for (const part of parts.slice(0, -1)) {
    target[part] = (target[part] as Values | undefined) ?? {}
    target = target[part] as Values
  }
  target[parts[parts.length - 1]] = value
}

/**
 * The appearance and folder a text gives, or the errors of its lines, each
 * with its line number from 1. Blank lines are ignored; a key may appear once.
 * The values of the `*Source` keys and of `label` are taken as written.
 * `styles` are the style identities a `style:` line may name.
 */
export function parseAppearanceText(text: string, styles: ReadonlySet<string>): ParsedAppearanceText {
  const errors: AppearanceTextLineError[] = []
  const appearance: Values = {}
  let folder: FolderPath = []
  const seen = new Set<string>()
  text.split('\n').forEach((raw, index) => {
    const line = index + 1
    const content = raw.trim()
    if (content === '') return
    const colon = content.indexOf(':')
    if (colon < 0) {
      errors.push({ line, message: 'Write a setting as “key: value”.' })
      return
    }
    const key = content.slice(0, colon).trim()
    const value = content.slice(colon + 1).trim()
    const field = FIELD_BY_KEY.get(key)
    if (key !== FOLDER_KEY && !field) {
      errors.push({ line, message: `Unknown setting “${key}”.` })
      return
    }
    if (seen.has(key)) {
      errors.push({ line, message: `“${key}” is already set above.` })
      return
    }
    seen.add(key)
    if (!field) {
      const path = parseFolderPathText(value)
      if (typeof path === 'string') errors.push({ line, message: path })
      else folder = path
      return
    }
    const parsed = parseValue(key, field, value, styles)
    if ('error' in parsed) errors.push({ line, message: parsed.error })
    else if (parsed.value !== undefined) setAt(appearance, key, parsed.value)
  })
  return errors.length > 0
    ? { status: 'invalid', errors }
    : { status: 'valid', appearance: appearance as ExpressionAppearance, folder }
}

/** The stored value of one line; undefined for an empty value, which is the default. */
function parseValue(
  key: string,
  field: Field,
  value: string,
  styles: ReadonlySet<string>,
): Readonly<{ value: unknown }> | Readonly<{ error: string }> {
  switch (field.type) {
    case 'boolean': case 'orientation': case 'lines-orientation':
      if (value === 'true') return { value: true }
      if (value === 'false') return { value: false }
      return { error: `“${key}” is true or false.` }
    case 'choice':
      if (value === '') return { value: undefined }
      return field.choices.includes(value)
        ? { value }
        : { error: `“${key}” is one of ${field.choices.join(', ')}.` }
    case 'style':
      if (value === '') return { value: undefined }
      return styles.has(value) ? { value } : { error: `Unknown color “${value}”.` }
    case 'text': case 'source': case 'color-row':
      return { value: value === '' ? undefined : value }
  }
}
