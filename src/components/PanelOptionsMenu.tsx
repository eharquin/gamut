import { useRef } from 'react'
import { MAX_DECIMAL_PLACES, MIN_DECIMAL_PLACES } from '../presentation/formatNumber'
import { OptionsPopover, SwitchRow } from './OptionsPopover'
import type { DisplaySettings, PanelStyle } from './SettingsMenu'
import { GamutIcon } from './icons/GamutIcon'

type PanelOptionsMenuProps = Readonly<{
  display: DisplaySettings
  onDisplayChange(change: Partial<DisplaySettings>): void
  /** How the rows are drawn: plain lines, or cards on a grey ground. */
  panelStyle: PanelStyle
  onPanelStyleChange(style: PanelStyle): void
}>

/**
 * The options of the expression panel, in its toolbar: how the values of the
 * rows are written, and how the rows are drawn. The canvas and the interface
 * keep theirs in the header's Settings.
 */
export function PanelOptionsMenu({ display, onDisplayChange, panelStyle, onPanelStyleChange }: PanelOptionsMenuProps) {
  const firstControlRef = useRef<HTMLInputElement>(null)
  return (
    <OptionsPopover
      label="Panel options"
      className="panel-options"
      firstControlRef={firstControlRef}
      icon={
        // Two sliders (#542).
        <GamutIcon name="panel-options" />
      }
    >
      <section className="settings-section">
        <h3>Values</h3>
        <SwitchRow
          label="Show multivector values"
          checked={display.valuesVisible}
          inputRef={firstControlRef}
          onChange={(valuesVisible) => onDisplayChange({ valuesVisible })}
        />
        <label className="settings-row">
          <span className="settings-row-label">Decimal places</span>
          <input
            className="settings-number"
            type="number"
            aria-label="Decimal places"
            min={MIN_DECIMAL_PLACES}
            max={MAX_DECIMAL_PLACES}
            step="1"
            value={display.decimalPlaces}
            onChange={(event) => {
              const value = Number(event.target.value)
              if (!Number.isInteger(value)) return
              onDisplayChange({
                decimalPlaces: Math.max(MIN_DECIMAL_PLACES, Math.min(MAX_DECIMAL_PLACES, value)),
              })
            }}
          />
        </label>
        <SwitchRow
          label="Show approximated residue"
          checked={display.showApproximatedResidue}
          onChange={(showApproximatedResidue) => onDisplayChange({ showApproximatedResidue })}
        />
      </section>
      <section className="settings-section">
        <h3>Rows</h3>
        <label className="settings-row">
          <span className="settings-row-label">Panel style</span>
          <select
            className="settings-select"
            value={panelStyle}
            onChange={(event) => onPanelStyleChange(event.target.value as PanelStyle)}
          >
            <option value="lines">Lines</option>
            <option value="cards">Cards</option>
            <option value="text">Text</option>
          </select>
        </label>
        {/* The labels of the graph: off, the rows have no label line and the canvas draws none (#551). */}
        <SwitchRow
          label="Enable labels"
          checked={display.labelsVisible}
          onChange={(labelsVisible) => onDisplayChange({ labelsVisible })}
        />
      </section>
    </OptionsPopover>
  )
}
