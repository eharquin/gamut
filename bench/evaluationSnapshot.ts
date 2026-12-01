// The reference snapshot of evaluation results (#396, PERF-003): what every
// shipped example and every bench graph evaluates to, row by row, so that an
// optimization of the engine, of evaluation or of its presentation can show
// that it changes nothing. `npm run bench:snapshots` writes it to
// bench/snapshots/; evaluationSnapshot.test.ts compares the current results
// with it.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ElementIdentity, identityKey } from '../src/domain/languageValue'
import { SHIPPED_EXAMPLES } from '../src/examples'
import { BENCH_GRAPHS } from './graphDefinitions'
import { evaluate, loadGraph, withSource, type LoadedGraph } from './pipeline'

/** Coefficients and other numbers are recorded to this many significant digits. */
export const SNAPSHOT_DIGITS = 12

/**
 * Two recorded numbers agree when they differ by at most this much, relative
 * to the larger magnitude (or absolutely below 1). It absorbs the rounding of
 * a product computed in another order, and nothing a user could see.
 */
export const SNAPSHOT_TOLERANCE = 1e-9

/** Strings longer than this, such as list element identities, are recorded as a digest. */
const LONG_STRING = 64

/**
 * A list of more elements than this is recorded as a summary: the digest of
 * every identity, the count of each interpreted kind, the sums and sums of
 * squares of every coefficient and position, and a sample of elements in
 * full. Any changed element moves a sum beyond the tolerance, and the file
 * stays small enough to review (pga-point-lists has 10,000 points).
 */
export const LIST_SUMMARY_THRESHOLD = 256
const LIST_SAMPLE = 64

/**
 * Keys left out of the record: the basis is the algebra's, a function row's
 * definition is its parsed body, and inspections are formatted text whose
 * last digit may follow the rounding the tolerance accepts.
 */
const OMITTED_KEYS = new Set(['basis', 'definition', 'inspection', 'headInspection'])

export type SnapshotState = Readonly<{ state: 'rest' | 'gesture'; rows: unknown[] }>
export type Snapshot = Readonly<{ name: string; states: SnapshotState[] }>

export type SnapshotCase = Readonly<{
  name: string
  graph: LoadedGraph
  documents: readonly Readonly<{ state: 'rest' | 'gesture'; document: LoadedGraph['document'] }>[]
}>

const GRAPHS = fileURLToPath(new URL('./graphs/', import.meta.url))

/** Every shipped example at rest, and every bench graph at rest and at the last frame of its gesture. */
export function snapshotCases(): SnapshotCase[] {
  const examples = SHIPPED_EXAMPLES.map(({ id, source }) => {
    const graph = loadGraph(source)
    return { name: `example-${id}`, graph, documents: [{ state: 'rest' as const, document: graph.document }] }
  })
  const graphs = BENCH_GRAPHS.map(({ name, gesture }) => {
    const graph = loadGraph(readFileSync(join(GRAPHS, `${name}.gamut.json`), 'utf8'))
    const moved = withSource(graph.document, gesture.row, gesture.frames[gesture.frames.length - 1])
    return {
      name: `bench-${name}`,
      graph,
      documents: [{ state: 'rest' as const, document: graph.document }, { state: 'gesture' as const, document: moved }],
    }
  })
  return [...examples, ...graphs]
}

const digest = (text: string): string =>
  `sha256:${createHash('sha256').update(text).digest('hex').slice(0, 16)}:${text.length}`

type ListElementLike = Readonly<{
  id: ElementIdentity
  value: Readonly<{ coefficients: readonly number[] }>
  entity: Readonly<{ kind: string; approximated?: boolean }>
  position: Readonly<{ x: number; y: number }> | null
  positionConflict: boolean
}>

function summarize(elements: readonly ListElementLike[]): unknown {
  const kinds: Record<string, number> = {}
  const width = elements[0]?.value.coefficients.length ?? 0
  const sums = new Array<number>(width).fill(0)
  const squares = new Array<number>(width).fill(0)
  const positions = { count: 0, conflicts: 0, x: 0, y: 0, xx: 0, yy: 0 }
  for (const element of elements) {
    const kind = `${element.entity.kind}${element.entity.approximated ? ' (approximated)' : ''}`
    kinds[kind] = (kinds[kind] ?? 0) + 1
    element.value.coefficients.forEach((coefficient, index) => {
      sums[index] += coefficient
      squares[index] += coefficient * coefficient
    })
    if (element.positionConflict) positions.conflicts += 1
    if (element.position) {
      positions.count += 1
      positions.x += element.position.x
      positions.y += element.position.y
      positions.xx += element.position.x ** 2
      positions.yy += element.position.y ** 2
    }
  }
  const stride = Math.max(1, Math.floor((elements.length - 1) / (LIST_SAMPLE - 1)))
  const sample: Record<string, unknown> = {}
  for (let index = 0; index < elements.length; index += stride) sample[index] = record(elements[index])
  sample[elements.length - 1] = record(elements[elements.length - 1])
  return record({
    summary: {
      length: elements.length,
      identities: digest(elements.map((element) => identityKey(element.id)).join('\n')),
      kinds,
      sums,
      squares,
      positions,
    },
    sample,
  })
}

