import { DocumentFormatError, serializeCanonicalDocument, type CanonicalDocument } from './canonicalDocument'
import {
  isWithin,
  MAX_FOLDER_DEPTH,
  MAX_LIBRARY_FOLDERS,
  newFolderProblem,
  parentPath,
  replacePrefix,
  samePath,
  uniqueFolderName,
  withAncestors,
  type FolderPath,
} from './folderModel'
import { GIST_DOCUMENT_SUFFIX, GIST_MANIFEST_FILE, type GistContent, type GistGraph } from './gistLink'
import { checkProjectLimits, gistFileName, projectManifest, type GistChanges } from './gistWrite'

/**
 * The edits of a gist project (#460, STORE-022), as pure functions: each
 * gives the files one write changes and the project after it. Nothing here
 * talks to GitHub; a failed check throws a `DocumentFormatError` before any
 * request.
 */

export type ProjectModel = Readonly<{
  title: string
  /** The graphs, in project order. */
  graphs: readonly GistGraph[]
  /** Every folder of the project, empty ones included. */
  folders: readonly FolderPath[]
  /** The revision the project was read at, or written to last. */
  revision: string | null
  hasManifest: boolean
  /** How many files the gist holds, graphs or not. */
  fileCount: number
}>

export type ProjectEdit = Readonly<{ changes: GistChanges; next: ProjectModel }>

/** The deepest project folder: Save project adds one level, for the project itself. */
const MAX_PROJECT_FOLDER_DEPTH = MAX_FOLDER_DEPTH - 1

export function projectModel(content: GistContent): ProjectModel {
  return {
    title: content.title,
    graphs: content.graphs,
    folders: content.folders,
    revision: content.revision,
    hasManifest: content.hasManifest,
    fileCount: content.fileCount,
  }
}

function fail(code: string, message: string): never {
  throw new DocumentFormatError(code, message)
}

const sizes = new WeakMap<CanonicalDocument, number>()
const serialized = (document: CanonicalDocument): string => {
  const source = serializeCanonicalDocument(document)
  sizes.set(document, new TextEncoder().encode(source).byteLength)
  return source
}
const sizeOf = (document: CanonicalDocument): number => {
  if (!sizes.has(document)) serialized(document)
  return sizes.get(document)!
}

const graphOf = (model: ProjectModel, file: string): GistGraph =>
  model.graphs.find((graph) => graph.file === file) ?? fail('GIST_FILE_NOT_FOUND', `The project holds no graph “${file}”.`)

const nameOf = (document: CanonicalDocument, file: string) =>
  document.metadata.title.trim() || file.slice(0, -GIST_DOCUMENT_SUFFIX.length)

/** Checks the limits and, when the layout changed or a manifest is kept, writes the manifest too. */
function finish(model: ProjectModel, next: ProjectModel, changes: Record<string, string | null>, layoutChanged: boolean): ProjectEdit {
  let result = next
  if (layoutChanged || (model.hasManifest && Object.values(changes).some((content) => content === null))) {
    changes[GIST_MANIFEST_FILE] = projectManifest(next)
    result = { ...next, hasManifest: true, fileCount: next.fileCount + (next.hasManifest ? 0 : 1) }
  }
  checkProjectLimits(result.graphs.map((graph) => sizeOf(graph.document)), result.fileCount)
  return { changes, next: result }
}

/** Writes a graph's document, as Save does. */
export function saveProjectGraph(model: ProjectModel, file: string, document: CanonicalDocument): ProjectEdit {
  graphOf(model, file)
  const content = serialized(document)
  const graphs = model.graphs.map((graph) => graph.file === file ? { ...graph, name: nameOf(document, file), document } : graph)
  return finish(model, { ...model, graphs }, { [file]: content }, false)
}

/** Adds a graph at the end of the project, in `folder`, with a file named from its title. */
export function addProjectGraph(model: ProjectModel, document: CanonicalDocument, folder: FolderPath = []): ProjectEdit & Readonly<{ file: string }> {
  const file = gistFileName(document.metadata.title, model.graphs.map((graph) => graph.file))
  const content = serialized(document)
  const graphs = [...model.graphs, { file, name: nameOf(document, file), folder, document }]
  // Without a manifest the graphs follow their file names, which a new file keeps.
  const edit = finish(model, { ...model, graphs, fileCount: model.fileCount + 1, folders: withAncestors([...model.folders, folder]) },
    { [file]: content }, model.hasManifest || folder.length > 0)
  return { ...edit, file }
}

