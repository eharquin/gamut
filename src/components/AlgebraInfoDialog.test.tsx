import { createRef } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createBuiltinAlgebraRegistry } from '../algebra/builtinAlgebras'
import { DEFAULT_OBJECT_STYLES, paletteEntry } from './appearancePalette'
import { AlgebraInfoDialog } from './AlgebraInfoDialog'

// The dialog has no opener in the interface since the information button was
// removed (#542); it is kept, and tested on its own.
const registry = createBuiltinAlgebraRegistry()

afterEach(cleanup)

function infoOf(algebraId: string, parameters: Record<string, unknown>) {
  const resolution = registry.resolve({ algebraId, definitionVersion: 1, conventionVersion: 1, parameters })
  if (resolution.status !== 'resolved') throw new Error(`${algebraId} is not resolved`)
  return resolution.definition.info(resolution.parameters)
}

const vga = () => infoOf('org.multivector.vga', {})
const pga = () => infoOf('org.multivector.pga', { dimension: 2 })

describe('AlgebraInfoDialog', () => {
  it('shows the VGA algebra and closes on Escape, giving focus back', () => {
    const trigger = createRef<HTMLButtonElement>()
    const onClose = vi.fn()
    render(<><button ref={trigger}>Opener</button><AlgebraInfoDialog info={vga()} returnFocusRef={trigger} onClose={onClose} /></>)

    const dialog = screen.getByRole('dialog', { name: 'Vector Geometric Algebra ℝ(2,0,0)' })
    expect(dialog).toHaveTextContent('Basis & metric')
    expect(dialog).toHaveTextContent('Cayley table')
    expect(dialog).toHaveTextContent('Geometric interpretation')
    expect(dialog).toHaveTextContent('Sub-algebras')
    expect(dialog).not.toHaveTextContent('Available operations')
    expect(dialog).not.toHaveTextContent('involution(A)')
    // Its close button names what it closes (#519).
    expect(within(dialog).getByRole('button', { name: 'Close Vector Geometric Algebra ℝ(2,0,0)' })).toHaveAttribute('title', 'Close')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('keeps only the algebra, without colors, constructors, or source spellings', () => {
    const { unmount } = render(<AlgebraInfoDialog info={vga()} returnFocusRef={createRef()} onClose={() => undefined} />)
    let dialog = screen.getByRole('dialog', { name: 'Vector Geometric Algebra ℝ(2,0,0)' })
    expect(dialog).toHaveTextContent('a·e1 + b·e2')
    expect(dialog).not.toHaveTextContent('Object colors')
    expect(dialog).not.toHaveTextContent(/render|parallelogram|positionable|separate position/i)
    for (const [, style] of DEFAULT_OBJECT_STYLES)
      expect(dialog).not.toHaveTextContent(paletteEntry(style)?.name ?? style)
    expect(dialog.querySelector('.object-color-swatch')).toBeNull()
    unmount()

    render(<AlgebraInfoDialog info={pga()} returnFocusRef={createRef()} onClose={() => undefined} />)
    dialog = screen.getByRole('dialog', { name: 'Projective Geometric Algebra ℝ(2,0,1)' })
    expect(dialog).toHaveTextContent('w·e12 − x·e02 + y·e01')
    expect(dialog).toHaveTextContent('y·e01 − x·e02')
    expect(dialog).toHaveTextContent('A ∨ B = J(J(A) ∧ J(B))')
    expect(dialog).not.toHaveTextContent(/ipoint|point\(|line\(|A & B|e20|normalization|Object colors/)
  })
})
