import type { AlgebraRegistry } from '../algebra/registry'
import { evaluateAppearanceSources } from '../application/evaluateAppearanceSources'
import { evaluateDocument } from '../application/evaluateDocument'
import { fromCanonicalDocument, type CanonicalDocument } from '../document/canonicalDocument'
import { drawnAppearances } from '../document/expressionFolders'
import { declaredName } from '../language/declaredName'
import { appearanceKind } from '../geometry/interpretation'
import { collectRenderedPrimitives } from '../visualization/layout'
import type { Viewport2d } from '../visualization/viewport'

/** The size of a thumbnail, in CSS pixels; it scales with its card. */
export const THUMBNAIL_WIDTH = 240
export const THUMBNAIL_HEIGHT = 150
/** The canvas width the stored zoom of a document is meant for; a thumbnail scales it down. */
const REFERENCE_CANVAS_WIDTH = 720

export type Drawing = Readonly<{
  viewport: Viewport2d
  rendered: ReturnType<typeof collectRenderedPrimitives>
}> | null

function draw(document: CanonicalDocument, registry: AlgebraRegistry): Drawing {
  if (document.view.viewport.kind !== 'two-dimensional' || document.view.visualizerId === null) return null
  const restored = fromCanonicalDocument(document, {
    visualizerAvailable: (visualizerId) => registry.resolveVisualizer(visualizerId) !== null,
  }).document
  const resolution = registry.resolve(restored.algebra)
  const interpretation = registry.resolveInterpretation(restored.interpretation)
  if (resolution.status !== 'resolved' || interpretation.status !== 'resolved') return null
  const evaluated = evaluateDocument(restored, { engine: resolution.engine, interpretation: interpretation.interpretation })
  const kinds = new Map(evaluated.flatMap(({ item, evaluation }) => evaluation?.status === 'valid' && evaluation.valueType === 'single'
    ? [[item.id, appearanceKind(interpretation.interpretation, evaluation.entity)] as const]
    : []))
  const drawn = { ...restored, appearance: drawnAppearances(restored, kinds) }
  const sources = evaluateAppearanceSources(drawn, evaluated, resolution.engine, interpretation.interpretation)
  const rendered = collectRenderedPrimitives(evaluated, drawn.appearance, interpretation.interpretation, declaredName, sources, restored.view.display.labelsVisible)
  const { centerX, centerY, zoom } = document.view.viewport
  const stored: Viewport2d = {
    width: THUMBNAIL_WIDTH,
    height: THUMBNAIL_HEIGHT,
    centerX,
    centerY,
    pixelsPerUnit: zoom * THUMBNAIL_WIDTH / REFERENCE_CANVAS_WIDTH,
  }
  return { viewport: fitted(rendered) ?? stored, rendered }
}

/** Half the side of the smallest square a thumbnail frames, in scene units, so that one point is not enlarged without end. */
const MIN_HALF_SPAN = 1
/** The margin around the framed objects, as a share of the frame. */
const FRAME_MARGIN = 0.14

/**
 * The view that frames every bounded object of the scene (points, vectors,
 * areas, and point-list links), or null when there is none; unbounded lines
 * then show across it.
 */
function fitted(rendered: ReturnType<typeof collectRenderedPrimitives>): Viewport2d | null {
  const xs: number[] = []
  const ys: number[] = []
  const add = (point: Readonly<{ x: number; y: number }>) => {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return
    xs.push(point.x)
    ys.push(point.y)
  }
  for (const { primitive } of rendered.rendered) {
    if (primitive.kind === 'point-marker') add(primitive.point)
    else if (primitive.kind === 'point-pair') primitive.points.forEach(add)
    else if (primitive.kind === 'circle') {
      add({ x: primitive.centre.x - primitive.radius, y: primitive.centre.y - primitive.radius })
      add({ x: primitive.centre.x + primitive.radius, y: primitive.centre.y + primitive.radius })
    }
    else if (primitive.kind === 'oriented-segment') { add(primitive.start); add(primitive.end) }
    else if (primitive.kind === 'oriented-area') {
      if (primitive.shape.kind === 'parallelogram') primitive.shape.vertices.forEach(add)
      else {
        const { center, radius } = primitive.shape
        add({ x: center.x - radius, y: center.y - radius })
        add({ x: center.x + radius, y: center.y + radius })
      }
    }
  }
  for (const connection of rendered.connections)
    for (const link of connection.segments) if (link.kind === 'segment') { add(link.start); add(link.end) }
  if (xs.length === 0) return null
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const halfWidth = Math.max((maxX - minX) / 2, MIN_HALF_SPAN)
  const halfHeight = Math.max((maxY - minY) / 2, MIN_HALF_SPAN)
  const usable = 1 - 2 * FRAME_MARGIN
  return {
    width: THUMBNAIL_WIDTH,
    height: THUMBNAIL_HEIGHT,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    pixelsPerUnit: Math.min(THUMBNAIL_WIDTH * usable / (2 * halfWidth), THUMBNAIL_HEIGHT * usable / (2 * halfHeight)),
  }
}


