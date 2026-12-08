import {
  DocumentFormatError,
  MAX_DOCUMENT_BYTES,
  parseCanonicalDocumentBytes,
  type CanonicalDocument,
} from './canonicalDocument'
import { folderNameProblem, MAX_FOLDER_DEPTH, withAncestors, type FolderPath } from './folderModel'

/**
 * Gist links (#422, #428): `#gist=<id>` or `#gist=<id>.<revision>` opens the
 * graphs a GitHub Gist holds, read through the GitHub API without
 * credentials. A gist with one `*.gamut.json` file is one graph; with several
 * it is a project, ordered by file name or by an optional
 * `gamut.project.json` manifest. `&file=<name>` names the graph to show.
 *
 * Everything the gist gives is untrusted input (SEC-010): each file passes the
 * checks of a JSON import, the 4 MiB limit is enforced while a file is read,
 * only GitHub hosts are fetched, and a failed graph is reported, never opened
 * in part.
 */

export const GIST_API_ORIGIN = 'https://api.github.com'
/** The hosts a gist and its files are read from; a response from anywhere else fails. */
export const GIST_HOSTS: ReadonlySet<string> = new Set(['api.github.com', 'gist.githubusercontent.com'])
export const GIST_DOCUMENT_SUFFIX = '.gamut.json'
export const GIST_MANIFEST_FILE = 'gamut.project.json'
export const GIST_MANIFEST_VERSION = 1
export const MAX_GIST_MANIFEST_BYTES = 1024 * 1024
/** The total size of the graphs of a project, as for a library archive. */
export const MAX_GIST_TOTAL_BYTES = 64 * 1024 * 1024
/** The API response, which holds at most about 1 MB per file inline. */
export const MAX_GIST_RESPONSE_BYTES = MAX_GIST_TOTAL_BYTES
const MAX_FILE_NAME_LENGTH = 255

const FALLBACK = ' Download the graph as JSON and import it instead.'

function fail(code: string, message: string): never {
  throw new DocumentFormatError(code, message)
}

export type GistReference = Readonly<{
  id: string
  /** A 40-hex revision: the link always shows that revision. Null follows the latest one. */
  revision: string | null
  /** The file the link names, or null for the first graph. */
  file: string | null
}>

