import { VGA_2D_BASIS } from '../algebra/vgaEngine'
import { PGA_2D_BASIS } from '../algebra/pgaEngine'
import { pga2Residue } from '../geometry/pga2Interpretation'
import { vga2Residue } from '../geometry/vga2Interpretation'
import { describe, expect, it } from 'vitest'
import { ElementIdentity, ownedList } from '../domain/languageValue'
import { ownedMultivector } from '../domain/multivector'
import {
  formatDisplayMultivector,
  formatDisplayNumber,
  formatDisplayValue,
} from './formatNumber'

describe('numeric presentation', () => {
  it('rounds decimal approximations without trailing or negative zeroes', () => {
    expect(formatDisplayNumber(1.234567, 4)).toBe('1.2346')
    expect(formatDisplayNumber(2, 4)).toBe('2')
    expect(formatDisplayNumber(-0, 4)).toBe('0')
  })

  it('retains nonzero small values with unambiguous scientific notation', () => {
    expect(formatDisplayNumber(7.179585925776166e-9, 4)).toBe('7.1796E-9')
    expect(formatDisplayNumber(-3.5897930298416118e-9, 4)).toBe('-3.5898E-9')
  })

  it('formats multivectors without erasing small nonzero coefficients', () => {
    expect(formatDisplayMultivector(ownedMultivector([
      -1, 0, 0, 3.5897930298416118e-9,
    ], VGA_2D_BASIS), 4)).toBe('-1 + 3.5898E-9e12')
  })

  it('uses one formatter for list elements', () => {
    const value = ownedList([
      { id: new ElementIdentity('a'), value: ownedMultivector([1 / 3, 0, 0, 0], VGA_2D_BASIS) },
      { id: new ElementIdentity('b'), value: ownedMultivector([0, 1.23456, 0, 0], VGA_2D_BASIS) },
    ])
    expect(formatDisplayValue(value, 3)).toBe('[0.333, 1.235e1]')
  })

  describe('hiding approximated residue', () => {
    it('hides dominant-grade leakage, matching interpretVga2 exactly', () => {
      // Same fixture as vga2Interpretation.test.ts's "ignores dominant-grade
      // leakage" case, which classifies this value as scalar -1, approximated.
      expect(formatDisplayMultivector(ownedMultivector([
        -1, 0, 0, 3.6e-9,
      ], VGA_2D_BASIS), 4, vga2Residue)).toBe('-1')
    })

    it('keeps a standalone near-zero result, matching the same documented limitation', () => {
      expect(formatDisplayMultivector(ownedMultivector([
        0, 0, 0, 1.7e-9,
      ], VGA_2D_BASIS), 4, vga2Residue)).toBe('1.7000E-9e12')
    })

    it('reduces a bivector to its blade name when only its scalar leaks', () => {
      expect(formatDisplayMultivector(ownedMultivector([
        6.1232e-17, 0, 0, 1,
      ], VGA_2D_BASIS), 4, vga2Residue)).toBe('e12')
    })

    it('defaults to showing residue when the argument is omitted', () => {
      expect(formatDisplayMultivector(ownedMultivector([
        -1, 0, 0, 3.6e-9,
      ], VGA_2D_BASIS), 4)).toBe('-1 + 3.6000E-9e12')
    })

    it('applies the same suppression to list elements via formatDisplayValue', () => {
      const value = ownedList([
        { id: new ElementIdentity('a'), value: ownedMultivector([-1, 0, 0, 3.6e-9], VGA_2D_BASIS) },
      ])
      expect(formatDisplayValue(value, 4, vga2Residue)).toBe('[-1]')
    })

    it('omits exactly what the PGA(2) classification ignored, never a far point\'s weight (#68)', () => {
      expect(formatDisplayMultivector(ownedMultivector([0, 0, 0, 0, 0, -1e6, 1, 0], PGA_2D_BASIS), 4, pga2Residue))
        .toBe('-1000000e02 + e12')
      expect(formatDisplayMultivector(ownedMultivector([0, 0, 0, 0, -44, -88, 8.882e-16, 0], PGA_2D_BASIS), 4, pga2Residue))
        .toBe('-44e01 - 88e02')
      // The y of a far point is kept: the classification read it.
      expect(formatDisplayMultivector(ownedMultivector([0, 0, 0, 0, 0.5, -1e6, 1, 0], PGA_2D_BASIS), 4, pga2Residue))
        .toBe('0.5e01 - 1000000e02 + e12')
    })

    it('keeps a small coefficient that the VGA(2) kind retains', () => {
      // A vector (1, 1E-7) is a vector: its y is not residue.
      expect(formatDisplayMultivector(ownedMultivector([0, 1, 1e-7, 0], VGA_2D_BASIS), 4, vga2Residue))
        .toBe('e1 + 1.0000E-7e2')
    })
  })
})
