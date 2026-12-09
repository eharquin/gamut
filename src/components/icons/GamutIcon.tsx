import { ICONS, type IconName } from './iconGeometry'

/**
 * An interface icon drawn from its GAMUT graph (#542): the strokes, dots and
 * fills `scripts/generate-icons.mjs` wrote from `docs/icons/<name>.gamut.json`,
 * in the color of the text. Inline styles keep the drawing whatever the
 * stroke and fill rules of the button around it. Icons are drawn 1.5 times
 * their 16-unit grid by default, 24 px.
 */
export function GamutIcon({ name, size = 24, className }: Readonly<{ name: IconName; size?: number; className?: string }>) {
  const icon = ICONS[name]
  return (
    <svg
      className={className ? `gamut-icon ${className}` : 'gamut-icon'}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      aria-hidden="true"
      data-icon={name}
    >
      {icon.fills.map(({ d, opacity }, index) =>
        <path key={`f${index}`} d={d} style={{ fill: 'currentColor', fillOpacity: opacity, stroke: 'none' }} />)}
      {icon.strokes.map(({ d, width }, index) =>
        <path
          key={`s${index}`}
          d={d}
          style={{ fill: 'none', stroke: 'currentColor', strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' }}
        />)}
      {icon.dots.map(({ cx, cy, r }, index) =>
        <circle key={`d${index}`} cx={cx} cy={cy} r={r} style={{ fill: 'currentColor', stroke: 'none' }} />)}
    </svg>
  )
}
