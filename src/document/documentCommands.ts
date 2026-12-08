import {
  MAX_EXPRESSION_ITEMS,
  type ExpressionAppearance,
  type ExpressionControl,
  type ExpressionDocument,
  type ExpressionItem,
  type FolderOverwriteSection,
  type ItemNormalization,
  mergeAppearance,
} from './expressionDocument'
import { directScalarEdit, formatScalarSource } from '../language/directScalarEdit'
import { applyFolderMove, applyItemMove, createFolder, deleteFolder, deleteFolderWithContents, hasFolder, itemFolder, planItemMove, renameFolder, updateFolderAppearance, deleteItem } from './expressionFolders'
import { ancestorPaths, samePath, type FolderPath } from './folderModel'
import { pasteFolderFragment, pasteRowFragment } from './folderFragment'
import type { ItemPlacement } from './expressionFolders'

export type DocumentCommand =
  | Readonly<{ kind: 'insert-item'; item: ExpressionItem; anchorId?: string; placement?: 'before' | 'after' }>
  /**
   * Moves an item next to the anchor, or to the end, and into `folder` when
   * given (the empty path is the top level); without it the item keeps its
   * folder (DOC-013).
   */
  | Readonly<{ kind: 'move-item'; itemId: string; anchorId?: string; placement?: 'before' | 'after'; folder?: FolderPath; emptiedFolderAbove?: boolean }>
  | Readonly<{ kind: 'create-folder'; path: FolderPath }>
  | Readonly<{ kind: 'rename-folder'; path: FolderPath; name: string }>
  /**
   * Removes a folder and keeps its items and subfolders in its parent, or,
   * `withContents`, removes them with it (#364).
   */
  | Readonly<{ kind: 'delete-folder'; path: FolderPath; withContents?: boolean }>
  /** Changes the appearance of a folder, or whether it overwrites that of its rows (DOC-013). */
  | Readonly<{ kind: 'update-folder-appearance'; path: FolderPath; appearance?: ExpressionAppearance; overwrite?: readonly FolderOverwriteSection[] }>
  /** Moves a folder, with everything it holds, into `parent` and next to the anchor, or to the end. */
  | Readonly<{ kind: 'move-folder'; path: FolderPath; parent: FolderPath; anchorId?: string; placement?: 'before' | 'after' }>
  /**
   * Pastes the folder of a fragment (#366) at `placement`, or at the end of
   * the top level, its items taking `itemIds` in order.
   */
  | Readonly<{ kind: 'paste-folder'; fragment: ExpressionDocument; placement: ItemPlacement | null; itemIds: readonly string[] }>
  /** Pastes the row of a fragment (#465) after the row `placement` names, or at the end, as `itemId`. */
  | Readonly<{ kind: 'paste-row'; fragment: ExpressionDocument; placement: ItemPlacement | null; itemId: string }>
  /**
   * `keepExpressionRow`, for the deletion of a row by the user, leaves an
   * empty expression row when no other remains (#475); a structural edit that
   * deletes a row to rebuild it elsewhere, such as making a folder of it, leaves
   * it out.
   */
  | Readonly<{ kind: 'delete-item'; itemId: string; keepExpressionRow?: boolean }>
  | Readonly<{ kind: 'clear-items' }>
  | Readonly<{ kind: 'update-source'; itemId: string; source: string }>
  /**
   * Makes a row a note (`annotation`) or an expression again, in one step,
   * with `source` as its new source when given (language §3).
   */
  | Readonly<{ kind: 'set-item-kind'; itemId: string; itemKind: 'expression' | 'annotation'; source?: string }>
  | Readonly<{ kind: 'update-position'; itemId: string; positionSource: string }>
  | Readonly<{ kind: 'update-normalization'; itemId: string; normalization?: ItemNormalization }>
  | Readonly<{ kind: 'update-appearance'; itemId: string; appearance: ExpressionAppearance }>
  /**
   * Replaces the whole appearance of an item, which the raw text of its menu
   * gives (#491), and moves it to the end of `folder` when it lies elsewhere,
   * creating the folders that do not exist.
   */
  | Readonly<{ kind: 'replace-appearance'; itemId: string; appearance: ExpressionAppearance; folder: FolderPath }>
  | Readonly<{ kind: 'update-control'; itemId: string; control?: ExpressionControl }>
  | Readonly<{ kind: 'set-scalar-value'; itemId: string; value: number }>
  | Readonly<{ kind: 'update-algebra'; algebra: ExpressionDocument['algebra']; interpretation: ExpressionDocument['interpretation'] }>
  | Readonly<{
      /**
       * Selects an algebra with its standard interpretation and visualizer.
       * The items, folders, appearance, title and description are kept as
       * they are: a source is read again in the new algebra.
       */
      kind: 'select-algebra'
      algebra: ExpressionDocument['algebra']
      interpretation: ExpressionDocument['interpretation']
      visualizerId: string | null
    }>
  | Readonly<{
      kind: 'rewrite-source-literal'
      itemId: string
      property: 'source' | 'positionSource'
      span: Readonly<{ start: number; end: number }>
      replacement: string
    }>

