// The synthetic test graphs of the performance baseline (#367). Each one
// stresses one cost the application pays on every frame; the slow graphs
// reported by the author are reproduced here by their computational shape
// (nested user functions, iterated constructions, long sampled lists), never
// by their content. `npm run bench:graphs` writes them to bench/graphs/.
import {
  expressionDocument,
  type ExpressionControl,
  type ExpressionDocument,
  type ExpressionFolder,
  type ExpressionItem,
} from '../src/document/expressionDocument'

/** A gesture a benchmark replays: each frame rewrites one row's source, as a drag move or a slider frame does. */
export type BenchGesture = Readonly<{
  kind: 'drag' | 'slider' | 'keystroke'
  /** The declared name of the row the gesture rewrites. */
  row: string
  /** The source of that row at each frame of the gesture. */
  frames: readonly string[]
}>

export type BenchGraph = Readonly<{
  /** The file name in bench/graphs/, without `.gamut.json`. */
  name: string
  /** What the graph measures, for bench/graphs/README.md and the report. */
  purpose: string
  /** The real graph whose cost it reproduces, if any. */
  inspiredBy: string | null
  document: ExpressionDocument
  gesture: BenchGesture
}>

type Row = string | Readonly<{
  source: string
  control?: ExpressionControl
  note?: true
  folder?: readonly string[]
  labelVisible?: true
}>

const slider = (minimumSource: string, maximumSource: string, stepSource = ''): ExpressionControl => ({
  mode: 'slider',
  minimumSource,
  maximumSource,
  stepSource,
  animation: { mode: 'ping-pong', direction: 'forward', durationSeconds: 2 },
})

const PGA = {
  algebra: { algebraId: 'org.multivector.pga', definitionVersion: 1, conventionVersion: 1, parameters: { dimension: 2 } },
  interpretation: { interpretationId: 'org.multivector.pga-2d', interpretationVersion: 1 },
  visualizerId: 'org.multivector.pga-2d',
} as const

function graph(
  name: string,
  algebra: 'vga' | 'pga',
  rows: readonly Row[],
  folders: readonly ExpressionFolder[] = [],
): ExpressionDocument {
  const items: ExpressionItem[] = rows.map((row, index) => {
    const id = `${name}-${String(index).padStart(4, '0')}`
    if (typeof row === 'string') return { id, source: row }
    return {
      id,
      source: row.source,
      ...(row.note ? { kind: 'annotation' as const } : {}),
      ...(row.control ? { control: row.control } : {}),
      ...(row.folder ? { folder: row.folder } : {}),
    }
  })
  const labelled = Object.fromEntries(rows.flatMap((row, index) =>
    typeof row !== 'string' && row.labelVisible ? [[items[index].id, { labelVisible: true }]] : []))
  const document = expressionDocument(items, labelled, { id: `bench-${name}`, title: name })
  const withFolders = folders.length > 0 ? { ...document, folders } : document
  if (algebra === 'vga') return withFolders
  return {
    ...withFolders,
    algebra: PGA.algebra,
    interpretation: PGA.interpretation,
    view: { ...withFolders.view, visualizerId: PGA.visualizerId },
  }
}

const range = (count: number) => Array.from({ length: count }, (_, index) => index)
const fixed = (value: number) => Number(value.toFixed(3)).toString()

/** A drag along a small circle: each frame moves the point a little, as pointer moves do. */
function circling(row: string, constructor: (x: string, y: string) => string, x: number, y: number, frames = 24) {
  return range(frames).map((index) => {
    const angle = (index / frames) * 2 * Math.PI
    return `${row} = ${constructor(fixed(x + 0.4 * Math.cos(angle)), fixed(y + 0.4 * Math.sin(angle)))}`
  })
}

/** A slider sweep from its minimum to its maximum, in equal steps. */
function sweeping(row: string, minimum: number, maximum: number, frames = 24) {
  return range(frames).map((index) => `${row} = ${fixed(minimum + ((maximum - minimum) * index) / (frames - 1))}`)
}

/** Close to the 1,000-row limit: scalars, vectors, products and rotations, each depending on a few earlier rows. */
function manyItems(): BenchGraph {
  const rows: Row[] = [{ source: 'a = 0.5', control: slider('0', '3') }, 'R = exp(-0.5 * a * e12)']
  for (const index of range(247)) {
    const previous = index === 0 ? 'e1' : `v${index - 1}`
    rows.push(
      // One vector in ten shows its label, so that label placement has work to do.
      { source: `v${index} = ${fixed(Math.cos(index) * 2)} * e1 + ${fixed(Math.sin(index * 1.3) * 2)} * e2`, ...(index % 10 === 0 ? { labelVisible: true as const } : {}) },
      `s${index} = ${previous} | v${index}`,
      `w${index} = R >>> v${index}`,
      `b${index} = ${previous} ^ w${index}`,
    )
  }
  return {
    name: 'vga-many-items',
    purpose: 'Close to the 1,000-row limit: re-evaluation after a keystroke, load and autosave of a large document.',
    inspiredBy: null,
    document: graph('vga-many-items', 'vga', rows),
    gesture: {
      kind: 'keystroke',
      row: 'v123',
      // Typing a coefficient digit by digit.
      frames: ['1', '1.', '1.5', '1.57', '1.5', '1.', '1'].map((digits) => `v123 = ${digits} * e1 + 0.5 * e2`),
    },
  }
}

