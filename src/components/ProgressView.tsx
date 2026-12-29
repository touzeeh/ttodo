import { ArrowRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { cn } from '../lib/cn'
import { formatLastTouched } from '../lib/dates'
import {
  countFilterMatches,
  getOverallProgress,
  getSemesterProgress,
  getSubjectProgress,
  unitMatchesFilter,
} from '../lib/metrics'
import {
  getSubjectColorTokens,
  getSemesterAccent,
} from '../lib/subject-colors'
import { sortSubjectsWeakestFirst } from '../lib/progress-segments'
import { useTrackerStore } from '../store/useTrackerStore'
import {
  CONFIDENCE_LABELS,
  RING_COLORS,
  TICK_COLUMNS,
  type ProgressFilter,
  type TickColumn,
} from '../types/tracker'
import { AnimatedProgressBar } from './AnimatedProgressBar'
import { GrowthRingDial } from './GrowthRingDial'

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

function dotColorForColumn(col: TickColumn): string {
  if (col === 'studied' || col === 'pyqs') return 'var(--ink-disc)'
  return RING_COLORS[col]
}

export function ProgressView({ today, onOpenSubject }: ProgressViewProps) {
  const subjects = useTrackerStore((s) => s.subjects)
  const theme = useTrackerStore((s) => s.theme)
  const [filter, setFilter] = useState<ProgressFilter>('all')

  const overall = useMemo(() => getOverallProgress(subjects), [subjects])
  const sem3 = useMemo(() => getSemesterProgress(subjects, 3), [subjects])
  const sem2 = useMemo(() => getSemesterProgress(subjects, 2), [subjects])
  const filterCounts = useMemo(
    () => countFilterMatches(subjects, today),
    [subjects, today],
  )

  const orderedSubjects = useMemo(
    () =>
      sortSubjectsWeakestFirst(subjects)
        .map((subject) => ({
          subject,
          progress: getSubjectProgress(subject),
          matchingUnits: subject.units.filter((unit) =>
            unitMatchesFilter(unit, filter, today),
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
      color: 'var(--ink)',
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
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <header className="border-b border-line pb-8">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Progress
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted text-pretty">
          Exam ready counts Studied, R1, R2, and PYQs. Mastery counts all seven
          columns.
        </p>

        {/* Overall + Semester bars */}
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {semesterSummaries.map(({ label, stats, color, size }) => (
            <div
              key={label}
              className="border-t border-line pt-4"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className="text-sm font-semibold"
                  style={{ color }}
                >
                  {label}
                </span>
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
                className="mt-3"
              />

              <div className="mt-2 flex items-center justify-between text-xs text-ink-muted tabular-nums">
                <span>
                  Mastery{' '}
                  <strong className="font-medium text-ink">
                    {stats.masteryPercent}%
                  </strong>
                </span>
                <span>
                  {stats.masteryDone}/{stats.masteryTotal} ticks
                </span>
              </div>
            </div>
          ))}
        </div>
      </header>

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
                'inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors active:scale-[0.98]',
                active
                  ? 'border-ink bg-ink text-[var(--ink-inverse)]'
                  : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink',
              )}
            >
              <span>{opt.label}</span>
              <span
                className={cn(
                  'font-numeric text-xs',
                  active ? 'opacity-80' : 'text-ink-muted',
                )}
              >
                {filterCounts[opt.id]}
              </span>
            </button>
          )
        })}
      </div>

      {/* Subject & unit breakdown */}
      {orderedSubjects.length === 0 ? (
        <div className="mt-10 rounded-xl border border-line bg-surface px-6 py-10 text-center">
          <p className="font-display text-lg font-medium text-ink">
            No units match this filter
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            {filter === 'weak'
              ? 'Nothing is currently marked Weak.'
              : filter === 'not-started'
                ? 'Every unit has been studied at least once.'
                : 'All studied units have been touched within the last 7 days.'}
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="mt-4 inline-flex min-h-[44px] items-center rounded-lg border border-line-strong px-4 text-sm font-medium text-ink transition-all hover:bg-surface-subtle active:scale-[0.97]"
          >
            Show all units
          </button>
        </div>
      ) : (
        <section className="mt-8" aria-labelledby="weakest-first-title">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2
              id="weakest-first-title"
              className="font-display text-xl font-semibold tracking-tight text-ink"
            >
              Subjects · weakest first
            </h2>
            <span className="text-xs text-ink-muted tabular-nums">
              {orderedSubjects.length} subjects
            </span>
          </div>

          <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {orderedSubjects.map(({ subject, progress, matchingUnits }) => {
              const colors = getSubjectColorTokens(subject.id, theme)

              return (
                <article
                  key={subject.id}
                  className="border-l-4 bg-surface p-4 sm:p-5"
                  style={{
                    borderLeftColor: colors.accent,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onOpenSubject(subject.id)}
                    className="group flex min-h-[44px] w-full items-center gap-3.5 text-left active:scale-[0.99]"
                  >
                    <GrowthRingDial
                      subject={subject}
                      today={today}
                      size={44}
                      className="shrink-0"
                      decorative
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                        <span
                          className="truncate font-display text-base font-semibold group-hover:underline group-hover:underline-offset-2"
                          style={{ color: colors.accent }}
                        >
                          {subject.name}
                        </span>
                        <span className="text-xs text-ink-muted">
                          Semester {subject.semester}
                        </span>
                      </div>

                      <AnimatedProgressBar
                        label="Exam ready"
                        ariaLabel={`${subject.name} exam ready`}
                        value={progress.examReadyPercent}
                        color={colors.accent}
                        size="sm"
                        className="mt-3"
                      />

                      <div className="mt-2 flex items-center justify-between gap-3 text-xs text-ink-muted tabular-nums">
                        <span>
                          Mastery{' '}
                          <strong className="font-medium text-ink">
                            {progress.masteryPercent}%
                          </strong>
                        </span>
                        <span>
                          {progress.studiedUnits}/{progress.unitCount} units studied
                        </span>
                      </div>
                    </div>

                    <ArrowRight
                      className="size-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>

                  {matchingUnits.length > 0 && (
                    <ul className="mt-3 divide-y divide-line/60 border-t border-line/60 pl-14">
                      {matchingUnits.map((unit) => {
                        const touched = formatLastTouched(unit.lastTouched, today)
                        return (
                          <li key={unit.id}>
                            <button
                              type="button"
                              onClick={() => onOpenSubject(subject.id, unit.id)}
                              className="flex min-h-[44px] w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-left text-xs transition-colors hover:text-ink sm:text-sm"
                            >
                              <span className="min-w-0 font-medium text-ink [overflow-wrap:anywhere]">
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
                                          ? dotColorForColumn(column)
                                          : 'var(--track)',
                                      }}
                                      aria-hidden="true"
                                    />
                                  ))}
                                </span>

                                <span
                                  className={cn(
                                    'min-w-[44px] text-right',
                                    unit.confidence === 'weak' &&
                                      'font-semibold text-[var(--conf-weak-fg)]',
                                  )}
                                >
                                  {CONFIDENCE_LABELS[unit.confidence]}
                                </span>

                                <span className="min-w-[68px] text-right tabular-nums">
                                  {touched.primary}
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
    </div>
  )
}
