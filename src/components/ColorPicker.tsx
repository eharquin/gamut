import { useEffect, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { colorFrom, cssColor, type ColorFunctionName } from '../domain/color'

const TAU = 2 * Math.PI
/** Hue samples of a hue track: enough stops for the six sectors to read as smooth. */
const HUE_STOPS = 12
/** Pixels of the drawn saturation area; the canvas is scaled up by CSS. */
const AREA_WIDTH = 96
const AREA_HEIGHT = 56

type ColorPickerProps = Readonly<{
  space: ColorFunctionName
  /** The three components in `space`, as written; the hue may lie outside [0, 2π). */
  components: readonly [number, number, number]
  /** The label of each component, as the menu names them. */
  names: readonly [string, string, string]
  /** Why the picker cannot write the row, or null when it can. */
  disabledBecause: string | null
  onChange(components: readonly [number, number, number]): void
}>

const wrapHue = (hue: number) => ((hue % TAU) + TAU) % TAU
const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** The CSS colour of components in a space, or a neutral grey when they make none. */
function swatch(space: ColorFunctionName, components: readonly number[]): string {
  const color = colorFrom(space, components)
  return color.ok ? cssColor(color.color) : 'rgb(128 128 128)'
}

/** A track showing the colour along one component, the two others held. */
function trackGradient(space: ColorFunctionName, components: readonly number[], index: number): string {
  const hue = space !== 'rgb' && index === 0
  const count = hue ? HUE_STOPS : 2
  const stops = Array.from({ length: count + 1 }, (_, step) => {
    const at = step / count
    const next = [...components]
    next[index] = hue ? at * TAU : at
    return `${swatch(space, next)} ${(at * 100).toFixed(1)}%`
  })
  return `linear-gradient(to right, ${stops.join(', ')})`
}

/**
 * A colour picker for one space (#381): for `hsv` and `hsl`, an area of
 * saturation (across) and value or lightness (up) in the current hue, for a
 * pointer; and for every space, one slider per component on a track of the
 * colours it reaches, which the keyboard also drives.
 */
export function ColorPicker({ space, components, names, disabledBecause, onChange }: ColorPickerProps) {
  const disabled = disabledBecause !== null
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [first, second, third] = components
  const hue = space === 'rgb' ? 0 : first

  // Redraw the area when the hue changes; saturation and value only move the marker.
  useEffect(() => {
    const canvas = canvasRef.current
    const context = space === 'rgb' ? null : canvas?.getContext('2d')
    if (!canvas || !context) return
    const image = context.createImageData(AREA_WIDTH, AREA_HEIGHT)
    for (let y = 0; y < AREA_HEIGHT; y += 1) {
      for (let x = 0; x < AREA_WIDTH; x += 1) {
        const color = colorFrom(space, [hue, x / (AREA_WIDTH - 1), 1 - y / (AREA_HEIGHT - 1)])
        if (!color.ok) continue
        const offset = (y * AREA_WIDTH + x) * 4
        image.data[offset] = Math.round(color.color.red * 255)
        image.data[offset + 1] = Math.round(color.color.green * 255)
        image.data[offset + 2] = Math.round(color.color.blue * 255)
        image.data[offset + 3] = 255
      }
    }
    context.putImageData(image, 0, 0)
  }, [space, hue])

  const pickInArea = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width === 0 || box.height === 0) return
    const across = clamp01((event.clientX - box.left) / box.width)
    const up = clamp01(1 - (event.clientY - box.top) / box.height)
    onChange([first, across, up])
  }

  const change = (index: number, value: number) => {
    const next: [number, number, number] = [first, second, third]
    next[index] = value
    onChange(next)
  }

  return (
    <fieldset className="color-picker" disabled={disabled} title={disabledBecause ?? undefined}>
      <legend className="visually-hidden">{`Pick the colour in ${space}`}</legend>
      {space !== 'rgb' && (
        // The pointer's shortcut to the second and third sliders, which the keyboard uses instead.
        <div
          className="color-picker-area"
          aria-hidden="true"
          onPointerDown={disabled ? undefined : (event) => {
            event.currentTarget.setPointerCapture(event.pointerId)
            pickInArea(event)
          }}
          onPointerMove={disabled ? undefined : (event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) pickInArea(event)
          }}
        >
          <canvas ref={canvasRef} width={AREA_WIDTH} height={AREA_HEIGHT} />
          <span
            className="color-picker-marker"
            style={{
              left: `${clamp01(second) * 100}%`,
              top: `${(1 - clamp01(third)) * 100}%`,
              backgroundColor: swatch(space, components),
            }}
          />
        </div>
      )}
      {components.map((value, index) => {
        const isHue = space !== 'rgb' && index === 0
        return (
          <label key={names[index]} className="color-picker-channel">
            <span>{names[index]}</span>
            <input
              type="range"
              min={0}
              max={isHue ? TAU : 1}
              step={isHue ? TAU / 360 : 0.01}
              value={isHue ? wrapHue(value) : clamp01(value)}
              style={{ '--color-picker-track': trackGradient(space, components, index) } as CSSProperties}
              onChange={(event) => change(index, Number(event.currentTarget.value))}
            />
          </label>
        )
      })}
    </fieldset>
  )
}
