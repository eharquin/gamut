import {
  DocumentFormatError,
  MAX_DOCUMENT_BYTES,
  documentMigration,
  fromCanonicalDocument,
  parseCanonicalDocument,
  rejectDuplicateKeys,
  serializeCanonicalDocument,
  type CanonicalDocument,
  type DocumentMigration,
} from './canonicalDocument'
import { MAX_EXPRESSION_ITEMS, type ExpressionAppearance, type ExpressionDocument, type ExpressionFolder, type ExpressionItem } from './expressionDocument'
import {
  applyFolderMove,
  applyItemMove,
  documentFolders,
  folderPaths,
  hasFolder,
  itemFolder,
  planFolderMove,
  type ItemPlacement,
} from './expressionFolders'
import {
  folderName,
  isFolderPath,
  isWithin,
  MAX_EXPRESSION_FOLDERS,
  MAX_FOLDER_DEPTH,
  newFolderProblem,
  parentPath,
  replacePrefix,
  uniqueFolderName,
  type FolderPath,
} from './folderModel'

/**
 * Folder fragments (#366, document format §6): a folder copied from one graph
 * to paste into another. A fragment is a document of its own, in the current
 * canonical format, that holds only the copied folder, at the top level, with
 * its subfolders, items, and appearances; an envelope names its version and
 * the folder. Pasting it reads it as an imported document is read, with the
 * same validation and migrations, then grafts the folder into the graph with
 * fresh item identities.
 */

export const FOLDER_FRAGMENT_VERSION = 1

/** The envelope members, in the order they are written. */
const ENVELOPE_KEYS = ['gamutFragment', 'kind', 'root', 'document'] as const
/** A row fragment names no folder. */
const ROW_ENVELOPE_KEYS = ['gamutFragment', 'kind', 'document'] as const

/** Room for the envelope around a document at its size limit. */
const ENVELOPE_ALLOWANCE = 1_024

/** The HTML attribute that carries a fragment on the clipboard, in base64 of its UTF-8 bytes. */
export const FRAGMENT_HTML_ATTRIBUTE = 'data-gamut-fragment'

function fail(code: string, message: string): never {
  throw new DocumentFormatError(code, message)
}

/**
 * The copy of a folder as a document of its own: the folder, renamed to the
 * top level, with its subfolders, items, and their appearances, in item
 * order. An empty subfolder keeps the row it shows before when that row is
 * copied too. Null when the folder does not exist.
 */
export function folderFragmentDocument(document: ExpressionDocument, path: FolderPath): ExpressionDocument | null {
  if (path.length === 0 || !hasFolder(document, path)) return null
  const root = [folderName(path)]
  const items = document.items
    .filter((item) => isWithin(itemFolder(item), path))
    .map((item): ExpressionItem => ({ ...item, folder: replacePrefix(itemFolder(item), path, root) }))
  const ids = new Set(items.map(({ id }) => id))
  const folders = documentFolders(document)
    .filter((folder) => isWithin(folder.path, path))
    .map((folder): ExpressionFolder => {
      const { before, ...rest } = folder
      return { ...rest, path: replacePrefix(folder.path, path, root), ...(before !== undefined && ids.has(before) ? { before } : {}) }
    })
  const appearance = Object.fromEntries(Object.entries(document.appearance).filter(([id]) => ids.has(id)))
  return { ...document, items, appearance, folders }
}

/** The one top-level folder of a fragment document. */
function fragmentRoot(document: Readonly<{ folders?: readonly Readonly<{ path: FolderPath }>[] }>): FolderPath {
  const roots = (document.folders ?? []).filter(({ path }) => path.length === 1)
  if (roots.length !== 1) fail('FRAGMENT_SHAPE', 'A folder fragment holds exactly one folder at its top level.')
  return roots[0].path
}

/** The fragment text of a canonical fragment document: the envelope, then the document. */
export function serializeFolderFragment(document: CanonicalDocument): string {
  const root = fragmentRoot(document)
  return `{"gamutFragment":${FOLDER_FRAGMENT_VERSION},"kind":"folder","root":${JSON.stringify(root)},"document":${serializeCanonicalDocument(document)}}`
}

export type ParsedFolderFragment = Readonly<{
  /** The fragment as a document; its one top-level folder is the copied folder. */
  document: ExpressionDocument
  root: FolderPath
  /** What reading an older fragment rewrote, or null for a current one. */
  migration: DocumentMigration | null
}>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Reads the envelope of untrusted fragment text: its size, duplicate members,
 * a closed set of members for its kind, and a known version. Returns the
 * envelope, whose `document` is still to be read.
 */
