// Writes the synthetic test graphs of the performance baseline (#367) to
// bench/graphs/: one canonical document per graph, serialized by the
// application's own canonical-document module, and a manifest of what each
// graph measures. Run it with `npm run bench:graphs` after changing
// bench/graphDefinitions.ts or the document format, then review the diff.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const directory = fileURLToPath(new URL('./graphs/', import.meta.url))
const load = async (path) => (await runnerImport(
  fileURLToPath(new URL(path, import.meta.url)),
  { configFile: false, logLevel: 'error' },
)).module
const { BENCH_GRAPHS, graphManifest } = await load('./graphDefinitions.ts')
const { serializeCanonicalDocument, toCanonicalDocument } = await load('../src/document/canonicalDocument.ts')

mkdirSync(directory, { recursive: true })
// A graph removed from the definitions leaves no stale file behind.
for (const name of readdirSync(directory).filter((file) => file.endsWith('.gamut.json'))) rmSync(directory + name)
for (const graph of BENCH_GRAPHS) {
  writeFileSync(`${directory}${graph.name}.gamut.json`, `${serializeCanonicalDocument(toCanonicalDocument(graph.document, 'system'))}\n`)
  console.log(`${graph.name}.gamut.json: written`)
}
writeFileSync(`${directory}manifest.json`, `${JSON.stringify(graphManifest(), null, 2)}\n`)
console.log('manifest.json: written')
