import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Calendar, Check } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { cn } from '../lib/cn'
import { burstConfettiFromElement } from '../lib/confetti'
import { formatShortDate, getBackupStatus } from '../lib/dates'
import {
  getCountdownInfo,
  getOverallProgress,
  getSubjectDaysUntilExam,
  getSubjectProgress,
  isSubjectExamUrgent,
} from '../lib/metrics'
import { getSubjectRevisionSchedule } from '../lib/revision-schedule'
import { getSubjectAccent } from '../lib/subject-colors'
import { playCelebrateChord } from '../lib/sound'
import { getTodayQueue, type TodayQueueItem } from '../lib/today-queue'
import { getReadinessForecast } from '../utils/forgettingCurve'
import { useTrackerStore } from '../store/useTrackerStore'
import {
  BACKUP_REMINDER_DAYS,
  type SemesterNumber,
  type SubjectRecord,
  type ThemeMode,
} from '../types/tracker'
import { AlertDock } from './AlertDock'
import { ConfettiBurst } from './ConfettiBurst'
import { HeroOrb3D } from './HeroOrb3D'
import { MagneticButton } from './MagneticButton'
import { OdometerNumber } from './OdometerNumber'
import { StatusBadge } from './StatusBadge'
import { SubjectArtwork3D } from './SubjectArtwork3D'
import { TiltCard3D } from './TiltCard3D'

interface HomeViewProps {
  today: string
  nowMs: number
  onOpenSubject: (subjectId: string, highlightUnitId?: string) => void
  onOpenUnitCurve: (subjectId: string, unitId: string) => void
  onOpenData?: () => void
}

function SubjectPictureCard({
  subject,
  firstExamDate,
  today,
  theme,
  onSelect,
}: {
  subject: SubjectRecord
  firstExamDate: string
  today: string
  theme: ThemeMode
  onSelect: () => void
}) {
  const prefersReducedMotion = useReducedMotion()
  const progress = getSubjectProgress(subject)
  const accent = getSubjectAccent(subject.id, theme)
  const schedule = getSubjectRevisionSchedule(subject, today, firstExamDate)
  const daysUntil = getSubjectDaysUntilExam(subject, today)
  const isUrgent = isSubjectExamUrgent(subject, today)

  let examBadge: string | null = null
  if (!subject.inEndSems) {
    examBadge = 'Off end-sems'
  } else if (subject.examDate && daysUntil !== null) {
    if (daysUntil === 0) examBadge = 'Exam today'
    else if (daysUntil === 1) examBadge = 'Exam tomorrow'
    else if (daysUntil > 1) examBadge = formatShortDate(subject.examDate)
    else examBadge = `Passed · ${formatShortDate(subject.examDate)}`
  }

  return (
    <TiltCard3D accentColor={accent} className="rounded-2xl">
      <button
        type="button"
        onClick={onSelect}
        style={{ transformStyle: 'preserve-3d' }}
        className={cn(
          'bento-glass card-interactive group flex h-full min-h-[44px] w-full flex-col overflow-hidden rounded-2xl text-left',
          !subject.inEndSems && 'opacity-70',
        )}
      >
        {/* Shared illustration expanding into the Subject page banner */}
        <motion.div
          layoutId={`subject-art-${subject.id}`}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: 'spring', stiffness: 320, damping: 32 }
          }
          style={{ transformStyle: 'preserve-3d' }}
          className="relative aspect-[360/220] w-full overflow-hidden border-b border-line"
        >
          <SubjectArtwork3D subjectId={subject.id} theme={theme} />
          {examBadge && (
            <span
              className={cn(
                'absolute right-2 top-2 z-10 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums shadow-sm backdrop-blur-md',
                isUrgent
                  ? 'bg-[#C81E35] text-white'
                  : 'bg-surface/90 text-ink-muted',
              )}
            >
              {examBadge}
            </span>
          )}
        </motion.div>

        <div className="flex flex-1 flex-col p-3 sm:p-3.5">
          <h3
            className="line-clamp-2 font-display text-[15px] font-bold leading-tight tracking-tight sm:text-base"
            style={{ color: accent }}
          >
            {subject.name}
          </h3>

          <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
            <span className="font-numeric text-xl font-bold leading-none text-ink">
              {progress.examReadyPercent}%
            </span>
            <span className="text-xs font-medium text-ink-muted">ready</span>
          </div>

          {/* Subject-coloured gliding progress bar */}
          <div
            role="progressbar"
            aria-label={`${subject.name} ready`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress.examReadyPercent}
            className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-track"
          >
            <div
              className="glide-bar h-full w-full rounded-full"
              style={{
                backgroundColor: accent,
                boxShadow: theme === 'dark' ? `0 0 10px ${accent}80` : undefined,
                transform: `scaleX(${progress.examReadyPercent / 100})`,
              }}
            />
          </div>

          <div className="mt-auto flex items-center gap-1.5 pt-2.5 text-xs font-medium tabular-nums">
            <Calendar className="size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
            <span className="truncate text-ink-muted">
              Next:{' '}
              <strong
                className={cn(
                  'font-semibold',
                  schedule.nextRevisionLabel === 'Done'
                    ? 'badge-done-text text-[#126038]'
                    : 'text-ink',
                )}
              >
                {schedule.nextRevisionLabel}
              </strong>
            </span>
          </div>
        </div>
      </button>
    </TiltCard3D>
  )
}

