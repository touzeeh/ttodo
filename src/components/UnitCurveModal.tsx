import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  Check,
  ChevronDown,
  Clock,
  History,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { burstConfettiFromElement } from '../lib/confetti'
import { playCelebrateChord } from '../lib/sound'
import { TICK_COLUMN_LABELS, TICK_COLUMNS, type UnitRecord } from '../types/tracker'
import {
  buildEbbinghausCurveData,
  formatDateTimeCompact,
  formatRetentionPercent,
  getNextRevisionDisplay,
  getUnitRetentionMetrics,
  RETENTION_CRITICAL_THRESHOLD,
  type CurvePoint,
} from '../utils/forgettingCurve'
import { RevisionDateTimePopover } from './RevisionDateTimePopover'

interface UnitCurveModalProps {
  open: boolean
  subjectName: string
  accent: string
  theme: 'light' | 'dark'
  unit: UnitRecord | null
  nowMs: number
  onClose: () => void
  onReviseDone: (timestampMs?: number) => void
  onUpdateEventTimestamp?: (eventIndex: number, timestampMs: number) => void
  onDeleteEvent?: (eventIndex: number) => void
}

const SVG_W = 680
const SVG_H = 212
const PAD_L = 44
const PAD_R = 20
const PAD_T = 24
const PAD_B = 28
const PLOT_W = SVG_W - PAD_L - PAD_R
const PLOT_H = SVG_H - PAD_T - PAD_B

