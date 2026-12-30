import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowRight, Check, ChevronDown, Timer } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '../lib/cn'
import { burstConfettiFromElement } from '../lib/confetti'
import { formatShortDate, getBackupStatus } from '../lib/dates'
import {
  getCountdownInfo,
  getOverallProgress,
  getSemesterProgress,
  getSubjectDaysUntilExam,
  getSubjectProgress,
  isSubjectExamUrgent,
} from '../lib/metrics'
import { playCelebrateChord } from '../lib/sound'
import { getDailyStudySummary, PREFS_UPDATED_EVENT, readDailyGoal } from '../lib/study-stats'
import { getSubjectAccent, getSubjectSurfaceTint } from '../lib/subject-colors'
import {
  formatRetentionPercent,
  getLiveAlertQueue,
  getReadinessForecast,
  getSubjectNextRevisionLabel,
  getUnitRetentionMetrics,
} from '../utils/forgettingCurve'
import { useTrackerStore } from '../store/useTrackerStore'
import {
  BACKUP_REMINDER_DAYS,
  type SemesterNumber,
  type SubjectRecord,
  type ThemeMode,
} from '../types/tracker'
import { AlertDock } from './AlertDock'
import { ConfettiBurst } from './ConfettiBurst'
import { MagneticButton } from './MagneticButton'
import { OdometerNumber } from './OdometerNumber'
import { RevisionDateTimePopover } from './RevisionDateTimePopover'
import { RollingNumber } from './RollingNumber'
import { SubjectArtwork3D } from './SubjectArtwork3D'
import { TiltCard3D } from './TiltCard3D'

interface HomeViewProps {
  today: string
  nowMs: number
  onOpenSubject: (subjectId: string, highlightUnitId?: string) => void
  onOpenUnitCurve: (subjectId: string, unitId: string) => void
  onOpenData?: () => void
  onOpenTimer?: (subjectId?: string, unitId?: string) => void
}

function getSubjectDotColor(subject: SubjectRecord, nowMs: number): string {
  let hasRed = false
  let hasBlue = false
  let hasGreen = false
  for (const unit of subject.units) {
    const tier = getUnitRetentionMetrics(unit, nowMs).tier
    if (tier === 'critical') hasRed = true
    else if (tier === 'due-soon') hasBlue = true
    else if (tier === 'safe') hasGreen = true
  }
  if (hasRed) return '#DC2626'
  if (hasBlue) return '#D97706'
  if (hasGreen) return '#16A34A'
  return 'var(--line-strong)'
}

function SubjectCard({
  subject,
  today,
  nowMs,
  theme,
  delay,
  onSelect,
}: {
  subject: SubjectRecord
  today: string
  nowMs: number
  theme: ThemeMode
  delay: number
  onSelect: () => void
}) {
  const prefersReducedMotion = useReducedMotion()
  const progress = getSubjectProgress(subject)
  const accent = getSubjectAccent(subject.id, theme)
  const tint = getSubjectSurfaceTint(subject.id, theme)
  const nextInfo = getSubjectNextRevisionLabel(subject, nowMs)
  const dotColor = getSubjectDotColor(subject, nowMs)
  const daysUntil = getSubjectDaysUntilExam(subject, today)
  const isUrgent = isSubjectExamUrgent(subject, today)

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { duration: 0.28, delay, ease: [0.22, 1, 0.36, 1] }
      }
      className="h-full"
    >
      <TiltCard3D accentColor={accent} className="rounded-2xl">
        <button
          type="button"
          onClick={onSelect}
          className={cn(
            'group glass-surface card-interactive flex h-full min-h-[44px] w-full flex-col rounded-2xl p-4 text-left focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
            !subject.inEndSems && 'opacity-60',
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <motion.div
              layoutId={`subject-art-${subject.id}`}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 360, damping: 32 }
              }
              className="size-11 shrink-0 overflow-hidden rounded-xl border border-line"
              style={{ backgroundColor: tint, transform: 'translateZ(18px)' }}
            >
              <SubjectArtwork3D subjectId={subject.id} theme={theme} />
            </motion.div>

            {subject.examDate && subject.inEndSems && daysUntil !== null && (
              <span
                className={cn(
                  'text-[11px] font-medium tabular-nums',
                  isUrgent ? 'text-[var(--exam-urgent)]' : 'text-ink-muted',
                )}
              >
                {daysUntil === 0
                  ? 'Today'
                  : daysUntil > 0
                    ? formatShortDate(subject.examDate)
                    : 'Passed'}
              </span>
            )}
          </div>

          <h3 className="mt-3 font-display text-[15px] font-semibold leading-snug tracking-tight text-ink">
            {subject.name}
          </h3>

          <div className="mt-1.5 flex items-baseline justify-between gap-2 tabular-nums">
            <RollingNumber
              value={progress.examReadyPercent}
              suffix="%"
              className="font-numeric text-2xl font-medium leading-none tracking-tight text-ink"
            />
            <span className="text-xs text-ink-muted">
              {progress.studiedUnits}/{progress.unitCount}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label={`${subject.name} ready`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress.examReadyPercent}
            className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-track"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: progress.examReadyPercent / 100 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.45, delay: delay + 0.06, ease: [0.22, 1, 0.36, 1] }
              }
              className="h-full w-full origin-left rounded-full"
              style={{ backgroundColor: accent }}
            />
          </div>

          <div className="mt-auto flex items-center gap-1.5 pt-3 text-xs tabular-nums">
            <span
              className="size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: nextInfo.isDone ? '#16A34A' : dotColor }}
              aria-hidden="true"
            />
            <span
              className={cn(
                'truncate',
                nextInfo.isDone
                  ? 'badge-done-text font-medium text-[#15803D]'
                  : nextInfo.isOverdue
                    ? 'font-medium text-[var(--exam-urgent)]'
                    : 'text-ink-muted',
              )}
            >
              {nextInfo.label}
            </span>
          </div>
        </button>
      </TiltCard3D>
    </motion.div>
  )
}