function readEnvelope(source: string): Readonly<Record<string, unknown>> {
  if (new TextEncoder().encode(source).byteLength > MAX_DOCUMENT_BYTES + ENVELOPE_ALLOWANCE)
    fail('LIMIT_DOCUMENT_DECODED_SIZE', 'The copied rows exceed the 4 MiB document limit.')
  rejectDuplicateKeys(source)
  let value: unknown
  try { value = JSON.parse(source) } catch { fail('FRAGMENT_JSON', 'The copied rows are not valid JSON.') }
  if (!isRecord(value)) fail('FRAGMENT_SHAPE', 'A fragment is a JSON object.')
  const keys: readonly string[] = value.kind === 'row' ? ROW_ENVELOPE_KEYS : ENVELOPE_KEYS
  const unknown = Object.keys(value).find((key) => !keys.includes(key))
  if (unknown !== undefined) fail('FRAGMENT_SHAPE', `A fragment has no member “${unknown}”.`)
  const version = value.gamutFragment
  if (typeof version === 'number' && Number.isInteger(version) && version > FOLDER_FRAGMENT_VERSION)
    fail('FRAGMENT_VERSION', 'The rows were copied from a later version of GAMUT, which this version cannot paste.')
  if (version !== FOLDER_FRAGMENT_VERSION) fail('FRAGMENT_SHAPE', 'The fragment version is missing or unknown.')
  if (!isRecord(value.document)) fail('FRAGMENT_SHAPE', 'The fragment document is a JSON object.')
  return value
}

/**
 * Reads untrusted fragment text. The envelope is closed and of a known
 * version; the document is read as an imported one, migrations included, and
 * must hold only the folder the envelope names. Throws a
 * `DocumentFormatError` otherwise.
 */
export function parseFolderFragment(source: string): ParsedFolderFragment {
  return folderOfEnvelope(readEnvelope(source))
}

function folderOfEnvelope(value: Readonly<Record<string, unknown>>): ParsedFolderFragment {
  if (value.kind !== 'folder') fail('FRAGMENT_SHAPE', 'Only a folder fragment can be pasted.')
  const root = value.root
  if (!isFolderPath(root) || root.length !== 1) fail('FRAGMENT_SHAPE', 'The fragment root is one folder name.')
  const canonical = parseCanonicalDocument(JSON.stringify(value.document))
  const document = fromCanonicalDocument(canonical).document
  if (fragmentRoot(document)[0] !== root[0]) fail('FRAGMENT_SHAPE', 'The fragment root is not the folder it holds.')
  if (document.items.some((item) => !isWithin(itemFolder(item), root)))
    fail('FRAGMENT_SHAPE', 'Every row of a folder fragment lies in its folder.')
  return { document, root, migration: documentMigration(canonical) }
}

/**
 * The copy of one row as a document of its own (#465): the row at the top
 * level, with its source, position, normalization, control, and appearance,
 * and no folder. Null when the row does not exist.
 */
export function rowFragmentDocument(document: ExpressionDocument, itemId: string): ExpressionDocument | null {
  const item = document.items.find(({ id }) => id === itemId)
  if (!item) return null
  const { folder: _folder, ...row } = item
  const appearance = document.appearance[itemId]
  return { ...document, items: [row], appearance: appearance ? { [itemId]: appearance } : {}, folders: [] }
}

/** The fragment text of a canonical row fragment document: the envelope, then the document. */
export function serializeRowFragment(document: CanonicalDocument): string {
  if (document.items.length !== 1 || (document.folders ?? []).length > 0) fail('FRAGMENT_SHAPE', 'A row fragment holds exactly one row and no folder.')
  return `{"gamutFragment":${FOLDER_FRAGMENT_VERSION},"kind":"row","document":${serializeCanonicalDocument(document)}}`
}

export type ParsedRowFragment = Readonly<{
  /** The fragment as a document: one row, at the top level. */
  document: ExpressionDocument
  migration: DocumentMigration | null
}>

function rowOfEnvelope(value: Readonly<Record<string, unknown>>): ParsedRowFragment {
  const canonical = parseCanonicalDocument(JSON.stringify(value.document))
  const document = fromCanonicalDocument(canonical).document
  if (document.items.length !== 1 || documentFolders(document).length > 0 || itemFolder(document.items[0]).length > 0)
    fail('FRAGMENT_SHAPE', 'A row fragment holds exactly one row, at the top level, and no folder.')
  return { document, migration: documentMigration(canonical) }
}

/** Reads untrusted fragment text of either kind (#366, #465). */
export function parseFragment(source: string):
  | Readonly<{ kind: 'folder' } & ParsedFolderFragment>
  | Readonly<{ kind: 'row' } & ParsedRowFragment> {
  const envelope = readEnvelope(source)
  if (envelope.kind === 'row') return { kind: 'row', ...rowOfEnvelope(envelope) }
  return { kind: 'folder', ...folderOfEnvelope(envelope) }
}

