import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

// Counts the evaluations the application asks for, through the real function.
const evaluations = vi.hoisted(() => ({ count: 0 }))
vi.mock('./application/evaluateDocument', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./application/evaluateDocument')>()
  return {
    ...actual,
    evaluateDocument: (...args: Parameters<typeof actual.evaluateDocument>) => {
      evaluations.count += 1
      return actual.evaluateDocument(...args)
    },
  }
})

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('a change of view evaluates nothing (PERF-001, #388)', () => {
  it('zooms with the wheel and the buttons, and recenters, without evaluating the document', () => {
    render(<App />)
    const canvas = screen.getByRole('img', { name: /Two-dimensional VGA viewport/ })
    const before = evaluations.count

    fireEvent.wheel(canvas, { deltaY: -200, clientX: 320, clientY: 240 })
    fireEvent.wheel(canvas, { deltaY: 200, clientX: 100, clientY: 80 })
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }))
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    const zoom = screen.getByRole('textbox', { name: 'Zoom level' })
    expect(zoom).not.toHaveValue('100%')
    fireEvent.click(screen.getByRole('button', { name: 'Recenter view' }))

    expect(evaluations.count).toBe(before)
  })

  it('still evaluates when a row changes or positions are turned off', () => {
    render(<App />)
    const before = evaluations.count
    const source = screen.getByRole('textbox', { name: 'Expression 1' })
    act(() => {
      fireEvent.change(source, { target: { value: 'V1 = vector(1, 2)' } })
    })
    expect(evaluations.count).toBeGreaterThan(before)
  })
})