export function HomeView({
  today,
  nowMs,
  onOpenSubject,
  onOpenUnitCurve,
  onOpenData,
  onOpenTimer,
}: HomeViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const subjects = useTrackerStore((s) => s.subjects)
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const theme = useTrackerStore((s) => s.theme)
  const lastBackupAt = useTrackerStore((s) => s.lastBackupAt)
  const sweepEvent = useTrackerStore((s) => s.sweepEvent)
  const clearSweepEvent = useTrackerStore((s) => s.clearSweepEvent)
  const markUnitRevisedNow = useTrackerStore((s) => s.markUnitRevisedNow)

  const [queueOpen, setQueueOpen] = useState(false)
  const [pickerAnchor, setPickerAnchor] = useState<HTMLElement | null>(null)
  const [dailyGoal, setDailyGoal] = useState<number>(() => readDailyGoal())

  useEffect(() => {
    const syncGoal = () => setDailyGoal(readDailyGoal())
    window.addEventListener(PREFS_UPDATED_EVENT, syncGoal)
    window.addEventListener('storage', syncGoal)
    return () => {
      window.removeEventListener(PREFS_UPDATED_EVENT, syncGoal)
      window.removeEventListener('storage', syncGoal)
    }
  }, [])

  const countdown = useMemo(
    () => getCountdownInfo(subjects, firstExamDate, today),
    [subjects, firstExamDate, today],
  )
  const overall = useMemo(() => getOverallProgress(subjects), [subjects])
  const sem3Progress = useMemo(() => getSemesterProgress(subjects, 3), [subjects])
  const sem2Progress = useMemo(() => getSemesterProgress(subjects, 2), [subjects])
  const queue = useMemo(
    () => getLiveAlertQueue(subjects, firstExamDate, nowMs, today),
    [subjects, firstExamDate, nowMs, today],
  )
  const forecast = useMemo(
    () =>
      getReadinessForecast(
        subjects,
        countdown.targetDate ?? firstExamDate,
        today,
        nowMs,
      ),
    [subjects, countdown.targetDate, firstExamDate, today, nowMs],
  )
  const backupStatus = useMemo(
    () => getBackupStatus(lastBackupAt, today, BACKUP_REMINDER_DAYS),
    [lastBackupAt, today],
  )
  const dailySummary = useMemo(
    () => getDailyStudySummary(subjects, today, dailyGoal),
    [subjects, today, dailyGoal],
  )

  const topItem = queue.items[0] ?? null
  const topAccent = topItem ? getSubjectAccent(topItem.subjectId, theme) : '#14171F'

  const semesters: ReadonlyArray<{
    num: SemesterNumber
    title: string
    percent: number
    studied: number
    total: number
  }> = [
    {
      num: 3,
      title: 'Semester 3',
      percent: sem3Progress.examReadyPercent,
      studied: sem3Progress.studiedUnits,
      total: sem3Progress.unitCount,
    },
    {
      num: 2,
      title: 'Semester 2',
      percent: sem2Progress.examReadyPercent,
      studied: sem2Progress.studiedUnits,
      total: sem2Progress.unitCount,
    },
  ]

  const numericDaysLeft =
    countdown.allExcluded || countdown.daysLeft === null
      ? null
      : countdown.daysLeft

  return (
    <div className="mx-auto max-w-[1120px] px-4 pb-20 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <ConfettiBurst
        nonce={sweepEvent?.nonce ?? 0}
        accentColor={sweepEvent ? getSubjectAccent(sweepEvent.subjectId, theme) : '#2563EB'}
        onComplete={clearSweepEvent}
      />

      <div className="space-y-8">
        {/* 1. Calm Hero Summary */}
        <section
          aria-label="Exam countdown and overall progress"
          className="glass-surface rounded-2xl p-6 sm:p-7"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm text-ink-muted">
                {countdown.label}
                {countdown.targetDate &&
                  ` · ${formatShortDate(countdown.targetDate, true)}`}
              </p>

              <h1
                className={cn(
                  'mt-1.5 font-numeric text-4xl font-semibold leading-none tracking-tight sm:text-5xl',
                  countdown.isUrgent ? 'text-[var(--exam-urgent)]' : 'text-ink',
                )}
              >
                {countdown.allExcluded
                  ? 'No exams active'
                  : numericDaysLeft === null
                    ? 'Set exam date'
                    : countdown.label === 'All exams passed'
                      ? 'All exams passed'
                      : numericDaysLeft === 0
                        ? 'Exam today'
                        : numericDaysLeft < 0
                          ? (
                            <>
                              <OdometerNumber value={Math.abs(numericDaysLeft)} />{' '}
                              {Math.abs(numericDaysLeft) === 1 ? 'day' : 'days'} ago
                            </>
                          )
                          : (
                            <>
                              <OdometerNumber value={numericDaysLeft} />{' '}
                              {numericDaysLeft === 1 ? 'day' : 'days'} left
                            </>
                          )}
              </h1>

              <p className="mt-3 text-sm text-ink-muted tabular-nums">
                <span className="font-medium text-ink">
                  <OdometerNumber value={overall.examReadyPercent} suffix="%" /> ready
                </span>
                <span className="mx-2 opacity-40">·</span>
                <span>{overall.studiedUnits} of {overall.unitCount} units studied</span>
                {!countdown.allExcluded && numericDaysLeft !== null && numericDaysLeft > 0 && forecast.revisionsPerDayFor100 > 0 && (
                  <>
                    <span className="mx-2 opacity-40">·</span>
                    <span>{forecast.revisionsPerDayFor100} revisions/day for 100%</span>
                  </>
                )}
              </p>

              {/* Daily goal, streak & quiet 7-day cadence dots */}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-muted tabular-nums">
                <span>
                  <strong className="font-medium text-ink">
                    {dailySummary.revisedToday}/{dailySummary.dailyGoal}
                  </strong>{' '}
                  revised today
                </span>
                <span className="opacity-40">·</span>
                <span>{dailySummary.currentStreak}-day streak</span>
                <span className="inline-flex items-center gap-1" aria-label="Last 7 days activity">
                  {dailySummary.last7Days.map((day) => (
                    <span
                      key={day.date}
                      title={`${day.date}: ${day.count} ${day.count === 1 ? 'revision' : 'revisions'}`}
                      className={cn(
                        'size-2 rounded-[2px]',
                        day.count === 0
                          ? 'bg-track'
                          : day.count >= 4
                            ? 'bg-ink'
                            : 'bg-ink/45',
                      )}
                    />
                  ))}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {onOpenTimer && (
                <button
                  type="button"
                  onClick={() => onOpenTimer(topItem?.subjectId, topItem?.unitId)}
                  className="btn-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3.5 text-sm font-medium text-ink hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <Timer className="size-4" aria-hidden="true" />
                  <span>Timer</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setQueueOpen(true)}
                className="btn-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-[var(--ink-inverse)] hover:opacity-92 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <span>Revise queue</span>
                <span className="rounded-md bg-white/15 px-1.5 py-0.5 font-numeric text-xs tabular-nums">
                  {queue.criticalCount > 0 ? queue.criticalCount : queue.items.length}
                </span>
              </button>
            </div>
          </div>

          <div
            role="progressbar"
            aria-label="Overall exam ready"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={overall.examReadyPercent}
            className="mt-6 h-2 w-full overflow-hidden rounded-full bg-track"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { width: '0%' }}
              animate={{ width: `${Math.max(0, Math.min(100, overall.examReadyPercent))}%` }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.72, ease: [0.22, 1, 0.36, 1] }
              }
              className="liquid-shimmer relative h-full overflow-hidden rounded-full bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED]"
            >
              {overall.examReadyPercent > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 right-0 w-2.5 rounded-full bg-white/80 shadow-[0_0_12px_3px_rgba(96,165,250,0.9)]"
                />
              )}
            </motion.div>
          </div>
        </section>

        {/* 2. Single quiet Up next strip */}
        <AnimatePresence mode="popLayout">
          {topItem && (
            <motion.section
              key={`${topItem.subjectId}-${topItem.unitId}`}
              layout="position"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              aria-label="Next unit to revise"
              className="glass-surface flex flex-col gap-3 rounded-2xl px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <button
                type="button"
                onClick={() => onOpenUnitCurve(topItem.subjectId, topItem.unitId)}
                className="group flex min-w-0 flex-1 items-center gap-3 text-left rounded-lg focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <span className="relative flex size-2.5 shrink-0 items-center justify-center" aria-hidden="true">
                  {topItem.metrics.tier === 'critical' && !prefersReducedMotion && (
                    <span className="absolute inset-0 animate-ping rounded-full bg-red-500/70" />
                  )}
                  <span
                    className="relative size-2 rounded-full"
                    style={{
                      backgroundColor:
                        topItem.metrics.tier === 'critical'
                          ? '#DC2626'
                          : topItem.metrics.tier === 'due-soon'
                            ? '#D97706'
                            : '#16A34A',
                    }}
                  />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm text-ink">
                    <span className="text-ink-muted">Up next · </span>
                    <span className="font-medium group-hover:underline group-hover:underline-offset-2">
                      {topItem.subjectName} · {topItem.unitName}
                    </span>
                  </p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {formatRetentionPercent(topItem.metrics.retentionPercent, true)} retention · {topItem.metrics.overdueLabel}
                  </p>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-2">
                <div className="inline-flex items-stretch overflow-hidden rounded-lg border border-line-strong bg-surface-subtle">
                  <MagneticButton
                    pull={4}
                    onClick={(e) => {
                      burstConfettiFromElement(e.currentTarget, topAccent)
                      playCelebrateChord()
                      markUnitRevisedNow(topItem.subjectId, topItem.unitId)
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 px-3 text-xs font-medium text-ink transition-colors hover:bg-surface"
                  >
                    <Check className="size-3.5" aria-hidden="true" />
                    <span>Revise Done</span>
                  </MagneticButton>
                  <button
                    type="button"
                    onClick={(e) => setPickerAnchor((prev) => (prev ? null : e.currentTarget))}
                    aria-label={`Choose date and time for ${topItem.subjectName} ${topItem.unitName}`}
                    aria-expanded={pickerAnchor !== null}
                    aria-haspopup="dialog"
                    className="btn-press inline-flex min-h-[38px] w-8 items-center justify-center border-l border-line text-ink-muted hover:bg-surface hover:text-ink"
                  >
                    <ChevronDown
                      className={`size-3.5 transition-transform duration-150 ${pickerAnchor ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setQueueOpen(true)}
                  className="btn-press hidden min-h-[38px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-ink-muted hover:text-ink sm:inline-flex"
                >
                  <span>All</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </button>
              </div>

              <RevisionDateTimePopover
                open={pickerAnchor !== null}
                anchorEl={pickerAnchor}
                title={`${topItem.subjectName} · ${topItem.unitName}`}
                stageForPreview={topItem.metrics.highestStage ?? 'studied'}
                hasPyqs={topItem.metrics.hasPyqBonus}
                accent={topAccent}
                theme={theme}
                onClose={() => setPickerAnchor(null)}
                onConfirm={(ts) => markUnitRevisedNow(topItem.subjectId, topItem.unitId, ts)}
              />
            </motion.section>
          )}
        </AnimatePresence>

        {/* 3. Calm Subject Grids */}
        {semesters.map(({ num, title, percent, studied, total }, semIdx) => {
          const semSubjects = subjects.filter((s) => s.semester === num)
          const baseDelay = semIdx === 0 ? 0.04 : 0.24
          return (
            <section key={`sem-${num}`} aria-labelledby={`sem-heading-${num}`}>
              <div className="mb-3.5 flex items-baseline justify-between gap-3">
                <h2
                  id={`sem-heading-${num}`}
                  className="font-display text-lg font-semibold tracking-tight text-ink"
                >
                  {title}
                </h2>
                <span className="text-xs text-ink-muted tabular-nums">
                  {percent}% ready · {studied}/{total} studied
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-3.5">
                {semSubjects.map((subject, idx) => (
                  <SubjectCard
                    key={subject.id}
                    subject={subject}
                    today={today}
                    nowMs={nowMs}
                    theme={theme}
                    delay={baseDelay + idx * 0.04}
                    onSelect={() => onOpenSubject(subject.id)}
                  />
                ))}
              </div>
            </section>
          )
        })}

        <AnimatePresence>
          {backupStatus.needsReminder && (
            <motion.div
              key="backup-reminder"
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-wrap items-center gap-2 pt-1 text-xs text-ink-muted"
            >
              <span>{backupStatus.label}.</span>
              {onOpenData ? (
                <button
                  type="button"
                  onClick={onOpenData}
                  className="min-h-[40px] font-medium text-ink underline underline-offset-2"
                >
                  Export backup
                </button>
              ) : (
                <span>Export a JSON copy from Data.</span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AlertDock
        open={queueOpen}
        onClose={() => setQueueOpen(false)}
        nowMs={nowMs}
        today={today}
        onJumpToCurve={onOpenUnitCurve}
      />
    </div>
  )
}
