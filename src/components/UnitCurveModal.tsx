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
  theme,
  unit,
  nowMs,
  onClose,
  onReviseDone,
  onUpdateEventTimestamp,
  onDeleteEvent,
  onUpdateNotes,
}: UnitCurveModalProps) {
  const prefersReducedMotion = useReducedMotion()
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
  const dotColor = isCritical ? '#DC2626' : isDueSoon ? '#D97706' : '#16A34A'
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
            className="absolute inset-0 bg-black/40"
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
            className="subtle-scroll relative z-10 max-h-[92dvh] w-full max-w-[680px] overflow-y-auto rounded-2xl border border-line-strong bg-[var(--surface-solid)] p-5 shadow-2xl sm:p-6"
          >
            {/* Calm Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-muted">
                  {subjectName} · Forgetting curve
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-semibold tracking-tight text-ink">
                  {unit.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close forgetting curve"
                className="btn-press inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {/* Quiet Stage Strip (PYQs hidden) */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Completed stages">
              {TICK_COLUMNS.filter((c) => c !== 'pyqs').map((col) => {
                const done = unit[col]
                return (
                  <span
                    key={col}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium ${
                      done
                        ? 'bg-surface-subtle text-ink'
                        : 'text-ink-muted/65'
                    }`}
                  >
                    <span
                      className="size-1.5 rounded-full"
                      style={{
                        backgroundColor: done ? accent : 'var(--line-strong)',
                      }}
                      aria-hidden="true"
                    />
                    {TICK_COLUMN_LABELS[col]}
                  </span>
                )
              })}
            </div>

            {!curve ? (
              <div className="mt-4 rounded-xl bg-surface-subtle p-6 text-center">
                <p className="text-sm font-medium text-ink">
                  This unit hasn&apos;t been studied yet.
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Mark it studied below to start tracking its retention curve.
                </p>
              </div>
            ) : (
              <>
                {/* 4 Quiet Stat Cards — numbers & context only */}
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl bg-surface-subtle p-3">
                    <span className="text-xs text-ink-muted">Retention</span>
                    <p className="mt-1 font-numeric text-xl font-semibold leading-none text-ink tabular-nums">
                      {retentionText}
                    </p>
                    <span className="mt-1.5 block text-[11px] text-ink-muted tabular-nums">
                      {metrics.elapsedDays * MS_PER_DAY < 60_000
                        ? 'Just now'
                        : `${formatRelativeSpan(metrics.elapsedDays * MS_PER_DAY)} ago`}
                    </span>
                  </div>

                  <div className="rounded-xl bg-surface-subtle p-3">
                    <span className="text-xs text-ink-muted">Status</span>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold leading-tight text-ink">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: dotColor }}
                        aria-hidden="true"
                      />
                      {statusShort}
                    </p>
                    <span className="mt-1.5 block text-[11px] text-ink-muted">
                      {statusSub}
                    </span>
                  </div>

                  <div className="rounded-xl bg-surface-subtle p-3">
                    <span className="text-xs text-ink-muted">Stability</span>
                    <p className="mt-1 font-numeric text-xl font-semibold leading-none text-ink tabular-nums">
                      {curve.stabilityDays.toFixed(1)}d
                    </p>
                    <span className="mt-1.5 block text-[11px] text-ink-muted">
                      {stageShort}
                    </span>
                  </div>

                  <div className="rounded-xl bg-surface-subtle p-3">
                    <span className="text-xs text-ink-muted">Crosses 60%</span>
                    <p className="mt-1 text-xs font-semibold leading-snug text-ink tabular-nums">
                      {nextDisplay?.projectedLabel ?? '—'}
                    </p>
                    <span
                      className={`mt-1.5 block text-[11px] tabular-nums ${
                        metrics.overdueMs > 0
                          ? 'font-medium text-[var(--exam-urgent)]'
                          : 'text-ink-muted'
                      }`}
                    >
                      {metrics.overdueLabel}
                    </span>
                  </div>
                </div>

                {/* Clean Sawtooth Chart */}
                <div className="relative mt-4 rounded-xl border border-line bg-surface p-3">
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-[2px] w-3.5 rounded-full" style={{ backgroundColor: accent }} aria-hidden="true" />
                        History
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3.5 border-t border-dashed" style={{ borderColor: accent }} aria-hidden="true" />
                        Forecast
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3.5 border-t border-dashed border-red-500" aria-hidden="true" />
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
                            <stop offset="0%" stopColor={accent} stopOpacity="0.14" />
                            <stop offset="100%" stopColor={accent} stopOpacity="0.01" />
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
                                stroke={isDanger ? '#DC2626' : theme === 'dark' ? 'rgba(242,244,248,0.08)' : 'rgba(20,23,31,0.07)'}
                                strokeWidth={isDanger ? 1.2 : 1}
                                strokeDasharray={isDanger ? '5 4' : undefined}
                              />
                              <text
                                x={PAD_L - 8}
                                y={y + 4}
                                textAnchor="end"
                                fontSize="10"
                                fill={isDanger ? '#DC2626' : theme === 'dark' ? '#848DA1' : '#667085'}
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
                              stroke="#DC2626"
                              strokeWidth="1"
                              strokeDasharray="3 3"
                              strokeOpacity="0.55"
                            />
                            <circle cx={crossX} cy={dangerY} r="3.5" fill="#DC2626" />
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
                          stroke={theme === 'dark' ? 'rgba(242,244,248,0.2)' : 'rgba(20,23,31,0.18)'}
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
                          stroke={theme === 'dark' ? '#161922' : '#FFFFFF'}
                          strokeWidth="2"
                        />
                        <text
                          x={Math.min(SVG_W - 112, Math.max(PAD_L + 4, nowX - 38))}
                          y={PAD_T - 8}
                          fontSize="10"
                          fontWeight="600"
                          fill={theme === 'dark' ? '#F2F4F8' : '#14171F'}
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
                              stroke={theme === 'dark' ? 'rgba(242,244,248,0.35)' : 'rgba(20,23,31,0.3)'}
                              strokeWidth="1"
                            />
                            <circle
                              cx={toX(hoverSample.tMs)}
                              cy={toY(hoverSample.retention)}
                              r="4"
                              fill="#FFFFFF"
                              stroke={accent}
                              strokeWidth="2"
                            />
                          </g>
                        )}

                        <text x={PAD_L} y={SVG_H - 8} fontSize="10" fill={theme === 'dark' ? '#848DA1' : '#667085'}>
                          {formatDateTimeCompact(curve.minMs).split(',')[0]}
                        </text>
                        <text
                          x={PAD_L + PLOT_W}
                          y={SVG_H - 8}
                          textAnchor="end"
                          fontSize="10"
                          fill={theme === 'dark' ? '#848DA1' : '#667085'}
                        >
                          {formatDateTimeCompact(curve.maxMs).split(',')[0]}
                        </text>
                      </svg>
                    )
                  })()}

                  {hoverSample && (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute right-3 top-10 rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-xs tabular-nums shadow-md"
                    >
                      <span className="font-semibold text-ink">
                        {formatRetentionPercent(hoverSample.retention, true)}
                      </span>
                      <span className="mx-1.5 text-ink-muted">·</span>
                      <span className="text-ink-muted">
                        {formatDateTimeCompact(hoverSample.tMs)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Collapsible Revision History with Edit & Delete */}
                <div className="mt-3 overflow-hidden rounded-xl border border-line">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteIdx(null)
                      setHistoryOpen((prev) => !prev)
                    }}
                    aria-expanded={historyOpen}
                    className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle/70"
                  >
                    <span>
                      Revision history ({curve.events.length})
                      <span className="ml-1.5 hidden font-normal text-ink-muted sm:inline">
                        · edit time or delete
                      </span>
                    </span>
                    <ChevronDown
                      className={`size-4 text-ink-muted transition-transform duration-150 ${historyOpen ? 'rotate-180' : ''}`}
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
                        className="overflow-hidden border-t border-line"
                      >
                        <ul className="subtle-scroll max-h-[164px] divide-y divide-line overflow-y-auto px-3.5 py-1">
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
                                  className="flex min-h-[42px] flex-wrap items-center justify-between gap-2 py-1 text-xs tabular-nums"
                                >
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <span className="min-w-[48px] font-semibold text-ink">
                                      {ev.stage === 'studied' ? 'Studied' : ev.stage.toUpperCase()}
                                    </span>
                                    <span
                                      className="truncate text-ink-muted"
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
                                          className="btn-press inline-flex min-h-[30px] items-center rounded-lg bg-[#DC2626] px-2.5 text-[11px] font-semibold text-white hover:opacity-90"
                                        >
                                          Remove
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteIdx(null)}
                                          className="btn-press inline-flex min-h-[30px] items-center rounded-lg border border-line px-2 text-[11px] font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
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
                                            className="btn-press inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-line bg-surface-subtle/60 px-2 text-[11px] font-medium text-ink-muted hover:border-line-strong hover:text-ink"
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
                                            className="btn-press inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-line bg-surface-subtle/60 px-2 text-[11px] font-medium text-ink-muted hover:border-red-500/40 hover:bg-red-500/10 hover:text-[var(--exam-urgent)]"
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
              <div className="mt-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-ink-muted">
                    Notes &amp; weak topics
                  </span>
                  <textarea
                    rows={2}
                    value={unit.notes ?? ''}
                    onChange={(e) => onUpdateNotes(e.target.value)}
                    placeholder="Key formulas, tricky proofs, or topics to revisit..."
                    className="w-full resize-none rounded-xl border border-line bg-surface-subtle/60 px-3 py-2 text-xs text-ink placeholder:text-ink-muted/75 focus:border-line-strong focus:bg-surface focus:outline-none"
                  />
                </label>
              </div>
            )}

            {/* Right-aligned clean action footer */}
            <div className="mt-4 flex justify-end border-t border-line pt-4">
              <div className="inline-flex items-stretch overflow-hidden rounded-lg bg-ink text-[var(--ink-inverse)]">
                <button
                  ref={btnRef}
                  type="button"
                  onClick={() => {
                    burstConfettiFromElement(btnRef.current, accent)
                    playCelebrateChord()
                    onReviseDone()
                  }}
                  className="btn-press inline-flex min-h-[42px] items-center gap-1.5 px-4 text-sm font-medium hover:opacity-92"
                >
                  <Check className="size-4" strokeWidth={2} aria-hidden="true" />
                  {unit.studied ? 'Revise Done' : 'Mark Studied'}
                </button>

                <button
                  type="button"
                  onClick={(e) => setPickerAnchor((prev) => (prev ? null : e.currentTarget))}
                  aria-label="Log revision with custom date and time"
                  aria-expanded={pickerOpen}
                  aria-haspopup="dialog"
                  className="btn-press inline-flex min-h-[42px] w-9 items-center justify-center border-l border-white/20 hover:opacity-92"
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
