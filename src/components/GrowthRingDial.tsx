import { motion, useReducedMotion } from 'motion/react'
import { useMemo } from 'react'
import { computeRecall, getStabilityDays } from '../lib/forgetting'
import { daysBetween, isValidIsoDate } from '../lib/dates'
import {
  REVISION_KEYS,
  RING_COLORS,
  type RevisionKey,
  type SubjectRecord,
} from '../types/tracker'

interface GrowthRingDialProps {
  subject: SubjectRecord
  today: string
  size?: number
  className?: string
  layoutId?: string
  sweepRing?: 'studied' | RevisionKey | null
  sweepNonce?: number
  onSweepComplete?: () => void
  highlightedUnitId?: string | null
  decorative?: boolean
}

const CX = 100
const CY = 100
const DISC_RADIUS = 25
const CHANNEL_WIDTH = 5.6
const RING_STROKE_WIDTH = 9.8
const EMPTY_STROKE_WIDTH = 1.35

const RING_RADII: Record<RevisionKey, number> = {
  r1: 36.2,
  r2: 49.6,
  r3: 63.0,
  r4: 76.4,
  r5: 89.8,
}

function polarToCartesian(
  cx: number,
  cy: number,
  r: number,
  angleDeg: number,
): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  }
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
): string {
  const start = polarToCartesian(cx, cy, r, startDeg)
  const end = polarToCartesian(cx, cy, r, endDeg)
  const sweep = endDeg - startDeg
  const largeArcFlag = sweep > 180 ? 1 : 0
  return `M ${start.x.toFixed(3)} ${start.y.toFixed(3)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(3)} ${end.y.toFixed(3)}`
}

function describePieWedge(
  cx: number,
  cy: number,
  rOuter: number,
  startDeg: number,
  endDeg: number,
): string {
  const start = polarToCartesian(cx, cy, rOuter, startDeg)
  const end = polarToCartesian(cx, cy, rOuter, endDeg)
  const sweep = endDeg - startDeg
  const largeArcFlag = sweep > 180 ? 1 : 0
  return `M ${cx} ${cy} L ${start.x.toFixed(3)} ${start.y.toFixed(3)} A ${rOuter} ${rOuter} 0 ${largeArcFlag} 1 ${end.x.toFixed(3)} ${end.y.toFixed(3)} Z`
}

interface RingSegmentGeometry {
  unitId: string
  unitIndex: number
  path: string
  isFullCircle: boolean
  r: number
}

function buildRingSegments(
  units: SubjectRecord['units'],
  r: number,
): RingSegmentGeometry[] {
  const n = units.length
  if (n === 0) return []
  if (n === 1) {
    return [
      {
        unitId: units[0].id,
        unitIndex: 0,
        path: '',
        isFullCircle: true,
        r,
      },
    ]
  }
  const sectorDeg = 360 / n
  const halfGapDeg = Math.min(
    sectorDeg * 0.24,
    (CHANNEL_WIDTH / 2 / r) * (180 / Math.PI),
  )

  return units.map((unit, idx) => {
    const startDeg = -90 + idx * sectorDeg + halfGapDeg
    const endDeg = -90 + (idx + 1) * sectorDeg - halfGapDeg
    return {
      unitId: unit.id,
      unitIndex: idx,
      path: describeArc(CX, CY, r, startDeg, endDeg),
      isFullCircle: false,
      r,
    }
  })
}

function buildDiscSegments(units: SubjectRecord['units']): RingSegmentGeometry[] {
  const n = units.length
  if (n === 0) return []
  if (n === 1) {
    return [
      {
        unitId: units[0].id,
        unitIndex: 0,
        path: '',
        isFullCircle: true,
        r: DISC_RADIUS,
      },
    ]
  }
  const sectorDeg = 360 / n
  const halfGapDeg = Math.min(sectorDeg * 0.18, 4.0)
  return units.map((unit, idx) => {
    const startDeg = -90 + idx * sectorDeg + halfGapDeg
    const endDeg = -90 + (idx + 1) * sectorDeg - halfGapDeg
    return {
      unitId: unit.id,
      unitIndex: idx,
      path: describePieWedge(CX, CY, DISC_RADIUS, startDeg, endDeg),
      isFullCircle: false,
      r: DISC_RADIUS,
    }
  })
}