/** Detects the key without decoding anything. */
export function hasGistFragment(fragment: string): boolean {
  return /(?:^|&)gist(?:=|&|$)/.test(fragment.replace(/^#/, ''))
}

/** The gist a fragment names; a malformed one throws a `DocumentFormatError`. */
export function parseGistFragment(fragment: string): GistReference {
  const parameters = new URLSearchParams(fragment.replace(/^#/, ''))
  if (parameters.has('scene')) fail('SHARE_ENVELOPE', 'A link may hold a scene or a gist, not both.')
  const values = parameters.getAll('gist')
  if (values.length !== 1 || !values[0]) fail('GIST_LINK', 'The link must name exactly one gist.')
  const [id, revision, ...extra] = values[0].split('.')
  if (extra.length || !/^[0-9a-f]{1,64}$/.test(id)) fail('GIST_LINK', 'The gist identifier of this link is malformed.')
  if (revision !== undefined && !/^[0-9a-f]{40}$/.test(revision)) fail('GIST_LINK', 'The gist revision of this link must be 40 hexadecimal digits.')
  const files = parameters.getAll('file')
  if (files.length > 1 || (files.length === 1 && !fileNameAllowed(files[0]))) fail('GIST_LINK', 'The file this link names is malformed.')
  return { id, revision: revision ?? null, file: files[0] ?? null }
}

function fileNameAllowed(name: string): boolean {
  return name.length > 0 && name.length <= MAX_FILE_NAME_LENGTH && !name.includes('/') && !name.includes('\\')
    && !Array.from(name).some((character) => character < ' ')
}

/**
 * The fragment of a gist link, with the file to show when one is given, and
 * `edit=1` when the link offers editing to its owner.
 */
export function gistFragment(reference: GistReference, edit = false): string {
  const gist = reference.revision ? `${reference.id}.${reference.revision}` : reference.id
  return `#gist=${gist}${reference.file === null ? '' : `&file=${encodeURIComponent(reference.file)}`}${edit ? '&edit=1' : ''}`
}

/** A gist link to the application at `applicationUrl`. */
export function createGistLink(reference: GistReference, applicationUrl: string): string {
  const url = new URL(applicationUrl)
  url.search = ''
  url.hash = gistFragment(reference)
  return url.href
}

export type GistGraph = Readonly<{
  /** The gist file the graph comes from, which a link names. */
  file: string
  name: string
  /** The folder of the graph in the project; empty at its root. */
  folder: FolderPath
  document: CanonicalDocument
}>

export type GistContent = Readonly<{
  reference: GistReference
  /** The revision read, when GitHub gives it; a permanent link names it. */
  revision: string | null
  /** The manifest's title, else the gist's description, else its first graph's name. */
  title: string
  /** Whether the gist is a project: several graphs, or a manifest. */
  project: boolean
  /** The valid graphs, in project order. */
  graphs: readonly GistGraph[]
  /** Every folder of the project, including those the manifest names without a graph. */
  folders: readonly FolderPath[]
  /** The graph to show first: the one the link names, else the first. */
  initial: GistGraph
  /** Files that are not a valid graph, each with its diagnostic; the others open. */
  skipped: readonly Readonly<{ file: string; diagnostic: string }>[]
  /** Problems that do not affect the graphs, such as a manifest entry naming no file. */
  warnings: readonly string[]
  /** The login of the gist's owner, when GitHub gives it; only the owner can edit the project (#460). */
  owner: string | null
  /** How many files the gist holds, graphs or not. */
  fileCount: number
  /** Whether the gist holds a `gamut.project.json` manifest, valid or not. */
  hasManifest: boolean
}>

export type GistOptions = Readonly<{
  fetch?: typeof globalThis.fetch
  /** Throws for a document the application cannot open, such as one of an unavailable algebra. */
  validate?: (document: CanonicalDocument) => void
  /** A lower total size, for tests; the normative limit otherwise. */
  maxTotalBytes?: number
}>

/** Whether a URL is HTTPS on a GitHub host this module reads from. */
function allowedUrl(href: string): boolean {
  try {
    const url = new URL(href)
    return url.protocol === 'https:' && GIST_HOSTS.has(url.hostname) && url.username === '' && url.password === ''
  } catch {
    return false
  }
}

async function request(fetcher: typeof globalThis.fetch, href: string, accept: string): Promise<Response> {
  if (!allowedUrl(href)) fail('GIST_HOST', 'A gist file is served from a host other than GitHub, so it is not read.')
  let response: Response
  try {
    response = await fetcher(href, { credentials: 'omit', redirect: 'follow', referrerPolicy: 'no-referrer', headers: { Accept: accept } })
  } catch {
    fail('GIST_NETWORK', 'GitHub could not be reached. Check the connection and reload the page.' + FALLBACK)
  }
  // A redirect may only lead to another GitHub host; a mocked response may give no address.
  if (response.url && !allowedUrl(response.url)) fail('GIST_HOST', 'The gist was redirected to a host other than GitHub, so it is not read.')
  return response
}

function rateLimited(response: Response): boolean {
  return response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')
}

/** Reads a body, failing as soon as it exceeds `limit` bytes rather than once it is whole. */
export async function readLimited(response: Response, limit: number, code: string, message: string): Promise<Uint8Array> {
  const declared = Number(response.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > limit) fail(code, message)
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.byteLength > limit) fail(code, message)
    return bytes
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > limit) fail(code, message)
      chunks.push(value)
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined)
    if (error instanceof DocumentFormatError) throw error
    fail('GIST_NETWORK', 'The gist could not be read completely.' + FALLBACK)
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
  return bytes
}

type ApiFile = Readonly<{ filename: string; content: string | null; truncated: boolean; rawUrl: string | null; size: number }>
type ApiGist = Readonly<{ description: string; revision: string | null; owner: string | null; files: readonly ApiFile[] }>

export function apiGist(bytes: Uint8Array): ApiGist {
  let value: unknown
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    fail('GIST_RESPONSE', 'GitHub returned a response that is not a gist.' + FALLBACK)
  }
  const gist = value as Record<string, unknown> | null
  if (typeof gist !== 'object' || gist === null || typeof gist.files !== 'object' || gist.files === null)
    fail('GIST_RESPONSE', 'GitHub returned a response that is not a gist.' + FALLBACK)
  const files: ApiFile[] = []
  for (const [key, entry] of Object.entries(gist.files as Record<string, unknown>)) {
    if (typeof entry !== 'object' || entry === null) continue
    const file = entry as Record<string, unknown>
    const filename = typeof file.filename === 'string' ? file.filename : key
    files.push({
      filename,
      // Content in another encoding, such as base64, is read from the raw address instead.
      content: typeof file.content === 'string' && (file.encoding === undefined || file.encoding === 'utf-8') ? file.content : null,
      truncated: file.truncated === true,
      rawUrl: typeof file.raw_url === 'string' ? file.raw_url : null,
      size: typeof file.size === 'number' && Number.isFinite(file.size) ? file.size : 0,
    })
  }
  const history = Array.isArray(gist.history) ? gist.history as unknown[] : []
  const latest = history[0] as Record<string, unknown> | undefined
  const revision = typeof latest?.version === 'string' && /^[0-9a-f]{40}$/.test(latest.version) ? latest.version : null
  const owner = typeof gist.owner === 'object' && gist.owner !== null && typeof (gist.owner as Record<string, unknown>).login === 'string'
    ? (gist.owner as Record<string, string>).login : null
  return { description: typeof gist.description === 'string' ? gist.description.trim() : '', revision, owner, files }
}

