import { useCallback, useEffect, useRef, type ClipboardEvent, type RefObject } from 'react'
import { readClipboardHtml, writeClipboard } from '../application/clipboard'
import type { EvaluatedDocumentItem } from '../application/evaluateDocument'
import { DocumentFormatError, type CanonicalDocument } from '../document/canonicalDocument'
import type { DocumentCommand } from '../document/documentCommands'
import type { ExpressionDocument } from '../document/expressionDocument'
import type { ItemPlacement } from '../document/expressionFolders'
import {
  folderClipboardData,
  folderFragmentDocument,
  fragmentFromHtml,
  fragmentSources,
  parseFragment,
  pasteFolderFragment,
  pasteRowFragment,
  rowFragmentDocument,
  serializeFolderFragment,
  serializeRowFragment,
} from '../document/folderFragment'
import { folderKey, folderName, type FolderPath } from '../document/folderModel'
import { folderPlainName } from '../presentation/annotationText'

type Options = Readonly<{
  document: ExpressionDocument
  /** The canonical form of a document, with the styles and orientations the rows resolve to. */
  toCanonical(document: ExpressionDocument): CanonicalDocument
  executeCommand(command: DocumentCommand): void
  /** `count` identities no item has, reserved for the rows about to be pasted. */
  newItemIds(count: number): string[]
  /** Runs before the paste edits the document, so that it is a history step of its own. */
  beforeEdit(): void
  /** Shows and announces a status message for `durationMs`. */
  notify(message: string, durationMs: number): void
  /** The short name of an algebra, such as `PGA · 2D`. */
  algebraLabel(algebraId: string): string
  evaluatedItems: readonly EvaluatedDocumentItem[]
  /** Each row's article, by item identity, and each folder's row, by folder key. */
  rowElements: RefObject<Map<string, HTMLElement>>
  folderRowElements: RefObject<Map<string, HTMLElement>>
}>

export type FolderClipboard = Readonly<{
  copyFolder(path: FolderPath): void
  /** Copies one row with its appearance (#465). */
  copyRow(itemId: string): void
  /** Pastes a copied folder from a paste event in the panel, outside the source editors. */
  onPanelPaste(event: ClipboardEvent<HTMLElement>): void
  /** Reads the clipboard and pastes the folder it holds at the end of the graph. */
  pasteFromClipboard(): void
}>

const NOTICE_MS = 6000

function rows(count: number): string {
  return `${count} ${count === 1 ? 'row' : 'rows'}`
}

function isEditable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input, textarea, [contenteditable="true"], [role="textbox"]') !== null)
}

/**
 * Copying a folder to the clipboard and pasting it into a graph (#366). A
 * copy writes the folder's sources as plain text and the folder itself in
 * HTML; a paste grafts it after the focused row or folder, in one history
 * step, and says what the graph lacks for it: names it does not define and
 * names it already has, and another algebra.
 */
