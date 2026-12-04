import { useEffect, useRef, useState } from 'react'
import { DocumentFormatError, type CanonicalDocument } from '../document/canonicalDocument'
import { readGist, type GistContent } from '../document/gistLink'
import { projectModel, type ProjectEdit, type ProjectModel } from '../document/gistProjectEdits'
import {
  checkGistToken,
  forgetGistToken,
  ownsGist,
  readGistToken,
  readLatestRevision,
  readTokenLogin,
  storeGistToken,
  writeGistFiles,
} from '../document/gistWrite'

export type GistProjectAccess = 'read-only' | 'pinned' | 'editable'

type Options = Readonly<{
  /** Throws for a graph the application cannot open, as when the gist was first read. */
  validate(document: CanonicalDocument): void
  fetch?: typeof globalThis.fetch
}>

const describe = (error: unknown, fallback: string) =>
  error instanceof DocumentFormatError ? `${error.code}: ${error.message}` : fallback

/**
 * The project of a gist link, and its editing by its owner (#460): the token
 * and the account it belongs to, whether the project is editable, and the
 * writes, each checked against the latest revision first (STORE-023).
 */
export function useGistProject(sharedGist: GistContent | null, options: Options) {
  const [model, setModel] = useState<ProjectModel | null>(() => sharedGist?.project ? projectModel(sharedGist) : null)
  const pinned = sharedGist?.reference.revision != null
  const [token, setToken] = useState<string | null>(null)
  // Editing is offered to the owner only: on a link with `edit=1`, or once a
  // token is kept on this device. Readers of the project never see it.
  // Only a project that can be edited reads browser storage for it.
  const [offered] = useState(() => !!sharedGist?.project && !pinned &&
    (new URLSearchParams(window.location.hash.replace(/^#/, '')).get('edit') === '1' || readGistToken() !== null))
  const [login, setLogin] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [diagnostic, setDiagnostic] = useState<string | null>(null)
  /** The edit a conflict stopped, which Overwrite writes anyway. */
  const [conflict, setConflict] = useState<Readonly<{ edit(model: ProjectModel): ProjectEdit; then?(next: ProjectModel): void }> | null>(null)
  const modelRef = useRef(model)
  modelRef.current = model
  // One write at a time: a second action waits for none, it is refused.
  const busyRef = useRef(false)
  const owner = sharedGist?.owner ?? null
  const editable = model !== null && !pinned && ownsGist(login, owner)
  const access: GistProjectAccess = pinned ? 'pinned' : editable ? 'editable' : 'read-only'

  const refused = (error: unknown) => {
    if (error instanceof DocumentFormatError && error.code === 'GIST_TOKEN_INVALID') {
      forgetGistToken()
      setToken(null)
      setLogin(null)
    }
  }
  const checkToken = async (candidate: string): Promise<boolean> => {
    try {
      const name = await readTokenLogin(candidate, { fetch: options.fetch })
      setToken(candidate)
      setLogin(name)
      setDiagnostic(null)
      return true
    } catch (error) {
      refused(error)
      setDiagnostic(describe(error, 'GIST_WRITE_FAILED: The token could not be checked.'))
      return false
    }
  }
  // A token kept for this tab, or remembered, is checked once as the project opens.
  useEffect(() => {
    if (!model || pinned) return
    const kept = readGistToken()
    if (kept) void checkToken(kept)
    // Once, as the project opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Checks and keeps a token given by the user; returns whether it can be used. */
  const giveToken = async (raw: string, remember: boolean): Promise<boolean> => {
    let candidate: string
    try {
      candidate = checkGistToken(raw)
    } catch (error) {
      setDiagnostic(describe(error, 'GIST_TOKEN_FORMAT: This is not a GitHub token.'))
      return false
    }
    setBusy(true)
    const usable = await checkToken(candidate)
    setBusy(false)
    if (usable) storeGistToken(candidate, remember)
    return usable
  }
  const forgetToken = () => {
    forgetGistToken()
    setToken(null)
    setLogin(null)
    setConflict(null)
    setDiagnostic(null)
  }

  /**
   * Writes one edit of the project: reads the latest revision first and,
   * unless `overwrite`, writes nothing when the gist changed elsewhere.
   * Returns the project after the write, or null when nothing was written.
   */
  const commit = async (
    edit: (current: ProjectModel) => ProjectEdit,
    then?: (next: ProjectModel) => void,
    overwrite = false,
  ): Promise<ProjectModel | null> => {
    const current = modelRef.current
    if (!current || !editable || token === null || !sharedGist || busyRef.current) return null
    let planned: ProjectEdit
    try {
      planned = edit(current)
    } catch (error) {
      setDiagnostic(describe(error, 'GIST_WRITE_FAILED: The project could not be changed.'))
      return null
    }
    if (Object.keys(planned.changes).length === 0) return current
    busyRef.current = true
    setBusy(true)
    try {
      const latest = await readLatestRevision(token, sharedGist.reference.id, { fetch: options.fetch })
      if (!overwrite && current.revision !== null && latest !== current.revision) {
        setConflict({ edit, then })
        setDiagnostic('GIST_CONFLICT: The gist was changed elsewhere since this project was read, for instance from another tab. Nothing was written: reload the project, or overwrite.')
        return null
      }
      const revision = await writeGistFiles(token, sharedGist.reference.id, planned.changes, { fetch: options.fetch })
      const next = { ...planned.next, revision }
      modelRef.current = next
      setModel(next)
      setConflict(null)
      setDiagnostic(null)
      then?.(next)
      return next
    } catch (error) {
      refused(error)
      setDiagnostic(describe(error, 'GIST_WRITE_FAILED: The gist could not be written; nothing was written.'))
      return null
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }
  /** Writes the edit a conflict stopped, over the latest revision. */
  const overwrite = async () => {
    if (!conflict) return null
    return commit(conflict.edit, conflict.then, true)
  }
  /** Reads the latest revision of the project again; returns it, or null when it failed. */
  const reload = async (): Promise<GistContent | null> => {
    if (!sharedGist) return null
    setBusy(true)
    try {
      const content = await readGist({ ...sharedGist.reference, revision: null, file: null }, { validate: options.validate, fetch: options.fetch })
      const next = projectModel(content)
      modelRef.current = next
      setModel(next)
      setConflict(null)
      setDiagnostic(null)
      return content
    } catch (error) {
      setDiagnostic(describe(error, 'GIST_UNAVAILABLE: The project could not be read again.'))
      return null
    } finally {
      setBusy(false)
    }
  }

  return {
    model,
    access,
    offered,
    editable,
    login,
    owner,
    busy,
    diagnostic,
    conflict: conflict !== null,
    giveToken,
    forgetToken,
    commit,
    overwrite,
    reload,
    dismiss: () => { setDiagnostic(null); setConflict(null) },
  }
}

export type GistProject = ReturnType<typeof useGistProject>
