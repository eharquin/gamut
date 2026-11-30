// Writes the reference snapshot of evaluation results (#396) to
// bench/snapshots/: one file per shipped example and per bench graph. Run it
// with `npm run bench:snapshots` only when a change is meant to alter results,
// then review every difference in the pull request (PERF-003).
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const directory = fileURLToPath(new URL('./snapshots/', import.meta.url))
const { snapshotCases, snapshotOf } = (await runnerImport(
  fileURLToPath(new URL('./evaluationSnapshot.ts', import.meta.url)),
  { configFile: false, logLevel: 'error' },
)).module

// One line per row, so that a review reads a difference row by row.
const formatSnapshot = ({ name, states }) => [
  `{"name": ${JSON.stringify(name)}, "states": [`,
  states.map(({ state, rows }) => [
    `{"state": ${JSON.stringify(state)}, "rows": [`,
    rows.map((row) => JSON.stringify(row)).join(',\n'),
    ']}',
  ].join('\n')).join(',\n'),
  ']}',
].join('\n')

mkdirSync(directory, { recursive: true })
// A case removed from the examples or the graphs leaves no stale file behind.
for (const file of readdirSync(directory).filter((name) => name.endsWith('.json'))) rmSync(directory + file)
for (const testCase of snapshotCases()) {
  writeFileSync(`${directory}${testCase.name}.json`, `${formatSnapshot(snapshotOf(testCase))}\n`)
  console.log(`${testCase.name}.json: written`)
}
