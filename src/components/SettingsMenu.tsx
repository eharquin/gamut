import { useRef } from 'react'
import { GAMUT_COMMIT, GAMUT_REPOSITORY, GAMUT_VERSION } from '../buildInfo'
import { type ThemeMode } from '../document/canonicalDocument'
import {
  INTERFACE_ACCENTS,
  accentTokens,
  type InterfaceAccent,
} from '../presentation/interfaceAccent'
import { OptionsPopover, SwitchRow } from './OptionsPopover'

export type DisplaySettings = Readonly<{
  decimalPlaces: number
  gridVisible: boolean
  axisLabelsVisible: boolean
  graduationsVisible: boolean
  objectScale: number
  showApproximatedResidue: boolean
  valuesVisible: boolean
  labelsVisible: boolean
}>

export const MIN_OBJECT_SCALE = 0.25
export const MAX_OBJECT_SCALE = 4

export type PanelStyle = 'lines' | 'cards' | 'text'

type SettingsMenuProps = Readonly<{
  display: DisplaySettings
  theme: ThemeMode
  onDisplayChange(change: Partial<DisplaySettings>): void
  onThemeChange(theme: ThemeMode): void
  /** The accent of the interface: ink (`none`) or a hue of the palette. */
  accent?: InterfaceAccent
  onAccentChange?(accent: InterfaceAccent): void
  /**
   * Whether the settings that only affect rendering (grid, axes,
   * graduations, object size) are shown; false in NoViz, where nothing is drawn.
   */
  renderingSettings?: boolean
  /** Whether the performance monitor is shown over the canvas, a per-browser preference. */
  performanceMonitor?: boolean
  onPerformanceMonitorChange?(shown: boolean): void
}>

type AccentPickerProps = Readonly<{
  accent: InterfaceAccent
  onChange(accent: InterfaceAccent): void
}>

/**
 * The accent as a row of swatches, one radio button each: ink first, then the
 * hues of the palette in its order.
 */
function AccentPicker({ accent, onChange }: AccentPickerProps) {
  return (
    <fieldset className="settings-accent">
      <legend className="settings-row-label">Accent</legend>
      <div className="settings-accent-swatches">
        {INTERFACE_ACCENTS.map((candidate) => (
          <label
            key={candidate}
            className="settings-accent-swatch"
            title={candidate === 'none' ? 'None (ink)' : capitalized(candidate)}
          >
            <input
              type="radio"
              name="settings-accent"
              value={candidate}
              aria-label={candidate === 'none' ? 'None' : capitalized(candidate)}
              checked={accent === candidate}
              onChange={() => onChange(candidate)}
            />
            <span
              className={`settings-accent-fill${candidate === 'none' ? ' is-ink' : ''}`}
              style={candidate === 'none' ? undefined : swatchStyle(candidate)}
              aria-hidden="true"
            />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** A hue's swatch shows the tone it takes as accent, in either theme. */
function swatchStyle(accent: InterfaceAccent): React.CSSProperties {
  const tokens = accentTokens(accent)
  return {
    '--swatch-light': tokens['--accent-light'],
    '--swatch-dark': tokens['--accent-dark'],
  } as React.CSSProperties
}

function capitalized(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1)
}

/**
 * The settings of the canvas (APP-006) and of the interface, gathered behind
 * one header control: what is drawn, the theme and the accent. The options of
 * the expression panel are in its own menu (`PanelOptionsMenu`). Every change
 * is reported to the caller, which owns the view command; this component never
 * mutates a document. The document commands are header buttons of their own (#249).
 */
export function SettingsMenu({
  display,
  theme,
  onDisplayChange,
  onThemeChange,
  accent = 'none',
  onAccentChange,
  renderingSettings = true,
  performanceMonitor = false,
  onPerformanceMonitorChange,
}: SettingsMenuProps) {
  const gridRef = useRef<HTMLInputElement>(null)
  const themeRef = useRef<HTMLSelectElement>(null)
  return (
    <OptionsPopover
      label="Settings"
      firstControlRef={renderingSettings ? gridRef : themeRef}
      icon={
        // A cogwheel with eight teeth.
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M13.06 6.43 L14.89 6.75 L14.89 9.25 L13.06 9.57 L12.69 10.47 L13.76 11.98 L11.98 13.76 L10.47 12.69 L9.57 13.06 L9.25 14.89 L6.75 14.89 L6.43 13.06 L5.53 12.69 L4.02 13.76 L2.24 11.98 L3.31 10.47 L2.94 9.57 L1.11 9.25 L1.11 6.75 L2.94 6.43 L3.31 5.53 L2.24 4.02 L4.02 2.24 L5.53 3.31 L6.43 2.94 L6.75 1.11 L9.25 1.11 L9.57 2.94 L10.47 3.31 L11.98 2.24 L13.76 4.02 L12.69 5.53Z"
            fill="none"
            strokeLinejoin="round"
          />
          <circle cx="8" cy="8" r="2.2" fill="none" />
        </svg>
      }
    >
      {/* Without a canvas (NoViz) nothing is drawn, so the section is left out. */}
      {renderingSettings && (
        <section className="settings-section">
          <h3>Canvas</h3>
          <SwitchRow
            label="Grid"
            checked={display.gridVisible}
            inputRef={gridRef}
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
          {/* Every label of the graph; each object keeps its own label setting. */}
          <SwitchRow
            label="Expression labels"
            checked={display.labelsVisible}
            onChange={(labelsVisible) => onDisplayChange({ labelsVisible })}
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
      )}
      <section className="settings-section">
        <h3>Theme</h3>
        <label className="settings-row">
          <span className="settings-row-label">Theme</span>
          <select
            ref={themeRef}
            className="settings-select"
            value={theme}
            onChange={(event) => onThemeChange(event.target.value as ThemeMode)}
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        {onAccentChange && <AccentPicker accent={accent} onChange={onAccentChange} />}
      </section>
      {renderingSettings && onPerformanceMonitorChange && (
        <section className="settings-section">
          <h3>Diagnostics</h3>
          <SwitchRow
            label="Performance monitoring"
            checked={performanceMonitor}
            onChange={onPerformanceMonitorChange}
          />
        </section>
      )}
      {/* The build, and the way to the source of the project (#534). */}
      <section className="settings-section settings-about">
        <h3>About</h3>
        <p className="settings-about-row">
          <span className="settings-about-version">GAMUT {GAMUT_VERSION} · {GAMUT_COMMIT}</span>
          <a
            className="settings-about-link"
            href={GAMUT_REPOSITORY}
            target="_blank"
            rel="noopener noreferrer"
            title="The source of GAMUT on GitHub, in a new tab"
          >
            {/* The GitHub mark. */}
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
            </svg>
            GitHub
          </a>
        </p>
      </section>
    </OptionsPopover>
  )
}
