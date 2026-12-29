import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { burstConfettiFromElement } from '../lib/confetti'
import { playCelebrateChord } from '../lib/sound'
import type { UnitRecord } from '../types/tracker'
import {
  buildEbbinghausCurveData,
  formatDateTimeCompact,
  formatRetentionPercent,
  getNextRevisionDisplay,
  getUnitRetentionMetrics,
  RETENTION_CRITICAL_THRESHOLD,
  type CurvePoint,
} from '../utils/forgettingCurve'

interface UnitCurveModalProps {
  open: boolean
  subjectName: string
  accent: string
  theme: 'light' | 'dark'
  unit: UnitRecord | null
  nowMs: number
  onClose: () => void
  onReviseDone: () => void
}

const SVG_W = 680
const SVG_H = 260
const PAD_L = 44
const PAD_R = 20
const PAD_T = 24
const PAD_B = 34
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

export function UnitCurveModal({
  open,
  subjectName,
  accent,
  theme,
  unit,
  nowMs,
  onClose,
  onReviseDone,
}: UnitCurveModalProps) {
  const prefersReducedMotion = useReducedMotion()
  const [hoverMs, setHoverMs] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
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

  // Evaluate nearest retention value on combined curve for tooltip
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

  const tierColor =
    metrics?.tier === 'critical'
      ? theme === 'dark' ? '#FDA4AF' : '#B91C1C'
      : metrics?.tier === 'due-soon'
        ? theme === 'dark' ? '#FCD34D' : '#B45309'
        : theme === 'dark' ? '#6EE7B7' : '#047857'

  const tierLabel =
    metrics?.tier === 'critical'
      ? 'Critical · Revise Now'
      : metrics?.tier === 'due-soon'
        ? 'Due Soon'
        : metrics?.tier === 'safe'
          ? 'Strong / Safe'
          : 'Not started'

  return (
    <AnimatePresence>
      {open && unit && metrics && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Forgetting curve for ${subjectName} ${unit.name}`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          />

          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="bento-glass relative z-10 w-full max-w-2xl rounded-3xl p-5 shadow-2xl sm:p-6"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close forgetting curve"
              className="absolute right-3.5 top-3.5 inline-flex size-[44px] items-center justify-center rounded-xl text-ink-muted hover:bg-surface-subtle hover:text-ink"
            >
              <X className="size-4" aria-hidden="true" />
            </button>

            <div className="pr-10">
              <p className="text-xs font-semibold" style={{ color: accent }}>
                {subjectName} · Ebbinghaus Forgetting Curve
              </p>
              <h2 className="mt-0.5 font-display text-2xl font-bold tracking-tight text-ink">
                {unit.name}
              </h2>
            </div>

            {!curve ? (
              <div className="mt-5 rounded-2xl border border-line bg-surface-subtle/50 p-6 text-center">
                <p className="text-sm font-medium text-ink">
                  This unit hasn&apos;t been studied yet (0% retention).
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Click below to start studying and plot its live decay curve.
                </p>
              </div>
            ) : (
              <>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-line bg-surface-subtle/55 p-3">
                    <span className="text-[11px] font-medium text-ink-muted">
                      Live Retention
                    </span>
                    <p
                      className="mt-0.5 font-numeric text-xl font-bold tabular-nums"
                      style={{ color: tierColor }}
                    >
                      {formatRetentionPercent(metrics.retentionPercent, unit.studied)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-line bg-surface-subtle/55 p-3">
                    <span className="text-[11px] font-medium text-ink-muted">
                      Status
                    </span>
                    <p className="mt-1 text-xs font-bold" style={{ color: tierColor }}>
                      {tierLabel}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-line bg-surface-subtle/55 p-3">
                    <span className="text-[11px] font-medium text-ink-muted">
                      Stability (S)
                    </span>
                    <p className="mt-0.5 font-numeric text-lg font-bold text-ink tabular-nums">
                      {curve.stabilityDays.toFixed(1)}d
                      {curve.hasPyqBonus && (
                        <span className="ml-1 text-[10px] font-semibold text-emerald-500">
                          +20%
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-line bg-surface-subtle/55 p-3">
                    <span className="text-[11px] font-medium text-ink-muted">
                      Crosses 60%
                    </span>
                    <p className="mt-1 text-xs font-bold text-ink tabular-nums">
                      {nextDisplay?.projectedLabel ?? '—'}
                    </p>
                  </div>
                </div>

                {/* Interactive SVG Sawtooth Ebbinghaus Curve */}
                <div className="relative mt-4 rounded-2xl border border-line bg-surface-subtle/40 p-3">
                  {(() => {
                    const span = Math.max(1, curve.maxMs - curve.minMs)
                    const toX = (t: number) =>
                      PAD_L + ((t - curve.minMs) / span) * PLOT_W
                    const toY = (r: number) =>
                      PAD_T + (1 - Math.max(0, Math.min(100, r)) / 100) * PLOT_H
                    const dangerY = toY(RETENTION_CRITICAL_THRESHOLD)
                    const nowX = toX(curve.nowMs)
                    const nowY = toY(curve.nowRetention)
                    const crossX =
                      curve.projected60Ms &&
                      curve.projected60Ms >= curve.minMs &&
                      curve.projected60Ms <= curve.maxMs
                        ? toX(curve.projected60Ms)
                        : null

                    const histPath = pathFromCurve(curve.historyPoints, toX, toY)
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
                                strokeWidth={isDanger ? 1.5 : 1}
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

                        {/* 60% crossing marker */}
                        {crossX !== null && (
                          <g>
                            <line
                              x1={crossX}
                              x2={crossX}
                              y1={dangerY}
                              y2={PAD_T + PLOT_H}
                              stroke="#EF4444"
                              strokeWidth="1.2"
                              strokeDasharray="3 3"
                              strokeOpacity="0.7"
                            />
                            <circle
                              cx={crossX}
                              cy={dangerY}
                              r="4.5"
                              fill="#EF4444"
                              stroke={theme === 'dark' ? '#0B1120' : '#FFFFFF'}
                              strokeWidth="2"
                            />
                          </g>
                        )}

                        {/* Historical sawtooth path */}
                        {histPath && (
                          <motion.path
                            d={histPath}
                            fill="none"
                            stroke={accent}
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                            animate={{ pathLength: 1 }}
                            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                          />
                        )}

                        {/* Forecast dashed decay path */}
                        {forecastPath && (
                          <path
                            d={forecastPath}
                            fill="none"
                            stroke={accent}
                            strokeWidth="2.2"
                            strokeDasharray="6 5"
                            strokeOpacity="0.85"
                          />
                        )}

                        {/* Glowing "You are here" marker */}
                        <line
                          x1={nowX}
                          x2={nowX}
                          y1={PAD_T}
                          y2={PAD_T + PLOT_H}
                          stroke={theme === 'dark' ? '#E2EAFC' : '#121E38'}
                          strokeOpacity="0.3"
                          strokeWidth="1.2"
                        />
                        <circle
                          cx={nowX}
                          cy={nowY}
                          r="9"
                          fill={accent}
                          fillOpacity="0.28"
                        />
                        <circle
                          cx={nowX}
                          cy={nowY}
                          r="5"
                          fill={accent}
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />
                        <text
                          x={Math.min(SVG_W - 110, Math.max(PAD_L + 4, nowX - 38))}
                          y={PAD_T - 8}
                          fontSize="11"
                          fontWeight="700"
                          fill={theme === 'dark' ? '#EDF2FF' : '#121E38'}
                        >
                          You are here ({Math.round(curve.nowRetention)}%)
                        </text>

                        {/* Hover crosshair */}
                        {hoverSample && (
                          <g pointerEvents="none">
                            <line
                              x1={toX(hoverSample.tMs)}
                              x2={toX(hoverSample.tMs)}
                              y1={PAD_T}
                              y2={PAD_T + PLOT_H}
                              stroke={theme === 'dark' ? '#FFFFFF' : '#121E38'}
                              strokeOpacity="0.35"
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

                        {/* Start & end dates */}
                        <text
                          x={PAD_L}
                          y={SVG_H - 10}
                          fontSize="11"
                          fill={theme === 'dark' ? '#9BAAC6' : '#455470'}
                        >
                          {formatDateTimeCompact(curve.minMs).split(',')[0]}
                        </text>
                        <text
                          x={PAD_L + PLOT_W}
                          y={SVG_H - 10}
                          textAnchor="end"
                          fontSize="11"
                          fill={theme === 'dark' ? '#9BAAC6' : '#455470'}
                        >
                          {formatDateTimeCompact(curve.maxMs).split(',')[0]}
                        </text>
                      </svg>
                    )
                  })()}

                  {hoverSample && (
                    <div
                      role="tooltip"
                      className="bento-glass pointer-events-none absolute right-4 top-4 rounded-xl px-3 py-1.5 text-xs tabular-nums shadow-lg"
                    >
                      <span className="font-semibold text-ink">
                        {Math.round(hoverSample.retention)}%
                      </span>
                      <span className="mx-1.5 text-ink-muted">·</span>
                      <span className="text-ink-muted">
                        {formatDateTimeCompact(hoverSample.tMs)}
                      </span>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-ink-muted">
                Formula: <code className="font-mono">R(t) = 100 · exp(−t / S)</code>
              </p>

              <button
                ref={btnRef}
                type="button"
                onClick={() => {
                  burstConfettiFromElement(btnRef.current, accent)
                  playCelebrateChord()
                  onReviseDone()
                }}
                style={{
                  backgroundColor: accent,
                  color: theme === 'dark' ? '#0B1120' : '#FFFFFF',
                }}
                className="btn-press inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-5 text-sm font-semibold shadow-sm hover:brightness-105"
              >
                <Check className="size-4" strokeWidth={2.8} aria-hidden="true" />
                {unit.studied ? 'Revise Done' : 'Mark Studied'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
