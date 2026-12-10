import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CGA2_DISPLAY_FIXTURES } from '../algebra/cga2ReferenceFixtures'
import { CGA_DEFINITION } from '../algebra/cgaDefinition'
import { CGA_2D_BASIS, createCga2Engine } from '../algebra/cgaEngine'
import { PGA_DEFINITION } from '../algebra/pgaDefinition'
import { createPga2Engine } from '../algebra/pgaEngine'
import { VGA_DEFINITION } from '../algebra/vgaDefinition'
import { createVga2Engine } from '../algebra/vgaEngine'
import { evaluateAppearanceSources } from '../application/evaluateAppearanceSources'
import { evaluateDocument } from '../application/evaluateDocument'
import { evaluateSource } from '../application/evaluateSource'
import { expressionDocument } from '../document/expressionDocument'
import { SettingsMenu } from '../components/SettingsMenu'
import { ownedMultivector } from '../domain/multivector'
import { CGA_2D_INTERPRETATION } from '../geometry/cga2Interpretation'
import { OPAQUE_INTERPRETATION } from '../geometry/interpretation'
import { closeEnough } from '../test/cga2FixtureRecipes'
import { chosenFrameDisplay, frameDisplay } from './displayFrame'
import { formatDisplayMultivector, formatDisplayValue, MAX_DECIMAL_PLACES } from './formatNumber'

const engine = createCga2Engine()
const nullFrame = chosenFrameDisplay(CGA_DEFINITION.displayFrames, null, CGA_2D_BASIS)!
const value = (source: string) => {
  const state = evaluateSource(source, { engine, interpretation: OPAQUE_INTERPRETATION })
  if (state.status !== 'valid' || state.valueType !== 'single') throw new Error(source)
  return state.value
}

describe('display frames (ALG-038)', () => {
  it('writes VGA(2), PGA(2) and the diagonal frame of CGA(2) as the canonical basis', () => {
    expect(chosenFrameDisplay(VGA_DEFINITION.displayFrames, null, createVga2Engine().basis)).toBeNull()
    expect(chosenFrameDisplay(PGA_DEFINITION.displayFrames, null, createPga2Engine().basis)).toBeNull()
    expect(chosenFrameDisplay(CGA_DEFINITION.displayFrames, 'diagonal', CGA_2D_BASIS)).toBeNull()
    // The null frame is the default, and an unknown choice falls back to it.
    expect(nullFrame.id).toBe('null')
    expect(chosenFrameDisplay(CGA_DEFINITION.displayFrames, 'unknown', CGA_2D_BASIS)?.id).toBe('null')
  })

  it('converts each blade of the frame to its own coordinate', () => {
    const frame = CGA_DEFINITION.displayFrames!.frames[0]
    const display = frameDisplay(frame)
    frame.blades.forEach((blade, index) => {
      display.toFrame(blade.value).forEach((coordinate, position) =>
        expect(coordinate, `${blade.text} on ${frame.blades[position].text}`).toBeCloseTo(position === index ? 1 : 0, 14))
    })
  })

  it('writes the display fixtures of the convention in the null and diagonal frames', () => {
    // Exactly the texts of the convention when the coefficients are exact.
    for (const source of ['point(1, 2)', 'point(0, 0) ^ point(1, 0)', 'point(0, 0) ^ point(1, 0) ^ point(0, 1)',
      'point(0, 0) ^ point(1, 0) ^ ninf', 'exp(-0.5 * e1 ^ ninf)', 'n0 * ninf', 'ps', 'e3', 'e4']) {
      const fixture = CGA2_DISPLAY_FIXTURES.find((candidate) => candidate.source === source)!
      const coefficients = ownedMultivector(fixture.value, CGA_2D_BASIS)
      expect(formatDisplayMultivector(coefficients, MAX_DECIMAL_PLACES, null, nullFrame), source).toBe(fixture.null)
      expect(formatDisplayMultivector(coefficients, MAX_DECIMAL_PLACES), source).toBe(fixture.diagonal)
    }
  })

  it('writes every display fixture as text that reads back as its value, in both frames', () => {
    for (const fixture of CGA2_DISPLAY_FIXTURES) {
      const coefficients = ownedMultivector(fixture.value, CGA_2D_BASIS)
      for (const frame of [nullFrame, null]) {
        const text = formatDisplayMultivector(coefficients, MAX_DECIMAL_PLACES, null, frame)
        expect(closeEnough(value(text).coefficients, fixture.value), `${fixture.source} as ${text}`).toBeNull()
        if (frame) expect(text, fixture.source).not.toMatch(/e\d*[34]/)
      }
    }
  })

  it('leaves the residue out before converting, so noise is never a term of the frame', () => {
    const noisy = value('exp(-pi/4 * e12) >>> point(1, 0)')
    expect(formatDisplayMultivector(noisy, 4, CGA_2D_INTERPRETATION.residue, nullFrame)).toBe('n0 + e2 + 0.5ninf')
    expect(formatDisplayMultivector(noisy, 4, null, nullFrame)).toMatch(/E-16e1/)
    // A far point keeps its n0 term, which the conversion finds by cancellation.
    expect(formatDisplayMultivector(value('point(10000000, 0)'), 4, CGA_2D_INTERPRETATION.residue, nullFrame))
      .toBe('n0 + 10000000e1 + 5.0000E13ninf')
    expect(formatDisplayValue(value('point(1, 0)'), 4, null, nullFrame)).toBe('n0 + e1 + 0.5ninf')
  })

  it('writes the values a label inserts in the chosen frame', () => {
    const document = {
      ...expressionDocument([{ id: 'p', source: 'P = point(1, 2)' }], { p: { label: 'P = ${P}' } }),
      algebra: { algebraId: 'org.multivector.cga', definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 } },
    }
    const evaluated = evaluateDocument(document, { engine, interpretation: CGA_2D_INTERPRETATION })
    const label = (frame: typeof nullFrame | null) =>
      evaluateAppearanceSources(document, evaluated, engine, CGA_2D_INTERPRETATION, frame).get('p')?.label
    expect(label(nullFrame)).toMatchObject({ text: 'P = n0 + e1 + 2e2 + 2.5ninf' })
    expect(label(null)).toMatchObject({ text: 'P = e1 + 2e2 + 2e3 + 3e4' })
  })

  it('offers the basis in Settings only when the algebra has several frames', () => {
    const change = vi.fn()
    const { unmount } = render(<SettingsMenu theme="system" onThemeChange={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /^Settings/ }))
    expect(screen.queryByRole('combobox', { name: 'Basis' })).toBeNull()
    unmount()
    render(<SettingsMenu theme="system" onThemeChange={() => {}} onDisplayFrameChange={change}
      displayFrames={{ choices: [{ id: 'null', label: 'Null basis' }, { id: 'diagonal', label: 'Diagonal basis' }], value: 'null' }} />)
    fireEvent.click(screen.getByRole('button', { name: /^Settings/ }))
    const basis = screen.getByRole('combobox', { name: 'Basis' })
    expect(basis).toHaveValue('null')
    fireEvent.change(basis, { target: { value: 'diagonal' } })
    expect(change).toHaveBeenCalledWith('diagonal')
  })
})
