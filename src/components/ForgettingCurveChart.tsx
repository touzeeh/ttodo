import { motion, useReducedMotion } from 'motion/react'
import { useMemo } from 'react'
import {
  computeRecall,
  REVIEW_THRESHOLD,
  type UnitMemoryEstimate,
} from '../lib/forgetting'
import { daysBetween } from '../lib/dates'

interface ForgettingCurveChartProps {
  estimate: UnitMemoryEstimate
  lastTouched: string
  compact?: boolean
  className?: string
}

export function ForgettingCurveChart({
  estimate,
  lastTouched,
  compact = false,
  className,
}: ForgettingCurveChartProps) {
  const prefersReducedMotion = useReducedMotion()

  const width = compact ? 164 : 320
  const height = compact ? 62 : 124
  const padL = compact ? 22 : 30
  const padR = compact ? 12 : 14
  const padT = compact ? 10 : 14
  const padB = compact ? 16 : 24
  const plotW = width - padL - padR
  const plotH = height - padT - padB

  const geometry = useMemo(() => {
    const examOffset = estimate.examDate
      ? Math.max(0, daysBetween(lastTouched, estimate.examDate))
      : 0
    const xMax = Math.min(
      365,
      Math.max(
        7,
        Math.ceil(
          Math.max(
            estimate.daysSinceReview * 1.15,
            estimate.intervalDays * 2.2,
            examOffset * 1.08,
            estimate.stabilityDays * 2.4,
          ),
        ),
      ),
    )

    const toX = (t: number) => padL + (Math.min(Math.max(0, t), xMax) / xMax) * plotW
    const toY = (recall: number) =>
      padT + (1 - Math.max(0, Math.min(1, recall))) * plotH

    const steps = compact ? 24 : 44
    const pts: string[] = []
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * xMax
      const r = computeRecall(t, estimate.stabilityDays)
      pts.push(`${i === 0 ? 'M' : 'L'} ${toX(t).toFixed(2)} ${toY(r).toFixed(2)}`)
    }

    const thresholdY = toY(REVIEW_THRESHOLD)
    const todayX = toX(estimate.daysSinceReview)
    const todayY = toY(estimate.recall)

    const hasExamMarker =
      estimate.examDate !== null &&
      !estimate.examPassed &&
      examOffset >= 0 &&
      examOffset <= xMax
    const examX = hasExamMarker ? toX(examOffset) : null
    const examY =
      hasExamMarker && estimate.predictedExamRecall !== null
        ? toY(estimate.predictedExamRecall)
        : null

    return {
      path: pts.join(' '),
      thresholdY,
      todayX,
      todayY,
      examX,
      examY,
      xMax,
      y0: toY(0),
      y1: toY(1),
    }
  }, [estimate, lastTouched, compact, padL, padT, plotW, plotH])

  const animKey = `${lastTouched}-${estimate.stabilityDays}`
  const curveColor = estimate.isOverdue
    ? 'var(--status-overdue)'
    : 'var(--status-ontrack)'

  // Keep "today" and "exam" labels cleanly separated and strictly inside the SVG viewport.
  const minLabelGap = compact ? 34 : 42
  const clampedTodayX = Math.max(padL + 16, Math.min(width - padR - 16, geometry.todayX))
  const clampedExamX =
    geometry.examX !== null
      ? Math.max(padL + 16, Math.min(width - padR - 16, geometry.examX))
      : null
  const labelsClose =
    clampedExamX !== null && Math.abs(clampedExamX - clampedTodayX) < minLabelGap
  const todayAnchor = geometry.todayX < padL + 16 ? 'start' : geometry.todayX > width - padR - 16 ? 'end' : 'middle'
  const todayTextX =
    todayAnchor === 'start'
      ? padL
      : todayAnchor === 'end'
        ? width - padR
        : clampedTodayX
  // When "exam" is too close to "today", float "exam" cleanly above the dashed marker.
  const examAbove = labelsClose
  const examAnchor =
    geometry.examX !== null && geometry.examX < padL + 16
      ? 'start'
      : geometry.examX !== null && geometry.examX > width - padR - 16
        ? 'end'
        : 'middle'
  const examTextX =
    geometry.examX === null
      ? null
      : examAnchor === 'start'
        ? padL
        : examAnchor === 'end'
          ? width - padR
          : clampedExamX

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={className}
      role="img"
      aria-label={`Forgetting curve: ${Math.round(estimate.rememberedPercent)}% remembered now, 85% review line, ${estimate.dueLabel}`}
    >
      {/* Plot baseline */}
      <line
        x1={padL}
        x2={padL + plotW}
        y1={geometry.y0}
        y2={geometry.y0}
        stroke="var(--line)"
        strokeWidth="1"
      />

      {/* 85% review threshold line */}
      <line
        x1={padL}
        x2={padL + plotW}
        y1={geometry.thresholdY}
        y2={geometry.thresholdY}
        stroke="var(--ink-muted)"
        strokeOpacity="0.65"
        strokeWidth="1"
        strokeDasharray="3 3"
      />

      <text
        x={padL - 3}
        y={geometry.thresholdY + 3}
        textAnchor="end"
        fontSize={compact ? '7.5' : '9'}
        fill="var(--ink-muted)"
      >
        85%
      </text>

      {!compact && (
        <>
          <text
            x={padL - 4}
            y={geometry.y0 + 3}
            textAnchor="end"
            fontSize="9"
            fill="var(--ink-muted)"
          >
            0%
          </text>
          <text
            x={padL}
            y={height - 4}
            textAnchor="start"
            fontSize="8.5"
            fill="var(--ink-muted)"
          >
            0d
          </text>
          <text
            x={padL + plotW}
            y={height - 4}
            textAnchor="end"
            fontSize="8.5"
            fill="var(--ink-muted)"
          >
            {geometry.xMax}d
          </text>
        </>
      )}

      {/* Optional exam-date marker + "exam" label */}
      {geometry.examX !== null && geometry.examY !== null && (
        <g>
          <line
            x1={geometry.examX}
            x2={geometry.examX}
            y1={padT}
            y2={geometry.y0}
            stroke="var(--ink-muted)"
            strokeOpacity="0.6"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
          <circle
            cx={geometry.examX}
            cy={geometry.examY}
            r={compact ? 2.8 : 3.8}
            fill="var(--surface)"
            stroke="var(--ink)"
            strokeWidth="1.5"
          />
          {examTextX !== null && (
            <text
              x={examTextX}
              y={examAbove ? Math.max(7, padT - 2) : compact ? height - 4 : geometry.y0 + 11}
              textAnchor={examAnchor}
              fontSize={compact ? '8' : '9'}
              fontWeight="600"
              fill="var(--ink-muted)"
            >
              exam
            </text>
          )}
        </g>
      )}

      {/* Self-drawing forgetting curve */}
      <motion.path
        key={`curve-${animKey}`}
        d={geometry.path}
        fill="none"
        stroke={curveColor}
        strokeWidth={compact ? 2.0 : 2.3}
        strokeLinecap="round"
        initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: 0.42, ease: [0.22, 1, 0.36, 1] }
        }
      />

      {/* Today vertical guide + "today" label */}
      <line
        x1={geometry.todayX}
        x2={geometry.todayX}
        y1={geometry.todayY}
        y2={geometry.y0}
        stroke="var(--ink)"
        strokeOpacity="0.28"
        strokeWidth="1"
      />
      <text
        x={todayTextX}
        y={compact ? height - 4 : geometry.y0 + 11}
        textAnchor={todayAnchor}
        fontSize={compact ? '8' : '9'}
        fontWeight="700"
        fill="var(--ink)"
      >
        today
      </text>

      {/* Today dot (jumps back to top-left on revision) */}
      <motion.circle
        key={`dot-${animKey}-${estimate.daysSinceReview}`}
        cx={geometry.todayX}
        cy={geometry.todayY}
        r={compact ? 3.2 : 4.2}
        fill="var(--ink)"
        stroke="var(--surface)"
        strokeWidth="1.5"
        initial={prefersReducedMotion ? { scale: 1 } : { scale: 0.4 }}
        animate={{ scale: 1 }}
        style={{ transformOrigin: `${geometry.todayX}px ${geometry.todayY}px` }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { type: 'spring', stiffness: 460, damping: 22 }
        }
      />
    </svg>
  )
}