/** A long chain: every point is the previous one moved by a motor, and dragging the root moves them all. */
function dependencyChain(): BenchGraph {
  const rows: Row[] = [
    'P0 = point(-3, 0)',
    'C = point(0.2, 0.1)',
    'M = exp(-0.5 * 0.04 * C) * exp(0.5 * 0.01 * e01)',
  ]
  for (const index of range(300)) {
    rows.push(`P${index + 1} = M >>> P${index}`)
    if (index % 3 === 0) rows.push(`L${index} = P${index} & P${index + 1}`)
  }
  return {
    name: 'pga-dependency-chain',
    purpose: 'A chain of 300 dependent points and 100 lines, dragged by its root: every row is re-evaluated on each move.',
    inspiredBy: null,
    document: graph('pga-dependency-chain', 'pga', rows),
    gesture: { kind: 'drag', row: 'P0', frames: circling('P0', (x, y) => `point(${x}, ${y})`, -3, 0) },
  }
}

/** Long point lists made by `map`, and a grid as a list of lists. */
function pointLists(): BenchGraph {
  return {
    name: 'pga-point-lists',
    purpose: 'Point lists of 1,000 and 10,000 elements made by map, and a 61 × 61 grid as a list of lists, all moved by one slider.',
    inspiredBy: null,
    document: graph('pga-point-lists', 'pga', [
      { source: 'phase = 0.3', control: slider('0', 'tau') },
      'N = 1E+3',
      'spiral(s) = point((1 + 3 * s / N) * cos(5 * tau * s / N + phase), (1 + 3 * s / N) * sin(5 * tau * s / N + phase))',
      'curve = map(spiral, [0...N])',
      'K = 1E+4 - 1',
      'wave(s) = point(8 * s / K - 4, 0.5 * sin(40 * s / K + phase) - 3)',
      'dense = map(wave, [0...K])',
      'G = 60',
      'column(y) = point([0...G] * 0.1 - 3, y + 0.2 * sin(phase))',
      'grid = map(column, [0...G] * 0.1)',
    ]),
    gesture: { kind: 'slider', row: 'phase', frames: sweeping('phase', 0, 6.28) },
  }
}

/** Many motors applied to one dragged point, with products between their images. */
function rotorSandwiches(): BenchGraph {
  const rows: Row[] = ['X = point(1.5, 0.5)', 'O = point(0, 0)']
  for (const index of range(150)) {
    const angle = fixed((index + 1) * 0.041)
    const shift = fixed(index * 0.013)
    rows.push(
      `M${index} = exp(-0.5 * ${angle} * O) * exp(0.5 * (${shift} * e01 - ${shift} * e02))`,
      `X${index} = M${index} >>> X`,
    )
    if (index > 0) rows.push(`K${index} = (X${index - 1} & X${index}) ^ (O & X${index})`)
  }
  return {
    name: 'pga-rotor-sandwiches',
    purpose: '150 motors as products of exponentials, each applied to a dragged point, with joins and meets of the images.',
    inspiredBy: null,
    document: graph('pga-rotor-sandwiches', 'pga', rows),
    gesture: { kind: 'drag', row: 'X', frames: circling('X', (x, y) => `point(${x}, ${y})`, 1.5, 0.5) },
  }
}

/**
 * An animated slider over a sampled construction: each of the 201 samples
 * goes through a chain of user functions, and the slider reveals a prefix of
 * them. The shape of the cost follows the author's five-point conic graph.
 */
function sliderScene(): BenchGraph {
  return {
    name: 'pga-slider-trace',
    purpose: 'A slider drives a trace of 201 samples, each built through four nested user functions with exponentials, joins and meets.',
    inspiredBy: 'Conic_Five_Points (a slider over 200 samples through two pencils of lines)',
    document: graph('pga-slider-trace', 'pga', [
      'samples = 200',
      'u = [0...samples] * tau / samples',
      'Q = point(1.2, 0.4)',
      'H = point(-0.8, 1.1)',
      'base = Q & H',
      'turn(a) = exp(-0.5 * a * Q)',
      'arm(a) = turn(a) >>> base',
      'hinge(a) = arm(a) ^ (turn(2 * a) >>> (H & point(0, -1)))',
      'tip(a) = exp(-0.5 * 3 * a * normalize(hinge(a))) >>> H',
      'trace = tip(u)',
      'spokes = hinge(u) & tip(u)',
      { source: 't = 0.4', control: slider('0', '1', '0.01') },
      'n = samples * t - (samples * t) % 1',
      'trace[[0...n]]',
      'T = tip(t * tau)',
      'arm(t * tau)',
    ]),
    gesture: { kind: 'slider', row: 't', frames: sweeping('t', 0, 1) },
  }
}