/**
 * The item with another kind (language §3). The kind of a row is stored: it
 * never follows from its source. An item that becomes an annotation drops the
 * position, normalization, and control the format forbids on it, and keeps
 * its folder; undo restores them.
 */
function withKind(item: ExpressionItem, kind: 'expression' | 'annotation', source: string): ExpressionItem {
  const folder = item.folder === undefined ? {} : { folder: item.folder }
  if (kind === 'annotation') return { id: item.id, kind, source, ...folder }
  if (item.kind !== 'annotation') return { ...item, source }
  return { id: item.id, source, ...folder }
}

/**
 * A document has content once any item carries source text (EDIT), or it has
 * a folder (DOC-013); empty rows do not count.
 */
export function hasContent(document: ExpressionDocument): boolean {
  return (document.folders?.length ?? 0) > 0 || document.items.some((item) => item.source.trim() !== '' || (item.positionSource?.trim() ?? '') !== '')
}

/**
 * The panel keeps at least one expression row (#475): a deletion that leaves
 * none, comments and folders aside, appends one empty expression row at the
 * end of the panel, in the same step. Its identity is the first `item-N` that
 * neither document uses, so that it never takes over the state of a deleted row.
 */
export function keepExpressionRow(document: ExpressionDocument, previous: ExpressionDocument): ExpressionDocument {
  if (document.items.some((item) => item.kind !== 'annotation')) return document
  const taken = new Set([...previous.items, ...document.items].map(({ id }) => id))
  let n = 1
  while (taken.has(`item-${n}`)) n += 1
  return { ...document, items: [...document.items, { id: `item-${n}`, source: '' }] }
}

/**
 * The row a deletion adds to keep an expression row (#475), or null: the view
 * focuses it, as it focuses a row it inserts.
 */
export function keptExpressionRowId(document: ExpressionDocument, command: DocumentCommand): string | null {
  const result = executeDocumentCommand(document, command)
  if (result.status !== 'applied') return null
  const before = new Set(document.items.map(({ id }) => id))
  return result.document.items.find(({ id }) => !before.has(id))?.id ?? null
}

export type CommandResult =
  | Readonly<{ status: 'applied'; document: ExpressionDocument }>
  | Readonly<{ status: 'unsupported' | 'invalid'; document: ExpressionDocument; reason: string }>

function itemIndex(document: ExpressionDocument, itemId: string): number {
  return document.items.findIndex((item) => item.id === itemId)
}

function invalid(document: ExpressionDocument, reason: string): CommandResult {
  return { status: 'invalid', document, reason }
}