/** The bytes of a file: its inline content, or its raw address when the API truncated it. */
async function fileBytes(fetcher: typeof globalThis.fetch, file: ApiFile, limit: number, shown: string): Promise<Uint8Array> {
  const tooLarge = `The file ${shown} exceeds the 4 MiB limit of a document.`
  if (file.content !== null && !file.truncated) {
    // A string decoded from JSON may hold lone surrogates, which UTF-8 cannot write.
    if (!isWellFormed(file.content)) fail('DOCUMENT_UTF8', 'Document is not valid UTF-8.')
    const bytes = new TextEncoder().encode(file.content)
    if (bytes.byteLength > limit) fail('LIMIT_DOCUMENT_DECODED_SIZE', tooLarge)
    return bytes
  }
  if (file.size > limit) fail('LIMIT_DOCUMENT_DECODED_SIZE', tooLarge)
  if (file.rawUrl === null) fail('GIST_RESPONSE', `GitHub gave no content for the file ${shown}.`)
  const response = await request(fetcher, file.rawUrl, 'text/plain')
  if (rateLimited(response)) fail('GIST_RATE_LIMIT', rateLimitMessage)
  if (!response.ok) fail('GIST_UNAVAILABLE', `GitHub could not serve the file ${shown} (HTTP ${response.status}).` + FALLBACK)
  return readLimited(response, limit, 'LIMIT_DOCUMENT_DECODED_SIZE', tooLarge)
}

function isWellFormed(text: string): boolean {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index)
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false
      index += 1
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return false
    }
  }
  return true
}

const rateLimitMessage = 'GitHub limits how often a network may read gists without signing in (60 times an hour), and that limit is reached. Try again later, or from another network.' + FALLBACK

export const isGraphFile = (name: string) => name.toLowerCase().endsWith(GIST_DOCUMENT_SUFFIX) && name.length > GIST_DOCUMENT_SUFFIX.length
const byFileName = (left: string, right: string) => left.localeCompare(right, 'en', { numeric: true, sensitivity: 'base' }) || (left < right ? -1 : left > right ? 1 : 0)
const describe = (error: unknown, fallback: string) =>
  error instanceof DocumentFormatError ? `${error.code}: ${error.message}` : error instanceof Error && error.message ? error.message : fallback

type Manifest = Readonly<{ title: string | null; order: readonly Readonly<{ file: string; folder: FolderPath }>[]; folders: readonly FolderPath[] }>

/**
 * The project manifest, a hint like the manifest of a library archive: an
 * entry it cannot use is reported and left out, never fatal.
 *
 * ```json
 * { "version": 1, "title": "Chapter 2",
 *   "graphs": [{ "file": "step-1.gamut.json", "folder": ["Construction"] }],
 *   "folders": [["Exercises"]] }
 * ```
 */