export function useFolderClipboard({
  document, toCanonical, executeCommand, newItemIds, beforeEdit, notify, algebraLabel,
  evaluatedItems, rowElements, folderRowElements,
}: Options): FolderClipboard {
  /** The summary of the last paste, completed once its rows have been evaluated. */
  const pending = useRef<Readonly<{ itemIds: readonly string[]; head: string; tail: string }> | null>(null)

  useEffect(() => {
    const paste = pending.current
    if (!paste) return
    const pasted = new Set(paste.itemIds)
    const evaluated = evaluatedItems.filter(({ item }) => pasted.has(item.id))
    if (evaluated.length !== paste.itemIds.length) return
    pending.current = null
    const codes = evaluated.map(({ evaluation }) => evaluation?.status === 'invalid' ? evaluation.diagnostic.code : null)
    const missing = codes.filter((code) => code === 'LANG_UNDEFINED_NAME').length
    const duplicate = codes.filter((code) => code === 'LANG_DUPLICATE_NAME').length
    const parts = [
      ...(missing > 0 ? [`${rows(missing)} ${missing === 1 ? 'references a name' : 'reference names'} not in this graph`] : []),
      ...(duplicate > 0 ? [`${rows(duplicate)} ${duplicate === 1 ? 'declares a name' : 'declare names'} already declared in this graph`] : []),
    ]
    notify(`${paste.head}${parts.length > 0 ? `; ${parts.join('; ')}` : ''}.${paste.tail}`, NOTICE_MS)
  }, [evaluatedItems, notify])

  const copyFolder = useCallback((path: FolderPath) => {
    const name = folderPlainName(folderName(path))
    const fragment = folderFragmentDocument(document, path)
    if (!fragment) return
    let data
    try {
      data = folderClipboardData(serializeFolderFragment(toCanonical(fragment)), fragmentSources(fragment))
    } catch (error) {
      notify(`Folder ${name} was not copied: ${error instanceof Error ? error.message : String(error)}`, NOTICE_MS)
      return
    }
    void writeClipboard(data).then((written) => notify(written
      ? `Folder ${name} copied with ${rows(fragment.items.length)}. Paste it into any graph with Ctrl+V or ⌘V in the expression panel.`
      : `Folder ${name} was not copied: the browser refused access to the clipboard.`, NOTICE_MS))
  }, [document, toCanonical, notify])

  const copyRow = useCallback((itemId: string) => {
    const fragment = rowFragmentDocument(document, itemId)
    if (!fragment) return
    let data
    try {
      data = folderClipboardData(serializeRowFragment(toCanonical(fragment)), fragmentSources(fragment))
    } catch (error) {
      notify(`The expression was not copied: ${error instanceof Error ? error.message : String(error)}`, NOTICE_MS)
      return
    }
    void writeClipboard(data).then((written) => notify(written
      ? 'Expression copied with its appearance. Paste it into any graph with Ctrl+V or ⌘V in the expression panel.'
      : 'The expression was not copied: the browser refused access to the clipboard.', NOTICE_MS))
  }, [document, toCanonical, notify])

  const pasteFolder = useCallback((text: string, placement: ItemPlacement | null) => {
    let parsed
    try {
      parsed = parseFragment(text)
    } catch (error) {
      const reason = error instanceof DocumentFormatError ? `${error.code}: ${error.message}` : String(error)
      notify(`The copied rows cannot be pasted. ${reason}`, NOTICE_MS)
      return
    }
    if (parsed.kind === 'row') {
      const [itemId] = newItemIds(1)
      const result = pasteRowFragment(document, parsed.document, placement, itemId)
      if (result.status !== 'applied') {
        notify(result.reason, NOTICE_MS)
        return
      }
      beforeEdit()
      executeCommand({ kind: 'paste-row', fragment: parsed.document, placement, itemId })
      const other = parsed.document.algebra.algebraId !== document.algebra.algebraId
        ? algebraLabel(parsed.document.algebra.algebraId)
        : null
      pending.current = {
        itemIds: [itemId],
        head: 'Expression pasted',
        tail: other === null ? '' : ` Copied from ${other}; it may not evaluate in ${algebraLabel(document.algebra.algebraId)}.`,
      }
      requestAnimationFrame(() => rowElements.current.get(itemId)?.querySelector<HTMLElement>('[role="textbox"], textarea, input')?.focus())
      return
    }
    const { document: fragment } = parsed
    const itemIds = newItemIds(fragment.items.length)
    const result = pasteFolderFragment(document, fragment, placement, itemIds)
    if (result.status !== 'applied') {
      notify(result.reason, NOTICE_MS)
      return
    }
    beforeEdit()
    executeCommand({ kind: 'paste-folder', fragment, placement, itemIds })
    const fromAlgebra = fragment.algebra.algebraId !== document.algebra.algebraId
      ? algebraLabel(fragment.algebra.algebraId)
      : fragment.interpretation?.interpretationId !== document.interpretation?.interpretationId
        ? `another interpretation of ${algebraLabel(fragment.algebra.algebraId)}`
        : null
    pending.current = {
      itemIds,
      head: `Folder ${folderPlainName(folderName(result.path))} pasted with ${rows(itemIds.length)}`,
      tail: fromAlgebra === null ? '' : ` Copied from ${fromAlgebra}; some rows may not evaluate in ${algebraLabel(document.algebra.algebraId)}.`,
    }
    // An empty folder is summarized at once: no row waits for evaluation.
    if (itemIds.length === 0) {
      const { head, tail } = pending.current
      pending.current = null
      notify(`${head}.${tail}`, NOTICE_MS)
    }
    const key = folderKey(result.path)
    requestAnimationFrame(() => folderRowElements.current.get(key)?.querySelector<HTMLElement>('.folder-toggle')?.focus())
  }, [document, newItemIds, beforeEdit, executeCommand, notify, algebraLabel, folderRowElements, rowElements])

  /**
   * After the row or the folder that holds the focus, or at the end. The
   * interface keeps every folder at the top level until nesting is designed,
   * so within a folder the paste goes after its top-level folder.
   */
  const placementOf = useCallback((target: EventTarget | null): ItemPlacement | null => {
    if (!(target instanceof Node)) return null
    for (const [itemId, element] of rowElements.current) {
      if (!element.contains(target)) continue
      const folder = document.items.find((item) => item.id === itemId)?.folder ?? []
      return folder.length === 0 ? { kind: 'after', itemId } : { kind: 'after-folder', path: folder.slice(0, 1) }
    }
    for (const [key, element] of folderRowElements.current) {
      if (element.contains(target)) return { kind: 'after-folder', path: (JSON.parse(key) as FolderPath).slice(0, 1) }
    }
    return null
  }, [document, rowElements, folderRowElements])

  const onPanelPaste = useCallback((event: ClipboardEvent<HTMLElement>) => {
    if (event.defaultPrevented || isEditable(event.target)) return
    let text
    try {
      text = fragmentFromHtml(event.clipboardData.getData('text/html'))
    } catch (error) {
      event.preventDefault()
      notify(`The copied rows cannot be pasted. ${error instanceof Error ? error.message : String(error)}`, NOTICE_MS)
      return
    }
    if (text === null) return
    event.preventDefault()
    pasteFolder(text, placementOf(event.target))
  }, [notify, pasteFolder, placementOf])

  const pasteFromClipboard = useCallback(() => {
    void readClipboardHtml().then((html) => {
      if (html === 'unavailable') {
        notify('This browser does not let GAMUT read the clipboard. Press Ctrl+V or ⌘V in the expression panel to paste a folder or an expression.', NOTICE_MS)
        return
      }
      let text
      try {
        text = html === null ? null : fragmentFromHtml(html)
      } catch (error) {
        notify(`The copied rows cannot be pasted. ${error instanceof Error ? error.message : String(error)}`, NOTICE_MS)
        return
      }
      if (text === null) notify('The clipboard holds no copied folder or expression. Copy one with Copy folder or Copy expression, in its appearance menu.', NOTICE_MS)
      else pasteFolder(text, null)
    })
  }, [notify, pasteFolder])

  return { copyFolder, copyRow, onPanelPaste, pasteFromClipboard }
}
