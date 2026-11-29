/**
 * Clipboard access for copied folders (#366). Writing needs only the click
 * that asks for it; reading is offered by a paste event, which needs no
 * permission, or by the asynchronous API, which browsers may refuse.
 */

export type ClipboardData = Readonly<{ text: string; html: string }>

/** Writes plain text and HTML through a copy event, the path every browser supports. */
function copyWithEvent({ text, html }: ClipboardData): boolean {
  let written = false
  const listener = (event: ClipboardEvent) => {
    if (!event.clipboardData) return
    event.clipboardData.setData('text/plain', text)
    event.clipboardData.setData('text/html', html)
    event.preventDefault()
    written = true
  }
  document.addEventListener('copy', listener)
  try {
    document.execCommand('copy')
  } catch {
    // An older browser without the command: nothing was written.
  } finally {
    document.removeEventListener('copy', listener)
  }
  return written
}

/** Writes both formats; resolves to whether the browser accepted them. */
export async function writeClipboard(data: ClipboardData): Promise<boolean> {
  if (typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function') {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        'text/plain': new Blob([data.text], { type: 'text/plain' }),
        'text/html': new Blob([data.html], { type: 'text/html' }),
      })])
      return true
    } catch {
      // Refused, or a format the browser does not take: try the copy event.
    }
  }
  return copyWithEvent(data)
}

/**
 * The HTML on the clipboard: null when it holds none, `unavailable` when the
 * browser does not let the page read it.
 */
export async function readClipboardHtml(): Promise<string | null | 'unavailable'> {
  if (typeof navigator.clipboard?.read !== 'function') return 'unavailable'
  try {
    for (const item of await navigator.clipboard.read()) {
      if (item.types.includes('text/html')) return await (await item.getType('text/html')).text()
    }
    return null
  } catch {
    return 'unavailable'
  }
}
