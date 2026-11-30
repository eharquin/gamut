// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { snapshotCases, snapshotDifferences, snapshotOf, type Snapshot } from './evaluationSnapshot'

const SNAPSHOTS = fileURLToPath(new URL('./snapshots/', import.meta.url))
const REGENERATE = 'If the change is meant to alter results, run `npm run bench:snapshots` and review every difference.'
const cases = snapshotCases()
const read = (name: string): Snapshot => JSON.parse(readFileSync(join(SNAPSHOTS, `${name}.json`), 'utf8')) as Snapshot

// Every optimization must leave results unchanged (PERF-003): the values,
// diagnostics, interpretations, element identities and positions of every
// shipped example and bench graph are compared with the versioned reference.
describe('the reference snapshot of evaluation results (#396)', () => {
  it('has one file per shipped example and bench graph, and nothing else', () => {
    expect(readdirSync(SNAPSHOTS).filter((file) => file.endsWith('.json')).sort())
      .toEqual(cases.map(({ name }) => `${name}.json`).sort())
  })

  it.each(cases.map((testCase) => [testCase.name, testCase] as const))('%s evaluates as recorded', (name, testCase) => {
    expect(snapshotDifferences(read(name), snapshotOf(testCase)), REGENERATE).toEqual([])
  }, 60_000)

  it('detects a changed coefficient, diagnostic or identity, and accepts rounding within the tolerance', () => {
    const base = { rows: [{ evaluation: { value: { coefficients: [1, 2] }, diagnostic: { code: 'A' }, elementId: 'x:1' } }] }
    const changed = (patch: (copy: typeof base) => void) => {
      const copy = structuredClone(base)
      patch(copy)
      return snapshotDifferences(base, copy)
    }
    expect(changed((copy) => { copy.rows[0].evaluation.value.coefficients[1] = 2.000001 })).toHaveLength(1)
    expect(changed((copy) => { copy.rows[0].evaluation.diagnostic.code = 'B' })).toHaveLength(1)
    expect(changed((copy) => { copy.rows[0].evaluation.elementId = 'x:2' })).toHaveLength(1)
    expect(changed((copy) => { copy.rows[0].evaluation.value.coefficients[1] = 2 + 1e-12 })).toEqual([])
  })
})
