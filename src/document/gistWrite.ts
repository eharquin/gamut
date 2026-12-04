import { DocumentFormatError, MAX_DOCUMENT_BYTES } from './canonicalDocument'
import type { FolderPath } from './folderModel'
import {
  apiGist,
  GIST_API_ORIGIN,
  GIST_DOCUMENT_SUFFIX,
  GIST_MANIFEST_FILE,
  GIST_MANIFEST_VERSION,
  MAX_GIST_RESPONSE_BYTES,
  MAX_GIST_TOTAL_BYTES,
  readLimited,
} from './gistLink'

/**
 * Editing a gist project as its owner (#460, STORE-022, STORE-023, SEC-013):
 * the personal access token, the account it belongs to, the latest revision
 * of a gist, and the one request that writes it.
 *
 * The token is sent only to `https://api.github.com`, never follows a
 * redirect, and never appears in a diagnostic: GitHub's answers are reduced to
 * their status.
 */

export const GIST_TOKEN_KEY = 'gamut.github.token.v1'
export const MAX_GIST_TOKEN_LENGTH = 255
/** The API lists at most this many files of a gist. */
export const MAX_GIST_FILES = 300
/** A file name made from a title, before `.gamut.json`. */
export const MAX_GIST_FILE_STEM = 64
/** Where a fine-grained token is created. */
export const GIST_TOKEN_HELP_URL = 'https://github.com/settings/personal-access-tokens/new'

function fail(code: string, message: string): never {
  throw new DocumentFormatError(code, message)
}

/** A token is 1 to 255 visible ASCII characters, without a space. */
export function checkGistToken(token: string): string {
  const trimmed = token.trim()
  if (trimmed.length === 0 || trimmed.length > MAX_GIST_TOKEN_LENGTH || !/^[\x21-\x7e]+$/.test(trimmed)) {
    fail('GIST_TOKEN_FORMAT', 'This is not a GitHub token: a token is a single word of letters, digits and underscores, such as github_pat_…')
  }
  return trimmed
}

type TokenStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const storages = (): readonly (TokenStorage | null)[] => {
  const read = (name: 'sessionStorage' | 'localStorage') => {
    try {
      return window[name]
    } catch {
      return null
    }
  }
  return [read('sessionStorage'), read('localStorage')]
}

/** The token kept for this tab, else the one remembered on this device, else null. */
export function readGistToken(): string | null {
  for (const storage of storages()) {
    try {
      const token = storage?.getItem(GIST_TOKEN_KEY)
      if (token) return token
    } catch {
      // Unavailable storage keeps no token.
    }
  }
  return null
}

/** Keeps the token for the tab, or on the device when asked; returns whether it was kept. */
export function storeGistToken(token: string, remember: boolean): boolean {
  forgetGistToken()
  const [session, local] = storages()
  try {
    ;(remember ? local : session)?.setItem(GIST_TOKEN_KEY, token)
    return true
  } catch {
    return false
  }
}

/** Removes the token from session and local storage. */
export function forgetGistToken(): void {
  for (const storage of storages()) {
    try {
      storage?.removeItem(GIST_TOKEN_KEY)
    } catch {
      // Nothing was kept there.
    }
  }
}

export type GistWriteOptions = Readonly<{ fetch?: typeof globalThis.fetch }>

/** One authenticated request to the API, which never follows a redirect elsewhere. */
async function authorized(token: string, path: string, init: Readonly<{ method?: string; body?: string }>, options: GistWriteOptions): Promise<Response> {
  const fetcher = options.fetch ?? globalThis.fetch.bind(globalThis)
  try {
    return await fetcher(`${GIST_API_ORIGIN}${path}`, {
      method: init.method ?? 'GET',
      body: init.body,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      redirect: 'error',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
    })
  } catch {
    fail('GIST_WRITE_FAILED', 'GitHub could not be reached. Check the connection and try again; nothing was written.')
  }
}

function refuseToken(response: Response): void {
  if (response.status === 401) fail('GIST_TOKEN_INVALID', 'GitHub refused this token: it is wrong, expired or revoked. It was forgotten; give a new one to edit the project.')
}

/** The login of the account a token belongs to. */
export async function readTokenLogin(token: string, options: GistWriteOptions = {}): Promise<string> {
  const response = await authorized(token, '/user', {}, options)
  refuseToken(response)
  if (!response.ok) fail('GIST_WRITE_FAILED', `GitHub could not tell whose token this is (HTTP ${response.status}). Try again later.`)
  let login: unknown
  try {
    login = (JSON.parse(new TextDecoder().decode(await readLimited(response, 1024 * 1024, 'GIST_RESPONSE', 'GitHub returned an unexpected answer.'))) as Record<string, unknown>).login
  } catch {
    login = null
  }
  if (typeof login !== 'string' || login === '') fail('GIST_RESPONSE', 'GitHub returned an unexpected answer about this token.')
  return login
}

/** Whether a login owns a gist; GitHub logins ignore case. */
export const ownsGist = (login: string | null, owner: string | null): boolean =>
  login !== null && owner !== null && login.toLowerCase() === owner.toLowerCase()

