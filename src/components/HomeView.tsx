import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, ChevronDown, Timer } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '../lib/cn'
import { burstConfettiFromElement } from '../lib/confetti'
import { formatShortDate, getBackupStatus } from '../lib/dates'
import {
  getCountdownInfo,
  getOverallProgress,
  getSemesterProgress,
  getSubjectProgress,
} from '../lib/metrics'
import { playCelebrateChord } from '../lib/sound'
import { getDailyStudySummary, PREFS_UPDATED_EVENT, readDailyGoal } from '../lib/study-stats'
import { getSubjectAccent } from '../lib/subject-colors'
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
import { OdometerNumber } from './OdometerNumber'
import { RevisionDateTimePopover } from './RevisionDateTimePopover'
import { RollingNumber } from './RollingNumber'
import { SubjectArtwork3D } from './SubjectArtwork3D'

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
  if (hasRed) return '#ff4d5a'
  if (hasAmber) return '#fd9432'
  if (hasGreen) return '#3dfc8a'
  return '#2d3f36'
}

function SubjectCard({
  subject,
  nowMs,
  delay,
  onSelect,
}: {
  subject: SubjectRecord
  nowMs: number
  delay: number
  onSelect: () => void
}) {
  const prefersReducedMotion = useReducedMotion()
  const progress = getSubjectProgress(subject)
  const accent = getSubjectAccent(subject.id, 'dark')
  const nextInfo = getSubjectNextRevisionLabel(subject, nowMs)
  const dotColor = getSubjectDotColor(subject, nowMs)

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { duration: 0.18, delay, ease: [0.22, 1, 0.36, 1] }
      }
      className="h-full"
    >
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          'group panel hud-hover flex h-full min-h-[44px] w-full flex-col p-4 text-left',
          !subject.inEndSems && 'opacity-50',
        )}
      >
        {/* Top row: artwork + title */}
        <div className="flex items-center gap-3">
          <div className="size-10 shrink-0 overflow-hidden rounded-lg border border-[#1f2b25] bg-[#0a100d]">
            <SubjectArtwork3D subjectId={subject.id} theme="dark" />
          </div>
          <h3 className="min-w-0 font-display text-[15px] font-semibold leading-tight text-[#e6f0ea] transition-colors group-hover:text-[#3dfc8a]">
            {subject.name}
          </h3>
        </div>

        {/* Big number + studied fraction */}
        <div className="mt-4 flex items-baseline justify-between gap-2 tabular-nums">
          <RollingNumber
            value={progress.examReadyPercent}
            suffix="%"
            className="font-mono text-2xl font-bold leading-none text-[#e6f0ea]"
          />
          <span className="font-mono text-xs text-[#90a299]">
            {progress.studiedUnits}/{progress.unitCount}
          </span>
        </div>

        {/* Single thin progress bar */}
        <div
          role="progressbar"
          aria-label={`${subject.name} ready`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress.examReadyPercent}
          className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#17221d]"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { scaleX: 0 }}
            animate={{ scaleX: progress.examReadyPercent / 100 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.4, delay: delay + 0.04, ease: [0.22, 1, 0.36, 1] }
            }
            className="h-full w-full origin-left rounded-full"
            style={{ backgroundColor: accent }}
          />
        </div>

        {/* Quiet status line */}
        <div className="mt-auto flex items-center gap-1.5 pt-3 font-mono text-[11px] tabular-nums">
          <span
            className="size-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: nextInfo.isDone ? '#3dfc8a' : dotColor }}
            aria-hidden="true"
          />
          <span
            className={cn(
              'truncate',
              nextInfo.isDone
                ? 'text-[#3dfc8a]'
                : nextInfo.isOverdue
                  ? 'text-[#ff8e96]'
                  : 'text-[#90a299]',
            )}
          >
            {nextInfo.label}
          </span>
        </div>
      </button>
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
  const topAccent = topItem ? getSubjectAccent(topItem.subjectId, 'dark') : '#3dfc8a'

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
        accentColor={sweepEvent ? getSubjectAccent(sweepEvent.subjectId, 'dark') : '#3dfc8a'}
        onComplete={clearSweepEvent}
      />

      <div className="space-y-8">
        {/* 1. Simple, calm Hero Card */}
        <section
          aria-label="Exam countdown and overall progress"
          className="panel p-6 sm:p-7"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-mono text-xs text-[#90a299]">
                {countdown.label}
                {countdown.targetDate &&
                  ` · ${formatShortDate(countdown.targetDate, true)}`}
              </p>

              <h1
                className={cn(
                  'mt-1.5 font-display text-4xl font-bold leading-none tracking-tight sm:text-5xl',
                  countdown.isUrgent ? 'text-[#ff6b76]' : 'text-[#e6f0ea]',
                )}
              >
                {countdown.allExcluded ? (
                  'No exams active'
                ) : numericDaysLeft === null ? (
                  'Set exam date'
                ) : countdown.label === 'All exams passed' ? (
                  'All exams passed'
                ) : numericDaysLeft === 0 ? (
                  'Exam today'
                ) : numericDaysLeft < 0 ? (
                  <>
                    <OdometerNumber value={Math.abs(numericDaysLeft)} />{' '}
                    {Math.abs(numericDaysLeft) === 1 ? 'day' : 'days'} ago
                  </>
                ) : (
                  <>
                    <OdometerNumber value={numericDaysLeft} />{' '}
                    {numericDaysLeft === 1 ? 'day' : 'days'} left
                    <span className="text-[#3dfc8a]">.</span>
                  </>
                )}
              </h1>

              <p className="mt-3 font-mono text-xs text-[#90a299] tabular-nums">
                <strong className="font-semibold text-[#3dfc8a]">
                  <OdometerNumber value={overall.examReadyPercent} suffix="%" /> ready
                </strong>
                <span className="mx-2 text-[#2d3f36]">·</span>
                <span>{overall.studiedUnits}/{overall.unitCount} studied</span>
                <span className="mx-2 text-[#2d3f36]">·</span>
                <span>{dailySummary.revisedToday}/{dailySummary.dailyGoal} today</span>
                {!countdown.allExcluded &&
                  numericDaysLeft !== null &&
                  numericDaysLeft > 0 &&
                  forecast.revisionsPerDayFor100 > 0 && (
                    <>
                      <span className="mx-2 text-[#2d3f36]">·</span>
                      <span>{Math.ceil(forecast.revisionsPerDayFor100)} rev/day</span>
                    </>
                  )}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setQueueOpen(true)}
                className="btn-primary min-h-[44px]"
              >
                <span>Revise queue</span>
                <span className="rounded bg-[#070b09]/20 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums">
                  {queue.criticalCount > 0 ? queue.criticalCount : queue.items.length}
                </span>
              </button>

              {onOpenTimer && (
                <button
                  type="button"
                  onClick={() => onOpenTimer(topItem?.subjectId, topItem?.unitId)}
                  className="btn-ghost min-h-[44px]"
                >
                  <Timer className="size-4 text-[#90a299]" aria-hidden="true" />
                  <span>Timer</span>
                </button>
              )}
            </div>
          </div>

          {/* One clean flat progress bar */}
          <div
            role="progressbar"
            aria-label="Overall exam ready"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={overall.examReadyPercent}
            className="mt-6 h-2 w-full overflow-hidden rounded-full bg-[#17221d]"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: Math.max(0, Math.min(100, overall.examReadyPercent)) / 100 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.5, ease: [0.22, 1, 0.36, 1] }
              }
              className="h-full w-full origin-left rounded-full bg-[#3dfc8a]"
            />
          </div>
        </section>

        {/* 2. Single quiet Up Next row */}
        <AnimatePresence mode="popLayout">
          {topItem && (
            <motion.section
              key={`${topItem.subjectId}-${topItem.unitId}`}
              layout="position"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              aria-label="Next unit to revise"
              className="panel flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <button
                type="button"
                onClick={() => onOpenUnitCurve(topItem.subjectId, topItem.unitId)}
                className="group flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      topItem.metrics.tier === 'critical'
                        ? '#ff4d5a'
                        : topItem.metrics.tier === 'due-soon'
                          ? '#fd9432'
                          : '#3dfc8a',
                  }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm text-[#e6f0ea]">
                    <span className="text-[#90a299]">Up next · </span>
                    <strong className="font-semibold group-hover:text-[#3dfc8a]">
                      {topItem.subjectName} · {topItem.unitName}
                    </strong>
                  </p>
                  <p className="font-mono text-xs text-[#90a299] tabular-nums">
                    {formatRetentionPercent(topItem.metrics.retentionPercent, true)} retention ·{' '}
                    {topItem.metrics.overdueLabel}
                  </p>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    burstConfettiFromElement(e.currentTarget, topAccent)
                    playCelebrateChord()
                    markUnitRevisedNow(topItem.subjectId, topItem.unitId)
                  }}
                  className="btn-ghost min-h-[40px] px-3.5 py-2 text-xs"
                >
                  <Check className="size-3.5 text-[#3dfc8a]" aria-hidden="true" />
                  <span>Revise Done</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => setPickerAnchor((prev) => (prev ? null : e.currentTarget))}
                  aria-label={`Choose date and time for ${topItem.subjectName} ${topItem.unitName}`}
                  aria-expanded={pickerAnchor !== null}
                  aria-haspopup="dialog"
                  className="btn-press inline-flex size-[40px] items-center justify-center rounded-lg border border-[#26352e] bg-[#151f1a] text-[#90a299] hover:border-[#385046] hover:text-[#e6f0ea]"
                >
                  <ChevronDown
                    className={`size-4 transition-transform duration-150 ${pickerAnchor ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              <RevisionDateTimePopover
                open={pickerAnchor !== null}
                anchorEl={pickerAnchor}
                title={`${topItem.subjectName} · ${topItem.unitName}`}
                stageForPreview={topItem.nextStage}
                hasPyqs={topItem.metrics.hasPyqBonus}
                accent={topAccent}
                theme="dark"
                onClose={() => setPickerAnchor(null)}
                onConfirm={(ts) => markUnitRevisedNow(topItem.subjectId, topItem.unitId, ts)}
              />
            </motion.section>
          )}
        </AnimatePresence>

        {/* 3. Calm Subject Grids */}
        {semesters.map(({ num, title, percent, studied, total }, semIdx) => {
          const semSubjects = subjects.filter((s) => s.semester === num)
          const baseDelay = semIdx === 0 ? 0 : 0.05
          return (
            <section key={`sem-${num}`} aria-labelledby={`sem-heading-${num}`}>
              <div className="mb-3.5 flex items-baseline justify-between gap-3 border-b border-[#1f2b25] pb-2.5">
                <h2
                  id={`sem-heading-${num}`}
                  className="font-display text-lg font-semibold text-[#e6f0ea]"
                >
                  {title}
                </h2>
                <span className="font-mono text-xs text-[#90a299] tabular-nums">
                  {percent}% ready · {studied}/{total}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                {semSubjects.map((subject, idx) => (
                  <SubjectCard
                    key={subject.id}
                    subject={subject}
                    nowMs={nowMs}
                    delay={baseDelay + idx * 0.015}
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
              className="flex flex-wrap items-center gap-2 border-t border-[#1f2b25] pt-4 font-mono text-xs text-[#90a299]"
            >
              <span>{backupStatus.label}.</span>
              {onOpenData ? (
                <button
                  type="button"
                  onClick={onOpenData}
                  className="min-h-[40px] text-[#fd9432] underline underline-offset-4 hover:text-[#3dfc8a]"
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
