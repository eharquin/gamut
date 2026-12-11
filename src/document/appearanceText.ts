import { LABEL_ANCHORS, POINT_STYLES, STROKE_STYLES } from './canonicalDocument'
import type { ExpressionAppearance } from './expressionDocument'
import { folderNameProblem, MAX_FOLDER_DEPTH, type FolderPath } from './folderModel'

/**
 * The settings of an appearance as `key: value` lines (#491), for the text
 * mode of the expression panel: one line for each setting that differs from
 * its default, the keys those of the stored appearance (`.gamut.json`), the
 * settings of a list's primitives under `primitiveStyles.points.` and
 * `primitiveStyles.lines.`. A deleted line brings the setting back to its
 * default. Folder paths are written `Curves/G`, a `/` inside a name as `\/`
 * and a `\` as `\\`.
 */

/** The defaults of a row that depend on the kind of its object. */
export type AppearanceTextDefaults = Readonly<{
  /** The color of the kind; null where none is implied, as for a folder. */
  style: string | null
  orientationVisible: boolean
  /**
   * The orientation of a list's lines, when neither it nor the row's
   * orientation is set; `null` for a row with one value, which draws no list's
   * lines, so that their orientation is never written (#594).
   */
  linesOrientationVisible: boolean | null
}>

/** How the value of a `key: value` line is read: a stored value, or why it cannot be one. */
export type SettingValue = Readonly<{ value: unknown }> | Readonly<{ error: string }>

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

type Values = Record<string, unknown>

/** The value at the dotted `key` of a record. */
export function valueAt(record: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((value, part) =>
    value !== null && typeof value === 'object' ? (value as Values)[part] : undefined, record)
}

/** Sets `value` at the dotted `key` of a sparse record. */
export function setAt(record: Values, key: string, value: unknown): void {
  const parts = key.split('.')
  let target = record
  for (const part of parts.slice(0, -1)) {
    target[part] = (target[part] as Values | undefined) ?? {}
    target = target[part] as Values
  }
  target[parts[parts.length - 1]] = value
}

/** The value `key` takes when its line is absent; undefined when every value is written. */
function defaultOf(field: Field, stored: ExpressionAppearance, defaults: AppearanceTextDefaults): unknown {
  switch (field.type) {
    case 'boolean': case 'choice': case 'text': return field.default
    case 'source': return ''
    case 'style': return defaults.style ?? undefined
    case 'color-row': return null
    case 'orientation': return defaults.orientationVisible
    // A list's lines default to the item's orientation when it is set
    // (document format §2.2.2). The canonical format writes every setting, so
    // an orientation equal to its kind's default counts as not set (#594).
    case 'lines-orientation':
      if (defaults.linesOrientationVisible === null) return valueAt(stored, LINES + 'orientationVisible')
      return stored.orientationVisible !== undefined && stored.orientationVisible !== defaults.orientationVisible
        ? stored.orientationVisible
        : defaults.linesOrientationVisible
  }
}

/**
 * The `key: value` lines of an appearance, in the order of the menu, for the
 * settings that differ from their defaults. `colorRow` writes the color row
 * an appearance takes its color from, by name.
 */
export function appearanceLines(
  appearance: ExpressionAppearance | undefined,
  defaults: AppearanceTextDefaults,
  colorRow: (itemId: string) => string,
): string[] {
  const stored = appearance ?? {}
  const lines: string[] = []
  for (const [key, field] of FIELDS) {
    const value = valueAt(stored, key)
    if (value === undefined || value === null) continue
    if (value === defaultOf(field, stored, defaults)) continue
    lines.push(`${key}: ${field.type === 'color-row' ? colorRow(String(value)) : String(value)}`)
  }
  return lines
}

/** Whether `key` is a setting of an appearance. */
export function isAppearanceKey(key: string): boolean {
  return FIELD_BY_KEY.has(key)
}

/**
 * The stored value of an appearance line, `undefined` for an empty value,
 * which is the default. `styles` are the colors a `style` may name, and
 * `colorRow` finds the row a `colorItemId` names.
 */
export function parseAppearanceValue(
  key: string,
  value: string,
  styles: ReadonlySet<string>,
  colorRow: (name: string) => string | null,
): SettingValue {
  const field = FIELD_BY_KEY.get(key)
  if (!field) return { error: `Unknown setting “${key}”.` }
  switch (field.type) {
    case 'boolean': case 'orientation': case 'lines-orientation':
      return parseBoolean(key, value)
    case 'choice':
      return parseChoice(key, value, field.choices)
    case 'style':
      if (value === '') return { value: undefined }
      return styles.has(value) ? { value } : { error: `Unknown color “${value}”.` }
    case 'color-row': {
      if (value === '') return { value: undefined }
      const itemId = colorRow(value)
      return itemId === null ? { error: `No row is named “${value}”.` } : { value: itemId }
    }
    case 'text': case 'source':
      return { value: value === '' ? undefined : value }
  }
}

export function parseBoolean(key: string, value: string): SettingValue {
  if (value === 'true') return { value: true }
  if (value === 'false') return { value: false }
  return { error: `“${key}” is true or false.` }
}

export function parseChoice(key: string, value: string, choices: readonly string[]): SettingValue {
  if (value === '') return { value: undefined }
  return choices.includes(value) ? { value } : { error: `“${key}” is one of ${choices.join(', ')}.` }
}

/** `Curves/G` from `['Curves', 'G']`, a `/` or `\` of a name escaped. */
export function folderPathText(path: FolderPath): string {
  return path.map((name) => name.replace(/\\/g, '\\\\').replace(/\//g, '\\/')).join('/')
}

/** The folder names of a folder path written as text, or the reason it is not one. */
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
