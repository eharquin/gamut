import { useRef } from 'react'
import { OptionsPopover, SwitchRow } from './OptionsPopover'
import { MAX_OBJECT_SCALE, MIN_OBJECT_SCALE, type DisplaySettings } from './SettingsMenu'
import { GamutIcon } from './icons/GamutIcon'

type CanvasMenuProps = Readonly<{
  display: DisplaySettings
  onDisplayChange(change: Partial<DisplaySettings>): void
  viewportLocked: boolean
  onViewportLockChange(): void
}>

/**
 * The options of the canvas, behind the wrench of its toolbar (#540): what it
 * draws and whether its view is locked. They are saved with the graph, where
 * the header's Settings hold those of the interface.
 */
export function CanvasMenu({ display, onDisplayChange, viewportLocked, onViewportLockChange }: CanvasMenuProps) {
  const firstControlRef = useRef<HTMLInputElement>(null)
  return (
    <OptionsPopover
      label="Canvas options"
      className="canvas-options"
      firstControlRef={firstControlRef}
      icon={
        // The grid of the canvas (#542).
        <GamutIcon name="canvas-options" />
      }
    >
      <section className="settings-section">
        <h3>Display</h3>
        <SwitchRow
          label="Grid"
          checked={display.gridVisible}
          inputRef={firstControlRef}
          onChange={(gridVisible) => onDisplayChange({ gridVisible })}
        />
        <SwitchRow
          label="Axes and axis names"
          checked={display.axisLabelsVisible}
          onChange={(axisLabelsVisible) => onDisplayChange({ axisLabelsVisible })}
        />
        <SwitchRow
          label="Graduations"
          checked={display.graduationsVisible}
          onChange={(graduationsVisible) => onDisplayChange({ graduationsVisible })}
        />
        <label className="settings-row settings-row-slider">
          <span className="settings-row-label">Object size</span>
          <input
            type="range"
            aria-label="Object scale"
            min={MIN_OBJECT_SCALE}
            max={MAX_OBJECT_SCALE}
            step="0.25"
            value={display.objectScale}
            onChange={(event) =>
              onDisplayChange({
                objectScale: Math.max(
                  MIN_OBJECT_SCALE,
                  Math.min(MAX_OBJECT_SCALE, Number(event.target.value) || 1),
                ),
              })
            }
          />
          <output className="settings-slider-value">
            {display.objectScale.toFixed(2)}×
          </output>
        </label>
      </section>
      <section className="settings-section">
        <h3>View</h3>
        {/* Pan and zoom are off while locked; the view is saved with the graph (#521). */}
        <SwitchRow label="Lock viewport" checked={viewportLocked} onChange={onViewportLockChange} />
      </section>
    </OptionsPopover>
  )
}
