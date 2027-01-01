import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, ChevronDown, Clock, Trash2, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { burstConfettiFromElement } from '../lib/confetti'
import { playCelebrateChord } from '../lib/sound'
import { TICK_COLUMN_LABELS, TICK_COLUMNS, type UnitRecord } from '../types/tracker'
import {
  buildEbbinghausCurveData,
  formatDateTimeCompact,
  formatRelativeSpan,
  formatRetentionPercent,
  getNextRevisionDisplay,
  getNextRevisionStageForAction,
  getUnitRetentionMetrics,
  MS_PER_DAY,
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
  onUpdateNotes?: (notes: string) => void
}

const SVG_W = 640
const SVG_H = 212
const PAD_L = 40
const PAD_R = 16
const PAD_T = 22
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
  theme: _theme,
  unit,
  nowMs,
  onClose,
  onReviseDone,
  onUpdateEventTimestamp,
  onDeleteEvent,
  onUpdateNotes,
}: UnitCurveModalProps) {
  const prefersReducedMotion = useReducedMotion()
  void _theme
  const gradId = useId()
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
      Math.min(1, (((clientX - rect.left) / Math.max(1, rect.width)) * SVG_W - PAD_L) / PLOT_W),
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
  const dotColor = isCritical ? '#ff4d5a' : isDueSoon ? '#fd9432' : '#3dfc8a'
  const statusShort = isCritical
    ? 'Critical'
    : isDueSoon
      ? 'Due soon'
      : metrics?.tier === 'safe'
        ? 'Strong'
        : 'Not started'
  const statusSub = isCritical
    ? 'Below 60%'
    : isDueSoon
      ? '60–75% range'
      : metrics?.tier === 'safe'
        ? 'Above 75%'
        : 'Unstudied'
  const stageShort =
    metrics?.highestStage === 'studied'
      ? 'Studied stage'
      : metrics?.highestStage
        ? `${metrics.highestStage.toUpperCase()} stage`
        : 'No stage'
  const retentionText =
    unit && metrics ? formatRetentionPercent(metrics.retentionPercent, unit.studied) : '0%'

  return (
    <AnimatePresence>
      {open && unit && metrics && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={`Forgetting curve for ${subjectName} ${unit.name}`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={handleClose}
            className="absolute inset-0 bg-black/75"
          />

          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 6 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
            }
            className="hud hud-neon scan subtle-scroll relative z-10 max-h-[92dvh] w-full max-w-[680px] overflow-y-auto p-5 sm:p-6"
          >
            {/* Tactical Header */}
            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="label">
                  {subjectName} · Forgetting Curve
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
                  {unit.name}<span className="text-[#3dfc8a]">.</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close forgetting curve"
                className="btn-press inline-flex size-10 shrink-0 items-center justify-center border border-[#223029] bg-[#080c0a] text-[#90a299] hover:border-[#3dfc8a] hover:text-[#3dfc8a]"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {/* Stage Strip (PYQs hidden) */}
            <div className="relative z-10 mt-3 flex flex-wrap items-center gap-1.5" aria-label="Completed stages">
              {TICK_COLUMNS.filter((c) => c !== 'pyqs').map((col) => {
                const done = unit[col]
                return (
                  <span
                    key={col}
                    className={`inline-flex items-center gap-1.5 border px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider ${
                      done
                        ? 'border-[#3dfc8a]/50 bg-[#3dfc8a]/10 text-[#3dfc8a]'
                        : 'border-[#223029] bg-[#080c0a] text-[#6b7d74]'
                    }`}
                  >
                    <span
                      className="size-1.5 rounded-full"
                      style={{
                        backgroundColor: done ? '#3dfc8a' : '#385046',
                      }}
                      aria-hidden="true"
                    />
                    {TICK_COLUMN_LABELS[col]}
                  </span>
                )
              })}
            </div>

            {!curve ? (
              <div className="relative z-10 mt-4 border border-[#223029] bg-[#080c0a] p-6 text-center">
                <p className="font-display text-sm font-bold uppercase tracking-wider text-[#e6f0ea]">
                  Unit not studied yet
                </p>
                <p className="mt-1 font-mono text-xs text-[#90a299]">
                  &gt; mark it studied below to initialize its retention curve.
                </p>
              </div>
            ) : (
              <>
                {/* 4 Tactical Stat Tiles */}
                <div className="relative z-10 mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="border border-[#223029] bg-[#080c0a] p-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299]">Retention</span>
                    <p className="mt-1 font-mono text-xl font-bold leading-none text-[#3dfc8a] tabular-nums">
                      {retentionText}
                    </p>
                    <span className="mt-1.5 block font-mono text-[11px] text-[#90a299] tabular-nums">
                      {metrics.elapsedDays * MS_PER_DAY < 60_000
                        ? 'Just now'
                        : `${formatRelativeSpan(metrics.elapsedDays * MS_PER_DAY)} ago`}
                    </span>
                  </div>

                  <div className="border border-[#223029] bg-[#080c0a] p-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299]">Status</span>
                    <p className="mt-1 flex items-center gap-1.5 font-display text-sm font-bold uppercase leading-tight text-[#e6f0ea]">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: dotColor }}
                        aria-hidden="true"
                      />
                      {statusShort}
                    </p>
                    <span className="mt-1.5 block font-mono text-[11px] text-[#90a299]">
                      {statusSub}
                    </span>
                  </div>

                  <div className="border border-[#223029] bg-[#080c0a] p-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299]">Stability</span>
                    <p className="mt-1 font-mono text-xl font-bold leading-none text-[#fd9432] tabular-nums">
                      {curve.stabilityDays.toFixed(1)}d
                    </p>
                    <span className="mt-1.5 block font-mono text-[11px] text-[#90a299]">
                      {stageShort}
                    </span>
                  </div>

                  <div className="border border-[#223029] bg-[#080c0a] p-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299]">Crosses 60%</span>
                    <p className="mt-1 font-mono text-xs font-semibold leading-snug text-[#e6f0ea] tabular-nums">
                      {nextDisplay?.projectedLabel ?? '—'}
                    </p>
                    <span
                      className={`mt-1.5 block font-mono text-[11px] tabular-nums ${
                        metrics.overdueMs > 0
                          ? 'font-semibold text-[#ff6b76]'
                          : 'text-[#90a299]'
                      }`}
                    >
                      {metrics.overdueLabel}
                    </span>
                  </div>
                </div>

                {/* Tactical Sawtooth Chart */}
                <div className="relative z-10 mt-4 border border-[#223029] bg-[#080c0a] p-3">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-[#90a299]">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-[2px] w-3.5" style={{ backgroundColor: accent }} aria-hidden="true" />
                        History
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3.5 border-t border-dashed" style={{ borderColor: accent }} aria-hidden="true" />
                        Forecast
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3.5 border-t border-dashed border-[#ff4d5a]" aria-hidden="true" />
                        60%
                      </span>
                    </div>
                    <span>Hover to inspect</span>
                  </div>

                  {(() => {
                    const span = Math.max(1, curve.maxMs - curve.minMs)
                    const toX = (t: number) => PAD_L + ((t - curve.minMs) / span) * PLOT_W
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
                        aria-label={`Forgetting curve for ${unit.name}`}
                        onPointerMove={(e) => handlePointer(e.clientX)}
                        onPointerDown={(e) => handlePointer(e.clientX)}
                        onPointerLeave={() => setHoverMs(null)}
                      >
                        <defs>
                          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={accent} stopOpacity="0.24" />
                            <stop offset="100%" stopColor={accent} stopOpacity="0.02" />
                          </linearGradient>
                        </defs>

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
                                stroke={isDanger ? '#ff4d5a' : '#223029'}
                                strokeWidth={isDanger ? 1.2 : 1}
                                strokeDasharray={isDanger ? '5 4' : undefined}
                              />
                              <text
                                x={PAD_L - 8}
                                y={y + 4}
                                textAnchor="end"
                                fontSize="10"
                                fill={isDanger ? '#ff6b76' : '#90a299'}
                                className="tabular-nums"
                              >
                                {v}%
                              </text>
                            </g>
                          )
                        })}

                        {histArea && <path d={histArea} fill={`url(#${gradId})`} />}

                        {crossX !== null && (
                          <g>
                            <line
                              x1={crossX}
                              x2={crossX}
                              y1={dangerY}
                              y2={baselineY}
                              stroke="#ff4d5a"
                              strokeWidth="1"
                              strokeDasharray="3 3"
                              strokeOpacity="0.7"
                            />
                            <circle cx={crossX} cy={dangerY} r="3.5" fill="#ff4d5a" />
                          </g>
                        )}

                        {histPath && (
                          <motion.path
                            key={histPath}
                            d={histPath}
                            fill="none"
                            stroke={accent}
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                            animate={{ pathLength: 1 }}
                            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                          />
                        )}

                        {forecastPath && (
                          <path
                            d={forecastPath}
                            fill="none"
                            stroke={accent}
                            strokeWidth="1.8"
                            strokeDasharray="5 4"
                            strokeOpacity="0.7"
                          />
                        )}

                        <line
                          x1={nowX}
                          x2={nowX}
                          y1={PAD_T}
                          y2={baselineY}
                          stroke="#385046"
                          strokeWidth="1"
                        />
                        {!prefersReducedMotion && (
                          <motion.circle
                            cx={nowX}
                            cy={nowY}
                            fill={accent}
                            initial={{ r: 5, opacity: 0.45 }}
                            animate={{ r: [5, 13, 5], opacity: [0.45, 0, 0.45] }}
                            transition={{
                              duration: 2.2,
                              repeat: Infinity,
                              ease: 'easeInOut',
                            }}
                          />
                        )}
                        <circle
                          cx={nowX}
                          cy={nowY}
                          r="4.5"
                          fill={accent}
                          stroke="#060907"
                          strokeWidth="2"
                        />
                        <text
                          x={Math.min(SVG_W - 118, Math.max(PAD_L + 4, nowX - 38))}
                          y={PAD_T - 8}
                          fontSize="10"
                          fontWeight="600"
                          fill="#e6f0ea"
                        >
                          You are here ({retentionText})
                        </text>

                        {hoverSample && (
                          <g pointerEvents="none">
                            <line
                              x1={toX(hoverSample.tMs)}
                              x2={toX(hoverSample.tMs)}
                              y1={PAD_T}
                              y2={baselineY}
                              stroke="#3dfc8a"
                              strokeOpacity="0.45"
                              strokeWidth="1"
                            />
                            <circle
                              cx={toX(hoverSample.tMs)}
                              cy={toY(hoverSample.retention)}
                              r="4"
                              fill="#060907"
                              stroke={accent}
                              strokeWidth="2"
                            />
                          </g>
                        )}

                        <text x={PAD_L} y={SVG_H - 8} fontSize="10" fill="#90a299">
                          {formatDateTimeCompact(curve.minMs).split(',')[0]}
                        </text>
                        <text
                          x={PAD_L + PLOT_W}
                          y={SVG_H - 8}
                          textAnchor="end"
                          fontSize="10"
                          fill="#90a299"
                        >
                          {formatDateTimeCompact(curve.maxMs).split(',')[0]}
                        </text>
                      </svg>
                    )
                  })()}

                  {hoverSample && (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute right-3 top-10 border border-[#3dfc8a]/60 bg-[#0d1412] px-2.5 py-1 font-mono text-xs tabular-nums"
                    >
                      <span className="font-bold text-[#3dfc8a]">
                        {formatRetentionPercent(hoverSample.retention, true)}
                      </span>
                      <span className="mx-1.5 text-[#385046]">·</span>
                      <span className="text-[#90a299]">
                        {formatDateTimeCompact(hoverSample.tMs)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Collapsible Revision History with Edit & Delete */}
                <div className="relative z-10 mt-3 overflow-hidden border border-[#223029] bg-[#080c0a]">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteIdx(null)
                      setHistoryOpen((prev) => !prev)
                    }}
                    aria-expanded={historyOpen}
                    className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3.5 font-mono text-xs font-semibold text-[#e6f0ea] transition-colors hover:bg-[#141d1a]"
                  >
                    <span>
                      REVISION HISTORY ({curve.events.length})
                      <span className="ml-1.5 hidden font-normal text-[#90a299] sm:inline">
                        · edit time or delete
                      </span>
                    </span>
                    <ChevronDown
                      className={`size-4 text-[#3dfc8a] transition-transform duration-150 ${historyOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {historyOpen && (
                      <motion.div
                        key="hist-body"
                        initial={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                        transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden border-t border-[#223029]"
                      >
                        <ul className="subtle-scroll max-h-[164px] divide-y divide-[#223029] overflow-y-auto px-3.5 py-1">
                          <AnimatePresence initial={false}>
                            {curve.events.map((ev, idx) => {
                              const confirming = confirmDeleteIdx === idx
                              return (
                                <motion.li
                                  key={`${ev.stage}-${ev.timestamp}-${idx}`}
                                  layout="position"
                                  initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 10 }}
                                  transition={{ duration: 0.14 }}
                                  className="flex min-h-[42px] flex-wrap items-center justify-between gap-2 py-1 font-mono text-xs tabular-nums"
                                >
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <span className="min-w-[54px] font-bold uppercase text-[#3dfc8a]">
                                      {ev.stage === 'studied' ? 'Studied' : ev.stage.toUpperCase()}
                                    </span>
                                    <span
                                      className="truncate text-[#90a299]"
                                      title={new Date(ev.timestamp).toLocaleString('en-IN')}
                                    >
                                      {formatDateTimeCompact(ev.timestamp)}
                                    </span>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {confirming && onDeleteEvent ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setConfirmDeleteIdx(null)
                                            setEditingEvent(null)
                                            onDeleteEvent(idx)
                                          }}
                                          aria-label={`Confirm delete ${ev.stage} revision`}
                                          className="btn-press inline-flex min-h-[30px] items-center bg-[#ff4d5a] px-2.5 text-[11px] font-bold uppercase text-[#060907] hover:opacity-90"
                                        >
                                          Remove
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteIdx(null)}
                                          className="btn-press inline-flex min-h-[30px] items-center border border-[#223029] px-2 text-[11px] font-semibold text-[#90a299] hover:text-[#e6f0ea]"
                                        >
                                          Cancel
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        {onUpdateEventTimestamp && (
                                          <button
                                            type="button"
                                            onClick={(e) =>
                                              setEditingEvent({
                                                index: idx,
                                                timestamp: ev.timestamp,
                                                stage: ev.stage,
                                                anchor: e.currentTarget,
                                              })
                                            }
                                            className="btn-press inline-flex min-h-[30px] items-center gap-1 border border-[#223029] bg-[#0d1412] px-2 text-[11px] font-semibold text-[#90a299] hover:border-[#3dfc8a] hover:text-[#3dfc8a]"
                                          >
                                            <Clock className="size-3" aria-hidden="true" />
                                            Edit time
                                          </button>
                                        )}
                                        {onDeleteEvent && (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteIdx(idx)}
                                            aria-label={`Delete ${ev.stage} revision from ${formatDateTimeCompact(ev.timestamp)}`}
                                            className="btn-press inline-flex min-h-[30px] items-center gap-1 border border-[#223029] bg-[#0d1412] px-2 text-[11px] font-semibold text-[#90a299] hover:border-[#ff4d5a] hover:text-[#ff6b76]"
                                          >
                                            <Trash2 className="size-3" aria-hidden="true" />
                                            <span className="hidden sm:inline">Delete</span>
                                          </button>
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

            {/* Per-unit revision notes / weak topics */}
            {onUpdateNotes && (
              <div className="relative z-10 mt-3">
                <label className="block">
                  <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#90a299]">
                    Notes &amp; weak topics
                  </span>
                  <textarea
                    rows={2}
                    value={unit.notes ?? ''}
                    onChange={(e) => onUpdateNotes(e.target.value)}
                    placeholder="key formulas, tricky proofs, or topics to revisit..."
                    className="field w-full resize-none px-3 py-2 text-xs"
                  />
                </label>
              </div>
            )}

            {/* Right-aligned tactical action footer */}
            <div className="relative z-10 mt-4 flex justify-end border-t border-[#223029] pt-4">
              <div className="inline-flex items-stretch">
                <button
                  ref={btnRef}
                  type="button"
                  onClick={() => {
                    burstConfettiFromElement(btnRef.current, accent)
                    playCelebrateChord()
                    onReviseDone()
                  }}
                  className="btn-primary min-h-[42px]"
                >
                  <Check className="size-4" strokeWidth={2.4} aria-hidden="true" />
                  {unit.studied ? 'Revise Done' : 'Mark Studied'}
                </button>

                <button
                  type="button"
                  onClick={(e) => setPickerAnchor((prev) => (prev ? null : e.currentTarget))}
                  aria-label="Log revision with custom date and time"
                  aria-expanded={pickerOpen}
                  aria-haspopup="dialog"
                  className="btn-press ml-1 inline-flex min-h-[42px] w-9 items-center justify-center border border-[#3dfc8a]/60 bg-[#080c0a] text-[#3dfc8a] hover:bg-[#3dfc8a]/15"
                >
                  <ChevronDown
                    className={`size-4 transition-transform duration-150 ${pickerOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            <RevisionDateTimePopover
              open={pickerOpen}
              anchorEl={pickerAnchor}
              title={`${subjectName} · ${unit.name}`}
              stageForPreview={getNextRevisionStageForAction(unit)}
              hasPyqs={unit.pyqs}
              accent={accent}
              theme="dark"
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
              theme="dark"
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
