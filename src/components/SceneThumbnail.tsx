import { memo, useEffect, useReducer } from 'react'
import type { AlgebraRegistry } from '../algebra/registry'
import type { CanonicalDocument } from '../document/canonicalDocument'
import {
  layoutOrientedArea,
  layoutOrientedSegment,
  layoutPointListFill,
  layoutUnboundedLine,
  type RenderedPrimitive,
} from '../visualization/layout'
import { toScreen } from '../visualization/viewport'
import { cachedDrawing, requestDrawing, THUMBNAIL_HEIGHT, THUMBNAIL_WIDTH } from './sceneThumbnailDrawing'

/** Objects are drawn smaller than on the canvas, so that a small scene stays legible. */
const OBJECT_SCALE = 0.6

type SceneThumbnailProps = Readonly<{
  document: CanonicalDocument
  registry: AlgebraRegistry
}>

const dash = (style: RenderedPrimitive['strokeStyle']) => style === 'dashed' ? '6 4' : style === 'dotted' ? '1.5 3' : undefined

/**
 * A small drawing of a scene for the library gallery (STORE-014): its points,
 * vectors, lines, areas, and connected point lists in their colors, without
 * labels, handles, or interaction, framed on its bounded objects. A document without a canvas, or that
 * cannot be evaluated, shows an empty frame. Decorative: the card names the
 * scene.
 *
 * Evaluating a scene can take tens of milliseconds, so the library opens
 * first, with empty frames, and the drawings follow a few at a time.
 *
 * A drawing is painted in its graph's theme, which opening the graph applies,
 * not in the interface's (#568).
 */
export const SceneThumbnail = memo(function SceneThumbnail({ document, registry }: SceneThumbnailProps) {
  const [, drawn] = useReducer((count: number) => count + 1, 0)
  const drawing = cachedDrawing(document, registry)
  const pending = drawing === undefined
  useEffect(() => pending ? requestDrawing(document, registry, drawn) : undefined, [document, registry, pending])
  const viewport = drawing?.viewport
  const origin = viewport ? toScreen(viewport, { x: 0, y: 0 }) : null
  return (
    <svg
      className={`scene-thumbnail is-${document.view.display.theme}`}
      data-pending={pending || undefined}
      viewBox={`0 0 ${THUMBNAIL_WIDTH} ${THUMBNAIL_HEIGHT}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      {origin && <>
        <line className="scene-thumbnail-axis" x1="0" y1={origin.y} x2={THUMBNAIL_WIDTH} y2={origin.y} />
        <line className="scene-thumbnail-axis" x1={origin.x} y1="0" x2={origin.x} y2={THUMBNAIL_HEIGHT} />
      </>}
      {drawing && viewport && <>
        {drawing.rendered.rendered.map((entry) => {
          if (entry.primitive.kind !== 'oriented-area') return null
          const layout = layoutOrientedArea(entry.primitive, viewport, entry.bivectorShape)
          return <path key={`area-${entry.id}`} d={layout.path} fill={entry.color} fillOpacity={0.25 * (entry.opacity ?? 1)}
            stroke={entry.borderVisible ? entry.color : 'none'} strokeOpacity={entry.opacity ?? 1} />
        })}
        {drawing.rendered.connections.map((connection) => connection.fill && (
          <path key={`fill-${connection.id}`} d={layoutPointListFill(connection.fill, viewport)}
            fill={connection.color} fillOpacity={connection.fillOpacity * (connection.opacity ?? 1)} stroke="none" />
        ))}
        {drawing.rendered.connections.map((connection) => connection.segments.map((segment, index) => {
          if (segment.kind !== 'segment') return null
          const start = toScreen(viewport, segment.start)
          const end = toScreen(viewport, segment.end)
          return <line key={`link-${connection.id}-${index}`} x1={start.x} y1={start.y} x2={end.x} y2={end.y}
            stroke={connection.color} strokeOpacity={connection.opacity ?? 1} strokeWidth={1.5}
            strokeDasharray={dash(connection.strokeStyle)} />
        }))}
        {drawing.rendered.rendered.map((entry) => {
          const opacity = entry.opacity ?? 1
          if (entry.primitive.kind === 'unbounded-line') {
            const layout = layoutUnboundedLine(entry.primitive, viewport)
            if (!layout) return null
            return <line key={`line-${entry.id}`} x1={layout.start.x} y1={layout.start.y} x2={layout.end.x} y2={layout.end.y}
              stroke={entry.color} strokeOpacity={opacity} strokeWidth={1.5} strokeDasharray={dash(entry.strokeStyle)} />
          }
          if (entry.primitive.kind === 'circle') {
            const center = toScreen(viewport, entry.primitive.centre)
            const style = entry.primitive.imaginary && entry.strokeStyle === 'solid' ? 'dashed' : entry.strokeStyle
            return <circle key={`circle-${entry.id}`} cx={center.x} cy={center.y} r={entry.primitive.radius * viewport.pixelsPerUnit}
              fill="none" stroke={entry.color} strokeOpacity={opacity} strokeWidth={1.5} strokeDasharray={dash(style)} />
          }
          if (entry.primitive.kind === 'oriented-segment') {
            const layout = layoutOrientedSegment(entry.primitive, viewport, OBJECT_SCALE)
            return (
              <g key={`segment-${entry.id}`} opacity={opacity}>
                <line x1={layout.start.x} y1={layout.start.y} x2={layout.shaftEnd.x} y2={layout.shaftEnd.y}
                  stroke={entry.color} strokeWidth={1.8} strokeDasharray={dash(entry.strokeStyle)} />
                {layout.arrowPoints && <polygon points={layout.arrowPoints} fill={entry.color} />}
              </g>
            )
          }
          return null
        })}
        {drawing.rendered.rendered.map((entry) => {
          if (!entry.markerVisible) return null
          if (entry.primitive.kind === 'point-pair') {
            const imaginary = entry.primitive.imaginary
            return <g key={`pair-${entry.id}`}>{entry.primitive.points.map((at, index) => {
              const point = toScreen(viewport, at)
              return <circle key={index} cx={point.x} cy={point.y} r={2.6}
                fill={imaginary ? 'none' : entry.color} stroke={imaginary ? entry.color : 'none'}
                fillOpacity={entry.opacity ?? 1} strokeOpacity={entry.opacity ?? 1} />
            })}</g>
          }
          if (entry.primitive.kind !== 'point-marker') return null
          const point = toScreen(viewport, entry.primitive.point)
          return <circle key={`point-${entry.id}`} cx={point.x} cy={point.y} r={2.6}
            fill={entry.color} fillOpacity={entry.opacity ?? 1} />
        })}
      </>}
    </svg>
  )
})
