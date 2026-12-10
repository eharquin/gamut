import type { ReactElement } from 'react'
import type { InterpretedEntity, Point2d } from '../geometry/interpretation'
import {
  CircleGlyph,
  DirectionMarkerGlyph,
  LineAtInfinityGlyph,
  OrientedAreaGlyph,
  OrientedSegmentGlyph,
  PointListConnectionGlyph,
  PointListMarkersGlyph,
  PointMarkerGlyph,
  PointPairGlyph,
  UnboundedLineGlyph,
  type HandleController,
} from './glyphs'
import type { PlacedLabel } from './labels'
import { layoutLineSelection, layoutPointListConnection, layoutPointListFill, lineOrientationTicks, orientationTickSpacing } from './layout'
import { GROUPED_POINT_LIST_MINIMUM } from './pointShapePath'
import { ownerOf, type SceneLayout } from './sceneLayout'
import type { Viewport2d } from './viewport'

/**
 * What the reader may do with the object a rendered element draws. Each
 * answer is false for an element that is no item of the document; the glyphs
 * ask `present` first, so the others run only when they did before.
 */
export type GlyphMovability = Readonly<{
  present(id: string): boolean
  head(id: string, entity: InterpretedEntity): boolean
  base(id: string, entity: InterpretedEntity): boolean
  line(id: string, entity: InterpretedEntity): boolean
  radius(id: string, entity: InterpretedEntity): boolean
}>

export type SceneGlyphsProps = Readonly<{
  scene: SceneLayout
  viewport: Viewport2d
  /** The scale objects are drawn at. */
  scale: number
  placedLabel: (id: string) => PlacedLabel | null
  movability: GlyphMovability
  controller: HandleController
  selectedObjectId: string | null
  selectedLine: Readonly<{ itemId: string; anchor: Point2d }> | null
}>

/**
 * The glyphs of a laid-out scene, one per rendered element (#173). The
 * glyphs of the selected object are drawn after all others, so that its
 * handles are on top where handles coincide (#100). Keys are item ids, list
 * element ids `id:index`, or `connection-id` for a list's links.
 */