function utf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (let index = 0; index < bytes.length; index += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  return btoa(binary)
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * The plain text of a fragment: the sources of its rows, one per line, a note
 * after `"`, as the multi-line paste reads them (#336). Blank rows are left out.
 */
export function fragmentSources(document: ExpressionDocument): string {
  return document.items
    .map((item) => item.kind === 'annotation' ? `"${item.source}` : item.source)
    .filter((line) => line.trim() !== '')
    .join('\n')
}

/**
 * The two clipboard formats of a copied folder: `text/plain` holds its
 * sources, readable anywhere, and `text/html` shows them too while carrying
 * the fragment in an attribute, which every browser keeps on the clipboard.
 */
export function folderClipboardData(fragment: string, sources: string): Readonly<{ text: string; html: string }> {
  return {
    text: sources,
    html: `<meta charset="utf-8"><pre ${FRAGMENT_HTML_ATTRIBUTE}="${utf8Base64(fragment)}">${escapeHtml(sources)}</pre>`,
  }
}

/**
 * The fragment text that clipboard HTML carries, or null when it carries
 * none. Only the attribute is read, never the HTML itself. Throws a
 * `DocumentFormatError` when the attribute is not base64 of UTF-8 text.
 */
export function fragmentFromHtml(html: string): string | null {
  const match = new RegExp(`${FRAGMENT_HTML_ATTRIBUTE}="([^"]*)"`).exec(html)
  if (!match) return null
  const encoded = match[1]
  if (encoded.length > Math.ceil((MAX_DOCUMENT_BYTES + ENVELOPE_ALLOWANCE) / 3) * 4)
    fail('LIMIT_DOCUMENT_DECODED_SIZE', 'The copied folder exceeds the 4 MiB document limit.')
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 !== 0)
    fail('FRAGMENT_ENCODING', 'The copied folder is not valid base64 data.')
  const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    fail('FRAGMENT_ENCODING', 'The copied folder is not UTF-8 text.')
  }
}

/** The folder a placement puts a row in, or null when its anchor does not exist. */
export function placementParent(document: ExpressionDocument, placement: ItemPlacement | null): FolderPath | null {
  if (placement === null) return []
  switch (placement.kind) {
    case 'start':
    case 'end':
      return hasFolder(document, placement.folder) ? placement.folder : null
    case 'before':
    case 'after': {
      const { itemId } = placement
      const item = document.items.find(({ id }) => id === itemId)
      return item ? itemFolder(item) : null
    }
    default:
      return placement.path.length > 0 && hasFolder(document, placement.path) ? parentPath(placement.path) : null
  }
}

export type FolderPaste =
  | Readonly<{ status: 'applied'; document: ExpressionDocument; path: FolderPath }>
  | Readonly<{ status: 'invalid'; reason: string }>

/**
 * Grafts the folder of a fragment into `document` at `placement`, or at the
 * end of the top level: its items take `itemIds`, in order, and keep their
 * sources verbatim; its name becomes `Name 2`… when a folder beside it has
 * it. Refused, changing nothing, when the item, folder, or depth limits would
 * be exceeded.
 */