/**
 * Sphere tracing over a signed distance field made of nested user functions:
 * the march iterates 30 steps, and a circle of 26 points is drawn at each
 * step. The shape of the cost follows the author's sphere-tracing graph, the
 * slowest reported (#368), at its slider's maximum.
 */
function sdfMarching(): BenchGraph {
  return {
    name: 'pga-sdf-marching',
    purpose: 'Sphere tracing in a field of nested user functions (a moved disk, a triangle, a ground line): 30 iterated steps, a 26-point circle at each, about 800 points.',
    inspiredBy: 'SPHERE_TRACING with n = 30 (the graph of the drag crash, #368)',
    document: graph('pga-sdf-marching', 'pga', [
      'ring = 25',
      'theta = [0...ring] * tau / ring',
      'n = 30',
      'J = [0...(n + 1) * (ring + 1) - 1]',
      'k = (J - J % (ring + 1)) / (ring + 1)',
      'c0 = point(0, 0)',
      'Dc = point(1.5, -1.2)',
      'D = exp(0.5 * (1.5 * e01 - 1.2 * e02)) * exp(-0.5 * 0.4 * c0)',
      'local(P) = ~D >>> P',
      'disk(P) = norm(local(P) & c0) - 1.1',
      'T1 = normalize(point(-3, 1) & point(-1, 3))',
      'T2 = normalize(point(-1, 3) & point(0, 0.5))',
      'T3 = normalize(point(0, 0.5) & point(-3, 1))',
      'side(L, P) = dual(L ^ P)',
      'triangle(P) = max(max(side(T1, P), side(T2, P)), side(T3, P))',
      'G = normalize(line(0.1, 1, 3.5))',
      'ground(P) = dual(G ^ P)',
      'field(P) = min(min(disk(P), triangle(P)), ground(P))',
      'O = point(-4, 2.5)',
      'dir = ipoint(2, -1)',
      'step(P) = P + field(P) * inormalize(dir)',
      'path = iterate(step, O, n)',
      'd = field(path)',
      'circles = exp(-0.5 * theta[J % (ring + 1)] * path[k]) >>> (path[k] + abs(d[k]) * inormalize(dir))',
      'O & dir',
    ]),
    gesture: { kind: 'drag', row: 'O', frames: circling('O', (x, y) => `point(${x}, ${y})`, -4, 2.5) },
  }
}

/** Many folders and annotations, half of them with KaTeX, around simple rows. */
function foldersAndNotes(): BenchGraph {
  const rows: Row[] = [{ source: 'a = 1', control: slider('0', '2') }]
  const folders: ExpressionFolder[] = []
  for (const chapter of range(10)) {
    const top = [`Chapter ${chapter + 1}`]
    folders.push({ path: top, collapsed: false })
    for (const section of range(5)) {
      const path = [...top, `Section ${section + 1}`]
      folders.push({ path, collapsed: false })
      for (const entry of range(6)) {
        const index = chapter * 30 + section * 6 + entry
        rows.push({
          note: true,
          folder: path,
          source: index % 2 === 0
            ? `**Step ${index}.** The vector $v_{${index}} = a\\,(\\cos ${index}\\,e_1 + \\sin ${index}\\,e_2)$ has norm $\\lVert v_{${index}} \\rVert = a$, and $\\int_0^{a} t\\,dt = \\frac{a^2}{2}$.`
            : `Step ${index}: a plain note without mathematics, a sentence long enough to wrap across the row.`,
        })
        rows.push({ folder: path, source: `v${index} = a * (${fixed(Math.cos(index))} * e1 + ${fixed(Math.sin(index))} * e2)` })
      }
    }
  }
  return {
    name: 'vga-folders-notes',
    purpose: '60 nested folders holding 300 annotations (half with KaTeX) and 300 vectors moved by one slider: render, load and autosave of an organized document.',
    inspiredBy: null,
    document: graph('vga-folders-notes', 'vga', rows, folders),
    gesture: { kind: 'slider', row: 'a', frames: sweeping('a', 0, 2) },
  }
}

export const BENCH_GRAPHS: readonly BenchGraph[] = [
  manyItems(),
  dependencyChain(),
  pointLists(),
  rotorSandwiches(),
  sliderScene(),
  sdfMarching(),
  foldersAndNotes(),
]

/** What bench/graphs/manifest.json records of each graph: its purpose, its size, and the gesture the benchmark replays. */
export function graphManifest() {
  return {
    note: 'Generated by `npm run bench:graphs` from bench/graphDefinitions.ts; do not edit by hand.',
    graphs: BENCH_GRAPHS.map(({ name, purpose, inspiredBy, document, gesture }) => ({
      file: `${name}.gamut.json`,
      purpose,
      inspiredBy,
      algebra: document.algebra.algebraId,
      rows: document.items.length,
      annotations: document.items.filter((item) => item.kind === 'annotation').length,
      folders: document.folders?.length ?? 0,
      gesture: { kind: gesture.kind, row: gesture.row, frames: gesture.frames.length },
    })),
  }
}