export function SceneGlyphs({
  scene, viewport, scale, placedLabel, movability, controller, selectedObjectId, selectedLine,
}: SceneGlyphsProps) {
  const raiseSelectedGlyphs = (glyphs: readonly ReactElement[]): readonly ReactElement[] => {
    if (selectedObjectId === null) return glyphs
    const owned = (glyph: ReactElement) =>
      ownerOf(String(glyph.key).replace(/^connection-/, '')) === selectedObjectId
    return [...glyphs.filter((glyph) => !owned(glyph)), ...glyphs.filter(owned)]
  }
  // The scene draws at most about 1,000 orientation ticks (#440).
  const tickSpacing = orientationTickSpacing(scene.lines)
  return <>{
      raiseSelectedGlyphs([
        ...scene.vectors.map(({ id, primitive, entity, layout, color, strokeStyle, strokeWidth, pointSize, opacity, labelOpacity }) => {
          const present = movability.present(id)
          return <OrientedSegmentGlyph
            key={id}
            id={id}
            primitive={primitive}
            layout={layout}
            color={color}
            label={placedLabel(id)}
            scale={scale}
            itemPresent={present}
            headMovable={present && movability.head(id, entity)}
            baseMovable={present && movability.base(id, entity)}
            controller={controller}
            strokeStyle={strokeStyle}
            strokeWidth={strokeWidth}
            pointSize={pointSize}
            opacity={opacity}
            labelOpacity={labelOpacity}
          />
        }),
        ...scene.areas.map(({ id, primitive, entity, layout, color, borderVisible, orientationVisible, strokeStyle, strokeWidth, opacity, labelOpacity }) => {
          const present = movability.present(id)
          return <OrientedAreaGlyph
            key={id}
            id={id}
            primitive={primitive}
            layout={layout}
            color={color}
            label={placedLabel(id)}
            scale={scale}
            borderVisible={borderVisible}
            orientationVisible={orientationVisible}
            itemPresent={present}
            baseMovable={present && movability.base(id, entity)}
            controller={controller}
            strokeStyle={strokeStyle}
            strokeWidth={strokeWidth}
            opacity={opacity}
            labelOpacity={labelOpacity}
          />
        }),
        ...scene.lines.map(({ id, primitive, entity, layout, color, orientationVisible, strokeStyle, strokeWidth, opacity, labelOpacity }) => {
          const present = movability.present(id)
          const selection = selectedLine?.itemId === id
            ? layoutLineSelection(primitive, selectedLine.anchor, viewport, scale)
            : null
          return <UnboundedLineGlyph
            key={id}
            id={id}
            primitive={primitive}
            layout={layout}
            color={color}
            label={placedLabel(id)}
            scale={scale}
            itemPresent={present}
            movable={present && movability.line(id, entity)}
            orientationVisible={orientationVisible}
            orientationTicks={lineOrientationTicks(primitive, layout, scale, tickSpacing)}
            selection={selection}
            controller={controller}
            strokeStyle={strokeStyle}
            strokeWidth={strokeWidth}
            opacity={opacity}
            labelOpacity={labelOpacity}
          />
        }),
        ...scene.circles.map(({ id, primitive, entity, layout, color, strokeStyle, strokeWidth, opacity, labelOpacity }) => {
          const present = movability.present(id)
          return <CircleGlyph
            key={id}
            id={id}
            itemPresent={present}
            baseMovable={present && movability.base(id, entity)}
            radiusMovable={present && movability.radius(id, entity)}
            controller={controller}
            primitive={primitive}
            layout={layout}
            color={color}
            label={placedLabel(id)}
            scale={scale}
            strokeStyle={strokeStyle}
            strokeWidth={strokeWidth}
            opacity={opacity}
            labelOpacity={labelOpacity}
          />
        }),
        ...scene.infinity.map(({ id, primitive, layout, color, opacity, labelOpacity }) => (
          <LineAtInfinityGlyph key={id} accessibleName={primitive.accessibleName} layout={layout} color={color} label={placedLabel(id)} scale={scale} opacity={opacity} labelOpacity={labelOpacity} />
        )),
        ...scene.idealPoints.map(({ id, primitive, entity, arrow, marker, color, strokeStyle, strokeWidth, pointSize, opacity, labelOpacity }) => {
          const present = movability.present(id)
          return <g key={id}>
            {marker && <DirectionMarkerGlyph
              accessibleName={primitive.accessibleName}
              layout={marker}
              color={color}
              label={arrow ? null : placedLabel(id)}
              scale={scale}
              opacity={opacity}
              labelOpacity={labelOpacity}
            />}
            {arrow && <OrientedSegmentGlyph
              id={id}
              primitive={{ kind: 'oriented-segment', start: primitive.position, end: {
                x: primitive.position.x + primitive.direction.x * primitive.magnitude,
                y: primitive.position.y + primitive.direction.y * primitive.magnitude,
              }, accessibleName: primitive.accessibleName }}
              layout={arrow}
              color={color}
              label={placedLabel(id)}
              scale={scale}
              itemPresent={present}
              headMovable={present && movability.head(id, entity)}
              baseMovable={present && movability.base(id, entity)}
              controller={controller}
              strokeStyle={strokeStyle}
              strokeWidth={strokeWidth}
              pointSize={pointSize}
              opacity={opacity}
              labelOpacity={labelOpacity}
            />}
          </g>
        }),
        ...scene.connections.map(({ id, segments, fill, fillOpacity, color, opacity, strokeStyle, strokeWidth }) => (
          <PointListConnectionGlyph
            key={`connection-${id}`}
            path={layoutPointListConnection(segments, viewport)}
            fillPath={fill ? layoutPointListFill(fill, viewport) : null}
            fillOpacity={fillOpacity}
            color={color}
            scale={scale}
            opacity={opacity}
            strokeStyle={strokeStyle}
            strokeWidth={strokeWidth}
          />
        )),
        ...scene.pointPairs.map(({ id, primitive, points, color, markerVisible, opacity, labelOpacity, pointStyle, pointSize }) => (
          <PointPairGlyph
            key={id}
            primitive={primitive}
            points={points}
            color={color}
            label={placedLabel(id)}
            scale={scale}
            markerVisible={markerVisible}
            opacity={opacity}
            labelOpacity={labelOpacity}
            pointStyle={pointStyle}
            pointSize={pointSize}
          />
        )),
        ...scene.points.flatMap((entry, index) => {
          const { id, primitive, entity, point, color, markerVisible, opacity, labelOpacity, pointStyle, pointSize } = entry
          // A long list's plain markers are one path, drawn where its first point was.
          const group = groupOf(scene.points, index)
          if (group === 'skip') return []
          if (group) {
            return [<PointListMarkersGlyph
              key={`${group.key}:markers`}
              id={group.ownerId}
              points={group.points}
              color={color}
              scale={scale}
              pointStyle={pointStyle}
              pointSize={pointSize}
              accessibleName={`${listName(primitive.accessibleName)}, ${group.points.length} points`}
            />]
          }
          const present = movability.present(id)
          return [<PointMarkerGlyph
            key={id}
            id={id}
            primitive={primitive}
            point={point}
            color={color}
            label={placedLabel(id)}
            scale={scale}
            itemPresent={present}
            movable={present && movability.base(id, entity)}
            markerVisible={markerVisible}
            controller={controller}
            opacity={opacity}
            labelOpacity={labelOpacity}
            pointStyle={pointStyle}
            pointSize={pointSize}
          />]
        }),
      ])
  }</>
}