function pathFromCurve(
  pts: readonly CurvePoint[],
  toX: (t: number) => number,
  toY: (r: number) => number,
): string {
  if (pts.length === 0) return ''
  return pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.tMs).toFixed(2)} ${toY(p.retention).toFixed(2)}`)
    .join(' ')
}

function areaFromCurve(
  pts: readonly CurvePoint[],
  toX: (t: number) => number,
  toY: (r: number) => number,
  baselineY: number,
): string {
  if (pts.length === 0) return ''
  const line = pathFromCurve(pts, toX, toY)
  const lastX = toX(pts[pts.length - 1].tMs).toFixed(2)
  const firstX = toX(pts[0].tMs).toFixed(2)
  return `${line} L ${lastX} ${baselineY.toFixed(2)} L ${firstX} ${baselineY.toFixed(2)} Z`
}

export function UnitCurveModal({
  open,
  subjectName,
  accent,
  theme,
  unit,
  nowMs,
  onClose,
  onReviseDone,
  onUpdateEventTimestamp,
  onDeleteEvent,
}: UnitCurveModalProps) {
  const prefersReducedMotion = useReducedMotion()
  const gradId = useId()
  const dotGridId = useId()
  const [hoverMs, setHoverMs] = useState<number | null>(null)
  const [pickerAnchor, setPickerAnchor] = useState<HTMLElement | null>(null)
  const pickerOpen = pickerAnchor !== null
  const [historyOpen, setHistoryOpen] = useState(false)
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null)
  const [editingEvent, setEditingEvent] = useState<{
    index: number
    timestamp: number
    stage: 'studied' | 'r1' | 'r2' | 'r3' | 'r4' | 'r5'
    anchor: HTMLButtonElement | null
  } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)

  const handleClose = () => {
    setHoverMs(null)
    setPickerAnchor(null)
    setEditingEvent(null)
    setHistoryOpen(false)
    setConfirmDeleteIdx(null)
    onClose()
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHoverMs(null)
        setPickerAnchor(null)
        setEditingEvent(null)
        setHistoryOpen(false)
        setConfirmDeleteIdx(null)
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const metrics = useMemo(
    () => (unit ? getUnitRetentionMetrics(unit, nowMs) : null),
    [unit, nowMs],
  )
  const nextDisplay = useMemo(
    () => (unit ? getNextRevisionDisplay(unit, nowMs) : null),
    [unit, nowMs],
  )
  const curve = useMemo(
    () => (unit ? buildEbbinghausCurveData(unit, nowMs) : null),
    [unit, nowMs],
  )

  const handlePointer = (clientX: number) => {
    if (!curve || !svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    const frac = Math.max(
      0,
      Math.min(1, ((clientX - rect.left) / Math.max(1, rect.width) * SVG_W - PAD_L) / PLOT_W),
    )
    setHoverMs(curve.minMs + frac * Math.max(1, curve.maxMs - curve.minMs))
  }

  const hoverSample = useMemo(() => {
    if (!curve || hoverMs === null) return null
    const all = [...curve.historyPoints, ...curve.forecastPoints]
    if (all.length === 0) return null
    let best = all[0]
    let bestDiff = Math.abs(all[0].tMs - hoverMs)
    for (const pt of all) {
      const d = Math.abs(pt.tMs - hoverMs)
      if (d < bestDiff) {
        best = pt
        bestDiff = d
      }
    }
    return best
  }, [curve, hoverMs])

  const isCritical = metrics?.tier === 'critical'
  const isDueSoon = metrics?.tier === 'due-soon'
  const tierColor = isCritical
    ? theme === 'dark' ? '#FDA4AF' : '#B91C1C'
    : isDueSoon
      ? theme === 'dark' ? '#FCD34D' : '#B45309'
      : theme === 'dark' ? '#6EE7B7' : '#047857'
  const tierBorderColor = isCritical
    ? '#EF4444'
    : isDueSoon
      ? '#F59E0B'
      : '#10B981'
  const tierLabel = isCritical
    ? 'Critical · Revise Now'
    : isDueSoon
      ? 'Due Soon'
      : metrics?.tier === 'safe'
        ? 'Strong / Safe'
        : 'Not started'
  const tierSub = isCritical
    ? 'Below 60% threshold'
    : isDueSoon
      ? 'Approaching threshold'
      : metrics?.tier === 'safe'
        ? 'Memory holding steady'
        : 'Start studying'

  const stabilityPercent = curve
    ? Math.max(5, Math.min(100, (curve.stabilityDays / 60) * 100))
    : 0
  const retentionText = unit && metrics
    ? formatRetentionPercent(metrics.retentionPercent, unit.studied)
    : '0%'

  const cardSurface =
    theme === 'dark'
      ? 'rgba(24, 34, 58, 0.72)'
      : 'rgba(255, 255, 255, 0.88)'
  const innerLine =
    theme === 'dark'
      ? 'rgba(226, 234, 252, 0.14)'
      : 'rgba(18, 30, 56, 0.14)'
  const softShadow =
    theme === 'dark'
      ? 'inset 0 1px 0 rgba(255,255,255,0.08), 0 8px 20px -10px rgba(0,0,0,0.45)'
      : 'inset 0 1px 0 rgba(255,255,255,0.95), 0 8px 20px -12px rgba(18,30,56,0.12)'

  const gaugeSize = 36
  const gaugeR = 14
  const gaugeC = 2 * Math.PI * gaugeR
  const gaugeFill = metrics ? Math.max(0, Math.min(100, metrics.retentionPercent)) / 100 : 0

  return (
    <AnimatePresence>
      {open && unit && metrics && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Forgetting curve for ${subjectName} ${unit.name}`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="absolute inset-0 bg-black/55 backdrop-blur-sm"
          />

          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 360, damping: 28, mass: 0.8 }
            }
            style={{
              backgroundColor: 'var(--surface-solid)',
              borderColor: theme === 'dark' ? `${accent}55` : `${accent}44`,
              boxShadow:
                theme === 'dark'
                  ? `0 28px 70px -20px rgba(0,0,0,0.85), 0 0 0 1px rgba(255,255,255,0.06), inset 0 1px 0 rgba(255,255,255,0.12)`
                  : `0 28px 64px -20px rgba(18,30,56,0.28), 0 0 0 1px rgba(255,255,255,0.9), inset 0 1px 0 #FFFFFF`,
            }}
            className="relative z-10 flex max-h-[92dvh] w-full max-w-[720px] flex-col overflow-hidden rounded-md border-[1.5px]"
          >
            {/* Glowing top accent ribbon cleanly clipped to symmetrical flat edge */}
            <div
              aria-hidden="true"
              className="h-[4px] w-full shrink-0"
              style={{
                background: `linear-gradient(90deg, ${accent} 0%, ${tierBorderColor} 65%, ${accent} 100%)`,
              }}
            />

            <div className="subtle-scroll relative flex-1 overflow-y-auto p-4 sm:p-5">
              {/* Subtle corner ambient wash */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-20 -top-20 size-56 rounded-full opacity-20 blur-3xl"
                style={{ backgroundColor: accent }}
              />

              <motion.button
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.88 }}
                onClick={handleClose}
                aria-label="Close forgetting curve"
                className="absolute right-4 top-4 inline-flex size-10 items-center justify-center rounded-sm border border-line bg-surface-subtle/70 text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </motion.button>

              {/* Decorated Header with Square Icon Tile & Live Stage Chips */}
              <div className="relative flex items-start gap-3 pr-12">
                <div
                  className="flex size-11 shrink-0 items-center justify-center rounded-sm border"
                  style={{
                    backgroundColor: theme === 'dark' ? `${accent}24` : `${accent}16`,
                    borderColor: `${accent}48`,
                    boxShadow: `inset 0 1px 0 rgba(255,255,255,0.35), 0 6px 14px -8px ${accent}`,
                  }}
                  aria-hidden="true"
                >
                  <Activity className="size-5" style={{ color: accent }} strokeWidth={2.3} />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold" style={{ color: accent }}>
                    {subjectName} · Ebbinghaus Forgetting Curve
                  </p>
                  <h2 className="mt-0.5 font-display text-2xl font-bold leading-tight tracking-tight text-ink">
                    {unit.name}
                  </h2>
                </div>
              </div>

              {/* Stage progress chips (PYQs removed per request) */}
              <div
                className="relative mt-3.5 flex flex-wrap items-center gap-1.5"
                aria-label="Completed stages"
              >
                {TICK_COLUMNS.filter((col) => col !== 'pyqs').map((col, idx) => {
                  const done = unit[col]
                  return (
                    <motion.span
                      key={col}
                      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: prefersReducedMotion ? 0 : idx * 0.028, duration: 0.18 }}
                      style={
                        done
                          ? {
                              backgroundColor: theme === 'dark' ? `${accent}2A` : `${accent}18`,
                              borderColor: `${accent}66`,
                              color: accent,
                            }
                          : undefined
                      }
                      className={`inline-flex items-center gap-1 rounded-[4px] border px-2.5 py-0.5 text-[11px] font-semibold ${
                        done
                          ? ''
                          : 'border-line bg-surface-subtle/50 text-ink-muted/75'
                      }`}
                    >
                      {done && <Check className="size-3" strokeWidth={2.8} aria-hidden="true" />}
                      <span>{TICK_COLUMN_LABELS[col]}</span>
                    </motion.span>
                  )
                })}
              </div>

              {!curve ? (
                <div
                  className="mt-5 rounded-[4px] border border-dashed border-line-strong bg-surface-subtle/50 p-6 text-center"
                  style={{ boxShadow: softShadow }}
                >
                  <p className="text-sm font-semibold text-ink">
                    This unit hasn&apos;t been studied yet (0% retention).
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Mark it studied below to start plotting its live Ebbinghaus decay curve.
                  </p>
                </div>
              ) : (
                <>
                  {/* 4 Decorated Rectangular KPI Boxes */}
                  <div className="relative mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {/* 1. Live Retention */}
                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                      transition={{ delay: prefersReducedMotion ? 0 : 0.03, duration: 0.22 }}
                      style={{
                        backgroundColor: cardSurface,
                        borderColor: `${tierBorderColor}44`,
                        borderTopColor: tierBorderColor,
                        boxShadow: softShadow,
                      }}
                      className="flex items-center justify-between gap-2 rounded-[4px] border border-t-[3px] p-3 transition-shadow"
                    >
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-ink-muted">
                        Live Retention
                      </span>
                      <p
                        className="mt-0.5 font-numeric text-xl font-bold leading-none tabular-nums"
                        style={{ color: tierColor }}
                      >
                        {retentionText}
                      </p>
                      <span className="mt-1 block text-[10px] font-medium text-ink-muted tabular-nums">
                        {metrics.elapsedDays < 1
                          ? `${Math.max(0, Math.round(metrics.elapsedDays * 24))}h ago`
                          : `${Math.floor(metrics.elapsedDays)}d elapsed`}
                      </span>
                    </div>

                    <svg
                      width={gaugeSize}
                      height={gaugeSize}
                      viewBox={`0 0 ${gaugeSize} ${gaugeSize}`}
                      className="shrink-0 -rotate-90"
                      aria-hidden="true"
                    >
                      <circle
                        cx={gaugeSize / 2}
                        cy={gaugeSize / 2}
                        r={gaugeR}
                        fill="none"
                        stroke={innerLine}
                        strokeWidth="4"
                      />
                      <motion.circle
                        cx={gaugeSize / 2}
                        cy={gaugeSize / 2}
                        r={gaugeR}
                        fill="none"
                        stroke={tierBorderColor}
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={gaugeC}
                        initial={
                          prefersReducedMotion
                            ? { strokeDashoffset: gaugeC * (1 - gaugeFill) }
                            : { strokeDashoffset: gaugeC }
                        }
                        animate={{ strokeDashoffset: gaugeC * (1 - gaugeFill) }}
                        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </svg>
                  </motion.div>

                  {/* 2. Status */}
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                    transition={{ delay: prefersReducedMotion ? 0 : 0.08, duration: 0.22 }}
                    style={{
                      backgroundColor: cardSurface,
                      borderColor: `${tierBorderColor}44`,
                      borderTopColor: tierBorderColor,
                      boxShadow: softShadow,
                    }}
                    className="rounded-[4px] border border-t-[3px] p-3"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-ink-muted">
                        Status
                      </span>
                      <span className="relative flex size-4 items-center justify-center">
                        {isCritical && !prefersReducedMotion && (
                          <span className="absolute inline-flex size-3.5 animate-ping rounded-full bg-rose-500/50" />
                        )}
                        {isCritical ? (
                          <AlertTriangle className="relative size-3.5" style={{ color: tierColor }} aria-hidden="true" />
                        ) : isDueSoon ? (
                          <Clock className="size-3.5" style={{ color: tierColor }} aria-hidden="true" />
                        ) : (
                          <ShieldCheck className="size-3.5" style={{ color: tierColor }} aria-hidden="true" />
                        )}
                      </span>
                    </div>
                    <p
                      className="mt-1 text-xs font-bold leading-snug"
                      style={{ color: tierColor }}
                    >
                      {tierLabel}
                    </p>
                    <span className="mt-1 block text-[10px] font-medium text-ink-muted">
                      {tierSub}
                    </span>
                  </motion.div>

                  {/* 3. Stability (S) */}
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                    transition={{ delay: prefersReducedMotion ? 0 : 0.13, duration: 0.22 }}
                    style={{
                      backgroundColor: cardSurface,
                      borderColor: `${accent}44`,
                      borderTopColor: accent,
                      boxShadow: softShadow,
                    }}
                    className="rounded-[4px] border border-t-[3px] p-3"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-ink-muted">
                        Stability (S)
                      </span>
                      <Zap className="size-3.5" style={{ color: accent }} aria-hidden="true" />
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-1.5">
                      <p className="font-numeric text-xl font-bold leading-none text-ink tabular-nums">
                        {curve.stabilityDays.toFixed(1)}d
                      </p>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-[2px] bg-track">
                      <motion.div
                        initial={prefersReducedMotion ? false : { scaleX: 0 }}
                        animate={{ scaleX: stabilityPercent / 100 }}
                        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                        style={{ transformOrigin: 'left center', backgroundColor: accent }}
                        className="h-full w-full"
                      />
                    </div>
                  </motion.div>

                  {/* 4. Crosses 60% */}
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                    transition={{ delay: prefersReducedMotion ? 0 : 0.18, duration: 0.22 }}
                    style={{
                      backgroundColor: cardSurface,
                      borderColor: metrics.overdueMs > 0 ? '#EF444444' : `${accent}44`,
                      borderTopColor: metrics.overdueMs > 0 ? '#EF4444' : accent,
                      boxShadow: softShadow,
                    }}
                    className="rounded-[4px] border border-t-[3px] p-3"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-ink-muted">
                        Crosses 60%
                      </span>
                      <CalendarClock
                        className="size-3.5"
                        style={{ color: metrics.overdueMs > 0 ? '#EF4444' : accent }}
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-1 text-xs font-bold leading-snug text-ink tabular-nums">
                      {nextDisplay?.projectedLabel ?? '—'}
                    </p>
                    <span
                      className="mt-1 block text-[10px] font-semibold tabular-nums"
                      style={{ color: metrics.overdueMs > 0 ? tierColor : 'var(--ink-muted)' }}
                    >
                      {metrics.overdueLabel}
                    </span>
                  </motion.div>
                </div>

                {/* Decorated Interactive SVG Sawtooth Ebbinghaus Curve Card */}
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: prefersReducedMotion ? 0 : 0.2, duration: 0.24 }}
                  style={{
                    backgroundColor: cardSurface,
                    borderColor: innerLine,
                    boxShadow: softShadow,
                  }}
                  className="relative mt-3 overflow-hidden rounded-[4px] border p-2.5 sm:p-3.5"
                >
                  {/* Chart Header Legend Strip */}
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-3 text-ink-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-[2.5px] w-4 rounded-full" style={{ backgroundColor: accent }} aria-hidden="true" />
                        History
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-4 border-t-2 border-dashed" style={{ borderColor: accent }} aria-hidden="true" />
                        Forecast
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-4 border-t-2 border-dashed border-rose-500" aria-hidden="true" />
                        60% danger
                      </span>
                    </div>
                    <span className="text-[10px] font-medium text-ink-muted">
                      Hover or drag to inspect
                    </span>
                  </div>

                  {(() => {
                    const span = Math.max(1, curve.maxMs - curve.minMs)
                    const toX = (t: number) =>
                      PAD_L + ((t - curve.minMs) / span) * PLOT_W
                    const toY = (r: number) =>
                      PAD_T + (1 - Math.max(0, Math.min(100, r)) / 100) * PLOT_H
                    const dangerY = toY(RETENTION_CRITICAL_THRESHOLD)
                    const baselineY = toY(0)
                    const nowX = toX(curve.nowMs)
                    const nowY = toY(curve.nowRetention)
                    const crossX =
                      curve.projected60Ms &&
                      curve.projected60Ms >= curve.minMs &&
                      curve.projected60Ms <= curve.maxMs
                        ? toX(curve.projected60Ms)
                        : null

                    const histPath = pathFromCurve(curve.historyPoints, toX, toY)
                    const histArea = areaFromCurve(curve.historyPoints, toX, toY, baselineY)
                    const forecastPath = pathFromCurve(curve.forecastPoints, toX, toY)

                    return (
                      <svg
                        ref={svgRef}
                        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                        className="block h-auto w-full select-none"
                        role="img"
                        aria-label={`Sawtooth Ebbinghaus forgetting curve for ${unit.name}`}
                        onPointerMove={(e) => handlePointer(e.clientX)}
                        onPointerDown={(e) => handlePointer(e.clientX)}
                        onPointerLeave={() => setHoverMs(null)}
                      >
                        <defs>
                          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={accent} stopOpacity={theme === 'dark' ? '0.32' : '0.24'} />
                            <stop offset="100%" stopColor={accent} stopOpacity="0.01" />
                          </linearGradient>
                          <pattern id={dotGridId} width="18" height="18" patternUnits="userSpaceOnUse">
                            <circle
                              cx="1"
                              cy="1"
                              r="0.9"
                              fill={theme === 'dark' ? 'rgba(226,234,252,0.08)' : 'rgba(18,30,56,0.06)'}
                            />
                          </pattern>
                        </defs>

                        {/* Subtle dot-grid backdrop */}
                        <rect
                          x={PAD_L}
                          y={PAD_T}
                          width={PLOT_W}
                          height={PLOT_H}
                          fill={`url(#${dotGridId})`}
                        />

                        {/* Danger zone band (0% – 60%) */}
                        <rect
                          x={PAD_L}
                          y={dangerY}
                          width={PLOT_W}
                          height={baselineY - dangerY}
                          fill={theme === 'dark' ? 'rgba(239,68,68,0.06)' : 'rgba(239,68,68,0.045)'}
                        />

                        {/* Horizontal grid lines */}
                        {[0, 25, 60, 100].map((v) => {
                          const y = toY(v)
                          const isDanger = v === RETENTION_CRITICAL_THRESHOLD
                          return (
                            <g key={v}>
                              <line
                                x1={PAD_L}
                                x2={PAD_L + PLOT_W}
                                y1={y}
                                y2={y}
                                stroke={
                                  isDanger
                                    ? '#EF4444'
                                    : theme === 'dark'
                                      ? 'rgba(226,234,252,0.12)'
                                      : 'rgba(18,30,56,0.10)'
                                }
                                strokeWidth={isDanger ? 1.6 : 1}
                                strokeDasharray={isDanger ? '6 5' : undefined}
                              />
                              <text
                                x={PAD_L - 8}
                                y={y + 4}
                                textAnchor="end"
                                fontSize="11"
                                fontWeight={isDanger ? '700' : '500'}
                                fill={
                                  isDanger
                                    ? '#EF4444'
                                    : theme === 'dark'
                                      ? '#9BAAC6'
                                      : '#455470'
                                }
                                className="tabular-nums"
                              >
                                {v}%
                              </text>
                            </g>
                          )
                        })}

                        {/* Gradient area fill beneath historical curve */}
                        {histArea && (
                          <motion.path
                            key={`area-${histArea}`}
                            d={histArea}
                            fill={`url(#${gradId})`}
                            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.4 }}
                          />
                        )}

                        {/* 60% crossing vertical drop & dot */}
                        {crossX !== null && (
                          <g>
                            <line
                              x1={crossX}
                              x2={crossX}
                              y1={dangerY}
                              y2={baselineY}
                              stroke="#EF4444"
                              strokeWidth="1.3"
                              strokeDasharray="3 3"
                              strokeOpacity="0.75"
                            />
                            <motion.circle
                              cx={crossX}
                              cy={dangerY}
                              r="4.5"
                              fill="#EF4444"
                              stroke={theme === 'dark' ? '#0B1120' : '#FFFFFF'}
                              strokeWidth="2"
                              initial={prefersReducedMotion ? false : { scale: 0, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={{ type: 'spring', stiffness: 460, damping: 20, delay: 0.2 }}
                              style={{ transformOrigin: `${crossX}px ${dangerY}px` }}
                            />
                          </g>
                        )}

                        {/* Historical sawtooth curve */}
                        {histPath && (
                          <motion.path
                            key={histPath}
                            d={histPath}
                            fill="none"
                            stroke={accent}
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                            animate={{ pathLength: 1 }}
                            transition={{ duration: 0.46, ease: [0.22, 1, 0.36, 1] }}
                          />
                        )}

                        {/* Forecast dashed decay curve */}
                        {forecastPath && (
                          <motion.path
                            d={forecastPath}
                            fill="none"
                            stroke={accent}
                            strokeWidth="2.2"
                            strokeDasharray="6 5"
                            strokeOpacity="0.85"
                            initial={prefersReducedMotion ? false : { opacity: 0 }}
                            animate={{ opacity: 0.85 }}
                            transition={{ duration: 0.4, delay: 0.22 }}
                          />
                        )}

                        {/* Glowing "You are here" marker with synced retention text */}
                        <line
                          x1={nowX}
                          x2={nowX}
                          y1={PAD_T}
                          y2={baselineY}
                          stroke={theme === 'dark' ? '#E2EAFC' : '#121E38'}
                          strokeOpacity="0.3"
                          strokeWidth="1.2"
                        />
                        {!prefersReducedMotion && (
                          <motion.circle
                            cx={nowX}
                            cy={nowY}
                            r="6"
                            fill="none"
                            stroke={tierBorderColor}
                            strokeWidth="2"
                            initial={{ scale: 1, opacity: 0.85 }}
                            animate={{ scale: 2.2, opacity: 0 }}
                            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                            style={{ transformOrigin: `${nowX}px ${nowY}px` }}
                          />
                        )}
                        <circle cx={nowX} cy={nowY} r="9" fill={accent} fillOpacity="0.24" />
                        <circle cx={nowX} cy={nowY} r="5" fill={accent} stroke="#FFFFFF" strokeWidth="2" />
                        <text
                          x={Math.min(SVG_W - 118, Math.max(PAD_L + 4, nowX - 42))}
                          y={PAD_T - 9}
                          fontSize="11"
                          fontWeight="700"
                          fill={theme === 'dark' ? '#EDF2FF' : '#121E38'}
                        >
                          You are here ({retentionText})
                        </text>

                        {/* Hover crosshair */}
                        {hoverSample && (
                          <g pointerEvents="none">
                            <line
                              x1={toX(hoverSample.tMs)}
                              x2={toX(hoverSample.tMs)}
                              y1={PAD_T}
                              y2={baselineY}
                              stroke={theme === 'dark' ? '#FFFFFF' : '#121E38'}
                              strokeOpacity="0.35"
                              strokeWidth="1.1"
                            />
                            <circle
                              cx={toX(hoverSample.tMs)}
                              cy={toY(hoverSample.retention)}
                              r="4.5"
                              fill="#FFFFFF"
                              stroke={accent}
                              strokeWidth="2.4"
                            />
                          </g>
                        )}

                        {/* Start & end dates */}
                        <text x={PAD_L} y={SVG_H - 10} fontSize="11" fontWeight="500" fill={theme === 'dark' ? '#9BAAC6' : '#455470'}>
                          {formatDateTimeCompact(curve.minMs).split(',')[0]}
                        </text>
                        <text
                          x={PAD_L + PLOT_W}
                          y={SVG_H - 10}
                          textAnchor="end"
                          fontSize="11"
                          fontWeight="500"
                          fill={theme === 'dark' ? '#9BAAC6' : '#455470'}
                        >
                          {formatDateTimeCompact(curve.maxMs).split(',')[0]}
                        </text>
                      </svg>
                    )
                  })()}

                  {hoverSample && (
                    <motion.div
                      role="tooltip"
                      initial={{ opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.12 }}
                      style={{ backgroundColor: 'var(--surface-solid)', borderColor: `${accent}55` }}
                      className="pointer-events-none absolute right-4 top-12 rounded-[4px] border px-3 py-1.5 text-xs tabular-nums shadow-lg"
                    >
                      <span className="font-bold text-ink">
                        {formatRetentionPercent(hoverSample.retention, true)}
                      </span>
                      <span className="mx-1.5 text-ink-muted">·</span>
                      <span className="text-ink-muted">
                        {formatDateTimeCompact(hoverSample.tMs)}
                      </span>
                    </motion.div>
                  )}
                </motion.div>

                {/* Decorated collapsible Revision History pull-down */}
                <div
                  style={{
                    backgroundColor: cardSurface,
                    borderColor: innerLine,
                    boxShadow: softShadow,
                  }}
                  className="mt-3 overflow-hidden rounded-[4px] border"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteIdx(null)
                      setHistoryOpen((prev) => !prev)
                    }}
                    aria-expanded={historyOpen}
                    className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-subtle/70"
                  >
                    <span className="inline-flex items-center gap-2">
                      <History className="size-3.5" style={{ color: accent }} aria-hidden="true" />
                      <span>Revision history ({curve.events.length})</span>
                      <span className="hidden text-[11px] font-normal text-ink-muted sm:inline">
                        · edit time or delete
                      </span>
                    </span>
                    <motion.span
                      animate={{ rotate: historyOpen ? 180 : 0 }}
                      transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="text-ink-muted"
                    >
                      <ChevronDown className="size-4" aria-hidden="true" />
                    </motion.span>
                  </button>

                  <AnimatePresence initial={false}>
                    {historyOpen && (
                      <motion.div
                        key="hist-body"
                        initial={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                        transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden border-t border-line"
                      >
                        <ul className="subtle-scroll max-h-[168px] divide-y divide-line overflow-y-auto px-3.5 py-1">
                          <AnimatePresence initial={false}>
                            {curve.events.map((ev, idx) => {
                              const confirming = confirmDeleteIdx === idx
                              return (
                                <motion.li
                                  key={`${ev.stage}-${ev.timestamp}-${idx}`}
                                  layout="position"
                                  initial={prefersReducedMotion ? false : { opacity: 0, x: -6 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 14 }}
                                  transition={{ duration: 0.16 }}
                                  className="flex min-h-[42px] flex-wrap items-center justify-between gap-2 py-1 text-xs tabular-nums"
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <span
                                      className="inline-flex min-w-[56px] justify-center rounded-[3px] border px-1.5 py-0.5 text-[11px] font-bold"
                                      style={{
                                        backgroundColor: `${accent}20`,
                                        borderColor: `${accent}44`,
                                        color: accent,
                                      }}
                                    >
                                      {ev.stage === 'studied' ? 'Studied' : ev.stage.toUpperCase()}
                                    </span>
                                    <span className="truncate font-medium text-ink">
                                      {formatDateTimeCompact(ev.timestamp)}
                                    </span>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {confirming && onDeleteEvent ? (
                                      <>
                                        <motion.button
                                          type="button"
                                          whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
                                          onClick={() => {
                                            setConfirmDeleteIdx(null)
                                            setEditingEvent(null)
                                            onDeleteEvent(idx)
                                          }}
                                          aria-label={`Confirm delete ${ev.stage} revision`}
                                          className="inline-flex min-h-[30px] items-center rounded-[3px] bg-[#C81E35] px-2.5 text-[11px] font-bold text-white hover:opacity-90"
                                        >
                                          Remove
                                        </motion.button>
                                        <motion.button
                                          type="button"
                                          whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
                                          onClick={() => setConfirmDeleteIdx(null)}
                                          className="inline-flex min-h-[30px] items-center rounded-[3px] border border-line-strong/60 bg-surface px-2 text-[11px] font-semibold text-ink-muted hover:text-ink"
                                        >
                                          Cancel
                                        </motion.button>
                                      </>
                                    ) : (
                                      <>
                                        {onUpdateEventTimestamp && (
                                          <motion.button
                                            type="button"
                                            whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
                                            onClick={(e) =>
                                              setEditingEvent({
                                                index: idx,
                                                timestamp: ev.timestamp,
                                                stage: ev.stage,
                                                anchor: e.currentTarget,
                                              })
                                            }
                                            className="inline-flex min-h-[30px] items-center gap-1 rounded-[3px] border border-line-strong/60 bg-surface px-2 text-[11px] font-semibold text-ink-muted hover:border-line-strong hover:text-ink"
                                          >
                                            <Clock className="size-3" aria-hidden="true" />
                                            Edit time
                                          </motion.button>
                                        )}
                                        {onDeleteEvent && (
                                          <motion.button
                                            type="button"
                                            whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
                                            onClick={() => setConfirmDeleteIdx(idx)}
                                            aria-label={`Delete ${ev.stage} revision from ${formatDateTimeCompact(ev.timestamp)}`}
                                            title="Delete revision"
                                            className="inline-flex min-h-[30px] items-center gap-1 rounded-[3px] border border-line-strong/60 bg-surface px-2 text-[11px] font-semibold text-ink-muted transition-colors hover:border-rose-500/60 hover:bg-rose-500/10 hover:text-[var(--exam-urgent)]"
                                          >
                                            <Trash2 className="size-3" aria-hidden="true" />
                                            <span className="hidden sm:inline">Delete</span>
                                          </motion.button>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </motion.li>
                              )
                            })}
                          </AnimatePresence>
                        </ul>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-3">
              <div className="inline-flex items-stretch overflow-hidden rounded-[4px] shadow-md">
                <motion.button
                  ref={btnRef}
                  type="button"
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                  onClick={() => {
                    burstConfettiFromElement(btnRef.current, accent)
                    playCelebrateChord()
                    onReviseDone()
                  }}
                  style={{
                    backgroundColor: accent,
                    color: theme === 'dark' ? '#0B1120' : '#FFFFFF',
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 px-4 text-sm font-semibold transition-[filter] hover:brightness-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]"
                >
                  <Check className="size-4" strokeWidth={2.8} aria-hidden="true" />
                  {unit.studied ? 'Revise Done' : 'Mark Studied'}
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
                  onClick={(e) => setPickerAnchor((prev) => (prev ? null : e.currentTarget))}
                  aria-label="Log revision with custom date and time"
                  aria-expanded={pickerOpen}
                  aria-haspopup="dialog"
                  title="Pick exact date & time"
                  style={{
                    backgroundColor: accent,
                    color: theme === 'dark' ? '#0B1120' : '#FFFFFF',
                    borderLeftColor:
                      theme === 'dark' ? 'rgba(11,17,32,0.2)' : 'rgba(255,255,255,0.34)',
                  }}
                  className="inline-flex min-h-[44px] w-10 items-center justify-center border-l transition-[filter] hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]"
                >
                  <motion.span
                    animate={{ rotate: pickerOpen ? 180 : 0 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-center justify-center"
                  >
                    <ChevronDown className="size-4" strokeWidth={2.5} aria-hidden="true" />
                  </motion.span>
                </motion.button>
              </div>
            </div>
            </div>

            <RevisionDateTimePopover
              open={pickerOpen}
              anchorEl={pickerAnchor}
              title={`${subjectName} · ${unit.name}`}
              stageForPreview={metrics.highestStage ?? 'studied'}
              hasPyqs={unit.pyqs}
              accent={accent}
              theme={theme}
              onClose={() => setPickerAnchor(null)}
              onConfirm={(ts) => onReviseDone(ts)}
            />

            <RevisionDateTimePopover
              open={editingEvent !== null}
              anchorEl={editingEvent?.anchor ?? null}
              title={`${unit.name} · ${editingEvent?.stage === 'studied' ? 'Studied' : editingEvent?.stage.toUpperCase() ?? ''}`}
              stageForPreview={editingEvent?.stage ?? 'studied'}
              hasPyqs={unit.pyqs}
              accent={accent}
              theme={theme}
              initialTimestampMs={editingEvent?.timestamp}
              confirmLabel="Update time"
              onClose={() => setEditingEvent(null)}
              onConfirm={(ts) => {
                if (editingEvent && onUpdateEventTimestamp) {
                  onUpdateEventTimestamp(editingEvent.index, ts)
                }
              }}
            />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
