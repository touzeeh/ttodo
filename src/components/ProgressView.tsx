import { ArrowRight } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useMemo, useState } from 'react'
import { cn } from '../lib/cn'
import {
  getOverallProgress,
  getSemesterProgress,
  getSubjectProgress,
} from '../lib/metrics'
import { sortSubjectsWeakestFirst } from '../lib/progress-segments'
import { getUnitRevisionSchedule } from '../lib/revision-schedule'
import { getSemesterAccent, getSubjectAccent } from '../lib/subject-colors'
import { countAutoFilterMatches, unitMatchesAutoFilter } from '../lib/today-queue'
import { useTrackerStore } from '../store/useTrackerStore'
import {
  RING_COLORS,
  TICK_COLUMNS,
  type ProgressFilter,
  type TickColumn,
} from '../types/tracker'
import { AnimatedProgressBar } from './AnimatedProgressBar'
import { StatusBadge } from './StatusBadge'
import { StudyHeatmap } from './StudyHeatmap'
import { SubjectArtwork3D } from './SubjectArtwork3D'

interface ProgressViewProps {
  today: string
  onOpenSubject: (subjectId: string, highlightUnitId?: string) => void
}

const FILTER_OPTIONS: ReadonlyArray<{ id: ProgressFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'not-started', label: 'Not started' },
  { id: 'weak', label: 'Weak' },
  { id: 'untouched-7', label: 'Untouched 7+ days' },
]

function dotColorForColumn(col: TickColumn, subjectAccent: string): string {
  if (col === 'studied' || col === 'pyqs') return subjectAccent
  return RING_COLORS[col]
}

