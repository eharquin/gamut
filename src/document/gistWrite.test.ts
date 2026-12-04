import { afterEach, describe, expect, it, vi } from 'vitest'
import { DocumentFormatError } from './canonicalDocument'
import {
  checkGistToken,
  checkProjectLimits,
  forgetGistToken,
  gistFileName,
  GIST_TOKEN_KEY,
  ownsGist,
  projectManifest,
  readGistToken,
  readLatestRevision,
  readTokenLogin,
  storeGistToken,
  writeGistFiles,
} from './gistWrite'

const ID = 'aa5a315d61ae9438b18d'
const REVISION = '57a7f021a713b1c5a6a199b54cc514735d2d462f'
const TOKEN = 'github_pat_11ABCDEFG0123456789_secretpart'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

async function failure(promise: Promise<unknown> | (() => unknown)): Promise<DocumentFormatError> {
  try {
    await (typeof promise === 'function' ? promise() : promise)
  } catch (error) {
    expect(error).toBeInstanceOf(DocumentFormatError)
    return error as DocumentFormatError
  }
  throw new Error('expected a failure')
}

afterEach(() => {
  window.sessionStorage.clear()
  window.localStorage.clear()
})

describe('the GitHub token (#460, SEC-013)', () => {
  it('accepts a token of visible ASCII characters and refuses anything else', async () => {
    expect(checkGistToken(`  ${TOKEN} `)).toBe(TOKEN)
    for (const bad of ['', '   ', 'two words', 'é'.repeat(4), 'x'.repeat(256)]) {
      expect((await failure(() => checkGistToken(bad))).code).toBe('GIST_TOKEN_FORMAT')
    }
    expect((await failure(() => checkGistToken('not a token'))).message).not.toContain('not a token')
  })

  it('keeps the token for the tab unless asked to remember it, and forgets it everywhere', () => {
    expect(storeGistToken(TOKEN, false)).toBe(true)
    expect(window.sessionStorage.getItem(GIST_TOKEN_KEY)).toBe(TOKEN)
    expect(window.localStorage.getItem(GIST_TOKEN_KEY)).toBeNull()
    expect(readGistToken()).toBe(TOKEN)
    storeGistToken(TOKEN, true)
    expect(window.sessionStorage.getItem(GIST_TOKEN_KEY)).toBeNull()
    expect(window.localStorage.getItem(GIST_TOKEN_KEY)).toBe(TOKEN)
    expect(readGistToken()).toBe(TOKEN)
    forgetGistToken()
    expect(readGistToken()).toBeNull()
  })

  it('sends the token to api.github.com only, without following redirects or sending credentials', async () => {
    const fetch = vi.fn(async () => json({ login: 'Owner' }))
    expect(await readTokenLogin(TOKEN, { fetch })).toBe('Owner')
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.github.com/user')
    expect(init).toMatchObject({ credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store' })
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`)
  })

  it('reports a refused token without the token or the answer of GitHub', async () => {
    const error = await failure(readTokenLogin(TOKEN, { fetch: async () => json({ message: `Bad credentials ${TOKEN}` }, 401) }))
    expect(error.code).toBe('GIST_TOKEN_INVALID')
    expect(error.message).not.toContain(TOKEN)
    expect(error.message).not.toContain('Bad credentials')
    expect((await failure(readTokenLogin(TOKEN, { fetch: async () => { throw new TypeError('offline') } }))).code).toBe('GIST_WRITE_FAILED')
  })

  it('compares the owner of a gist with the account of the token, ignoring case', () => {
    expect(ownsGist('owner', 'Owner')).toBe(true)
    expect(ownsGist('someone', 'Owner')).toBe(false)
    expect(ownsGist(null, 'Owner')).toBe(false)
    expect(ownsGist('owner', null)).toBe(false)
  })
})

describe('reading the latest revision and writing a gist (#460, STORE-023)', () => {
  it('reads the latest revision from the list of commits', async () => {
    const fetch = vi.fn(async () => json([{ version: REVISION }]))
    expect(await readLatestRevision(TOKEN, ID, { fetch })).toBe(REVISION)
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toBe(`https://api.github.com/gists/${ID}/commits?per_page=1`)
    expect((await failure(readLatestRevision(TOKEN, ID, { fetch: async () => json([]) }))).code).toBe('GIST_RESPONSE')
    expect((await failure(readLatestRevision(TOKEN, ID, { fetch: async () => json({}, 404) }))).code).toBe('GIST_NOT_FOUND')
  })

  it('writes several files in one PATCH and returns the new revision', async () => {
    const next = 'b'.repeat(40)
    const fetch = vi.fn(async () => json({ id: ID, files: {}, history: [{ version: next }] }))
    expect(await writeGistFiles(TOKEN, ID, { 'a.gamut.json': '{}', 'old.gamut.json': null }, { fetch })).toBe(next)
    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`https://api.github.com/gists/${ID}`)
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({ files: { 'a.gamut.json': { content: '{}' }, 'old.gamut.json': null } })
  })

  it('gives a distinct diagnostic for each refusal of a write', async () => {
    const write = (status: number) => failure(writeGistFiles(TOKEN, ID, { 'a.gamut.json': '{}' }, { fetch: async () => json({ message: 'no' }, status) }))
    expect((await write(401)).code).toBe('GIST_TOKEN_INVALID')
    expect((await write(403)).code).toBe('GIST_TOKEN_PERMISSION')
    expect((await write(404)).code).toBe('GIST_TOKEN_PERMISSION')
    expect((await write(422)).code).toBe('GIST_WRITE_FAILED')
    expect((await write(502)).code).toBe('GIST_WRITE_FAILED')
  })
})

describe('the files of a project (#460)', () => {
  it('names a new graph from its title, with a free variant when the name is taken', () => {
    expect(gistFileName('Conic through five points', [])).toBe('conic-through-five-points.gamut.json')
    expect(gistFileName('Égalité — étape 2', [])).toBe('egalite-etape-2.gamut.json')
    expect(gistFileName('Step one', ['step-one.gamut.json', 'STEP-ONE-2.gamut.json'])).toBe('step-one-3.gamut.json')
    expect(gistFileName('∑∫', [])).toBe('graph.gamut.json')
    expect(gistFileName('a'.repeat(100), [])).toBe(`${'a'.repeat(64)}.gamut.json`)
  })

  it('writes a manifest with every graph in order and the folders that hold none', () => {
    const manifest = JSON.parse(projectManifest({
      title: 'Thesis',
      graphs: [{ file: 'a.gamut.json', folder: [] }, { file: 'b.gamut.json', folder: ['Chapter 2', 'Steps'] }],
      folders: [['Chapter 2'], ['Chapter 2', 'Steps'], ['Exercises']],
    }))
    expect(manifest).toEqual({
      version: 1,
      title: 'Thesis',
      graphs: [{ file: 'a.gamut.json' }, { file: 'b.gamut.json', folder: ['Chapter 2', 'Steps'] }],
      folders: [['Exercises']],
    })
  })

  it('refuses a project beyond its limits', async () => {
    expect((await failure(() => checkProjectLimits([5 * 1024 * 1024], 1))).code).toBe('LIMIT_DOCUMENT_DECODED_SIZE')
    expect((await failure(() => checkProjectLimits(Array.from({ length: 17 }, () => 4 * 1024 * 1024), 17))).code).toBe('LIMIT_GIST_SIZE')
    expect((await failure(() => checkProjectLimits([10], 301))).code).toBe('LIMIT_GIST_FILES')
    expect(() => checkProjectLimits([10], 300)).not.toThrow()
  })
})
