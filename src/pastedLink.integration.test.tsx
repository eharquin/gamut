import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { CLEAR_HOLD_MS } from './components/ClearExpressionsButton'

const navigation = vi.hoisted(() => ({ reloads: 0 }))
vi.mock('./application/linkNavigation', async (importOriginal) => ({
  ...await importOriginal<typeof import('./application/linkNavigation')>(),
  reloadPage: () => { navigation.reloads += 1 },
}))

beforeEach(() => {
  navigation.reloads = 0
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

/** Pastes `hash` into the address bar: the browser changes the fragment and fires hashchange. */
async function pasteFragment(hash: string) {
  const oldURL = window.location.href
  window.history.pushState(null, '', hash)
  await act(async () => {
    window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: window.location.href }))
  })
}

describe('a link pasted into the address bar of an open tab (#477)', () => {
  it('opens a gist link at once over a graph without changes', async () => {
    vi.useFakeTimers()
    render(<App />)
    // Cleared, the graph has nothing to lose.
    const clear = screen.getByRole('button', { name: 'Clear all expressions' })
    fireEvent.pointerDown(clear)
    act(() => void vi.advanceTimersByTime(CLEAR_HOLD_MS))
    vi.useRealTimers()
    await pasteFragment('#gist=abc123&edit=1')
    expect(navigation.reloads).toBe(1)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('asks first over a graph with changes; Cancel puts the former address back', async () => {
    render(<App />)
    // The first graph, never saved, has content.
    await pasteFragment('#scene=v1.abc')
    const dialog = screen.getByRole('alertdialog', { name: 'Unsaved changes' })
    expect(dialog).toHaveAccessibleDescription('The open graph has changes that are not saved in the library. Discard them?')
    expect(navigation.reloads).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(window.location.hash).toBe('')
    expect(navigation.reloads).toBe(0)

    await pasteFragment('#gist=abc123')
    fireEvent.click(screen.getByRole('button', { name: 'Discard and open' }))
    expect(navigation.reloads).toBe(1)
    expect(window.location.hash).toBe('#gist=abc123')
  })

  it('ignores a fragment that is not a link, such as an anchor', async () => {
    render(<App />)
    await pasteFragment('#reference')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(navigation.reloads).toBe(0)
  })
})