export function ProgressView({ today, onOpenSubject }: ProgressViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const subjects = useTrackerStore((s) => s.subjects)
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const theme = useTrackerStore((s) => s.theme)
  const [filter, setFilter] = useState<ProgressFilter>('all')

  const overall = useMemo(() => getOverallProgress(subjects), [subjects])
  const sem3 = useMemo(() => getSemesterProgress(subjects, 3), [subjects])
  const sem2 = useMemo(() => getSemesterProgress(subjects, 2), [subjects])
  const filterCounts = useMemo(
    () => countAutoFilterMatches(subjects, today),
    [subjects, today],
  )

  const orderedSubjects = useMemo(
    () =>
      sortSubjectsWeakestFirst(subjects)
        .map((subject) => ({
          subject,
          progress: getSubjectProgress(subject),
          matchingUnits: subject.units.filter((unit) =>
            unitMatchesAutoFilter(unit, filter, today),
          ),
        }))
        .filter((entry) =>
          filter === 'all' ? true : entry.matchingUnits.length > 0,
        ),
    [subjects, filter, today],
  )

  const semesterSummaries = [
    {
      label: 'Overall',
      stats: overall,
      color: theme === 'dark' ? '#65B8E8' : '#176B9A',
      size: 'lg' as const,
    },
    {
      label: 'Semester 3',
      stats: sem3,
      color: getSemesterAccent(3, theme),
      size: 'md' as const,
    },
    {
      label: 'Semester 2',
      stats: sem2,
      color: getSemesterAccent(2, theme),
      size: 'md' as const,
    },
  ]

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto max-w-[1160px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8"
    >
      <header className="bento-glass rounded-3xl p-5 sm:p-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          Progress
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Exam ready counts Studied, R1, R2, and PYQs across all units.
        </p>

        <div className="mt-5 grid gap-5 md:grid-cols-3">
          {semesterSummaries.map(({ label, stats, color, size }) => (
            <div key={label} className="border-t border-line pt-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-ink">{label}</span>
                <span className="text-xs text-ink-muted tabular-nums">
                  {stats.studiedUnits}/{stats.unitCount} studied
                </span>
              </div>

              <AnimatedProgressBar
                label="Exam ready"
                ariaLabel={`${label} exam ready`}
                value={stats.examReadyPercent}
                color={color}
                size={size}
                className="mt-2.5"
              />
            </div>
          ))}
        </div>
      </header>

      <StudyHeatmap subjects={subjects} today={today} theme={theme} />

      {/* Filters */}
      <div
        role="tablist"
        aria-label="Filter units"
        className="mt-6 flex flex-wrap gap-2"
      >
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(opt.id)}
              className={cn(
                'btn-press relative inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 text-sm font-semibold',
                active
                  ? 'border-transparent text-[var(--ink-inverse)]'
                  : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink',
              )}
            >
              {active && (
                <motion.span
                  layoutId="progress-filter-pill"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 460, damping: 34 }
                  }
                  className="absolute inset-0 rounded-full bg-ink shadow-sm"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10">{opt.label}</span>
              <span
                className={cn(
                  'relative z-10 font-numeric text-xs',
                  active ? 'opacity-85' : 'text-ink-muted',
                )}
              >
                {filterCounts[opt.id]}
              </span>
            </button>
          )
        })}
      </div>

      {orderedSubjects.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-line bg-surface px-6 py-10 text-center">
          <p className="font-display text-lg font-bold text-ink">
            No units match this filter
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            {filter === 'weak'
              ? 'No units are currently Weak.'
              : filter === 'not-started'
                ? 'Every unit has been studied at least once.'
                : 'All studied units were touched within the last 7 days.'}
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="btn-press mt-4 inline-flex min-h-[44px] items-center rounded-xl border border-line-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle"
          >
            Show all units
          </button>
        </div>
      ) : (
        <section className="mt-7" aria-labelledby="weakest-first-title">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2
              id="weakest-first-title"
              className="font-display text-xl font-bold tracking-tight text-ink"
            >
              Subjects · weakest first
            </h2>
            <span className="text-xs font-medium text-ink-muted tabular-nums">
              {orderedSubjects.length} subjects
            </span>
          </div>

          <div className="bento-glass divide-y divide-line overflow-hidden rounded-3xl">
            {orderedSubjects.map(({ subject, progress, matchingUnits }) => {
              const accent = getSubjectAccent(subject.id, theme)

              return (
                <article
                  key={subject.id}
                  className="border-l-4 p-4 sm:p-5"
                  style={{ borderLeftColor: accent }}
                >
                  <button
                    type="button"
                    onClick={() => onOpenSubject(subject.id)}
                    className="btn-press group flex min-h-[44px] w-full items-center gap-3.5 text-left"
                  >
                    <div className="hidden h-12 w-20 shrink-0 overflow-hidden rounded-xl border border-line sm:block">
                      <SubjectArtwork3D subjectId={subject.id} theme={theme} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                        <span
                          className="truncate font-display text-base font-bold group-hover:underline group-hover:underline-offset-2"
                          style={{ color: accent }}
                        >
                          {subject.name}
                        </span>
                        <span className="text-xs font-medium text-ink-muted">
                          Semester {subject.semester}
                        </span>
                      </div>

                      <AnimatedProgressBar
                        label="Exam ready"
                        ariaLabel={`${subject.name} exam ready`}
                        value={progress.examReadyPercent}
                        color={accent}
                        size="sm"
                        className="mt-2.5"
                      />

                      <p className="mt-1.5 text-xs text-ink-muted tabular-nums">
                        {progress.studiedUnits}/{progress.unitCount} units studied
                      </p>
                    </div>

                    <ArrowRight
                      className="size-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>

                  {matchingUnits.length > 0 && (
                    <ul className="mt-3 divide-y divide-line/60 border-t border-line/60 sm:pl-24">
                      {matchingUnits.map((unit) => {
                        const schedule = getUnitRevisionSchedule(
                          unit,
                          today,
                          subject.examDate,
                          firstExamDate,
                        )
                        return (
                          <li key={unit.id}>
                            <button
                              type="button"
                              onClick={() => onOpenSubject(subject.id, unit.id)}
                              className="flex min-h-[44px] w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-left text-xs transition-colors hover:text-ink sm:text-sm"
                            >
                              <span className="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">
                                {unit.name}
                              </span>

                              <div className="flex items-center gap-3 text-ink-muted">
                                <span
                                  className="inline-flex items-center gap-1"
                                  aria-label={`${TICK_COLUMNS.filter((column) => unit[column]).length} of 7 columns ticked`}
                                >
                                  {TICK_COLUMNS.map((column) => (
                                    <span
                                      key={column}
                                      className="size-2 rounded-full"
                                      style={{
                                        backgroundColor: unit[column]
                                          ? dotColorForColumn(column, accent)
                                          : 'var(--track)',
                                      }}
                                      aria-hidden="true"
                                    />
                                  ))}
                                </span>

                                <StatusBadge
                                  status={schedule.status}
                                  label={schedule.statusLabel}
                                />

                                <span className="min-w-[88px] text-right text-xs font-medium tabular-nums">
                                  {schedule.nextRevisionLabel}
                                </span>
                              </div>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </article>
              )
            })}
          </div>
        </section>
      )}
    </motion.div>
  )
}
