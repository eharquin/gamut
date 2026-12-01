// The work the application does for one document, outside React, stage by
// stage, as App.tsx chains it (#367). Each function mirrors one memo or one
// render-time computation of App.tsx, so that a headless benchmark measures
// what a drag move, a slider frame, a keystroke, a load or an autosave costs
// before any component renders.
import { createBuiltinAlgebraRegistry } from '../src/algebra/builtinAlgebras'
import type { AlgebraEngine } from '../src/algebra/algebraEngine'
import { evaluateAppearanceSources } from '../src/application/evaluateAppearanceSources'
import { evaluateDocument, type EvaluatedDocumentItem } from '../src/application/evaluateDocument'
import { evaluateScalarControl } from '../src/application/evaluateScalarControl'
import { dragTargets } from '../src/application/viewportManipulation'
import {
  fromCanonicalDocument,
  parseCanonicalDocument,
  type CanonicalDocument,
  serializeCanonicalDocument,
  toCanonicalDocument,
} from '../src/document/canonicalDocument'
import { comparableSource } from '../src/document/documentLibrary'
import type { ExpressionDocument } from '../src/document/expressionDocument'
import { drawnAppearances } from '../src/document/expressionFolders'
import type { AnyInterpretation } from '../src/geometry/interpretation'
import { declaredName } from '../src/language/declaredName'
import { directScalarEdit } from '../src/language/directScalarEdit'
import { parseDocumentExpression } from '../src/language/parseExpression'
import { resolveItemAppearance } from '../src/components/appearancePalette'
import { placeLabels } from '../src/visualization/labels'
import { collectRenderedPrimitives } from '../src/visualization/layout'
import { labelPlacementInputs, layoutScene } from '../src/visualization/sceneLayout'
import type { Viewport2d } from '../src/visualization/viewport'

const registry = createBuiltinAlgebraRegistry()

/** The canvas a benchmark lays the scene out on, in CSS pixels: a desktop window less the expression panel. */
export const BENCH_CANVAS = { width: 1200, height: 800 } as const

export type LoadedGraph = Readonly<{
  document: ExpressionDocument
  engine: AlgebraEngine
  interpretation: AnyInterpretation
  viewport: Viewport2d
}>

/** Reads a stored graph as the application restores it: parse, migrate, validate, restore. */
export function loadGraph(source: string): LoadedGraph {
  const canonical = parseCanonicalDocument(source)
  const { document } = fromCanonicalDocument(canonical, {
    visualizerAvailable: (visualizerId) => registry.resolveVisualizer(visualizerId) !== null,
  })
  const algebra = registry.resolve(document.algebra)
  if (algebra.status !== 'resolved') throw new Error(`${algebra.code}: ${algebra.message}`)
  const interpretation = registry.resolveInterpretation(document.interpretation)
  if (interpretation.status !== 'resolved') throw new Error(`${interpretation.code}: ${interpretation.message}`)
  const stored = document.view.viewport
  const viewport: Viewport2d = stored.kind === 'two-dimensional'
    ? { ...BENCH_CANVAS, centerX: stored.centerX, centerY: stored.centerY, pixelsPerUnit: stored.zoom }
    : { ...BENCH_CANVAS, centerX: 0, centerY: 0, pixelsPerUnit: 72 }
  return { document, engine: algebra.engine, interpretation: interpretation.interpretation, viewport }
}

/** Parses every row once, as the evaluation does before it orders the rows. */
export function parseRows(document: ExpressionDocument): number {
  let parsed = 0
  for (const item of document.items) {
    if (item.kind === 'annotation' || item.source.trim() === '') continue
    if (parseDocumentExpression(item.source).ok) parsed += 1
  }
  return parsed
}

export function evaluate(
  graph: LoadedGraph,
  document = graph.document,
  previous?: readonly EvaluatedDocumentItem[],
): readonly EvaluatedDocumentItem[] {
  return evaluateDocument(document, { engine: graph.engine, interpretation: graph.interpretation }, previous)
}

export type SceneWork = Readonly<{
  primitives: number
  connections: number
  labels: number
  movableRows: number
}>

/**
 * Everything App.tsx derives from an evaluated document before it renders:
 * slider bounds, folder appearances, appearance sources, resolved styles,
 * render primitives, drag targets, the laid-out scene, and label placement
 * with the cache key `useLabelPlacement` builds on every render.
 */
