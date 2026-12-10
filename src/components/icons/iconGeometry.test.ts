import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { iconGeometry } from '../../../scripts/icons/iconGeometry'
import { ICONS } from './iconGeometry'

const folder = `${import.meta.dirname}/../../../docs/icons/`
const graphs = readdirSync(folder).filter((file) => file.endsWith('.gamut.json') && !file.startsWith('00-')).sort()

describe('interface icons (#542)', () => {
  it('has one icon per icon graph', () => {
    expect(Object.keys(ICONS).sort()).toEqual(graphs.map((file) => file.slice(0, -'.gamut.json'.length)).sort())
  })

  it.each(graphs)('%s is what its graph draws (run npm run icons:generate after editing a graph)', (file) => {
    const name = file.slice(0, -'.gamut.json'.length) as keyof typeof ICONS
    expect(iconGeometry(readFileSync(folder + file, 'utf8'))).toEqual(ICONS[name])
  })
})
