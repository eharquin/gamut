// @vitest-environment node
// The headless performance baseline (#367): each stage of the work App.tsx
// does for a document, on the versioned graphs of bench/graphs/, and one
// frame of each graph's gesture. Run it locally with `npm run bench`; it is
// not part of CI, whose runners are too noisy to compare.
//
// GAMUT_BENCH_GRAPHS=<directory> adds every *.gamut.json of that directory,
// such as graphs kept out of the repository; GAMUT_BENCH_SET="n=30;t=0.5"
// rewrites those rows of every added graph first.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { cpus, platform, release } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bench, describe } from 'vitest'
import { declaredName } from '../src/language/declaredName'
import { BENCH_GRAPHS } from './graphDefinitions'
import { deriveScene, evaluate, frame, loadGraph, parseRows, savedRevision, serialize, unsavedChanges, withSource } from './pipeline'

const GRAPHS = fileURLToPath(new URL('./graphs/', import.meta.url))

function commit(): string {
  try {
    const hash = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
    const dirty = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim() !== ''
    return dirty ? `${hash} (with uncommitted changes)` : hash
  } catch {
    return 'unknown'
  }
}

console.log([
  `commit ${commit()}`,
  `node ${process.version}`,
  `${platform()} ${release()}`,
  `${cpus()[0]?.model ?? 'unknown CPU'} × ${cpus().length}`,
].join(' · '))

/** Heavy stages run at least this many times, whatever their duration. */
const OPTIONS = { time: 500, iterations: 5, warmupIterations: 2 } as const

function stages(label: string, source: string, gesture: Readonly<{ kind: string; row: string; frames: readonly string[] }> | null) {
  const graph = loadGraph(source)
  const evaluated = evaluate(graph)
  const frames = gesture?.frames.map((rowSource) => withSource(graph.document, gesture.row, rowSource)) ?? []
  const saved = savedRevision(graph)
  describe(label, () => {
    bench('load (parse, migrate, restore)', () => { loadGraph(source) }, OPTIONS)
    bench('parse rows', () => { parseRows(graph.document) }, OPTIONS)
    bench('evaluate document', () => { evaluate(graph) }, OPTIONS)
    bench('derive scene', () => { deriveScene(graph, evaluated) }, OPTIONS)
    bench('autosave (canonical JSON)', () => { serialize(graph) }, OPTIONS)
    bench('unsaved-changes check (library graph)', () => { unsavedChanges(graph.document, saved) }, OPTIONS)
    if (gesture && frames.length > 0) {
      let index = 0
      let previous = evaluated
      bench(`${gesture.kind} frame on ${gesture.row} (evaluate, scene, unsaved check, autosave)`, () => {
        previous = frame(graph, frames[index % frames.length], saved, previous).evaluated
        index += 1
      }, OPTIONS)
    }
  })
}

for (const { name, gesture } of BENCH_GRAPHS) {
  stages(name, readFileSync(join(GRAPHS, `${name}.gamut.json`), 'utf8'), gesture)
}

const external = process.env.GAMUT_BENCH_GRAPHS
if (external) {
  const overrides = (process.env.GAMUT_BENCH_SET ?? '').split(';').filter(Boolean).map((entry) => {
    const [name, ...value] = entry.split('=')
    return [name.trim(), value.join('=').trim()] as const
  })
  for (const file of readdirSync(external).filter((entry) => entry.endsWith('.gamut.json')).sort()) {
    let source = readFileSync(join(external, file), 'utf8')
    // A graph that declares none of the rewritten rows is measured as it is.
    const graph = loadGraph(source)
    const applied = overrides.filter(([name]) => graph.document.items.some((item) =>
      item.kind !== 'annotation' && declaredName(item.source) === name))
    if (applied.length > 0) {
      const document = applied.reduce((current, [name, value]) => withSource(current, name, `${name} = ${value}`), graph.document)
      source = serialize(graph, document)
    }
    const suffix = applied.length > 0 ? ` (${applied.map(([name, value]) => `${name} = ${value}`).join(', ')})` : ''
    stages(`external ${file}${suffix}`, source, null)
  }
}
