import { useEffect, useState } from 'react'
import { matches } from '../hooks/useMediaQuery'
import {
  APEX, DOT, HEIGHT_PX, LEFT_FOOT, LOGO_ALPHA, RIGHT_FOOT, STATIC_PATHS, STROKE, TAU, VIEW_BOX, WIDTH_PX,
  coordinate, logoG, path,
} from '../presentation/logoGeometry'

/** How fast the G closes while the logo is held: it is closed when the hold ends. */
function useHeldAlpha(holding: boolean, durationMs: number): number {
  const [alpha, setAlpha] = useState(LOGO_ALPHA)
  useEffect(() => {
    setAlpha(LOGO_ALPHA)
    if (!holding || matches('(prefers-reduced-motion: reduce)')) return
    const started = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const progress = Math.min(1, (now - started) / durationMs)
      setAlpha(LOGO_ALPHA + (TAU - LOGO_ALPHA) * progress)
      if (progress < 1) frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [holding, durationMs])
  return alpha
}

type GamutLogoProps = Readonly<{
  /** Whether the logo is held: the G closes over `holdMs`. */
  holding: boolean
  holdMs: number
}>

/** The logo; its colors follow the theme through `--logo-ink` and `--logo-mut`. */
export function GamutLogo({ holding, holdMs }: GamutLogoProps) {
  const alpha = useHeldAlpha(holding, holdMs)
  const stroke = coordinate(STROKE)
  const dot = coordinate(DOT)
  return (
    <svg
      className="app-logo"
      viewBox={VIEW_BOX}
      width={WIDTH_PX}
      height={HEIGHT_PX}
      aria-hidden="true"
      focusable="false"
      data-alpha={alpha.toFixed(3)}
    >
      <g fill="none" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
        <g className="app-logo-ink">
          <path d={path(logoG(alpha))} />
          <path d={STATIC_PATHS.gBar} />
          <path d={STATIC_PATHS.aLeft} />
          <path d={STATIC_PATHS.aRight} />
          <path d={STATIC_PATHS.aBar} />
        </g>
        <g className="app-logo-mut">
          <path d={STATIC_PATHS.m} />
          <path d={STATIC_PATHS.u} />
          <path d={STATIC_PATHS.t} />
        </g>
      </g>
      <circle cx={coordinate(APEX[0])} cy={coordinate(-APEX[1])} r={dot} fill="#0F9D57" />
      <circle cx={coordinate(LEFT_FOOT[0])} cy={coordinate(-LEFT_FOOT[1])} r={dot} fill="#1482C8" />
      <circle cx={coordinate(RIGHT_FOOT[0])} cy={coordinate(-RIGHT_FOOT[1])} r={dot} fill="#C30A3A" />
    </svg>
  )
}