/** Changes a graph's title in its document; its file keeps its name, so that links keep working. */
export function renameProjectGraph(model: ProjectModel, file: string, name: string): ProjectEdit {
  const title = name.trim()
  if (!title) fail('GIST_NAME_EMPTY', 'A graph name cannot be empty.')
  const graph = graphOf(model, file)
  const document = { ...graph.document, metadata: { ...graph.document.metadata, title } }
  return saveProjectGraph(model, file, document)
}

/** Deletes a graph's file from the gist. */
export function removeProjectGraph(model: ProjectModel, file: string): ProjectEdit {
  graphOf(model, file)
  return finish(model, { ...model, graphs: model.graphs.filter((graph) => graph.file !== file), fileCount: model.fileCount - 1 },
    { [file]: null }, false)
}

/** Moves a graph into a folder of the project, or to its root. */
export function moveProjectGraph(model: ProjectModel, file: string, folder: FolderPath): ProjectEdit {
  graphOf(model, file)
  const graphs = model.graphs.map((graph) => graph.file === file ? { ...graph, folder } : graph)
  return finish(model, { ...model, graphs, folders: withAncestors([...model.folders, folder]) }, {}, true)
}

/** Moves a graph up or down among the graphs of its folder. */
export function reorderProjectGraph(model: ProjectModel, file: string, direction: -1 | 1): ProjectEdit {
  const graph = graphOf(model, file)
  const index = model.graphs.indexOf(graph)
  const siblings = model.graphs.map((candidate, position) => ({ candidate, position }))
    .filter(({ candidate }) => samePath(candidate.folder, graph.folder))
  const at = siblings.findIndex(({ position }) => position === index)
  const target = siblings[at + direction]
  if (!target) return { changes: {}, next: model }
  const graphs = [...model.graphs]
  graphs[index] = target.candidate
  graphs[target.position] = graph
  return finish(model, { ...model, graphs }, {}, true)
}

/** Creates a folder named “New folder”, or a free variant, inside `parent`. */
export function createProjectFolder(model: ProjectModel, parent: FolderPath): ProjectEdit & Readonly<{ path: FolderPath }> {
  const path = [...parent, uniqueFolderName(model.folders, parent)]
  if (path.length > MAX_PROJECT_FOLDER_DEPTH) fail('LIMIT_FOLDER_DEPTH', `The folders of a project may be nested at most ${MAX_PROJECT_FOLDER_DEPTH} levels deep.`)
  return { ...finish(model, { ...model, folders: withAncestors([...model.folders, path]) }, {}, true), path }
}

/** Renames a folder; the folders and graphs inside follow. */
export function renameProjectFolder(model: ProjectModel, path: FolderPath, rawName: string): ProjectEdit {
  const name = rawName.trim()
  const problem = newFolderProblem(model.folders, parentPath(path), name, { maxCount: MAX_LIBRARY_FOLDERS }, path)
  if (problem) fail(problem.code, problem.message)
  const renamed = [...parentPath(path), name]
  const move = (folder: FolderPath) => isWithin(folder, path) ? replacePrefix(folder, path, renamed) : folder
  return finish(model, {
    ...model,
    folders: model.folders.map(move),
    graphs: model.graphs.map((graph) => ({ ...graph, folder: move(graph.folder) })),
  }, {}, true)
}

/** Removes a folder: its graphs and subfolders move to the folder above it. */
export function deleteProjectFolder(model: ProjectModel, path: FolderPath): ProjectEdit {
  const parent = parentPath(path)
  const lift = (folder: FolderPath) => isWithin(folder, path) ? [...parent, ...folder.slice(path.length)] : folder
  return finish(model, {
    ...model,
    folders: withAncestors(model.folders.filter((folder) => !samePath(folder, path)).map(lift)),
    graphs: model.graphs.map((graph) => ({ ...graph, folder: lift(graph.folder) })),
  }, {}, true)
}

/** Renames the project, in its manifest. */
export function renameProject(model: ProjectModel, rawTitle: string): ProjectEdit {
  const title = rawTitle.trim().slice(0, 128)
  if (!title) fail('GIST_NAME_EMPTY', 'A project name cannot be empty.')
  return finish(model, { ...model, title }, {}, true)
}