function TodayActionRow({
  item,
  accent,
  theme,
  onOpen,
  onComplete,
}: {
  item: TodayQueueItem
  accent: string
  theme: ThemeMode
  onOpen: () => void
  onComplete: () => void
}) {
  const prefersReducedMotion = useReducedMotion()
  const [completing, setCompleting] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)

  const handleAction = () => {
    if (completing) return
    setCompleting(true)
    burstConfettiFromElement(wrapperRef.current, accent)
    playCelebrateChord()
    if (prefersReducedMotion) {
      onComplete()
      return
    }
    window.setTimeout(() => {
      onComplete()
    }, 150)
  }

  return (
    <motion.li
      layout="position"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, x: 26, scale: 0.96 }
      }
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
      }
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-subtle/55 px-3.5 py-2.5 backdrop-blur-sm sm:flex-nowrap sm:px-4"
    >
      <button
        type="button"
        onClick={onOpen}
        className="group flex min-h-[44px] min-w-0 flex-1 flex-col justify-center text-left"
      >
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span
            className="font-display text-sm font-bold group-hover:underline group-hover:underline-offset-2 sm:text-[15px]"
            style={{ color: accent }}
          >
            {item.subjectName}
          </span>
          <span className="truncate text-sm font-semibold text-ink">
            {item.unitName}
          </span>
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          <StatusBadge status={item.status} label={item.statusLabel} />
          <span className="tabular-nums">{item.nextRevisionLabel}</span>
          {item.isUrgent && item.daysUntilExam !== null && (
            <span className="font-semibold text-[var(--exam-urgent)] tabular-nums">
              {item.daysUntilExam === 0
                ? 'Exam today'
                : `Exam in ${item.daysUntilExam}d`}
            </span>
          )}
        </span>
      </button>

      <div ref={wrapperRef} className="shrink-0">
        <MagneticButton
          onClick={handleAction}
          style={{
            backgroundColor: completing ? '#16A34A' : accent,
            color: completing ? '#FFFFFF' : theme === 'dark' ? '#0B1120' : '#FFFFFF',
            boxShadow: `0 6px 16px -6px ${completing ? '#16A34A' : accent}`,
          }}
          className="inline-flex min-h-[44px] min-w-[116px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors hover:brightness-105"
        >
          <motion.span
            key={completing ? 'done' : 'act'}
            initial={prefersReducedMotion ? false : { scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 520, damping: 24 }}
            className="inline-flex items-center gap-1.5"
          >
            <Check className="size-4" strokeWidth={completing ? 3 : 2.2} aria-hidden="true" />
            <span>{completing ? 'Done' : item.nextStepLabel}</span>
          </motion.span>
        </MagneticButton>
      </div>
    </motion.li>
  )
}