function readManifest(bytes: Uint8Array, warnings: string[]): Manifest | null {
  let value: unknown
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    warnings.push(`GIST_MANIFEST_INVALID: ${GIST_MANIFEST_FILE} is not valid JSON and was ignored; the graphs are listed by file name.`)
    return null
  }
  const manifest = value as Record<string, unknown> | null
  if (typeof manifest !== 'object' || manifest === null || manifest.version !== GIST_MANIFEST_VERSION) {
    warnings.push(`GIST_MANIFEST_INVALID: ${GIST_MANIFEST_FILE} is not a version ${GIST_MANIFEST_VERSION} project manifest and was ignored; the graphs are listed by file name.`)
    return null
  }
  const folderOf = (raw: unknown, shown: string): FolderPath | null => {
    if (raw === undefined) return []
    // Save project adds one level, for the project itself.
    if (!Array.isArray(raw) || raw.length >= MAX_FOLDER_DEPTH || raw.some((name) => folderNameProblem(name) !== null)) {
      warnings.push(`GIST_MANIFEST_FOLDER: The folder of ${shown} in ${GIST_MANIFEST_FILE} is not a valid folder path, nested at most ${MAX_FOLDER_DEPTH - 1} levels deep; it is ignored.`)
      return null
    }
    return raw as string[]
  }
  const order: { file: string; folder: FolderPath }[] = []
  for (const entry of Array.isArray(manifest.graphs) ? manifest.graphs as unknown[] : []) {
    const raw = typeof entry === 'string' ? { file: entry } : entry as Record<string, unknown> | null
    if (typeof raw !== 'object' || raw === null || typeof raw.file !== 'string') {
      warnings.push(`GIST_MANIFEST_ENTRY: An entry of ${GIST_MANIFEST_FILE} names no file and was ignored.`)
      continue
    }
    order.push({ file: raw.file, folder: folderOf(raw.folder, raw.file) ?? [] })
  }
  const folders: FolderPath[] = []
  for (const raw of Array.isArray(manifest.folders) ? manifest.folders as unknown[] : []) {
    const folder = folderOf(raw, 'a folder')
    if (folder && folder.length) folders.push(folder)
  }
  const title = typeof manifest.title === 'string' && manifest.title.trim() ? manifest.title.trim() : null
  return { title, order, folders }
}

/**
 * Reads the gist a link names (#422, #428). A failure to read the gist, or a
 * gist without any valid graph, throws a `DocumentFormatError` and yields
 * nothing; a file that fails is listed in `skipped` and the others open.
 */