export function pasteFolderFragment(
  document: ExpressionDocument,
  fragment: ExpressionDocument,
  placement: ItemPlacement | null,
  itemIds: readonly string[],
): FolderPaste {
  const refused = (reason: string): FolderPaste => ({ status: 'invalid', reason })
  const root = fragmentRoot(fragment)
  const parent = placementParent(document, placement)
  if (parent === null) return refused('The place to paste the folder does not exist.')
  const taken = new Set(document.items.map(({ id }) => id))
  if (itemIds.length !== fragment.items.length || new Set(itemIds).size !== itemIds.length ||
    itemIds.some((id) => id === '' || taken.has(id)))
    return refused('The pasted rows need new, distinct identities.')
  if (document.items.length + fragment.items.length > MAX_EXPRESSION_ITEMS)
    return refused(`The paste would make more than ${MAX_EXPRESSION_ITEMS} rows; nothing was changed.`)
  const fragmentFolders = documentFolders(fragment)
  if (folderPaths(document).length + fragmentFolders.length > MAX_EXPRESSION_FOLDERS)
    return refused(`The paste would make more than ${MAX_EXPRESSION_FOLDERS} folders; nothing was changed.`)
  const name = uniqueFolderName(folderPaths(document), parent, folderName(root))
  const problem = newFolderProblem(folderPaths(document), parent, name, { maxCount: MAX_EXPRESSION_FOLDERS })
  if (problem) return refused(`${problem.message} Nothing was changed.`)
  const path = [...parent, name]
  const deepest = Math.max(...fragmentFolders.map((folder) => folder.path.length))
  if (deepest - root.length + path.length > MAX_FOLDER_DEPTH)
    return refused(`The pasted folder would be nested more than ${MAX_FOLDER_DEPTH} levels deep; nothing was changed.`)

  const ids = new Map(fragment.items.map((item, index) => [item.id, itemIds[index]]))
  // A color row copied with the folder keeps coloring its objects under its
  // new identity; one left in the other graph is no row here, so the object
  // falls back to its style (#416).
  const withColorRow = (value: ExpressionAppearance): ExpressionAppearance =>
    value.colorItemId === undefined || value.colorItemId === null
      ? value
      : { ...value, colorItemId: ids.get(value.colorItemId) ?? null }
  const items = fragment.items.map((item): ExpressionItem => ({
    ...item, id: ids.get(item.id)!, folder: replacePrefix(itemFolder(item), root, path),
  }))
  const appearance: Record<string, ExpressionAppearance> = {}
  for (const item of fragment.items) {
    const value = fragment.appearance[item.id]
    if (value) appearance[ids.get(item.id)!] = withColorRow(value)
  }
  const folders = fragmentFolders.map((folder): ExpressionFolder => {
    const { before, ...rest } = folder
    const anchor = before === undefined ? undefined : ids.get(before)
    return {
      ...rest,
      ...(rest.appearance ? { appearance: withColorRow(rest.appearance) } : {}),
      path: replacePrefix(folder.path, root, path),
      ...(anchor === undefined ? {} : { before: anchor }),
    }
  })
  // The folder is added at the end of the document, then moved into place.
  const grafted: ExpressionDocument = {
    ...document,
    items: [...document.items, ...items],
    appearance: { ...document.appearance, ...appearance },
    folders: [...documentFolders(document), ...folders],
  }
  const move = placement === null ? null : planFolderMove(grafted, path, placement)
  if (move === null) return { status: 'applied', document: grafted, path }
  const placed = applyFolderMove(grafted, move)
  return placed.status === 'applied' ? { status: 'applied', document: placed.document, path } : refused(placed.reason)
}

export type RowPaste =
  | Readonly<{ status: 'applied'; document: ExpressionDocument }>
  | Readonly<{ status: 'invalid'; reason: string }>

/**
 * Pastes the row of a fragment (#465) after the row `placement` names, in
 * its folder; at the end of a folder it names; or at the end of the top
 * level. The row takes `itemId` and keeps its source verbatim. Its color row
 * is kept when the row is pasted into the graph it was copied from and that
 * row is still there; elsewhere the object falls back to its style (#416).
 */
export function pasteRowFragment(
  document: ExpressionDocument,
  fragment: ExpressionDocument,
  placement: ItemPlacement | null,
  itemId: string,
): RowPaste {
  const refused = (reason: string): RowPaste => ({ status: 'invalid', reason })
  const [row] = fragment.items
  if (fragment.items.length !== 1 || !row) return refused('A row fragment holds exactly one row.')
  if (itemId === '' || document.items.some(({ id }) => id === itemId)) return refused('The pasted row needs a new identity.')
  if (document.items.length + 1 > MAX_EXPRESSION_ITEMS)
    return refused(`The paste would make more than ${MAX_EXPRESSION_ITEMS} rows; nothing was changed.`)
  const value = fragment.appearance[row.id]
  const sameGraph = fragment.id === document.id
  const appearance = value && value.colorItemId !== undefined && value.colorItemId !== null &&
    !(sameGraph && document.items.some(({ id }) => id === value.colorItemId))
    ? { ...value, colorItemId: null }
    : value
  const appended: ExpressionDocument = {
    ...document,
    items: [...document.items, { ...row, id: itemId }],
    appearance: appearance ? { ...document.appearance, [itemId]: appearance } : document.appearance,
  }
  if (placement === null) return { status: 'applied', document: appended }
  let move: Parameters<typeof applyItemMove>[1]
  if ('itemId' in placement) {
    const anchor = document.items.find(({ id }) => id === placement.itemId)
    if (!anchor) return refused('The place to paste the row does not exist.')
    move = { itemId, folder: itemFolder(anchor), anchorId: anchor.id, placement: placement.kind }
  } else {
    const folder = 'path' in placement ? placement.path : placement.folder
    if (folder.length > 0 && !hasFolder(document, folder)) return refused('The place to paste the row does not exist.')
    move = { itemId, folder }
  }
  const placed = applyItemMove(appended, move)
  return placed.status === 'applied' ? { status: 'applied', document: placed.document } : refused(placed.reason)
}
