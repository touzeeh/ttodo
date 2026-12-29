import { useEffect, useRef, useState } from 'react'
import { cn } from '../lib/cn'

type SolidBarSize = 'sm' | 'md' | 'lg'

interface Solid3DBarProps {
  label: string
  value: number
  doneTicks?: number
  totalTicks?: number
  /** Single solid color, or gradient string. */
  fillColor: string
  /** Base solid color used for lower bevel and right end cap shading. */
  shadeColor: string
  /** Optional subtle tinted empty trough for subject empty states. */
  trackTint?: string
  size?: SolidBarSize
  /** Hide built-in header row when embedded inside a compact card. */
  hideHeader?: boolean
  ariaLabel?: string
  className?: string
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

function useReducedMotionPref(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
  )
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/**
 * Fills from 0 -> target once on mount, then old -> new on tick updates.
 * Drives both scaleX and numeric readout from the exact same eased frame value.
 */
function useSyncedProgress(target: number, reducedMotion: boolean): number {
  const safeTarget = clampPercent(target)
  const [displayed, setDisplayed] = useState(() => (reducedMotion ? safeTarget : 0))
  const currentRef = useRef(reducedMotion ? safeTarget : 0)
  const hasMountedRef = useRef(false)

  useEffect(() => {
    let frame = 0
    if (reducedMotion) {
      frame = requestAnimationFrame(() => {
        currentRef.current = safeTarget
        setDisplayed(safeTarget)
      })
      hasMountedRef.current = true
      return () => cancelAnimationFrame(frame)
    }

    const from = hasMountedRef.current ? currentRef.current : 0
    const duration = hasMountedRef.current ? 380 : 620
    hasMountedRef.current = true
    const start = performance.now()

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - t) ** 3
      const next = from + (safeTarget - from) * eased
      currentRef.current = next
      setDisplayed(next)
      if (t < 1) {
        frame = requestAnimationFrame(step)
      } else {
        currentRef.current = safeTarget
        setDisplayed(safeTarget)
      }
    }

    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [safeTarget, reducedMotion])

  return displayed
}

/**
 * Solid extruded 3D CSS progress bar with lit top face, front face, un-squished right end cap,
 * and soft grounded shadow. Animates strictly with GPU transform scaleX/translateX.
 */
export function Solid3DBar({
  label,
  value,
  doneTicks,
  totalTicks,
  fillColor,
  shadeColor,
  trackTint,
  size = 'md',
  hideHeader = false,
  ariaLabel,
  className,
}: Solid3DBarProps) {
  const reducedMotion = useReducedMotionPref()
  const displayed = useSyncedProgress(value, reducedMotion)
  const roundedDisplayed = Math.round(displayed)
  const safeValue = clampPercent(value)
  const fraction = displayed / 100

  const trackRef = useRef<HTMLDivElement>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const [trackWidth, setTrackWidth] = useState(0)

  useEffect(() => {
    const el = trackRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect) setTrackWidth(rect.width)
    })
    ro.observe(el)
    setTrackWidth(el.getBoundingClientRect().width)
    return () => ro.disconnect()
  }, [])

  const dims = {
    sm: { frontH: 6, topH: 3, capW: 5, shadow: '0 4px 8px -4px rgba(20,33,61,0.22)' },
    md: { frontH: 8, topH: 4, capW: 6, shadow: '0 5px 10px -5px rgba(20,33,61,0.24)' },
    lg: { frontH: 14, topH: 5, capW: 8, shadow: '0 8px 16px -6px rgba(20,33,61,0.28)' },
  }[size]

  const totalBarH = dims.frontH + dims.topH
  const tipX = trackWidth * fraction

  return (
    <div ref={wrapperRef} className={cn('w-full', className)}>
      {!hideHeader && (
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <span
            className={cn(
              'font-display font-bold tracking-tight text-ink',
              size === 'lg' ? 'text-base sm:text-lg' : 'text-sm',
            )}
          >
            {label}
          </span>
          <div className="flex items-baseline gap-2.5 tabular-nums">
            <span
              className={cn(
                'font-numeric font-bold text-ink',
                size === 'lg' ? 'text-2xl leading-none' : 'text-base leading-none',
              )}
            >
              {roundedDisplayed}%
            </span>
            {typeof doneTicks === 'number' && typeof totalTicks === 'number' && (
              <span className="text-xs font-medium text-ink-muted">
                {doneTicks} of {totalTicks} ticks
              </span>
            )}
          </div>
        </div>
      )}

      <div className="relative w-full">

        <div
          ref={trackRef}
          role="progressbar"
          aria-label={ariaLabel ?? label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(safeValue)}
          aria-valuetext={`${Math.round(safeValue)}%`}
          className="relative w-full"
          style={{ height: totalBarH }}
        >
          {/* Recessed 3D empty track top face */}
          <div
            className="absolute inset-x-0 top-0 rounded-t-[4px] border-t border-l border-r border-line"
            style={{
              height: dims.topH,
              backgroundColor: trackTint
                ? `color-mix(in srgb, ${trackTint} 55%, var(--track))`
                : 'var(--track)',
            }}
            aria-hidden="true"
          />

          {/* Recessed 3D empty track front face */}
          <div
            className="absolute inset-x-0 bottom-0 rounded-b-[4px] border border-line"
            style={{
              height: dims.frontH,
              backgroundColor: trackTint ?? 'var(--track)',
              boxShadow: 'inset 0 2px 3px rgba(20, 33, 61, 0.12)',
            }}
            aria-hidden="true"
          />

          {/* Solid extruded 3D fill (strictly GPU scaleX) */}
          <div
            className="pointer-events-none absolute inset-0 origin-left will-change-transform"
            style={{
              transform: `scaleX(${fraction.toFixed(4)})`,
              boxShadow: fraction > 0.01 ? dims.shadow : undefined,
            }}
            aria-hidden="true"
          >
            <div
              className="absolute inset-x-0 top-0 rounded-tl-[4px]"
              style={{
                height: dims.topH,
                background: fillColor,
                filter: 'brightness(1.22)',
              }}
            />
            <div
              className="absolute inset-x-0"
              style={{
                top: dims.topH - 1,
                height: 1,
                backgroundColor: 'rgba(255, 255, 255, 0.36)',
              }}
            />
            <div
              className="absolute inset-x-0 bottom-0 overflow-hidden rounded-bl-[4px]"
              style={{
                height: dims.frontH,
                background: fillColor,
              }}
            >
              <div
                className="absolute inset-x-0 bottom-0"
                style={{
                  height: Math.max(2, Math.round(dims.frontH * 0.26)),
                  background: shadeColor,
                  opacity: 0.45,
                }}
              />
            </div>
          </div>

          {/* Un-squished 3D right end cap (strictly GPU translateX) */}
          {fraction > 0.01 && (
            <div
              className="pointer-events-none absolute bottom-0 left-0 z-10 will-change-transform"
              style={{
                width: dims.capW,
                height: totalBarH,
                transform: `translateX(${Math.max(0, Math.min(Math.max(0, trackWidth - dims.capW), tipX - dims.capW * 0.5)).toFixed(2)}px)`,
              }}
              aria-hidden="true"
            >
              <div
                className="absolute bottom-0 left-0 rounded-r-[4px]"
                style={{
                  width: dims.capW,
                  height: dims.frontH,
                  backgroundColor: shadeColor,
                  filter: 'brightness(0.76)',
                }}
              />
              <div
                className="absolute top-0 left-0 rounded-tr-[4px]"
                style={{
                  width: dims.capW,
                  height: dims.topH,
                  backgroundColor: shadeColor,
                  filter: 'brightness(0.95)',
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