/** The latest revision of a gist, read with the token (STORE-023). */
export async function readLatestRevision(token: string, id: string, options: GistWriteOptions = {}): Promise<string> {
  const response = await authorized(token, `/gists/${id}/commits?per_page=1`, {}, options)
  refuseToken(response)
  if (response.status === 404) fail('GIST_NOT_FOUND', 'This gist was not found: it may have been deleted.')
  if (!response.ok) fail('GIST_WRITE_FAILED', `GitHub could not give the latest revision of the gist (HTTP ${response.status}); nothing was written.`)
  let version: unknown
  try {
    const commits = JSON.parse(new TextDecoder().decode(await readLimited(response, 1024 * 1024, 'GIST_RESPONSE', 'GitHub returned an unexpected answer.'))) as unknown
    version = Array.isArray(commits) ? (commits[0] as Record<string, unknown> | undefined)?.version : null
  } catch {
    version = null
  }
  if (typeof version !== 'string' || !/^[0-9a-f]{40}$/.test(version)) fail('GIST_RESPONSE', 'GitHub returned an unexpected answer about the revisions of the gist.')
  return version
}

/** The files one write changes: new content, or null to delete the file. */
export type GistChanges = Readonly<Record<string, string | null>>

/**
 * Writes the changed files in one `PATCH`, which makes one revision, and
 * returns that revision. Nothing is checked here but the request: the caller
 * compares revisions first.
 */
export async function writeGistFiles(token: string, id: string, changes: GistChanges, options: GistWriteOptions = {}): Promise<string> {
  const files: Record<string, { content: string } | null> = {}
  for (const [name, content] of Object.entries(changes)) files[name] = content === null ? null : { content }
  const response = await authorized(token, `/gists/${id}`, { method: 'PATCH', body: JSON.stringify({ files }) }, options)
  refuseToken(response)
  if (response.status === 403 || response.status === 404) {
    fail('GIST_TOKEN_PERMISSION', 'GitHub refused to write the gist with this token: it lacks the Gists permission (read and write), or its account does not own the gist. Nothing was written.')
  }
  if (!response.ok) fail('GIST_WRITE_FAILED', `GitHub refused to write the gist (HTTP ${response.status}); nothing was written.`)
  const revision = apiGist(await readLimited(response, MAX_GIST_RESPONSE_BYTES, 'GIST_RESPONSE', 'GitHub returned an answer that is too large.')).revision
  if (revision === null) fail('GIST_RESPONSE', 'GitHub wrote the gist but gave no revision. Reload the project.')
  return revision
}

/**
 * The file of a new graph, named from its title: lowercase ASCII letters,
 * digits and single hyphens, at most 64 characters, with `-2`, `-3`, … when
 * the name is taken, ignoring case.
 */
export function gistFileName(title: string, taken: Iterable<string>): string {
  const used = new Set(Array.from(taken, (name) => name.toLowerCase()))
  const stem = title.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MAX_GIST_FILE_STEM).replace(/-+$/, '') || 'graph'
  for (let index = 1; ; index += 1) {
    const name = `${index === 1 ? stem : `${stem}-${index}`}${GIST_DOCUMENT_SUFFIX}`
    if (!used.has(name.toLowerCase())) return name
  }
}

export type ProjectLayout = Readonly<{
  title: string
  graphs: readonly Readonly<{ file: string; folder: FolderPath }>[]
  folders: readonly FolderPath[]
}>

/** The `gamut.project.json` of a project: every graph in order, and the folders that hold none. */
export function projectManifest(layout: ProjectLayout): string {
  const holding = new Set(layout.graphs.flatMap((graph) => graph.folder.map((_, depth) => JSON.stringify(graph.folder.slice(0, depth + 1)))))
  const empty = layout.folders.filter((folder) => folder.length > 0 && !holding.has(JSON.stringify(folder)))
  return JSON.stringify({
    version: GIST_MANIFEST_VERSION,
    title: layout.title,
    graphs: layout.graphs.map((graph) => graph.folder.length ? { file: graph.file, folder: graph.folder } : { file: graph.file }),
    ...(empty.length ? { folders: empty } : {}),
  }, null, 2) + '\n'
}

/** Refuses a write that would leave the gist beyond the limits of a project. */
export function checkProjectLimits(sizes: readonly number[], fileCount: number): void {
  if (sizes.some((size) => size > MAX_DOCUMENT_BYTES)) fail('LIMIT_DOCUMENT_DECODED_SIZE', 'A graph exceeds the 4 MiB limit of a document; nothing was written.')
  if (sizes.reduce((total, size) => total + size, 0) > MAX_GIST_TOTAL_BYTES) fail('LIMIT_GIST_SIZE', 'The graphs of the project would exceed 64 MiB together; nothing was written.')
  if (fileCount > MAX_GIST_FILES) fail('LIMIT_GIST_FILES', `A gist lists at most ${MAX_GIST_FILES} files; nothing was written.`)
}

export { GIST_MANIFEST_FILE }
