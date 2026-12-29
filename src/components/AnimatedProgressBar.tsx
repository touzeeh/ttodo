import { useEffect, useRef, useState } from 'react'
import { cn } from '../lib/cn'
import type { ProgressSegment } from '../lib/progress-segments'

type BarSize = 'sm' | 'md' | 'lg'

interface AnimatedProgressBarProps {
  label: string
  value: number
  color: string
  ariaLabel?: string
  size?: BarSize
  className?: string
}

interface SegmentedProgressBarProps {
  label: string
  value: number
  segments: readonly ProgressSegment[]
  className?: string
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
  )

  useEffect(() => {
    if (!window.matchMedia) return
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  return reduced
}

function useAnimatedPercent(target: number, duration: number): number {
  const safeTarget = clampPercent(target)
  const [displayed, setDisplayed] = useState(0)
  const current = useRef(0)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    let frame = 0
    if (reducedMotion) {
      frame = requestAnimationFrame(() => {
        current.current = safeTarget
        setDisplayed(safeTarget)
      })
      return () => cancelAnimationFrame(frame)
    }

    const from = current.current
    const startedAt = performance.now()

    const animate = (now: number) => {
      const fraction = Math.min(1, (now - startedAt) / duration)
      const eased = 1 - (1 - fraction) ** 3
      const next = from + (safeTarget - from) * eased
      const rounded = Math.round(next)
      current.current = rounded
      setDisplayed(rounded)

      if (fraction < 1) {
        frame = requestAnimationFrame(animate)
      } else {
        current.current = safeTarget
        setDisplayed(safeTarget)
      }
    }

    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [duration, reducedMotion, safeTarget])

  return displayed
}

function BarTrack({
  label,
  value,
  color,
  ariaLabel,
  size = 'md',
  className,
}: AnimatedProgressBarProps) {
  const displayed = useAnimatedPercent(value, 300)
  const height = {
    sm: 'h-1.5',
    md: 'h-2.5',
    lg: 'h-3.5',
  }[size]

  return (
    <div className={cn('w-full', className)}>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-medium text-ink">{label}</span>
        <span className="shrink-0 font-numeric text-sm font-semibold tabular-nums text-ink">
          {displayed}%
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={ariaLabel ?? label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clampPercent(value))}
        aria-valuetext={`${Math.round(clampPercent(value))}%`}
        className={cn('w-full overflow-hidden rounded-full bg-track', height)}
      >
        <div
          className="h-full w-full origin-left rounded-full"
          style={{
            backgroundColor: color,
            transform: `scaleX(${displayed / 100})`,
          }}
        />
      </div>
    </div>
  )
}

export function AnimatedProgressBar(props: AnimatedProgressBarProps) {
  return <BarTrack {...props} />
}

function AnimatedSegment({ segment }: { segment: ProgressSegment }) {
  const displayed = useAnimatedPercent(segment.value, 300)

  return (
    <div className="min-w-0" title={`${segment.label}: ${segment.value}%`}>
      <div
        role="progressbar"
        aria-label={segment.label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clampPercent(segment.value))}
        aria-valuetext={`${segment.label}: ${Math.round(clampPercent(segment.value))}%`}
        className="h-2.5 w-full overflow-hidden rounded-sm bg-track"
      >
        <div
          className="h-full w-full origin-left rounded-sm"
          style={{
            backgroundColor: segment.color,
            transform: `scaleX(${displayed / 100})`,
          }}
        />
      </div>
      <div className="mt-1.5 flex flex-col items-start gap-0.5 text-[11px] leading-tight sm:flex-row sm:items-baseline sm:justify-start sm:gap-1.5 sm:text-xs">
        <span className="truncate font-medium text-ink-muted">
          {segment.label}
        </span>
        <span className="shrink-0 font-numeric font-bold tabular-nums text-ink">
          {displayed}%
        </span>
      </div>
    </div>
  )
}

export function SegmentedProgressBar({
  label,
  value,
  segments,
  className,
}: SegmentedProgressBarProps) {
  const displayed = useAnimatedPercent(value, 300)

  return (
    <section className={cn('w-full', className)} aria-label={label}>
      <div className="mb-2 flex items-center justify-between gap-3 text-sm">
        <span className="font-medium text-ink">{label}</span>
        <span className="font-numeric font-semibold tabular-nums text-ink">
          {displayed}%
        </span>
      </div>
      <div className="grid grid-cols-4 gap-x-3 gap-y-2.5 sm:grid-cols-7">
        {segments.map((segment) => (
          <AnimatedSegment key={segment.key} segment={segment} />
        ))}
      </div>
    </section>
  )
}