export function GrowthRingDial({
  subject,
  today,
  size,
  className,
  layoutId,
  sweepRing = null,
  sweepNonce = 0,
  onSweepComplete,
  highlightedUnitId = null,
  decorative = true,
}: GrowthRingDialProps) {
  const prefersReducedMotion = useReducedMotion()

  const discSegments = useMemo(
    () => buildDiscSegments(subject.units),
    [subject.units],
  )

  const ringGeometries = useMemo(() => {
    return REVISION_KEYS.map((key) => ({
      key,
      radius: RING_RADII[key],
      color: RING_COLORS[key],
      segments: buildRingSegments(subject.units, RING_RADII[key]),
    }))
  }, [subject.units])

  const unitRecall = useMemo(() => {
    const map = new Map<string, number>()
    for (const unit of subject.units) {
      const stability = getStabilityDays(unit)
      if (!stability || !unit.lastTouched || !isValidIsoDate(unit.lastTouched)) {
        map.set(unit.id, 0)
      } else {
        const age = Math.max(0, daysBetween(unit.lastTouched, today))
        map.set(unit.id, Math.max(0.04, Math.min(1, computeRecall(age, stability))))
      }
    }
    return map
  }, [subject.units, today])

  const ariaLabel = decorative
    ? undefined
    : `${subject.name} growth ring dial showing ${subject.units.filter((u) => u.studied).length} of ${subject.units.length} units studied`

  const drawTransition = prefersReducedMotion
    ? { duration: 0 }
    : { duration: 0.42, ease: [0.22, 1, 0.36, 1] as const }

  const sweepRadius =
    sweepRing === 'studied'
      ? DISC_RADIUS - 2
      : sweepRing
        ? RING_RADII[sweepRing]
        : null

  return (
    <motion.div
      layoutId={layoutId}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { type: 'spring', stiffness: 320, damping: 32, mass: 0.9 }
      }
      className={className}
      style={size ? { width: size, height: size } : undefined}
    >
      <svg
        viewBox="0 0 200 200"
        className="block h-full w-full overflow-visible"
        role={decorative ? undefined : 'img'}
        aria-label={ariaLabel}
        aria-hidden={decorative ? true : undefined}
      >
        {/* Thin neutral outlines when there are 0 units */}
        {subject.units.length === 0 && (
          <g>
            <circle
              cx={CX}
              cy={CY}
              r={DISC_RADIUS}
              fill="none"
              stroke="var(--ring-empty-outline)"
              strokeWidth={EMPTY_STROKE_WIDTH}
            />
            {REVISION_KEYS.map((key) => (
              <circle
                key={`empty-${key}`}
                cx={CX}
                cy={CY}
                r={RING_RADII[key]}
                fill="none"
                stroke="var(--ring-empty-outline)"
                strokeWidth={EMPTY_STROKE_WIDTH}
              />
            ))}
          </g>
        )}

        {/* Centre disc: Studied — unfilled wedges are thin neutral outlines; ticked wedges drain inside their full slot */}
        <g>
          {discSegments.map((seg) => {
            const unit = subject.units[seg.unitIndex]
            const active = unit?.studied ?? false
            const recall = active ? (unitRecall.get(seg.unitId) ?? 1) : 0
            const drainScale = active ? Math.max(0.26, Math.sqrt(recall)) : 0.2

            if (seg.isFullCircle) {
              return (
                <g key={`disc-${seg.unitId}`}>
                  <circle
                    cx={CX}
                    cy={CY}
                    r={DISC_RADIUS}
                    fill={active ? 'var(--ring-drained-track)' : 'none'}
                    stroke={active ? 'none' : 'var(--ring-empty-outline)'}
                    strokeWidth={active ? 0 : EMPTY_STROKE_WIDTH}
                  />
                  <motion.circle
                    cx={CX}
                    cy={CY}
                    r={DISC_RADIUS}
                    fill="var(--ink-disc)"
                    initial={false}
                    animate={{
                      opacity: active ? 1 : 0,
                      scale: drainScale,
                    }}
                    style={{ transformOrigin: `${CX}px ${CY}px` }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 320, damping: 28 }
                    }
                  />
                </g>
              )
            }

            return (
              <g key={`disc-${seg.unitId}`}>
                <path
                  d={seg.path}
                  fill={active ? 'var(--ring-drained-track)' : 'none'}
                  stroke={active ? 'none' : 'var(--ring-empty-outline)'}
                  strokeWidth={active ? 0 : EMPTY_STROKE_WIDTH}
                />
                <motion.path
                  d={seg.path}
                  fill="var(--ink-disc)"
                  initial={false}
                  animate={{
                    opacity: active ? 1 : 0,
                    scale: drainScale,
                  }}
                  style={{ transformOrigin: `${CX}px ${CY}px` }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 320, damping: 28 }
                  }
                />
              </g>
            )
          })}
        </g>

        {/* Revision rings R1–R5: unfinished = thin neutral outline; ticked = neutral full slot + draining R1–R5 arc */}
        {ringGeometries.map(({ key, radius, color, segments }) => (
          <g key={`ring-${key}`}>
            {segments.map((seg) => {
              const unit = subject.units[seg.unitIndex]
              const active = unit ? unit[key] : false
              return seg.isFullCircle ? (
                <circle
                  key={`track-${key}-${seg.unitId}`}
                  cx={CX}
                  cy={CY}
                  r={radius}
                  fill="none"
                  stroke={
                    active
                      ? 'var(--ring-drained-track)'
                      : 'var(--ring-empty-outline)'
                  }
                  strokeWidth={active ? RING_STROKE_WIDTH : EMPTY_STROKE_WIDTH}
                />
              ) : (
                <path
                  key={`track-${key}-${seg.unitId}`}
                  d={seg.path}
                  fill="none"
                  stroke={
                    active
                      ? 'var(--ring-drained-track)'
                      : 'var(--ring-empty-outline)'
                  }
                  strokeWidth={active ? RING_STROKE_WIDTH : EMPTY_STROKE_WIDTH}
                  strokeLinecap={active ? 'butt' : 'round'}
                />
              )
            })}

            {segments.map((seg) => {
              const unit = subject.units[seg.unitIndex]
              const active = unit ? unit[key] : false
              const recall = active ? (unitRecall.get(seg.unitId) ?? 1) : 0
              const isHighlighted =
                highlightedUnitId !== null && highlightedUnitId === seg.unitId

              if (seg.isFullCircle) {
                return (
                  <motion.circle
                    key={`fill-${key}-${seg.unitId}`}
                    cx={CX}
                    cy={CY}
                    r={radius}
                    fill="none"
                    stroke={color}
                    strokeWidth={
                      isHighlighted ? RING_STROKE_WIDTH + 1.4 : RING_STROKE_WIDTH
                    }
                    strokeLinecap="butt"
                    transform={`rotate(-90 ${CX} ${CY})`}
                    initial={false}
                    animate={{
                      pathLength: active ? recall : 0,
                      opacity: active ? 1 : 0,
                    }}
                    transition={drawTransition}
                  />
                )
              }

              return (
                <motion.path
                  key={`fill-${key}-${seg.unitId}`}
                  d={seg.path}
                  fill="none"
                  stroke={color}
                  strokeWidth={
                    isHighlighted ? RING_STROKE_WIDTH + 1.4 : RING_STROKE_WIDTH
                  }
                  strokeLinecap="butt"
                  initial={false}
                  animate={{
                    pathLength: active ? recall : 0,
                    opacity: active ? 1 : 0,
                  }}
                  transition={drawTransition}
                />
              )
            })}
          </g>
        ))}

        {/* Crisp inner center eye */}
        <circle cx={CX} cy={CY} r={2.8} fill="var(--surface)" />

        {/* One-shot sweep when a full revision ring of a subject is completed */}
        {!prefersReducedMotion &&
          sweepRing !== null &&
          sweepRadius !== null &&
          sweepNonce > 0 && (
            <motion.circle
              key={`sweep-${sweepRing}-${sweepNonce}`}
              cx={CX}
              cy={CY}
              r={sweepRadius}
              fill="none"
              stroke="var(--paper)"
              strokeOpacity={0.9}
              strokeWidth={sweepRing === 'studied' ? 4.2 : RING_STROKE_WIDTH + 0.8}
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray="0.18 0.82"
              initial={{ strokeDashoffset: 0, opacity: 0.95 }}
              animate={{ strokeDashoffset: -1, opacity: [0.95, 0.95, 0] }}
              transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
              transform={`rotate(-90 ${CX} ${CY})`}
              onAnimationComplete={onSweepComplete}
              pointerEvents="none"
            />
          )}
      </svg>
    </motion.div>
  )
}