/**
 * The drawings already made, for each registry and document. Documents of the
 * library and of a shared project are kept as the same objects while they do
 * not change, so that reopening the panel draws nothing again.
 */
const drawings = new WeakMap<AlgebraRegistry, WeakMap<CanonicalDocument, Drawing>>()

/** The drawing of a document, or undefined while it is not made. */
export function cachedDrawing(document: CanonicalDocument, registry: AlgebraRegistry): Drawing | undefined {
  return drawings.get(registry)?.get(document)
}

function drawingOf(document: CanonicalDocument, registry: AlgebraRegistry): Drawing {
  const cached = cachedDrawing(document, registry)
  if (cached !== undefined) return cached
  let drawing: Drawing
  try {
    drawing = draw(document, registry)
  } catch {
    drawing = null
  }
  let forRegistry = drawings.get(registry)
  if (!forRegistry) drawings.set(registry, forRegistry = new WeakMap())
  forRegistry.set(document, drawing)
  return drawing
}

type Job = Readonly<{ document: CanonicalDocument; registry: AlgebraRegistry; done: () => void }>

/** Thumbnails on screen, drawn in the order they appear, a few at a time between frames. */
const shownJobs: Job[] = []
/** Thumbnails prepared before they are shown, drawn one at a time when the page is idle. */
const preparedJobs: Job[] = []
/** The longest run of drawings between two frames, in milliseconds. */
const SLICE_MS = 12
let shownScheduled = false
let preparedScheduled = false

function drawShown() {
  shownScheduled = false
  const start = performance.now()
  while (shownJobs.length > 0 && performance.now() - start < SLICE_MS) {
    const job = shownJobs.shift()!
    drawingOf(job.document, job.registry)
    job.done()
  }
  schedule()
}

function drawPrepared() {
  preparedScheduled = false
  // Thumbnails on screen go first.
  if (shownJobs.length === 0) {
    const job = preparedJobs.shift()
    if (job) {
      drawingOf(job.document, job.registry)
      job.done()
    }
  }
  schedule()
}

function schedule() {
  if (shownJobs.length > 0 && !shownScheduled) {
    shownScheduled = true
    window.setTimeout(drawShown, 0)
  } else if (shownJobs.length === 0 && preparedJobs.length > 0 && !preparedScheduled) {
    preparedScheduled = true
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(drawPrepared, { timeout: 2000 })
    else window.setTimeout(drawPrepared, 50)
  }
}

function enqueue(queue: Job[], job: Job): () => void {
  queue.push(job)
  schedule()
  return () => {
    const index = queue.indexOf(job)
    if (index >= 0) queue.splice(index, 1)
  }
}

/**
 * Draws the thumbnails of documents ahead of time, while the page is idle,
 * so that the library shows them at once (a shared project, #428). Returns
 * a function that drops those not drawn yet.
 */
export function prepareSceneThumbnails(documents: readonly CanonicalDocument[], registry: AlgebraRegistry): () => void {
  const cancels = documents
    .filter((document) => cachedDrawing(document, registry) === undefined)
    .map((document) => enqueue(preparedJobs, { document, registry, done: () => {} }))
  return () => cancels.forEach((cancel) => cancel())
}

/** Draws a thumbnail on screen soon, in its turn; returns a function that drops it. */
export function requestDrawing(document: CanonicalDocument, registry: AlgebraRegistry, done: () => void): () => void {
  return enqueue(shownJobs, { document, registry, done })
}
