import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Box, Calendar } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import {
  isWebGLAvailable,
  readDesk3DPreference,
  writeDesk3DPreference,
} from '../lib/3d-pref'
import { cn } from '../lib/cn'
import { formatShortDate, getBackupStatus } from '../lib/dates'
import {
  getCountdownInfo,
  getOverallProgress,
  getSemesterProgress,
  getSubjectDaysUntilExam,
  getSubjectProgress,
  isSubjectExamUrgent,
} from '../lib/metrics'
import { getSubjectAccent } from '../lib/subject-colors'
import {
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
import { HeroOrb3D } from './HeroOrb3D'
import { OdometerNumber } from './OdometerNumber'
import { RollingNumber } from './RollingNumber'
import { StudyDeskErrorBoundary } from './StudyDeskErrorBoundary'
import { SubjectArtwork3D } from './SubjectArtwork3D'
import { TiltCard3D } from './TiltCard3D'

const StudyDesk3D = lazy(() => import('./StudyDesk3D'))

function getDeskZoneBadge(subject: SubjectRecord, nowMs: number): {
  label: string
  color: string
} {
  let hasRed = false
  let hasBlue = false
  let hasGreen = false
  for (const unit of subject.units) {
    const tier = getUnitRetentionMetrics(unit, nowMs).tier
    if (tier === 'critical') hasRed = true
    else if (tier === 'due-soon') hasBlue = true
    else if (tier === 'safe') hasGreen = true
  }
  if (hasRed) return { label: 'Red', color: '#DC2626' }
  if (hasBlue) return { label: 'Blue', color: '#2563EB' }
  if (hasGreen) return { label: 'Green', color: '#16A34A' }
  return { label: 'Unstudied', color: '#8A8173' }
}

interface HomeViewProps {
  today: string
  nowMs: number
  onOpenSubject: (subjectId: string, highlightUnitId?: string) => void
  onOpenUnitCurve: (subjectId: string, unitId: string) => void
  onOpenData?: () => void
}

function SubjectPictureCard({
  subject,
  today,
  nowMs,
  theme,
  delay = 0,
  onSelect,
}: {
  subject: SubjectRecord
  today: string
  nowMs: number
  theme: ThemeMode
  delay?: number
  onSelect: () => void
}) {
  const prefersReducedMotion = useReducedMotion()
  const progress = getSubjectProgress(subject)
  const accent = getSubjectAccent(subject.id, theme)
  const nextInfo = getSubjectNextRevisionLabel(subject, nowMs)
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
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { duration: 0.34, delay, ease: [0.22, 1, 0.36, 1] }
      }
      className="h-full"
    >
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
            className="relative aspect-[360/210] w-full overflow-hidden border-b border-line"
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

          <div className="flex flex-1 flex-col p-3">
            <h3
              className="line-clamp-2 font-display text-[15px] font-bold leading-tight tracking-tight"
              style={{ color: accent }}
            >
              {subject.name}
            </h3>

            <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
              <RollingNumber
                value={progress.examReadyPercent}
                suffix="%"
                className="font-numeric text-xl font-bold leading-none text-ink"
              />
              <span className="text-xs font-medium text-ink-muted">ready</span>
            </div>

            <div
              role="progressbar"
              aria-label={`${subject.name} ready`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress.examReadyPercent}
              className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-track"
            >
              <motion.div
                initial={prefersReducedMotion ? false : { scaleX: 0 }}
                animate={{ scaleX: progress.examReadyPercent / 100 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.55, delay: Math.min(0.45, delay + 0.08), ease: [0.22, 1, 0.36, 1] }
                }
                className="h-full w-full origin-left rounded-full"
                style={{
                  backgroundColor: accent,
                  boxShadow: theme === 'dark' ? `0 0 10px ${accent}80` : undefined,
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
                    nextInfo.isDone
                      ? 'badge-done-text text-[#126038]'
                      : nextInfo.isOverdue
                        ? 'text-[var(--exam-urgent)]'
                        : 'text-ink',
                  )}
                >
                  {nextInfo.label}
                </strong>
              </span>
            </div>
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
}: HomeViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const subjects = useTrackerStore((s) => s.subjects)
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const theme = useTrackerStore((s) => s.theme)
  const lastBackupAt = useTrackerStore((s) => s.lastBackupAt)
  const sweepEvent = useTrackerStore((s) => s.sweepEvent)
  const clearSweepEvent = useTrackerStore((s) => s.clearSweepEvent)
  const [desk3DEnabled, setDesk3DEnabled] = useState<boolean>(() => readDesk3DPreference())
  const [webglFailed, setWebglFailed] = useState(false)
  const webglSupported = useMemo(() => isWebGLAvailable(), [])
  const canShow3D =
    desk3DEnabled && webglSupported && !webglFailed && !prefersReducedMotion

  const toggleDesk3D = () => {
    setDesk3DEnabled((prev) => {
      const next = !prev
      writeDesk3DPreference(next)
      return next
    })
  }

  const countdown = useMemo(
    () => getCountdownInfo(subjects, firstExamDate, today),
    [subjects, firstExamDate, today],
  )
  const overall = useMemo(() => getOverallProgress(subjects), [subjects])
  const sem3Progress = useMemo(() => getSemesterProgress(subjects, 3), [subjects])
  const sem2Progress = useMemo(() => getSemesterProgress(subjects, 2), [subjects])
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

  const celebrationColor = sweepEvent
    ? getSubjectAccent(sweepEvent.subjectId, theme)
    : '#176B9A'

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
    <div className="mx-auto max-w-[1440px] px-4 pb-20 pt-5 sm:px-6 sm:pt-6 lg:px-8">
      <ConfettiBurst
        nonce={sweepEvent?.nonce ?? 0}
        accentColor={celebrationColor}
        onComplete={clearSweepEvent}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_310px]">
        <div className="min-w-0 space-y-6">
          {/* 1. Compact 3D Hero Countdown & Readiness Forecast */}
          <motion.section
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
            }
            aria-label="Exam countdown and overall progress"
            className="bento-glass relative overflow-hidden rounded-3xl p-5 sm:p-6"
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
                    'mt-1 font-numeric text-4xl font-bold leading-none tracking-tight sm:text-5xl lg:text-[54px]',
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

                <p className="mt-2 text-sm text-ink-muted tabular-nums">
                  {overall.studiedUnits} of {overall.unitCount} units studied
                  <span className="mx-2 opacity-45">·</span>
                  <span className="font-semibold text-ink">
                    {overall.examReadyPercent}% ready
                  </span>
                </p>

                {!countdown.allExcluded && numericDaysLeft !== null && numericDaysLeft > 0 && (
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-muted tabular-nums sm:text-[13px]">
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

                <div
                  role="progressbar"
                  aria-label="Overall exam ready"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={overall.examReadyPercent}
                  aria-valuetext={`${overall.examReadyPercent}% ready`}
                  className="relative mt-3.5 h-3.5 w-full max-w-[680px] overflow-hidden rounded-full bg-track"
                >
                  <motion.div
                    initial={prefersReducedMotion ? false : { scaleX: 0 }}
                    animate={{ scaleX: Math.max(0, overall.examReadyPercent / 100) }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }
                    }
                    className="liquid-shimmer relative h-full w-full origin-left overflow-hidden rounded-full"
                    style={{
                      background:
                        'linear-gradient(90deg, #176B9A 0%, #5B9BEF 30%, #6845A8 62%, #AE3652 100%)',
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
          </motion.section>

          {/* 3D Desk toggle strip (saves preference, falls back cleanly when off / no WebGL / reduced motion) */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <span className="text-xs font-semibold text-ink-muted">
              {canShow3D
                ? '3D study desk · Hover lifts a stack, click opens subject'
                : '2D subject cards'}
            </span>
            <motion.button
              type="button"
              role="switch"
              aria-checked={desk3DEnabled}
              aria-label="3D on/off"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
              onClick={toggleDesk3D}
              className={cn(
                'inline-flex min-h-[38px] items-center gap-2 rounded-md border px-3 text-xs font-semibold transition-colors',
                desk3DEnabled && !prefersReducedMotion && webglSupported && !webglFailed
                  ? 'border-line-strong bg-ink text-[var(--ink-inverse)]'
                  : 'border-line-strong bg-surface text-ink hover:bg-surface-subtle',
              )}
            >
              <Box className="size-3.5" aria-hidden="true" />
              <span>3D {desk3DEnabled ? 'on' : 'off'}</span>
            </motion.button>
          </div>

          {/* 2. Systematic 3D Study Desk (+ accessible keyboard list) OR 2D Card Grids */}
          {(() => {
            const render2DGrids = () => (
              <div className="space-y-6">
                {semesters.map(({ num, title, percent, studied, total }, semIdx) => {
                  const semSubjects = subjects.filter((s) => s.semester === num)
                  const baseDelay = semIdx === 0 ? 0.08 : 0.22
                  return (
                    <section
                      key={`sem-${num}`}
                      aria-labelledby={`sem-heading-${num}`}
                    >
                      <motion.div
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { duration: 0.28, delay: baseDelay, ease: [0.22, 1, 0.36, 1] }
                        }
                        className="mb-3 flex flex-wrap items-baseline justify-between gap-2 px-0.5"
                      >
                        <h2
                          id={`sem-heading-${num}`}
                          className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl"
                        >
                          {title}
                        </h2>
                        <span className="text-xs font-medium text-ink-muted tabular-nums sm:text-sm">
                          <RollingNumber
                            value={percent}
                            suffix="%"
                            className="font-semibold text-ink"
                          />{' '}
                          ready
                          <span className="mx-1.5 opacity-45">·</span>
                          {studied}/{total} studied
                          <span className="mx-1.5 opacity-45">·</span>
                          {semSubjects.length} subjects
                        </span>
                      </motion.div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-3.5">
                        {semSubjects.map((subject, idx) => (
                          <SubjectPictureCard
                            key={subject.id}
                            subject={subject}
                            today={today}
                            nowMs={nowMs}
                            theme={theme}
                            delay={baseDelay + 0.04 + idx * 0.04}
                            onSelect={() => onOpenSubject(subject.id)}
                          />
                        ))}
                      </div>
                    </section>
                  )
                })}
              </div>
            )

            if (!canShow3D) {
              return render2DGrids()
            }

            return (
              <div className="space-y-4">
                <StudyDeskErrorBoundary fallback={render2DGrids()}>
                  <Suspense fallback={render2DGrids()}>
                    <StudyDesk3D
                      subjects={subjects}
                      theme={theme}
                      nowMs={nowMs}
                      onOpenSubject={(id) => onOpenSubject(id)}
                      onContextLost={() => setWebglFailed(true)}
                    />
                  </Suspense>
                </StudyDeskErrorBoundary>

                {/* Keyboard-accessible normal HTML list mirroring every 3D stack */}
                <div className="grid gap-4 sm:grid-cols-2">
                  {semesters.map(({ num, title, percent, studied, total }) => {
                    const semSubjects = subjects.filter((s) => s.semester === num)
                    return (
                      <section
                        key={`kbd-sem-${num}`}
                        aria-labelledby={`sem-heading-${num}`}
                        className="bento-glass rounded-md p-3.5"
                      >
                        <div className="mb-2 flex items-baseline justify-between gap-2 border-b border-line pb-2">
                          <h2
                            id={`sem-heading-${num}`}
                            className="font-display text-base font-bold tracking-tight text-ink"
                          >
                            {title}
                          </h2>
                          <span className="text-[11px] font-medium text-ink-muted tabular-nums">
                            {percent}% ready · {studied}/{total}
                          </span>
                        </div>
                        <ul className="divide-y divide-line/60">
                          {semSubjects.map((subject) => {
                            const prog = getSubjectProgress(subject)
                            const accent = getSubjectAccent(subject.id, theme)
                            const zone = getDeskZoneBadge(subject, nowMs)
                            return (
                              <li key={subject.id}>
                                <button
                                  type="button"
                                  onClick={() => onOpenSubject(subject.id)}
                                  className="flex min-h-[44px] w-full items-center justify-between gap-2 px-1 text-left text-sm transition-colors hover:bg-surface-subtle/60 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                >
                                  <span className="flex min-w-0 items-center gap-2">
                                    <span
                                      className="size-2.5 shrink-0"
                                      style={{ backgroundColor: accent }}
                                      aria-hidden="true"
                                    />
                                    <span className="truncate font-semibold text-ink">
                                      {subject.name}
                                    </span>
                                  </span>
                                  <span className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                                    <span className="font-semibold text-ink">
                                      {prog.examReadyPercent}%
                                    </span>
                                    <span
                                      className="rounded-[3px] border px-1.5 py-0.5 text-[10px] font-bold"
                                      style={{
                                        borderColor: zone.color,
                                        color: zone.color,
                                      }}
                                    >
                                      {zone.label}
                                    </span>
                                  </span>
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      </section>
                    )
                  })}
                </div>
              </div>
            )
          })()}

          <AnimatePresence>
            {backupStatus.needsReminder && (
              <motion.div
                key="backup-reminder"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-wrap items-center gap-2 px-1 text-xs text-ink-muted"
              >
                <span>{backupStatus.label}.</span>
                {onOpenData ? (
                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                    onClick={onOpenData}
                    className="min-h-[44px] font-semibold text-ink underline underline-offset-2"
                  >
                    Export a backup
                  </motion.button>
                ) : (
                  <span>Export a JSON copy from Data.</span>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Single authoritative sticky Revise Now queue */}
        <AlertDock
          nowMs={nowMs}
          today={today}
          onJumpToCurve={onOpenUnitCurve}
        />
      </div>
    </div>
  )
}