export function deriveScene(
  graph: LoadedGraph,
  evaluated: readonly EvaluatedDocumentItem[],
  document = graph.document,
): SceneWork {
  const { engine, interpretation, viewport } = graph
  for (const { item } of evaluated) {
    if (item.control) evaluateScalarControl(item.control, evaluated, engine, directScalarEdit(item.source)?.value ?? null)
  }
  const appearance = drawnAppearances(document)
  const drawn = appearance === document.appearance ? document : { ...document, appearance }
  const sources = evaluateAppearanceSources(drawn, evaluated, engine, interpretation)
  for (const { item, evaluation } of evaluated) {
    const kind = evaluation?.status === 'valid'
      ? evaluation.valueType === 'list' ? 'List' : interpretation.describe(evaluation.entity)
      : 'Object'
    resolveItemAppearance(document.appearance[item.id], kind, declaredName(item.source))
  }
  const { rendered, connections } = collectRenderedPrimitives(
    evaluated, drawn.appearance, interpretation, declaredName, sources, document.view.display.labelsVisible,
  )
  const targets = dragTargets({
    document,
    evaluatedItems: evaluated,
    interpretation,
    tuple: engine.tuple ?? null,
    pixelsPerUnit: viewport.pixelsPerUnit,
  })
  // Each row asks whether a drag could move it (ExpressionRow's draggable toggle).
  let movableRows = 0
  for (const { item, evaluation } of evaluated) {
    if (evaluation?.status === 'valid' && evaluation.valueType === 'single' && evaluation.primitive !== null &&
      targets.draggableByConstruction(item, evaluation.entity)) movableRows += 1
  }
  // Each glyph asks whether its element is an item, then whether its handles
  // move it, finding the item by a linear search as App.tsx's `itemOf` does.
  const itemOf = (id: string) => document.items.find((candidate) => candidate.id === id)
  for (const { id, entity } of rendered) {
    const item = itemOf(id)
    if (item) {
      targets.headMovable(item, entity)
      targets.baseMovable(item, entity)
    }
  }
  const scale = document.view.display.objectScale * 1.5
  const scene = layoutScene(rendered, connections, viewport, scale)
  const { requests, obstacles, areas } = labelPlacementInputs(scene, rendered, viewport, scale)
  // useLabelPlacement keys its cache on this string, built on every render.
  JSON.stringify([requests, obstacles, areas, document.view.display.objectScale])
  const placed = requests.length === 0 ? new Map() : placeLabels(requests, obstacles, document.view.display.objectScale, areas)
  return {
    primitives: rendered.length,
    connections: connections.length,
    labels: placed.size,
    movableRows,
  }
}

/** What the autosave writes after an edit: the canonical document and its JSON. */
export function serialize(graph: LoadedGraph, document = graph.document): string {
  return serializeCanonicalDocument(toCanonicalDocument(document, 'system'))
}

/** The document with one row's source replaced, as a drag move or a slider frame writes it. */
export function withSource(document: ExpressionDocument, name: string, source: string): ExpressionDocument {
  const index = document.items.findIndex((item) => item.kind !== 'annotation' && declaredName(item.source) === name)
  if (index < 0) throw new Error(`No row declares “${name}”.`)
  const items = document.items.slice()
  items[index] = { ...items[index], source }
  return { ...document, items }
}

/** The revision a library graph was opened at, as useLibrarySession keeps it. */
export function savedRevision(graph: LoadedGraph): CanonicalDocument {
  return toCanonicalDocument(graph.document, 'system')
}

/**
 * Whether a graph bound to the library has unsaved changes, as
 * useLibrarySession computes it once per change: the canonical document of
 * the open graph, and both it and the saved revision serialized to compare.
 * A graph that is not in the library skips this.
 */
export function unsavedChanges(document: ExpressionDocument, saved: CanonicalDocument): boolean {
  return comparableSource(toCanonicalDocument(document, 'system')) !== comparableSource(saved)
}

export type FrameWork = SceneWork & Readonly<{ unsavedChanges: boolean; evaluated: readonly EvaluatedDocumentItem[] }>

/**
 * One frame of a gesture outside React, for a graph bound to the library, as
 * the browser protocol opens them: the edited document evaluated, its scene
 * derived, its unsaved changes checked, and the document saved, since
 * useAutosave writes it synchronously after every change, drag moves and
 * slider frames included. Evaluation reuses the previous frame's, as the
 * application does (#392).
 */
export function frame(
  graph: LoadedGraph,
  document: ExpressionDocument,
  saved: CanonicalDocument,
  previous?: readonly EvaluatedDocumentItem[],
): FrameWork {
  const evaluated = evaluate(graph, document, previous)
  const work = deriveScene(graph, evaluated, document)
  const unsaved = unsavedChanges(document, saved)
  serialize(graph, document)
  return { ...work, unsavedChanges: unsaved, evaluated }
}
