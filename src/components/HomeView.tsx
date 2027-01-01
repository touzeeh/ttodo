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
  let hasAmber = false
  let hasGreen = false
  for (const unit of subject.units) {
    const tier = getUnitRetentionMetrics(unit, nowMs).tier
    if (tier === 'critical') hasRed = true
    else if (tier === 'due-soon') hasAmber = true
    else if (tier === 'safe') hasGreen = true
  }
  if (hasRed) return '#DC2626'
  if (hasAmber) return '#D97706'
  if (hasGreen) return '#16A34A'
  return 'var(--line-strong)'
}

function SubjectCard({
  subject,
  today,
  nowMs,
  delay,
  onSelect,
}: {
  subject: SubjectRecord
  today: string
  nowMs: number
  delay: number
  onSelect: () => void
}) {
  const prefersReducedMotion = useReducedMotion()
  const progress = getSubjectProgress(subject)
  const accent = getSubjectAccent(subject.id, 'light')
  const tint = getSubjectSurfaceTint(subject.id, 'light')
  const nextInfo = getSubjectNextRevisionLabel(subject, nowMs)
  const dotColor = getSubjectDotColor(subject, nowMs)
  const daysUntil = getSubjectDaysUntilExam(subject, today)
  const isUrgent = isSubjectExamUrgent(subject, today)

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { duration: 0.2, delay, ease: [0.22, 1, 0.36, 1] }
      }
      className="h-full"
    >
      <TiltCard3D accentColor={accent} className="rounded-2xl">
        <button
          type="button"
          onClick={onSelect}
          className={cn(
            'group glass-surface card-interactive relative flex h-full min-h-[44px] w-full flex-col overflow-hidden rounded-2xl p-4 text-left focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
            !subject.inEndSems && 'opacity-60',
          )}
        >
          {/* Crisp top identity accent rail */}
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[3px] opacity-85 transition-opacity group-hover:opacity-100"
            style={{ backgroundColor: accent }}
          />

          <div className="mt-0.5 flex items-start justify-between gap-2">
            <motion.div
              layoutId={`subject-art-${subject.id}`}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 360, damping: 32 }
              }
              className="size-11 shrink-0 overflow-hidden rounded-xl border border-line/80 shadow-[0_1px_2px_rgba(17,19,24,0.04)]"
              style={{ backgroundColor: tint, transform: 'translateZ(18px)' }}
            >
              <SubjectArtwork3D subjectId={subject.id} theme="light" />
            </motion.div>

            {subject.examDate && subject.inEndSems && daysUntil !== null ? (
              <span
                className={cn(
                  'rounded-md border px-1.5 py-0.5 text-[10px] font-medium tabular-nums',
                  isUrgent
                    ? 'border-red-200 bg-red-50 text-[var(--exam-urgent)]'
                    : 'border-line bg-surface-subtle text-ink-muted',
                )}
              >
                {daysUntil === 0
                  ? 'Today'
                  : daysUntil > 0
                    ? formatShortDate(subject.examDate)
                    : 'Passed'}
              </span>
            ) : (
              <span className="rounded-md bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-muted tabular-nums">
                {progress.studiedUnits}/{progress.unitCount}
              </span>
            )}
          </div>

          <h3 className="mt-3.5 font-display text-[15px] font-semibold leading-snug tracking-tight text-ink">
            {subject.name}
          </h3>

          <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
            <RollingNumber
              value={progress.examReadyPercent}
              suffix="%"
              className="font-numeric text-[26px] font-semibold leading-none tracking-tight text-ink"
            />
            {subject.examDate && subject.inEndSems && (
              <span className="text-[11px] font-medium text-ink-muted">
                {progress.studiedUnits}/{progress.unitCount}
              </span>
            )}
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

          <div className="mt-auto flex items-center justify-between gap-1.5 border-t border-line/70 pt-3 text-xs tabular-nums">
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: nextInfo.isDone ? '#16A34A' : dotColor }}
                aria-hidden="true"
              />
              <span
                className={cn(
                  'truncate',
                  nextInfo.isDone
                    ? 'font-medium text-[#15803D]'
                    : nextInfo.isOverdue
                      ? 'font-medium text-[var(--exam-urgent)]'
                      : 'text-ink-muted',
                )}
              >
                {nextInfo.label}
              </span>
            </span>
            <ArrowRight
              className="size-3.5 shrink-0 text-ink-muted/60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink"
              aria-hidden="true"
            />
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
  const topAccent = topItem ? getSubjectAccent(topItem.subjectId, 'light') : '#111318'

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

  const ringSize = 68
  const ringStroke = 5
  const ringR = (ringSize - ringStroke) / 2
  const ringCirc = 2 * Math.PI * ringR

  return (
    <div className="mx-auto max-w-[1120px] px-4 pb-20 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <ConfettiBurst
        nonce={sweepEvent?.nonce ?? 0}
        accentColor={sweepEvent ? getSubjectAccent(sweepEvent.subjectId, 'light') : '#111318'}
        onComplete={clearSweepEvent}
      />

      <div className="space-y-8">
        {/* 1. Editorial B&W Hero Card */}
        <section
          aria-label="Exam countdown and overall progress"
          className="glass-surface relative overflow-hidden rounded-2xl p-6 sm:p-7"
        >
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[3px] bg-ink"
          />

          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink-muted">
                <span className="size-1.5 rounded-full bg-ink" aria-hidden="true" />
                <span>
                  {countdown.label}
                  {countdown.targetDate &&
                    ` · ${formatShortDate(countdown.targetDate, true)}`}
                </span>
              </div>

              <h1
                className={cn(
                  'mt-3 font-numeric text-4xl font-semibold leading-none tracking-tight sm:text-5xl',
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
                <span className="font-semibold text-ink">
                  <OdometerNumber value={overall.examReadyPercent} suffix="%" /> ready
                </span>
                <span className="mx-2 opacity-35">·</span>
                <span>{overall.studiedUnits} of {overall.unitCount} units studied</span>
                {!countdown.allExcluded && numericDaysLeft !== null && numericDaysLeft > 0 && forecast.revisionsPerDayFor100 > 0 && (
                  <>
                    <span className="mx-2 opacity-35">·</span>
                    <span>{forecast.revisionsPerDayFor100} revisions/day for 100%</span>
                  </>
                )}
              </p>

              {/* Daily goal, streak & quiet 7-day cadence strip */}
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-muted tabular-nums">
                <span>
                  <strong className="font-semibold text-ink">
                    {dailySummary.revisedToday}/{dailySummary.dailyGoal}
                  </strong>{' '}
                  revised today
                </span>
                <span className="opacity-35">·</span>
                <span>{dailySummary.currentStreak}-day streak</span>
                <span className="inline-flex items-center gap-1" aria-label="Last 7 days activity">
                  {dailySummary.last7Days.map((day) => (
                    <span
                      key={day.date}
                      title={`${day.date}: ${day.count} ${day.count === 1 ? 'revision' : 'revisions'}`}
                      className={cn(
                        'size-2.5 rounded-[3px] border border-black/[0.04]',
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

            <div className="flex shrink-0 flex-wrap items-center gap-3 md:gap-4">
              {/* Crisp minimal readiness dial */}
              <div
                className="relative hidden size-[68px] shrink-0 items-center justify-center sm:flex"
                aria-hidden="true"
              >
                <svg width={ringSize} height={ringSize} className="-rotate-90">
                  <circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={ringR}
                    fill="none"
                    stroke="var(--track)"
                    strokeWidth={ringStroke}
                  />
                  <motion.circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={ringR}
                    fill="none"
                    stroke="var(--ink)"
                    strokeWidth={ringStroke}
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    initial={prefersReducedMotion ? false : { strokeDashoffset: ringCirc }}
                    animate={{
                      strokeDashoffset:
                        ringCirc * (1 - Math.max(0, Math.min(100, overall.examReadyPercent)) / 100),
                    }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.72, ease: [0.22, 1, 0.36, 1] }
                    }
                  />
                </svg>
                <span className="absolute font-numeric text-sm font-semibold text-ink tabular-nums">
                  {overall.examReadyPercent}%
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onOpenTimer && (
                  <button
                    type="button"
                    onClick={() => onOpenTimer(topItem?.subjectId, topItem?.unitId)}
                    className="btn-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-white px-3.5 text-sm font-medium text-ink shadow-[0_1px_2px_rgba(17,19,24,0.04)] hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <Timer className="size-4" aria-hidden="true" />
                    <span>Timer</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setQueueOpen(true)}
                  className="btn-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-white shadow-[0_2px_6px_rgba(17,19,24,0.18)] hover:opacity-92 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <span>Revise queue</span>
                  <span className="rounded-md bg-white/15 px-1.5 py-0.5 font-numeric text-xs tabular-nums">
                    {queue.criticalCount > 0 ? queue.criticalCount : queue.items.length}
                  </span>
                </button>
              </div>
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
              className="liquid-shimmer relative h-full overflow-hidden rounded-full bg-gradient-to-r from-[#111318] via-[#272D3D] to-[#3B445C]"
            >
              {overall.examReadyPercent > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 right-0 w-2 rounded-full bg-white/85 shadow-[0_0_10px_2px_rgba(255,255,255,0.8)]"
                />
              )}
            </motion.div>
          </div>
        </section>

        {/* 2. Up next architectural strip */}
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
              className="glass-surface relative flex flex-col gap-3 overflow-hidden rounded-2xl px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-[3px]"
                style={{ backgroundColor: topAccent }}
              />

              <button
                type="button"
                onClick={() => onOpenUnitCurve(topItem.subjectId, topItem.unitId)}
                className="group flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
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
                    <span className="font-semibold group-hover:underline group-hover:underline-offset-2">
                      {topItem.subjectName} · {topItem.unitName}
                    </span>
                  </p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {formatRetentionPercent(topItem.metrics.retentionPercent, true)} retention · {topItem.metrics.overdueLabel}
                  </p>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-2">
                <div className="inline-flex items-stretch overflow-hidden rounded-lg border border-line-strong bg-white shadow-[0_1px_2px_rgba(17,19,24,0.04)]">
                  <MagneticButton
                    pull={4}
                    onClick={(e) => {
                      burstConfettiFromElement(e.currentTarget, topAccent)
                      playCelebrateChord()
                      markUnitRevisedNow(topItem.subjectId, topItem.unitId)
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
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
                    className="btn-press inline-flex min-h-[38px] w-8 items-center justify-center border-l border-line text-ink-muted hover:bg-surface-subtle hover:text-ink"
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
                stageForPreview={topItem.nextStage}
                hasPyqs={topItem.metrics.hasPyqBonus}
                accent={topAccent}
                theme="light"
                onClose={() => setPickerAnchor(null)}
                onConfirm={(ts) => markUnitRevisedNow(topItem.subjectId, topItem.unitId, ts)}
              />
            </motion.section>
          )}
        </AnimatePresence>

        {/* 3. Subject Grids */}
        {semesters.map(({ num, title, percent, studied, total }, semIdx) => {
          const semSubjects = subjects.filter((s) => s.semester === num)
          const baseDelay = semIdx === 0 ? 0.02 : 0.08
          return (
            <section key={`sem-${num}`} aria-labelledby={`sem-heading-${num}`}>
              <div className="mb-3.5 flex items-baseline justify-between gap-3 border-b border-line pb-2">
                <h2
                  id={`sem-heading-${num}`}
                  className="font-display text-lg font-semibold tracking-tight text-ink"
                >
                  {title}
                </h2>
                <span className="text-xs font-medium text-ink-muted tabular-nums">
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
                    delay={baseDelay + idx * 0.018}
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