export function HomeView({
  today,
  nowMs,
  onOpenSubject,
  onOpenUnitCurve,
  onOpenData,
}: HomeViewProps) {
  const subjects = useTrackerStore((s) => s.subjects)
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const theme = useTrackerStore((s) => s.theme)
  const lastBackupAt = useTrackerStore((s) => s.lastBackupAt)
  const advanceUnitStep = useTrackerStore((s) => s.advanceUnitStep)
  const sweepEvent = useTrackerStore((s) => s.sweepEvent)
  const clearSweepEvent = useTrackerStore((s) => s.clearSweepEvent)

  const countdown = useMemo(
    () => getCountdownInfo(subjects, firstExamDate, today),
    [subjects, firstExamDate, today],
  )
  const overall = useMemo(() => getOverallProgress(subjects), [subjects])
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
  const todayItems = useMemo(
    () => getTodayQueue(subjects, firstExamDate, today, 5),
    [subjects, firstExamDate, today],
  )
  const backupStatus = useMemo(
    () => getBackupStatus(lastBackupAt, today, BACKUP_REMINDER_DAYS),
    [lastBackupAt, today],
  )

  const celebrationColor = sweepEvent
    ? getSubjectAccent(sweepEvent.subjectId, theme)
    : '#176B9A'

  const semesters: ReadonlyArray<{ num: SemesterNumber; title: string }> = [
    { num: 3, title: 'Semester 3' },
    { num: 2, title: 'Semester 2' },
  ]

  const numericDaysLeft =
    countdown.allExcluded || countdown.daysLeft === null
      ? null
      : countdown.daysLeft

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-20 pt-5 sm:px-6 sm:pt-7 lg:px-8">
      <ConfettiBurst
        nonce={sweepEvent?.nonce ?? 0}
        accentColor={celebrationColor}
        onComplete={clearSweepEvent}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_290px]">
      <div className="min-w-0 space-y-6 sm:space-y-8">
        {/* 1. Hero Countdown 3D Centerpiece */}
        <section
          aria-label="Exam countdown and overall progress"
          className="bento-glass relative overflow-hidden rounded-3xl p-5 sm:p-7"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-ink-muted sm:text-sm">
                {countdown.label}
                {countdown.targetDate &&
                  ` · ${formatShortDate(countdown.targetDate, true)}`}
              </p>

              <h1
                className={cn(
                  'mt-1.5 font-numeric text-4xl font-bold leading-none tracking-tight sm:text-5xl lg:text-[56px]',
                  countdown.isUrgent ? 'text-[var(--exam-urgent)]' : 'text-ink',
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
                    {numericDaysLeft === 1 ? 'day left' : 'days left'}
                  </>
                )}
              </h1>

              <p className="mt-2.5 text-sm text-ink-muted tabular-nums">
                {overall.studiedUnits} of {overall.unitCount} units studied
                <span className="mx-2 opacity-45">·</span>
                <span className="font-semibold text-ink">
                  {overall.examReadyPercent}% ready
                </span>
              </p>

              {/* Live Pace / Readiness Forecast */}
              {!countdown.allExcluded && numericDaysLeft !== null && numericDaysLeft > 0 && (
                <p className="mt-2 text-xs leading-relaxed text-ink-muted tabular-nums sm:text-[13px]">
                  At your current pace, you&apos;ll hit{' '}
                  <strong className="font-semibold text-ink">
                    {forecast.projectedReadyPercent}%
                  </strong>{' '}
                  by{' '}
                  <span className="font-medium text-ink">
                    {formatShortDate(countdown.targetDate ?? firstExamDate)}
                  </span>
                  {forecast.revisionsPerDayFor100 > 0 && (
                    <>
                      {' '}— complete{' '}
                      <strong className="font-semibold text-ink">
                        {forecast.revisionsPerDayFor100} revisions/day
                      </strong>{' '}
                      to hit 100%.
                    </>
                  )}
                </p>
              )}

              {/* Liquid shimmer progress bar with glowing leading edge */}
              <div
                role="progressbar"
                aria-label="Overall exam ready"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={overall.examReadyPercent}
                aria-valuetext={`${overall.examReadyPercent}% ready`}
                className="relative mt-4 h-3.5 w-full max-w-[680px] overflow-hidden rounded-full bg-track sm:h-4"
              >
                <div
                  className="liquid-shimmer glide-bar relative h-full w-full overflow-hidden rounded-full"
                  style={{
                    background:
                      'linear-gradient(90deg, #176B9A 0%, #5B9BEF 30%, #6845A8 62%, #AE3652 100%)',
                    transform: `scaleX(${Math.max(0, overall.examReadyPercent / 100)})`,
                    boxShadow:
                      overall.examReadyPercent > 0
                        ? '0 0 18px rgba(91, 155, 239, 0.55)'
                        : undefined,
                  }}
                />
              </div>
            </div>

            <div className="flex justify-center sm:justify-end">
              <HeroOrb3D
                percent={overall.examReadyPercent}
                isUrgent={countdown.isUrgent}
              />
            </div>
          </div>
        </section>

        {/* 2. "Today": max 5 units with magnetic buttons & confetti bursts */}
        <section
          aria-labelledby="today-heading"
          className="bento-glass rounded-3xl p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="today-heading"
              className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl"
            >
              Today
            </h2>
            {todayItems.length > 0 && (
              <span className="text-sm font-medium text-ink-muted tabular-nums">
                {todayItems.length} {todayItems.length === 1 ? 'unit' : 'units'} up next
              </span>
            )}
          </div>

          {todayItems.length === 0 ? (
            <p className="mt-3 text-sm text-ink-muted">
              {countdown.allExcluded
                ? 'Turn on "In end-sems" on a subject to see units here.'
                : countdown.isPast
                  ? 'All scheduled exams have passed.'
                  : 'All units are complete for now.'}
            </p>
          ) : (
            <ul className="mt-3.5 grid gap-2.5">
              <AnimatePresence initial={false} mode="popLayout">
                {todayItems.map((item) => (
                  <TodayActionRow
                    key={`${item.subjectId}-${item.unitId}`}
                    item={item}
                    accent={getSubjectAccent(item.subjectId, theme)}
                    theme={theme}
                    onOpen={() => onOpenSubject(item.subjectId, item.unitId)}
                    onComplete={() => advanceUnitStep(item.subjectId, item.unitId)}
                  />
                ))}
              </AnimatePresence>
            </ul>
          )}
        </section>

        {/* 3. Semester 3, then Semester 2: 3D tilt picture cards */}
        {semesters.map(({ num, title }) => {
          const semSubjects = subjects.filter((s) => s.semester === num)
          return (
            <section
              key={`sem-${num}`}
              aria-labelledby={`sem-heading-${num}`}
            >
              <div className="mb-3 flex items-baseline justify-between gap-2 px-0.5">
                <h2
                  id={`sem-heading-${num}`}
                  className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl"
                >
                  {title}
                </h2>
                <span className="text-sm font-medium text-ink-muted tabular-nums">
                  {semSubjects.length} subjects
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
                {semSubjects.map((subject) => (
                  <SubjectPictureCard
                    key={subject.id}
                    subject={subject}
                    firstExamDate={firstExamDate}
                    today={today}
                    theme={theme}
                    onSelect={() => onOpenSubject(subject.id)}
                  />
                ))}
              </div>
            </section>
          )
        })}

        {backupStatus.needsReminder && (
          <div className="flex flex-wrap items-center gap-2 px-1 text-xs text-ink-muted">
            <span>{backupStatus.label}.</span>
            {onOpenData ? (
              <button
                type="button"
                onClick={onOpenData}
                className="btn-press min-h-[44px] font-semibold text-ink underline underline-offset-2"
              >
                Export a backup
              </button>
            ) : (
              <span>Export a JSON copy from Data.</span>
            )}
          </div>
        )}
      </div>

      <AlertDock
        nowMs={nowMs}
        today={today}
        onJumpToCurve={onOpenUnitCurve}
      />
      </div>
    </div>
  )
}
