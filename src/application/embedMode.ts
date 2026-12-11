/**
 * Embed mode (#215): the canvas alone, for a scene shown in a presentation
 * iframe. Display options are read from the scene-link fragment next to
 * `scene`, without decoding the scene itself; unknown options and values are
 * ignored.
 */
export type EmbedOptions = Readonly<{
  /**
   * `theme=light|dark` sets the theme of this view. Without it, embed mode,
   * which reads no storage, opens in the default light theme: a graph stores
   * no theme (#595).
   */
  theme: 'light' | 'dark' | null
  /** `lock=1` opens with the viewport locked: objects stay draggable. */
  viewportLocked: boolean
  /**
   * `bg=transparent` lets the page around the frame show through the canvas;
   * `bg=rrggbb` or `bg=rgb`, hexadecimal digits without `#`, paints it in that
   * color. Null keeps the background of the theme.
   */
  background: string | null
}>

const HEX_COLOR = /^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

/** The CSS background a `bg` value asks for, or null when the value is not one. */
export function embedBackground(value: string | undefined): string | null {
  if (value === undefined) return null
  if (value.toLowerCase() === 'transparent') return 'transparent'
  return HEX_COLOR.test(value) ? `#${value.toLowerCase()}` : null
}

/**
 * Whether the page runs inside a frame. Reading `top` across origins may
 * throw in some browsers; a page that cannot see its top window is framed.
 */
export function isFramed(view: Readonly<{ self: unknown; top: unknown }>): boolean {
  try {
    return view.self !== view.top
  } catch {
    return true
  }
}

function fragmentOptions(fragment: string): Map<string, string> {
  const options = new Map<string, string>()
  for (const part of fragment.replace(/^#/, '').split('&')) {
    const separator = part.indexOf('=')
    const key = separator < 0 ? part : part.slice(0, separator)
    // The scene payload is neither decoded nor kept here; its checks belong to the scene link.
    if (key === 'scene' || options.has(key)) continue
    options.set(key, separator < 0 ? '' : part.slice(separator + 1))
  }
  return options
}

/**
 * The embed options, or `null` outside embed mode. Embed mode turns on in a
 * frame; `embed=1` forces it outside one and `embed=0` turns it off inside one.
 */
export function resolveEmbedMode(fragment: string, framed: boolean): EmbedOptions | null {
  const options = fragmentOptions(fragment)
  const embed = options.get('embed')
  const active = embed === '1' ? true : embed === '0' ? false : framed
  if (!active) return null
  const theme = options.get('theme')
  return {
    theme: theme === 'light' || theme === 'dark' ? theme : null,
    viewportLocked: options.get('lock') === '1',
    background: embedBackground(options.get('bg')),
  }
}

/** The fragment entries that name what is shown: a scene, or a gist and its file (#422). */
const CONTENT_KEYS = ['scene', 'gist', 'file']

/**
 * The address of the full application with the same scene: the `scene`
 * entry of the fragment, or the `gist` and `file` entries, are kept as
 * written, and every display option, such as `embed`, is dropped.
 */
export function fullApplicationUrl(href: string): string {
  const url = new URL(href)
  const scene = url.hash.replace(/^#/, '').split('&')
    .filter((part) => CONTENT_KEYS.some((key) => part === key || part.startsWith(key + '=')))
  url.hash = scene.length ? '#' + scene.join('&') : ''
  return url.href
}

/** The codes of a scene link that is incomplete or damaged. */
const DAMAGED_LINK_CODES = new Set(['SHARE_INTEGRITY', 'SHARE_BASE64', 'SHARE_ENVELOPE'])

/**
 * What an embedded scene says when it cannot be opened (#433). A link that is
 * incomplete or damaged says so; a page without Web Crypto, which browsers
 * give only to secure pages, names HTTPS, since the link itself is fine; any
 * other failure gives its own diagnostic.
 */
export function embeddedSceneMessage(code: string, diagnostic: string | undefined, webCrypto: boolean): string {
  if (DAMAGED_LINK_CODES.has(code)) return `This scene could not be opened: its link may be incomplete or damaged. (${code})`
  if (code === 'SHARE_UNSUPPORTED' && !webCrypto) {
    return 'This scene could not be opened here: the page that shows it must be served over HTTPS, or from localhost, '
      + `for the browser to check the link. The link itself is fine. (${code})`
  }
  return `This scene could not be opened. ${diagnostic ?? `(${code})`}`
}