export async function readGist(reference: GistReference, options: GistOptions = {}): Promise<GistContent> {
  const fetcher = options.fetch ?? globalThis.fetch.bind(globalThis)
  const maxTotalBytes = Math.min(options.maxTotalBytes ?? MAX_GIST_TOTAL_BYTES, MAX_GIST_TOTAL_BYTES)
  const address = `${GIST_API_ORIGIN}/gists/${reference.id}${reference.revision ? `/${reference.revision}` : ''}`
  const response = await request(fetcher, address, 'application/vnd.github+json')
  if (rateLimited(response)) fail('GIST_RATE_LIMIT', rateLimitMessage)
  if (response.status === 404) {
    fail(reference.revision ? 'GIST_REVISION_NOT_FOUND' : 'GIST_NOT_FOUND', reference.revision
      ? 'This revision of the gist was not found: the gist or the revision may have been deleted, or the link mistyped.'
      : 'This gist was not found: it may have been deleted or made secret to its owner only, or the link mistyped.')
  }
  if (!response.ok) fail('GIST_UNAVAILABLE', `GitHub could not serve the gist (HTTP ${response.status}). Try again later.` + FALLBACK)
  const gist = apiGist(await readLimited(response, MAX_GIST_RESPONSE_BYTES, 'LIMIT_GIST_SIZE', 'The gist exceeds 64 MiB.'))

  const warnings: string[] = []
  const skipped: { file: string; diagnostic: string }[] = []
  const candidates = gist.files.filter((file) => isGraphFile(file.filename)).sort((left, right) => byFileName(left.filename, right.filename))
  if (reference.file !== null && !gist.files.some((file) => file.filename === reference.file)) {
    fail('GIST_FILE_NOT_FOUND', `The gist holds no file named “${reference.file}”.`)
  }
  if (reference.file !== null && !isGraphFile(reference.file)) {
    fail('GIST_FILE_TYPE', `“${reference.file}” is not a graph: a graph file ends with ${GIST_DOCUMENT_SUFFIX}.`)
  }
  if (candidates.length === 0) {
    fail('GIST_NO_GRAPH', `This gist holds no graph: export a graph as JSON and add its ${GIST_DOCUMENT_SUFFIX} file to the gist.`)
  }

  let total = 0
  const documents = new Map<string, CanonicalDocument>()
  for (const file of candidates) {
    const shown = `“${file.filename}”`
    try {
      const bytes = await fileBytes(fetcher, file, MAX_DOCUMENT_BYTES, shown)
      total += bytes.byteLength
      if (total > maxTotalBytes) fail('LIMIT_GIST_SIZE', 'The graphs of this gist exceed 64 MiB together.')
      const document = parseCanonicalDocumentBytes(bytes)
      options.validate?.(document)
      documents.set(file.filename, document)
    } catch (error) {
      // The gist as a whole cannot be read past these.
      if (error instanceof DocumentFormatError && ['LIMIT_GIST_SIZE', 'GIST_RATE_LIMIT', 'GIST_NETWORK', 'GIST_HOST'].includes(error.code)) throw error
      skipped.push({ file: file.filename, diagnostic: describe(error, 'DOCUMENT_IMPORT_FAILED: The document could not be read.') })
    }
  }

  const manifestFile = gist.files.find((file) => file.filename === GIST_MANIFEST_FILE)
  let manifest: Manifest | null = null
  if (manifestFile) {
    try {
      manifest = readManifest(await fileBytes(fetcher, manifestFile, MAX_GIST_MANIFEST_BYTES, `“${GIST_MANIFEST_FILE}”`), warnings)
    } catch (error) {
      if (error instanceof DocumentFormatError && error.code === 'GIST_RATE_LIMIT') throw error
      warnings.push(`GIST_MANIFEST_INVALID: ${GIST_MANIFEST_FILE} could not be read and was ignored (${describe(error, 'unreadable')}).`)
    }
  }

  const graphOf = (file: string, folder: FolderPath): GistGraph => {
    const document = documents.get(file)!
    return { file, name: document.metadata.title.trim() || file.slice(0, -GIST_DOCUMENT_SUFFIX.length), folder, document }
  }
  const graphs: GistGraph[] = []
  const placed = new Set<string>()
  for (const entry of manifest?.order ?? []) {
    if (placed.has(entry.file)) {
      warnings.push(`GIST_MANIFEST_ENTRY: ${GIST_MANIFEST_FILE} names “${entry.file}” more than once; it is listed once.`)
      continue
    }
    if (!documents.has(entry.file)) {
      if (!skipped.some((skip) => skip.file === entry.file))
        warnings.push(`GIST_MANIFEST_ENTRY: ${GIST_MANIFEST_FILE} names “${entry.file}”, which is not a graph of this gist.`)
      continue
    }
    placed.add(entry.file)
    graphs.push(graphOf(entry.file, entry.folder))
  }
  // Graphs the manifest does not list follow, at the root, in file-name order.
  for (const file of candidates) if (documents.has(file.filename) && !placed.has(file.filename)) graphs.push(graphOf(file.filename, []))

  if (graphs.length === 0) {
    const [first] = skipped
    if (candidates.length === 1 && first) {
      const separator = first.diagnostic.indexOf(': ')
      fail(separator > 0 ? first.diagnostic.slice(0, separator) : 'GIST_NO_GRAPH', separator > 0 ? first.diagnostic.slice(separator + 2) : first.diagnostic)
    }
    fail('GIST_NO_GRAPH', `No graph of this gist could be opened. ${skipped.map((skip) => `“${skip.file}”: ${skip.diagnostic}`).join(' ')}`)
  }
  let initial = graphs[0]
  if (reference.file !== null) {
    const named = graphs.find((graph) => graph.file === reference.file)
    if (!named) {
      const failure = skipped.find((skip) => skip.file === reference.file)
      fail('GIST_FILE_INVALID', `“${reference.file}” could not be opened. ${failure?.diagnostic ?? ''}`.trim())
    }
    initial = named
  }
  const project = graphs.length + skipped.length > 1 || manifest !== null
  const folders = withAncestors([...(manifest?.folders ?? []), ...graphs.map((graph) => graph.folder)])
  const title = manifest?.title ?? (gist.description || (project ? 'Shared project' : initial.name))
  return {
    reference,
    revision: reference.revision ?? gist.revision,
    title: title.slice(0, 128),
    project,
    graphs,
    folders,
    initial,
    skipped,
    warnings,
    owner: gist.owner,
    fileCount: gist.files.length,
    hasManifest: manifestFile !== undefined,
  }
}

/** Reads the gist the fragment names. */
export async function openGistFragment(fragment: string, options: GistOptions = {}): Promise<GistContent> {
  return readGist(parseGistFragment(fragment), options)
}