type ScenePoint = SceneLayout['points'][number]

const plainListMarker = (entry: ScenePoint) =>
  entry.ownerId !== entry.id && entry.markerVisible !== false &&
  (entry.opacity === null || entry.opacity === undefined || entry.opacity === 1)

const groupCache = new WeakMap<readonly ScenePoint[], ReadonlySet<string>>()

/** The lists whose points are drawn as one path, by owner. */
function groupedOwners(points: readonly ScenePoint[]): ReadonlySet<string> {
  const cached = groupCache.get(points)
  if (cached) return cached
  const counts = new Map<string, number>()
  for (const entry of points) {
    if (plainListMarker(entry)) counts.set(entry.ownerId, (counts.get(entry.ownerId) ?? 0) + 1)
  }
  const owners = new Set([...counts].flatMap(([owner, count]) => count >= GROUPED_POINT_LIST_MINIMUM ? [owner] : []))
  groupCache.set(points, owners)
  return owners
}

const groupsCache = new WeakMap<readonly ScenePoint[], ReadonlyMap<number, Readonly<{ ownerId: string; key: string; points: readonly Point2d[] }> | 'skip'>>()

/**
 * For the point at `index`: the group it starts, `'skip'` if an earlier
 * point already drew its group, or null if it is drawn on its own. A list
 * colored element by element (#415) has one group per color.
 */
function groupOf(points: readonly ScenePoint[], index: number) {
  let groups = groupsCache.get(points)
  if (!groups) {
    const owners = groupedOwners(points)
    const starts = new Map<string, { ownerId: string; key: string; points: Point2d[] }>()
    const byIndex = new Map<number, Readonly<{ ownerId: string; key: string; points: readonly Point2d[] }> | 'skip'>()
    const colorsOf = new Map<string, number>()
    points.forEach((entry, at) => {
      if (!plainListMarker(entry) || !owners.has(entry.ownerId)) return
      const groupKey = `${entry.ownerId}\u0000${entry.color}`
      const group = starts.get(groupKey)
      if (group) {
        group.points.push(entry.point)
        byIndex.set(at, 'skip')
      } else {
        // The first color of a list keeps the key it always had.
        const rank = colorsOf.get(entry.ownerId) ?? 0
        colorsOf.set(entry.ownerId, rank + 1)
        const started = { ownerId: entry.ownerId, key: rank === 0 ? entry.ownerId : `${entry.ownerId}:${rank}`, points: [entry.point] }
        starts.set(groupKey, started)
        byIndex.set(at, started)
      }
    })
    groups = byIndex
    groupsCache.set(points, groups)
  }
  return groups.get(index) ?? null
}

/** `P` from an element's accessible name `P[3]` or `P[1][2]`. */
const listName = (elementName: string) => elementName.replace(/(\[\d+\])+$/, '')
