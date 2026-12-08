// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { serializeCanonicalDocument, toCanonicalDocument, type CanonicalDocument } from './canonicalDocument'
import { expressionDocument } from './expressionDocument'
import {
  createGistLink,
  gistFragment,
  GIST_MANIFEST_FILE,
  hasGistFragment,
  openGistFragment,
  parseGistFragment,
  readGist,
} from './gistLink'

const ID = 'aa5a315d61ae9438b18d'
const REVISION = '57a7f021a713b1c5a6a199b54cc514735d2d462f'

function graph(title: string, id = title.toLowerCase().replace(/\W+/g, '-')): CanonicalDocument {
  return toCanonicalDocument(expressionDocument([{ id: 'v', source: 'V = vector(2, 3)' }], {}, { id, title }), 'light')
}
const source = (document: CanonicalDocument) => serializeCanonicalDocument(document)

type FileSpec = Readonly<{ content?: string; truncated?: boolean; raw_url?: string; size?: number }>

function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init })
}

/** A fetch that serves one gist, and raw files by address. */
function gistFetch(files: Record<string, FileSpec>, options: Readonly<{ description?: string; raw?: Record<string, () => Response> }> = {}) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    expect(init?.credentials).toBe('omit')
    const href = String(input)
    if (href.startsWith('https://api.github.com/gists/')) {
      const [, , , , id, revision] = href.split('/')
      if (id !== ID || (revision !== undefined && revision !== REVISION)) return json({ message: 'Not Found' }, { status: 404 })
      return json({
        id,
        description: options.description ?? '',
        files: Object.fromEntries(Object.entries(files).map(([filename, spec]) => [filename, {
          filename, size: spec.size ?? spec.content?.length ?? 0, truncated: spec.truncated ?? false,
          content: spec.content, raw_url: spec.raw_url ?? `https://gist.githubusercontent.com/someone/${ID}/raw/${REVISION}/${filename}`,
        }])),
        history: [{ version: REVISION }],
      })
    }
    const raw = options.raw?.[href]
    if (raw) return raw()
    throw new TypeError('network')
  })
}

describe('gist link fragments', () => {
  it('reads an identifier, a revision and a file', () => {
    expect(hasGistFragment(`#gist=${ID}`)).toBe(true)
    expect(hasGistFragment('#scene=1.json.x')).toBe(false)
    expect(parseGistFragment(`#gist=${ID}`)).toEqual({ id: ID, revision: null, file: null })
    expect(parseGistFragment(`#gist=${ID}.${REVISION}&file=step%202.gamut.json&embed=1`))
      .toEqual({ id: ID, revision: REVISION, file: 'step 2.gamut.json' })
  })

  it('writes the fragment it reads', () => {
    const reference = { id: ID, revision: REVISION, file: 'Étape + 1.gamut.json' }
    expect(parseGistFragment(gistFragment(reference))).toEqual(reference)
    // A link that offered editing keeps edit=1 (#477), and still reads the same gist.
    expect(gistFragment({ id: ID, revision: null, file: 'a.gamut.json' }, true)).toBe(`#gist=${ID}&file=a.gamut.json&edit=1`)
    expect(parseGistFragment(gistFragment(reference, true))).toEqual(reference)
    expect(createGistLink({ id: ID, revision: null, file: null }, 'https://example.org/gamut/?x=1#scene=old'))
      .toBe(`https://example.org/gamut/#gist=${ID}`)
  })

  it.each([
    ['#gist=', 'GIST_LINK'],
    [`#gist=${ID}&gist=${ID}`, 'GIST_LINK'],
    ['#gist=../users', 'GIST_LINK'],
    [`#gist=${ID.toUpperCase()}`, 'GIST_LINK'],
    [`#gist=${ID}.abc`, 'GIST_LINK'],
    [`#gist=${ID}.${REVISION}.x`, 'GIST_LINK'],
    [`#gist=${ID}&file=a%2Fb.gamut.json`, 'GIST_LINK'],
    [`#gist=${ID}&scene=1.json.x`, 'SHARE_ENVELOPE'],
  ])('rejects %s', (fragment, code) => {
    expect(() => parseGistFragment(fragment)).toThrow(expect.objectContaining({ code }))
  })
})