/** Applies document-owned changes by stable identity, without consulting evaluated or rendered state. */
export function executeDocumentCommand(
  document: ExpressionDocument,
  command: DocumentCommand,
): CommandResult {
  if (command.kind === 'clear-items') {
    // A lone empty row, which clearing would only replace, is empty too (#475).
    if (!hasContent(document) && document.items.length <= 1)
      return invalid(document, 'The document is already empty.')
    return { status: 'applied', document: keepExpressionRow({ ...document, items: [], appearance: {}, folders: [] }, document) }
  }

  if (command.kind === 'create-folder' || command.kind === 'rename-folder' || command.kind === 'delete-folder') {
    const edit = command.kind === 'create-folder'
      ? createFolder(document, command.path)
      : command.kind === 'rename-folder'
        ? renameFolder(document, command.path, command.name)
        : command.withContents
          ? deleteFolderWithContents(document, command.path)
          : deleteFolder(document, command.path)
    if (edit.status !== 'applied') return invalid(document, edit.reason)
    return command.kind === 'delete-folder' && command.withContents
      ? { status: 'applied', document: keepExpressionRow(edit.document, document) }
      : edit
  }

  if (command.kind === 'update-folder-appearance') {
    const edit = updateFolderAppearance(document, command.path, command)
    return edit.status === 'applied' ? edit : invalid(document, edit.reason)
  }

  if (command.kind === 'paste-folder') {
    const edit = pasteFolderFragment(document, command.fragment, command.placement, command.itemIds)
    return edit.status === 'applied' ? { status: 'applied', document: edit.document } : invalid(document, edit.reason)
  }

  if (command.kind === 'paste-row') {
    const edit = pasteRowFragment(document, command.fragment, command.placement, command.itemId)
    return edit.status === 'applied' ? { status: 'applied', document: edit.document } : invalid(document, edit.reason)
  }

  if (command.kind === 'move-folder') {
    const edit = applyFolderMove(document, command)
    return edit.status === 'applied' ? edit : invalid(document, edit.reason)
  }

  if (command.kind === 'insert-item') {
    if (!command.item.id) return invalid(document, 'An item identity cannot be empty.')
    if (itemIndex(document, command.item.id) >= 0)
      return invalid(document, `Item “${command.item.id}” already exists.`)
    if (document.items.length >= MAX_EXPRESSION_ITEMS)
      return invalid(document, `A document may contain at most ${MAX_EXPRESSION_ITEMS} items.`)
    let index = document.items.length
    let inserted = command.item
    if (command.anchorId !== undefined) {
      const anchor = itemIndex(document, command.anchorId)
      if (anchor < 0) return invalid(document, `Item “${command.anchorId}” does not exist.`)
      index = anchor + (command.placement === 'before' ? 0 : 1)
      // A row inserted next to another joins its folder (DOC-013).
      const folder = itemFolder(document.items[anchor])
      if (command.item.folder === undefined && folder.length > 0) inserted = { ...inserted, folder }
    }
    return {
      status: 'applied',
      document: {
        ...document,
        // An inserted source gets its kind like an edited one (#187).
        items: [...document.items.slice(0, index), inserted, ...document.items.slice(index)],
      },
    }
  }

  if (command.kind === 'move-item') {
    const item = document.items.find(({ id }) => id === command.itemId)
    if (!item) return invalid(document, `Item “${command.itemId}” does not exist.`)
    const edit = applyItemMove(document, {
      itemId: command.itemId,
      folder: command.folder ?? itemFolder(item),
      anchorId: command.anchorId,
      placement: command.placement,
      emptiedFolderAbove: command.emptiedFolderAbove,
    })
    return edit.status === 'applied' ? edit : invalid(document, edit.reason)
  }

  if (command.kind === 'update-algebra') {
    return {
      status: 'applied',
      document: { ...document, algebra: command.algebra, interpretation: command.interpretation },
    }
  }

  if (command.kind === 'select-algebra') {
    return {
      status: 'applied',
      document: {
        ...document,
        algebra: command.algebra,
        interpretation: command.interpretation,
        view: { ...document.view, visualizerId: command.visualizerId },
      },
    }
  }

  const index = itemIndex(document, command.itemId)
  if (index < 0) return invalid(document, `Item “${command.itemId}” does not exist.`)
  const item = document.items[index]

  if (command.kind === 'delete-item') {
    const next = deleteItem(document, command.itemId)
    return { status: 'applied', document: command.keepExpressionRow ? keepExpressionRow(next, document) : next }
  }
  if (command.kind === 'update-position' && item.kind === 'annotation')
    return { status: 'unsupported', document, reason: 'Annotations do not own position source.' }
  if ((command.kind === 'update-normalization' || command.kind === 'update-control') && item.kind === 'annotation')
    return { status: 'unsupported', document, reason: 'Annotations do not own algebraic controls.' }

  if (command.kind === 'set-scalar-value') {
    if (item.kind === 'annotation')
      return { status: 'unsupported', document, reason: 'Annotations do not own algebraic controls.' }
    if (!Number.isFinite(command.value))
      return invalid(document, 'A controlled scalar value must be finite.')
    const edit = directScalarEdit(item.source)
    if (!edit) return {
      status: 'unsupported', document,
      reason: 'Only a directly declared numeric scalar literal can be controlled.',
    }
    const replacement = formatScalarSource(command.value)
    return {
      status: 'applied',
      document: {
        ...document,
        items: document.items.map((candidate, candidateIndex) =>
          candidateIndex === index
            ? { ...item, source: item.source.slice(0, edit.span.start) + replacement + item.source.slice(edit.span.end) }
            : candidate),
      },
    }
  }

  if (command.kind === 'rewrite-source-literal') {
    if (item.kind === 'annotation')
      return { status: 'unsupported', document, reason: 'Annotations are non-executable and cannot be inverse-edited.' }
    const source = command.property === 'source' ? item.source : item.positionSource
    if (source === undefined)
      return { status: 'unsupported', document, reason: 'The requested source property is not present.' }
    const { start, end } = command.span
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end > source.length)
      return invalid(document, 'The requested source span is invalid.')
    const numericLiteral = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/
    if (!numericLiteral.test(source.slice(start, end))) {
      return {
        status: 'unsupported', document,
        reason: 'Only a direct numeric or unary-signed numeric literal can be rewritten.',
      }
    }
    if (!numericLiteral.test(command.replacement) || !Number.isFinite(Number(command.replacement)))
      return invalid(document, 'The replacement must be a finite numeric literal.')
    const rewritten = source.slice(0, start) + command.replacement + source.slice(end)
    const replacement = command.property === 'source'
      ? { ...item, source: rewritten }
      : { ...item, positionSource: rewritten }
    return {
      status: 'applied',
      document: {
        ...document,
        items: document.items.map((candidate, candidateIndex) =>
          candidateIndex === index ? replacement : candidate),
      },
    }
  }

  if (command.kind === 'replace-appearance') {
    const item = document.items.find(({ id }) => id === command.itemId)
    if (!item) return invalid(document, `Item “${command.itemId}” does not exist.`)
    const { [command.itemId]: _replaced, ...others } = document.appearance
    let next: ExpressionDocument = {
      ...document,
      appearance: Object.keys(command.appearance).length > 0 ? { ...others, [command.itemId]: command.appearance } : others,
    }
    if (!samePath(itemFolder(item), command.folder)) {
      for (const path of ancestorPaths(command.folder)) {
        if (path.length === 0 || hasFolder(next, path)) continue
        const created = createFolder(next, path)
        if (created.status !== 'applied') return invalid(document, created.reason)
        next = created.document
      }
      const move = planItemMove(next, command.itemId, { kind: 'end', folder: command.folder })
      if (move) {
        const moved = applyItemMove(next, move)
        if (moved.status !== 'applied') return invalid(document, moved.reason)
        next = moved.document
      }
    }
    return { status: 'applied', document: next }
  }

  if (command.kind === 'update-appearance') {
    return {
      status: 'applied',
      document: {
        ...document,
        appearance: {
          ...document.appearance,
          [command.itemId]: mergeAppearance(document.appearance[command.itemId], command.appearance),
        },
      },
    }
  }

  const replacement = command.kind === 'update-source'
    ? { ...item, source: command.source }
    : command.kind === 'set-item-kind'
      ? withKind(item, command.itemKind, command.source ?? item.source)
      : command.kind === 'update-position'
      ? { ...item, positionSource: command.positionSource }
      : command.kind === 'update-normalization'
        ? { ...item, normalization: command.normalization }
        : { ...item, control: command.control }
  // Writing a position means positions are wanted: a document whose positions
  // are turned off would otherwise keep drawing the object at the origin.
  const enablesPositions = command.kind === 'update-position' &&
    !document.view.positionEnabled && command.positionSource.trim() !== ''
  return {
    status: 'applied',
    document: {
      ...document,
      ...(enablesPositions ? { view: { ...document.view, positionEnabled: true } } : {}),
      items: document.items.map((candidate, candidateIndex) =>
        candidateIndex === index ? replacement : candidate),
    },
  }
}