/** A JSON-ready copy of a result: numbers rounded, long strings digested, omitted keys dropped. */
function record(value: unknown, parent: Readonly<Record<string, unknown>> | null = null, key = ''): unknown {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return String(value)
    if (value === 0) return 0
    return Number(value.toPrecision(SNAPSHOT_DIGITS))
  }
  // An identity is recorded as its key, the concatenated string it once was (#393).
  if (value instanceof ElementIdentity) return record(identityKey(value))
  if (typeof value === 'string') return value.length > LONG_STRING ? digest(value) : value
  if (value === null || typeof value === 'boolean') return value
  if (typeof value !== 'object') return undefined
  if (Array.isArray(value)) {
    if (key === 'elements' && value.length > LIST_SUMMARY_THRESHOLD) return summarize(value as readonly ListElementLike[])
    return value.map((each) => record(each))
  }
  const object = value as Readonly<Record<string, unknown>>
  // A list's elements are recorded once, as presented; its owned value repeats them.
  if (key === 'value' && parent?.valueType === 'list') return undefined
  const out: Record<string, unknown> = {}
  for (const name of Object.keys(object).sort()) {
    if (OMITTED_KEYS.has(name)) continue
    const each = record(object[name], object, name)
    if (each !== undefined) out[name] = each
  }
  return out
}

/** The record of one evaluated document: one entry per row, in document order. */
export function snapshotRows(testCase: SnapshotCase, document: SnapshotCase['documents'][number]['document']): unknown[] {
  return evaluate(testCase.graph, document).map(({ item, evaluation, positionEvaluation }) => record({
    id: item.id,
    source: item.source,
    evaluation,
    positionEvaluation,
  }))
}

/**
 * The snapshot of a case. The state at rest records every row; the state at
 * the last gesture frame records only the rows whose record differs from the
 * one at rest, each with its index, which keeps the files small.
 */
export function snapshotOf(testCase: SnapshotCase): Snapshot {
  const [rest, ...others] = testCase.documents
  const restRows = snapshotRows(testCase, rest.document)
  const restText = restRows.map((row) => JSON.stringify(row))
  return {
    name: testCase.name,
    states: [
      { state: rest.state, rows: restRows },
      ...others.map((each) => ({
        state: each.state,
        rows: snapshotRows(testCase, each.document).flatMap((row, index) =>
          JSON.stringify(row) === restText[index] ? [] : [{ index, row }]),
      })),
    ],
  }
}

const close = (left: number, right: number): boolean =>
  Math.abs(left - right) <= SNAPSHOT_TOLERANCE * Math.max(1, Math.abs(left), Math.abs(right))

/**
 * The differences between a recorded snapshot and a new one, as readable
 * paths; empty when they agree within the tolerance.
 */
export function snapshotDifferences(expected: unknown, actual: unknown, path = '', out: string[] = [], limit = 20): string[] {
  if (out.length >= limit) return out
  if (typeof expected === 'number' && typeof actual === 'number') {
    if (!close(expected, actual)) out.push(`${path}: ${expected} → ${actual}`)
    return out
  }
  if (Array.isArray(expected) && Array.isArray(actual)) {
    if (expected.length !== actual.length) out.push(`${path}: length ${expected.length} → ${actual.length}`)
    for (let index = 0; index < Math.min(expected.length, actual.length); index += 1)
      snapshotDifferences(expected[index], actual[index], `${path}[${index}]`, out, limit)
    return out
  }
  if (expected && actual && typeof expected === 'object' && typeof actual === 'object' && !Array.isArray(expected) && !Array.isArray(actual)) {
    const left = expected as Record<string, unknown>
    const right = actual as Record<string, unknown>
    for (const name of new Set([...Object.keys(left), ...Object.keys(right)])) {
      if (!(name in left)) out.push(`${path}.${name}: added`)
      else if (!(name in right)) out.push(`${path}.${name}: removed`)
      else snapshotDifferences(left[name], right[name], `${path}.${name}`, out, limit)
    }
    return out
  }
  if (expected !== actual) out.push(`${path}: ${JSON.stringify(expected)} → ${JSON.stringify(actual)}`)
  return out
}