describe('reading a gist with one graph (#422)', () => {
  it('opens its only graph, and ignores other files', async () => {
    const fetch = gistFetch({ 'README.md': { content: '# Notes' }, 'figure.gamut.json': { content: source(graph('Figure')) } })
    const gist = await openGistFragment(`#gist=${ID}`, { fetch })
    expect(gist.project).toBe(false)
    expect(gist.initial.document).toEqual(graph('Figure'))
    expect(gist.title).toBe('Figure')
    expect(gist.revision).toBe(REVISION)
    expect(fetch).toHaveBeenCalledWith(`https://api.github.com/gists/${ID}`, expect.anything())
  })

  it('reads a pinned revision at its own address', async () => {
    const fetch = gistFetch({ 'figure.gamut.json': { content: source(graph('Figure')) } })
    await readGist({ id: ID, revision: REVISION, file: null }, { fetch })
    expect(fetch).toHaveBeenCalledWith(`https://api.github.com/gists/${ID}/${REVISION}`, expect.anything())
  })

  it('reads a truncated file from its raw address', async () => {
    const rawUrl = `https://gist.githubusercontent.com/someone/${ID}/raw/${REVISION}/big.gamut.json`
    const fetch = gistFetch({ 'big.gamut.json': { content: '{"trunc', truncated: true, raw_url: rawUrl } },
      { raw: { [rawUrl]: () => new Response(source(graph('Big'))) } })
    expect((await readGist({ id: ID, revision: null, file: null }, { fetch })).initial.name).toBe('Big')
  })

  it('reads content in another encoding from its raw address', async () => {
    const rawUrl = `https://gist.githubusercontent.com/someone/${ID}/raw/${REVISION}/a.gamut.json`
    const fetch = vi.fn(async (input: RequestInfo | URL) => String(input) === rawUrl
      ? new Response(source(graph('Raw')))
      : json({ files: { 'a.gamut.json': { filename: 'a.gamut.json', content: 'e30=', encoding: 'base64', truncated: false, raw_url: rawUrl, size: 2 } } }))
    expect((await readGist({ id: ID, revision: null, file: null }, { fetch })).initial.name).toBe('Raw')
  })

  it.each([
    ['an unknown gist', { id: 'ffff', revision: null, file: null }, 'GIST_NOT_FOUND'],
    ['an unknown revision', { id: ID, revision: 'f'.repeat(40), file: null }, 'GIST_REVISION_NOT_FOUND'],
    ['a missing file', { id: ID, revision: null, file: 'missing.gamut.json' }, 'GIST_FILE_NOT_FOUND'],
    ['a file that is not a graph', { id: ID, revision: null, file: 'README.md' }, 'GIST_FILE_TYPE'],
  ])('reports %s', async (_, reference, code) => {
    const fetch = gistFetch({ 'README.md': { content: '#' }, 'a.gamut.json': { content: source(graph('A')) } })
    await expect(readGist(reference, { fetch })).rejects.toMatchObject({ code })
  })

  it('reports a gist without a graph', async () => {
    await expect(readGist({ id: ID, revision: null, file: null }, { fetch: gistFetch({ 'notes.txt': { content: 'x' } }) }))
      .rejects.toMatchObject({ code: 'GIST_NO_GRAPH' })
  })

  it('reports the diagnostic of its only graph when it is invalid', async () => {
    const fetch = gistFetch({ 'a.gamut.json': { content: '{"a":1,"a":2}' } })
    await expect(readGist({ id: ID, revision: null, file: null }, { fetch })).rejects.toMatchObject({ code: 'DOCUMENT_DUPLICATE_KEY' })
  })

  it('applies the validation of the application', async () => {
    const fetch = gistFetch({ 'a.gamut.json': { content: source(graph('A')) } })
    await expect(readGist({ id: ID, revision: null, file: null }, {
      fetch, validate: () => { throw Object.assign(new Error('unavailable'), {}) },
    })).rejects.toMatchObject({ code: 'GIST_NO_GRAPH' })
  })

  it('rejects a file above 4 MiB while reading it', async () => {
    const rawUrl = `https://gist.githubusercontent.com/someone/${ID}/raw/${REVISION}/big.gamut.json`
    let pulled = 0
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) { pulled += 1; controller.enqueue(new Uint8Array(1024 * 1024)) },
    })
    const fetch = gistFetch({ 'big.gamut.json': { truncated: true, raw_url: rawUrl, size: 1 } },
      { raw: { [rawUrl]: () => new Response(endless) } })
    await expect(readGist({ id: ID, revision: null, file: null }, { fetch })).rejects.toMatchObject({ code: 'LIMIT_DOCUMENT_DECODED_SIZE' })
    expect(pulled).toBeLessThan(8)
  })

  it('reports the rate limit of the API', async () => {
    const fetch = vi.fn(async () => new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0' } }))
    await expect(readGist({ id: ID, revision: null, file: null }, { fetch })).rejects.toMatchObject({ code: 'GIST_RATE_LIMIT' })
  })

  it('reports a network failure', async () => {
    const fetch = vi.fn(async () => { throw new TypeError('offline') })
    await expect(readGist({ id: ID, revision: null, file: null }, { fetch })).rejects.toMatchObject({ code: 'GIST_NETWORK' })
  })

  it('reads no raw address outside GitHub', async () => {
    const fetch = gistFetch({ 'a.gamut.json': { truncated: true, raw_url: 'https://evil.example/a.gamut.json' } })
    await expect(readGist({ id: ID, revision: null, file: null }, { fetch })).rejects.toMatchObject({ code: 'GIST_HOST' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('refuses a response redirected outside GitHub', async () => {
    const response = json({ files: {} })
    Object.defineProperty(response, 'url', { value: 'https://evil.example/gist' })
    await expect(readGist({ id: ID, revision: null, file: null }, { fetch: vi.fn(async () => response) }))
      .rejects.toMatchObject({ code: 'GIST_HOST' })
  })
})

describe('reading a gist with several graphs as a project (#428)', () => {
  const three = {
    'step-10.gamut.json': { content: source(graph('Ten')) },
    'step-2.gamut.json': { content: source(graph('Two')) },
    'step-1.gamut.json': { content: source(graph('One')) },
  }

  it('lists the graphs in file-name order and opens the first', async () => {
    const gist = await readGist({ id: ID, revision: null, file: null }, { fetch: gistFetch(three, { description: 'Lecture 3' }) })
    expect(gist.project).toBe(true)
    expect(gist.title).toBe('Lecture 3')
    expect(gist.graphs.map((entry) => entry.file)).toEqual(['step-1.gamut.json', 'step-2.gamut.json', 'step-10.gamut.json'])
    expect(gist.initial.name).toBe('One')
  })

  it('opens the graph the link names', async () => {
    const gist = await readGist({ id: ID, revision: null, file: 'step-2.gamut.json' }, { fetch: gistFetch(three) })
    expect(gist.initial.name).toBe('Two')
    expect(gist.graphs).toHaveLength(3)
  })

  it('follows the order, folders and title of a manifest, and reports what it cannot use', async () => {
    const manifest = JSON.stringify({
      version: 1,
      title: 'Thesis, chapter 2',
      graphs: [
        { file: 'step-10.gamut.json', folder: ['Construction'] },
        'step-1.gamut.json',
        { file: 'gone.gamut.json' },
        { file: 'step-2.gamut.json', folder: [''] },
      ],
      folders: [['Exercises']],
    })
    const gist = await readGist({ id: ID, revision: null, file: null }, { fetch: gistFetch({ ...three, [GIST_MANIFEST_FILE]: { content: manifest } }) })
    expect(gist.title).toBe('Thesis, chapter 2')
    expect(gist.graphs.map((entry) => [entry.name, entry.folder])).toEqual([['Ten', ['Construction']], ['One', []], ['Two', []]])
    expect(gist.folders).toEqual([['Exercises'], ['Construction']])
    expect(gist.warnings.map((warning) => warning.split(':')[0])).toEqual(['GIST_MANIFEST_FOLDER', 'GIST_MANIFEST_ENTRY'])
  })

  it('ignores a manifest that is not JSON', async () => {
    const gist = await readGist({ id: ID, revision: null, file: null }, { fetch: gistFetch({ ...three, [GIST_MANIFEST_FILE]: { content: '{' } }) })
    expect(gist.graphs.map((entry) => entry.name)).toEqual(['One', 'Two', 'Ten'])
    expect(gist.warnings[0]).toMatch(/^GIST_MANIFEST_INVALID/)
  })

  it('skips an invalid graph and opens the others', async () => {
    const gist = await readGist({ id: ID, revision: null, file: null }, {
      fetch: gistFetch({ ...three, 'step-3.gamut.json': { content: '[]' } }),
    })
    expect(gist.graphs).toHaveLength(3)
    expect(gist.skipped).toEqual([{ file: 'step-3.gamut.json', diagnostic: expect.stringMatching(/^DOCUMENT_/) }])
  })

  it('reports the invalid graph a link names', async () => {
    await expect(readGist({ id: ID, revision: null, file: 'step-3.gamut.json' }, {
      fetch: gistFetch({ ...three, 'step-3.gamut.json': { content: '[]' } }),
    })).rejects.toMatchObject({ code: 'GIST_FILE_INVALID' })
  })

  it('refuses a project above the total limit', async () => {
    await expect(readGist({ id: ID, revision: null, file: null }, { fetch: gistFetch(three), maxTotalBytes: 1500 }))
      .rejects.toMatchObject({ code: 'LIMIT_GIST_SIZE' })
  })

  it('reports a revision of a project that is not found', async () => {
    await expect(readGist({ id: ID, revision: '0'.repeat(40), file: null }, { fetch: gistFetch(three) }))
      .rejects.toMatchObject({ code: 'GIST_REVISION_NOT_FOUND' })
  })
})
