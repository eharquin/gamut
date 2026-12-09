/// <reference types="node" />
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import App from './App'
import { toCanonicalDocument } from './document/canonicalDocument'
import { expressionDocument } from './document/expressionDocument'
import { encodeSceneFragment } from './document/sceneLink'

const shared = toCanonicalDocument(expressionDocument([
  { id: 'shared-vector', source: 'V = vector(2, 1)' },
], {}, { id: 'shared-document', title: 'An embedded scene' }), 'light')

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.localStorage.clear()
  window.history.replaceState(null, '', '/')
})

function blockStorage() {
  return vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('Storage blocked') })
}

function viewportCanvas(): SVGSVGElement {
  return screen.getByRole('img', { name: /Two-dimensional [VP]GA viewport/ }) as unknown as SVGSVGElement
}

async function openEmbeddedScene(options = '&embed=1') {
  const fragment = await encodeSceneFragment(shared)
  window.history.replaceState(null, '', '/' + fragment + options)
  render(<App />)
  await waitFor(() => expect(viewportCanvas()).toBeInTheDocument())
  return fragment
}

describe('embed mode (#215)', () => {
  it('renders only the viewport and its embed controls, without touching storage', async () => {
    const storage = blockStorage()
    const fragment = await openEmbeddedScene('&embed=1&unknown=option')

    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Library' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Copy link' })).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'Expressions' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Library' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /expression panel/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Hide canvas/ })).not.toBeInTheDocument()
    // Zoom and the home view stay, for touch screens without pinch zoom; the lock and the rest go.
    // The scene opens at the home view, so the house is hidden until the view moves (#539).
    const toolbar = screen.getByRole('toolbar', { name: 'Viewport controls' })
    const buttons = () => Array.from(toolbar.querySelectorAll('button'), (button) => button.getAttribute('aria-label'))
    expect(buttons()).toEqual(['Zoom in', 'Zoom out'])
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(buttons()).toEqual(['Zoom in', 'Zoom out', 'Home view'])
    expect(screen.queryByRole('button', { name: /Lock viewport/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save local copy' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    const open = screen.getByRole('link', { name: /Open in GAMUT/ })
    expect(open).toHaveAttribute('href', new URL('/' + fragment, window.location.href).href)
    expect(open).toHaveAttribute('target', '_blank')
    expect(open).toHaveAttribute('rel', expect.stringContaining('noopener'))
    // jsdom grants no fullscreen, as a host without `allowfullscreen`.
    expect(screen.queryByRole('button', { name: /fullscreen/ })).not.toBeInTheDocument()
    expect(storage).not.toHaveBeenCalled()
  })

  it('keeps dragging a free object, without writing storage or the address', async () => {
    const storage = blockStorage()
    const fragment = await openEmbeddedScene()
    const canvas = viewportCanvas()
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, width: 640, height: 480, top: 0, right: 640, bottom: 480, left: 0, toJSON: () => ({}),
    })
    const head = () => screen.getByRole('button', { name: 'Move head of V' })
    const before = head().outerHTML
    fireEvent.pointerDown(head(), { button: 0, pointerId: 3 })
    fireEvent.pointerMove(canvas, { pointerId: 3, clientX: 536, clientY: 96 })
    fireEvent.pointerUp(canvas, { pointerId: 3 })

    expect(head().outerHTML).not.toBe(before)
    // Double-click creates nothing in embed mode, so the description offers no hint.
    expect(document.querySelector('desc')?.textContent).toBe('1 vector and 0 bivectors are visible. V runs from the origin to 3, 2.')
    expect(window.location.hash).toBe(fragment + '&embed=1')
    expect(storage).not.toHaveBeenCalled()
  })

  it('offers fullscreen when the host allows it', async () => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
    const request = vi.fn(() => Promise.resolve())
    document.documentElement.requestFullscreen = request
    try {
      await openEmbeddedScene()
      fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen' }))
      expect(request).toHaveBeenCalledOnce()
    } finally {
      delete (document as { fullscreenEnabled?: boolean }).fullscreenEnabled
      delete (document.documentElement as { requestFullscreen?: unknown }).requestFullscreen
    }
  })

  it('applies the theme and viewport lock display options', async () => {
    await openEmbeddedScene('&embed=1&theme=dark&lock=1')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(viewportCanvas()).toHaveClass('is-viewport-locked')
    expect(screen.queryByRole('toolbar', { name: 'Viewport controls' })).not.toBeInTheDocument()
  })

  it('paints the page and the canvas in the background of the link', async () => {
    await openEmbeddedScene('&embed=1&bg=transparent')
    const root = document.documentElement
    expect(root).toHaveClass('has-embed-background')
    expect(root.style.getPropertyValue('--embed-background')).toBe('transparent')
    cleanup()
    expect(root).not.toHaveClass('has-embed-background')
    expect(root.style.getPropertyValue('--embed-background')).toBe('')
    await openEmbeddedScene('&embed=1&bg=F5F0E6')
    expect(root.style.getPropertyValue('--embed-background')).toBe('#f5f0e6')
    cleanup()
    // A value that is not a color changes nothing.
    await openEmbeddedScene('&embed=1&bg=red;color:blue')
    expect(root).not.toHaveClass('has-embed-background')
  })

  it('shows the default example without storage when the fragment has no scene', () => {
    const storage = blockStorage()
    window.history.replaceState(null, '', '/#embed=1')
    render(<App />)
    expect(viewportCanvas()).toBeInTheDocument()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(document.documentElement).toHaveClass('is-embedded')
    // The application would open the viewer's own document, not the one shown.
    expect(screen.queryByRole('link', { name: /Open in GAMUT/ })).not.toBeInTheDocument()
    expect(storage).not.toHaveBeenCalled()
  })

  it('states that an invalid scene cannot be opened, without falling back on storage', async () => {
    const storage = blockStorage()
    window.history.replaceState(null, '', '/#scene=1.json.bad&embed=1')
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('This scene could not be opened: its link may be incomplete or damaged. (SHARE_ENVELOPE)')
    expect(screen.getByRole('link', { name: /Open in GAMUT/ })).toBeInTheDocument()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(storage).not.toHaveBeenCalled()
  })

  it('names HTTPS, not a damaged link, when the page has no Web Crypto to check a valid scene (#433)', async () => {
    const fragment = await encodeSceneFragment(shared)
    // A frame in a page served over HTTP is not a secure context: browsers give it no crypto.subtle.
    const secure = globalThis.crypto
    vi.stubGlobal('crypto', {
      subtle: undefined,
      randomUUID: () => secure.randomUUID(),
      getRandomValues: <T extends ArrayBufferView>(array: T) => secure.getRandomValues(array as never) as T,
    })
    window.history.replaceState(null, '', '/' + fragment + '&embed=1')
    render(<App />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('must be served over HTTPS, or from localhost')
    expect(alert).toHaveTextContent('The link itself is fine. (SHARE_UNSUPPORTED)')
    expect(alert).not.toHaveTextContent('damaged')
  })

  it('turns on automatically inside a frame, and embed=0 turns it off', async () => {
    vi.spyOn(window, 'top', 'get').mockReturnValue({} as Window)
    await openEmbeddedScene('')
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    cleanup()

    await openEmbeddedScene('&embed=0')
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Open in GAMUT/ })).not.toBeInTheDocument()
  })

  it('leaves the standard application unchanged outside a frame', async () => {
    await openEmbeddedScene('')
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Expression 1' })).toHaveValue('V = vector(2, 1)')
    expect(screen.queryByRole('link', { name: /Open in GAMUT/ })).not.toBeInTheDocument()
  })
})
