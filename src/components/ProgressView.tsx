import { motion, useReducedMotion } from 'motion/react'
import { ArrowRight, BookOpen, Flame, Target, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { cn } from '../lib/cn'
import { formatShortDate } from '../lib/dates'
import {
  getOverallProgress,
  getSemesterProgress,
  getSubjectProgress,
} from '../lib/metrics'
import { getSubjectAccent } from '../lib/subject-colors'
import { useTrackerStore } from '../store/useTrackerStore'
import {
  getLiveAlertQueue,
  getStudyHeatmapData,
} from '../utils/forgettingCurve'
import { OdometerNumber } from './OdometerNumber'

interface ProgressViewProps {
  today: string
  nowMs: number
  onOpenSubject: (subjectId: string) => void
}

const SHORT_LABELS: Record<string, string> = {
  'data-structures': 'DS',
  'discrete-maths': 'DM',
  oopm: 'OOPM',
  'digital-system': 'DigSys',
  eees: 'EEES',
  bcem: 'BCEM',
  'maths-2': 'Maths 2',
  'engineering-physics': 'Physics',
  bme: 'BME',
  bce: 'BCE',
}

const RADAR_SIZE = 320
const RADAR_CX = RADAR_SIZE / 2
const RADAR_CY = RADAR_SIZE / 2
const RADAR_R = 104
const RINGS = [0.25, 0.5, 0.75, 1] as const

export function ProgressView({ today, nowMs, onOpenSubject }: ProgressViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const subjects = useTrackerStore((s) => s.subjects)
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)

  const [hoveredAxis, setHoveredAxis] = useState<number | null>(null)
  const [selectedDay, setSelectedDay] = useState<{ date: string; count: number } | null>(null)

  const overall = useMemo(() => getOverallProgress(subjects), [subjects])
  const sem3 = useMemo(() => getSemesterProgress(subjects, 3), [subjects])
  const sem2 = useMemo(() => getSemesterProgress(subjects, 2), [subjects])
  const heatmap = useMemo(
    () => getStudyHeatmapData(subjects, today, 12),
    [subjects, today],
  )
  const queue = useMemo(
    () => getLiveAlertQueue(subjects, firstExamDate, nowMs, today),
    [subjects, firstExamDate, nowMs, today],
  )

  const avgRetentionLabel = useMemo(() => {
    if (queue.items.length === 0) return '0%'
    const sum = queue.items.reduce((acc, item) => acc + item.metrics.retentionPercent, 0)
    const avg = sum / queue.items.length
    if (avg > 0 && avg < 1) return '< 1%'
    return `${Math.round(avg)}%`
  }, [queue.items])

  const sortedSubjects = useMemo(
    () =>
      subjects
        .map((subject) => ({
          subject,
          progress: getSubjectProgress(subject),
          accent: getSubjectAccent(subject.id, 'dark'),
        }))
        .sort(
          (a, b) =>
            b.progress.examReadyPercent - a.progress.examReadyPercent ||
            a.subject.name.localeCompare(b.subject.name),
        ),
    [subjects],
  )

  const radarAxes = useMemo(() => {
    const count = Math.max(3, subjects.length)
    return subjects.map((subject, i) => {
      const angle = (Math.PI * 2 * i) / count - Math.PI / 2
      const pct = getSubjectProgress(subject).examReadyPercent
      const rVal = (Math.max(4, pct) / 100) * RADAR_R
      return {
        subject,
        shortLabel: SHORT_LABELS[subject.id] ?? subject.name.slice(0, 6),
        pct,
        angle,
        axisX: RADAR_CX + Math.cos(angle) * RADAR_R,
        axisY: RADAR_CY + Math.sin(angle) * RADAR_R,
        labelX: RADAR_CX + Math.cos(angle) * (RADAR_R + 24),
        labelY: RADAR_CY + Math.sin(angle) * (RADAR_R + 24),
        pointX: RADAR_CX + Math.cos(angle) * rVal,
        pointY: RADAR_CY + Math.sin(angle) * rVal,
        accent: getSubjectAccent(subject.id, 'dark'),
      }
    })
  }, [subjects])

  const polygonPoints = radarAxes
    .map((a) => `${a.pointX.toFixed(1)},${a.pointY.toFixed(1)}`)
    .join(' ')

  const heatmapWeeks = useMemo(() => {
    const cols: Array<Array<{ date: string; count: number; col: number; row: number }>> = []
    for (let col = 0; col < 12; col += 1) {
      const slice = []
      for (let row = 0; row < 7; row += 1) {
        const entry = heatmap.days[col * 7 + row]
        if (entry) slice.push({ ...entry, col, row })
      }
      cols.push(slice)
    }
    return cols
  }, [heatmap.days])

  // Dexter tactical neon green study heatmap ramp
  const getHeatColor = (count: number): string => {
    if (count === 0) return '#080c0a'
    if (count === 1) return '#12472b'
    if (count <= 3) return '#1a6e3e'
    if (count <= 5) return '#27b863'
    return '#3dfc8a'
  }

  const activeAxis = hoveredAxis !== null ? radarAxes[hoveredAxis] : null

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto max-w-[1200px] space-y-6 px-4 pb-24 pt-6 sm:px-6 sm:pt-8 lg:px-8"
    >
      {/* Header + 4 KPI Tiles */}
      <section className="hud hud-neon p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="label">Telemetry · Analytics</p>
            <h1 className="mt-1 font-display text-3xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea] sm:text-4xl">
              Progress<span className="text-[#3dfc8a]">.</span>
            </h1>
            <p className="mt-1 font-mono text-xs text-[#90a299]">
              Subject balance, daily revision cadence, and exam-readiness ranking.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 border border-[#223029] bg-[#080c0a] px-3 py-1.5 font-mono text-xs text-[#90a299] tabular-nums">
            <TrendingUp className="size-3.5 text-[#3dfc8a]" aria-hidden="true" />
            <span>
              AVG RETENTION <strong className="font-bold text-[#3dfc8a]">{avgRetentionLabel}</strong>
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <motion.div
            whileHover={prefersReducedMotion ? undefined : { y: -2 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="border border-[#223029] bg-[#080c0a] p-3.5 transition-colors hover:border-[#3dfc8a]"
          >
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299]">
              <span><span className="mr-1.5 text-[#fd9432]">01</span>Overall</span>
              <Target className="size-3.5 text-[#3dfc8a]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-3xl font-bold leading-none text-[#3dfc8a]">
              <OdometerNumber value={overall.examReadyPercent} suffix="%" />
            </p>
            <span className="mt-1.5 block font-mono text-[11px] text-[#90a299] tabular-nums">
              {overall.studiedUnits}/{overall.unitCount} studied
            </span>
          </motion.div>

          <motion.div
            whileHover={prefersReducedMotion ? undefined : { y: -2 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="border border-[#223029] bg-[#080c0a] p-3.5 transition-colors hover:border-[#3dfc8a]"
          >
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299]">
              <span><span className="mr-1.5 text-[#fd9432]">02</span>Sem 3</span>
              <BookOpen className="size-3.5 text-[#90a299]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-3xl font-bold leading-none text-[#e6f0ea]">
              <OdometerNumber value={sem3.examReadyPercent} suffix="%" />
            </p>
            <span className="mt-1.5 block font-mono text-[11px] text-[#90a299] tabular-nums">
              {sem3.studiedUnits}/{sem3.unitCount} studied
            </span>
          </motion.div>

          <motion.div
            whileHover={prefersReducedMotion ? undefined : { y: -2 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="border border-[#223029] bg-[#080c0a] p-3.5 transition-colors hover:border-[#3dfc8a]"
          >
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299]">
              <span><span className="mr-1.5 text-[#fd9432]">03</span>Sem 2</span>
              <BookOpen className="size-3.5 text-[#90a299]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-3xl font-bold leading-none text-[#e6f0ea]">
              <OdometerNumber value={sem2.examReadyPercent} suffix="%" />
            </p>
            <span className="mt-1.5 block font-mono text-[11px] text-[#90a299] tabular-nums">
              {sem2.studiedUnits}/{sem2.unitCount} studied
            </span>
          </motion.div>

          <motion.div
            whileHover={prefersReducedMotion ? undefined : { y: -2 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="border border-[#223029] bg-[#080c0a] p-3.5 transition-colors hover:border-[#fd9432]"
          >
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299]">
              <span><span className="mr-1.5 text-[#fd9432]">04</span>Streak</span>
              <Flame className="size-3.5 text-[#fd9432]" aria-hidden="true" />
            </div>
            <p className="mt-2 flex items-baseline gap-1 font-mono text-3xl font-bold leading-none text-[#fd9432]">
              <OdometerNumber value={heatmap.currentStreak} />
              <span className="text-sm font-medium text-[#90a299]">d</span>
            </p>
            <span className="mt-1.5 block font-mono text-[11px] text-[#90a299] tabular-nums">
              Best: {heatmap.longestStreak}d · {heatmap.totalRevisions} logs
            </span>
          </motion.div>
        </div>
      </section>

      {/* Radar Polygon Bloom + 12-Week Heatmap Wave */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="radar-heading"
          className="hud flex flex-col p-5 sm:p-6 lg:col-span-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="label">Module Coverage</p>
              <h2 id="radar-heading" className="mt-1 font-display text-xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
                Subject Radar
              </h2>
              <p className="mt-0.5 font-mono text-[11px] text-[#90a299]">
                Exam-ready % across all {subjects.length} subjects
              </p>
            </div>
            {activeAxis && (
              <div className="border border-[#3dfc8a]/60 bg-[#080c0a] px-2.5 py-1 text-right font-mono text-[11px] tabular-nums">
                <p className="font-bold text-[#e6f0ea]">{activeAxis.subject.name}</p>
                <p className="text-[#3dfc8a]">{activeAxis.pct}% ready</p>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-1 items-center justify-center">
            <svg
              viewBox={`0 0 ${RADAR_SIZE} ${RADAR_SIZE}`}
              className="h-auto w-full max-w-[320px] overflow-visible"
              role="img"
              aria-label="Radar chart of subject readiness percentages"
            >
              {RINGS.map((ring) => {
                const pts = radarAxes
                  .map((a) => {
                    const x = RADAR_CX + Math.cos(a.angle) * (RADAR_R * ring)
                    const y = RADAR_CY + Math.sin(a.angle) * (RADAR_R * ring)
                    return `${x.toFixed(1)},${y.toFixed(1)}`
                  })
                  .join(' ')
                return (
                  <polygon
                    key={ring}
                    points={pts}
                    fill="none"
                    stroke="#223029"
                    strokeWidth={ring === 1 ? '1.3' : '1'}
                    strokeDasharray={ring < 1 ? '3 3' : undefined}
                  />
                )
              })}

              {radarAxes.map((a, idx) => (
                <line
                  key={`spoke-${a.subject.id}`}
                  x1={RADAR_CX}
                  y1={RADAR_CY}
                  x2={a.axisX}
                  y2={a.axisY}
                  stroke={hoveredAxis === idx ? a.accent : '#223029'}
                  strokeWidth={hoveredAxis === idx ? '1.6' : '1'}
                />
              ))}

              <motion.g
                initial={prefersReducedMotion ? false : { scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 190, damping: 24, delay: 0.08 }
                }
                style={{ transformOrigin: `${RADAR_CX}px ${RADAR_CY}px` }}
              >
                <polygon
                  points={polygonPoints}
                  fill="rgba(61, 252, 138, 0.14)"
                  stroke="#3dfc8a"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />

                {radarAxes.map((a, idx) => (
                  <circle
                    key={`dot-${a.subject.id}`}
                    cx={a.pointX}
                    cy={a.pointY}
                    r={hoveredAxis === idx ? 6 : 4.2}
                    fill={a.accent}
                    stroke="#060907"
                    strokeWidth="2"
                    className="cursor-pointer transition-all duration-150"
                    onMouseEnter={() => setHoveredAxis(idx)}
                    onMouseLeave={() => setHoveredAxis(null)}
                    onClick={() => onOpenSubject(a.subject.id)}
                  />
                ))}
              </motion.g>

              {radarAxes.map((a, idx) => (
                <text
                  key={`label-${a.subject.id}`}
                  x={a.labelX}
                  y={a.labelY + 3.5}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight={hoveredAxis === idx ? '700' : '600'}
                  fill={hoveredAxis === idx ? a.accent : '#90a299'}
                  className="cursor-pointer select-none font-mono"
                  onMouseEnter={() => setHoveredAxis(idx)}
                  onMouseLeave={() => setHoveredAxis(null)}
                  onClick={() => onOpenSubject(a.subject.id)}
                >
                  {a.shortLabel}
                </text>
              ))}
            </svg>
          </div>
        </section>

        <section
          aria-labelledby="heatmap-heading"
          className="hud flex flex-col p-5 sm:p-6 lg:col-span-7"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="label">Activity Log</p>
              <h2 id="heatmap-heading" className="mt-1 font-display text-xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
                12-Week Heatmap
              </h2>
              <p className="mt-0.5 font-mono text-[11px] text-[#90a299] tabular-nums">
                {heatmap.totalRevisions} revisions logged across 84 days
              </p>
            </div>

            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#90a299]" aria-hidden="true">
              <span>Less</span>
              {[0, 1, 2, 4, 6].map((lvl) => (
                <span
                  key={lvl}
                  className="size-3 border border-[#223029]"
                  style={{ backgroundColor: getHeatColor(lvl) }}
                />
              ))}
              <span>More</span>
            </div>
          </div>

          <div className="mt-5 flex flex-1 flex-col justify-center">
            <div className="overflow-x-auto pb-1">
              <div
                className="grid w-full min-w-[260px] gap-1.5"
                style={{ gridTemplateColumns: 'repeat(12, minmax(0, 1fr))' }}
                role="grid"
                aria-label="12-week daily revision activity grid"
              >
                {heatmapWeeks.map((week, colIdx) => (
                  <div key={`week-${colIdx}`} className="flex flex-col gap-1.5" role="row">
                    {week.map((day) => {
                      const isSelected = selectedDay?.date === day.date
                      const diagonalDelay = (day.col + day.row) * 0.014
                      return (
                        <motion.button
                          key={day.date}
                          type="button"
                          role="gridcell"
                          title={`${formatShortDate(day.date, true)}: ${day.count} ${day.count === 1 ? 'revision' : 'revisions'}`}
                          aria-label={`${formatShortDate(day.date, true)}: ${day.count} ${day.count === 1 ? 'revision' : 'revisions'}`}
                          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.35 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : {
                                  duration: 0.24,
                                  delay: diagonalDelay,
                                  ease: [0.22, 1, 0.36, 1],
                                }
                          }
                          onMouseEnter={() => setSelectedDay({ date: day.date, count: day.count })}
                          onFocus={() => setSelectedDay({ date: day.date, count: day.count })}
                          onClick={() => setSelectedDay({ date: day.date, count: day.count })}
                          style={{ backgroundColor: getHeatColor(day.count) }}
                          className={cn(
                            'aspect-square w-full border border-[#223029] transition-transform hover:scale-110 focus-visible:scale-110',
                            isSelected && 'ring-2 ring-[#fd9432]',
                          )}
                        />
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 flex min-h-[28px] items-center justify-between gap-2 border-t border-[#223029] pt-3 font-mono text-[11px] text-[#90a299] tabular-nums">
              {selectedDay ? (
                <span>
                  <strong className="font-bold text-[#3dfc8a]">
                    {formatShortDate(selectedDay.date, true)}
                  </strong>{' '}
                  · {selectedDay.count} {selectedDay.count === 1 ? 'revision' : 'revisions'}
                </span>
              ) : (
                <span>&gt; tap or hover any square to inspect a day</span>
              )}
              <span>Longest streak: {heatmap.longestStreak}d</span>
            </div>
          </div>
        </section>
      </div>

      {/* Subject-by-Subject Ranking */}
      <section aria-labelledby="ranking-heading" className="hud p-5 sm:p-6">
        <div className="mb-4 flex items-baseline justify-between gap-2 border-b border-[#223029] pb-3">
          <div>
            <p className="label">Leaderboard</p>
            <h2 id="ranking-heading" className="mt-1 font-display text-xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
              By Subject
            </h2>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#90a299]">
            Sorted high to low
          </span>
        </div>

        <ul className="divide-y divide-[#223029]">
          {sortedSubjects.map(({ subject, progress, accent }, idx) => (
            <li key={subject.id}>
              <button
                type="button"
                onClick={() => onOpenSubject(subject.id)}
                className="btn-press group flex min-h-[54px] w-full flex-col justify-center gap-2 px-1 py-3 text-left transition-colors hover:bg-[#141d1a]/70 sm:flex-row sm:items-center sm:gap-4 sm:px-2"
              >
                <div className="flex w-full items-center justify-between sm:w-[230px] sm:shrink-0">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono text-[11px] font-bold text-[#fd9432] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: accent }}
                    />
                    <span className="truncate font-display text-sm font-bold uppercase tracking-[0.04em] text-[#e6f0ea] group-hover:text-[#3dfc8a]">
                      {subject.name}
                    </span>
                  </span>
                  <span className="font-mono text-[10px] text-[#90a299] sm:hidden">
                    S{subject.semester}
                  </span>
                </div>

                <div className="h-2 w-full shrink-0 overflow-hidden border border-[#223029] bg-[#080c0a] sm:flex-1 sm:shrink">
                  <motion.div
                    initial={prefersReducedMotion ? false : { scaleX: 0 }}
                    animate={{ scaleX: progress.examReadyPercent / 100 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : {
                            duration: 0.45,
                            delay: 0.05 + idx * 0.03,
                            ease: [0.22, 1, 0.36, 1],
                          }
                    }
                    style={{ backgroundColor: accent }}
                    className="h-full w-full origin-left"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 font-mono text-xs tabular-nums sm:w-[138px] sm:shrink-0 sm:justify-end">
                  <span className="font-bold text-[#3dfc8a]">
                    {progress.examReadyPercent}%
                  </span>
                  <span className="text-[#90a299]">
                    {progress.studiedUnits}/{progress.unitCount}
                  </span>
                  <ArrowRight
                    className="hidden size-3.5 text-[#90a299] transition-transform group-hover:translate-x-0.5 group-hover:text-[#3dfc8a] sm:inline"
                    aria-hidden="true"
                  />
                </div>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </motion.div>
  )
}
