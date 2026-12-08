import { describe, expect, it } from 'vitest'
import { algebraSwitchQuestion } from './algebraSwitch'

const rows = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `item-${index + 1}`, source: `V${index + 1} = vector(${index}, 1)` }))

describe('algebraSwitchQuestion (#509)', () => {
  it('asks nothing for an unsaved graph whose expressions stay valid', () => {
    expect(algebraSwitchQuestion({ broken: [], from: 'VGA', to: 'PGA', savedAs: null })).toBeNull()
  })

  it('names the expressions put in error, five at most, and shortens long sources', () => {
    expect(algebraSwitchQuestion({ broken: rows(2), from: 'VGA', to: 'PGA', savedAs: null })).toBe(
      '2 expressions are not valid in PGA and will show an error:\n• V1 = vector(0, 1)\n• V2 = vector(1, 1)\n\n' +
      'Switch to PGA anyway? One undo switches back.')
    const many = algebraSwitchQuestion({ broken: rows(7), from: 'VGA', to: 'PGA', savedAs: null })!
    expect(many.split('\n').filter((line) => line.startsWith('• '))).toHaveLength(5)
    expect(many).toContain('and 2 more.')
    const long = algebraSwitchQuestion({ broken: [{ id: 'x', source: `L = ${'e1 + '.repeat(20)}e2` }], from: 'VGA', to: 'PGA', savedAs: null })!
    expect(long.split('\n')[1]).toHaveLength(2 + 48)
    expect(long.split('\n')[1].endsWith('…')).toBe(true)
  })

  it('asks one question with both reasons for a saved graph', () => {
    expect(algebraSwitchQuestion({ broken: rows(1), from: 'VGA', to: 'PGA', savedAs: { name: 'G', place: 'in My library' } })).toBe(
      '1 expression is not valid in PGA and will show an error:\n• V1 = vector(0, 1)\n\n' +
      '“G” is saved in My library as a VGA graph; saving it then stores it as a PGA graph.\n\n' +
      'Switch to PGA anyway? One undo switches back.')
  })
})
