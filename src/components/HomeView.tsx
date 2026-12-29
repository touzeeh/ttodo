import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Calendar, Check } from 'lucide-react'
import { useMemo } from 'react'
import { cn } from '../lib/cn'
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
import { getSubjectBgTint, getSubjectImage } from '../lib/subject-media'
import { getTodayQueue } from '../lib/today-queue'
import { useTrackerStore } from '../store/useTrackerStore'
import {
  BACKUP_REMINDER_DAYS,
  type SemesterNumber,
  type SubjectRecord,
} from '../types/tracker'
import { ConfettiBurst } from './ConfettiBurst'
import { StatusBadge } from './StatusBadge'

interface HomeViewProps {
  today: string
  onOpenSubject: (subjectId: string, highlightUnitId?: string) => void
  onOpenData?: () => void
}

function SubjectPictureCard({
  subject,
  firstExamDate,
  today,
  onSelect,
}: {
  subject: SubjectRecord
  firstExamDate: string
  today: string
  onSelect: () => void
}) {
  const prefersReducedMotion = useReducedMotion()
  const progress = getSubjectProgress(subject)
  const accent = getSubjectAccent(subject.id, 'light')
  const tint = getSubjectBgTint(subject.id)
  const image = getSubjectImage(subject.id)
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
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'card-interactive group flex h-full min-h-[44px] w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-[0_2px_8px_-4px_rgba(20,33,61,0.08)]',
        !subject.inEndSems && 'opacity-70',
      )}
    >
      {/* Shared illustration expanding into the Subject page banner */}
      <motion.div
        layoutId={`subject-art-${subject.id}`}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
        }
        className="relative aspect-[360/220] w-full overflow-hidden"
        style={{ backgroundColor: tint }}
      >
        <img
          src={image}
          alt=""
          className="block h-full w-full object-cover"
          loading="eager"
          decoding="async"
        />
        {examBadge && (
          <span
            className={cn(
              'absolute right-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums shadow-sm',
              isUrgent
                ? 'bg-[#C81E35] text-white'
                : 'bg-surface/95 text-ink-muted',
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
          className="mt-2 h-2 w-full overflow-hidden rounded-full bg-track"
        >
          <div
            className="glide-bar h-full w-full rounded-full"
            style={{
              backgroundColor: accent,
              transform: `scaleX(${progress.examReadyPercent / 100})`,
            }}
          />
        </div>

        <div className="mt-auto pt-2.5 flex items-center gap-1.5 text-xs font-medium tabular-nums">
          <Calendar className="size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
          <span className="truncate text-ink-muted">
            Next:{' '}
            <strong
              className={cn(
                'font-semibold',
                schedule.nextRevisionLabel === 'Done'
                  ? 'text-[#126038]'
                  : schedule.nextRevisionLabel === 'Today'
                    ? 'text-ink'
                    : 'text-ink',
              )}
            >
              {schedule.nextRevisionLabel}
            </strong>
          </span>
        </div>
      </div>
    </button>
  )
}

export function HomeView({ today, onOpenSubject, onOpenData }: HomeViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const subjects = useTrackerStore((s) => s.subjects)
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const lastBackupAt = useTrackerStore((s) => s.lastBackupAt)
  const advanceUnitStep = useTrackerStore((s) => s.advanceUnitStep)
  const sweepEvent = useTrackerStore((s) => s.sweepEvent)
  const clearSweepEvent = useTrackerStore((s) => s.clearSweepEvent)

  const countdown = useMemo(
    () => getCountdownInfo(subjects, firstExamDate, today),
    [subjects, firstExamDate, today],
  )
  const overall = useMemo(() => getOverallProgress(subjects), [subjects])
  const todayItems = useMemo(
    () => getTodayQueue(subjects, firstExamDate, today, 5),
    [subjects, firstExamDate, today],
  )
  const backupStatus = useMemo(
    () => getBackupStatus(lastBackupAt, today, BACKUP_REMINDER_DAYS),
    [lastBackupAt, today],
  )

  const celebrationColor = sweepEvent
    ? getSubjectAccent(sweepEvent.subjectId, 'light')
    : '#176B9A'

  const semesters: ReadonlyArray<{ num: SemesterNumber; title: string }> = [
    { num: 3, title: 'Semester 3' },
    { num: 2, title: 'Semester 2' },
  ]

  return (
    <div className="mx-auto max-w-[1320px] px-4 pb-12 pt-5 sm:px-6 sm:pt-7 lg:px-8">
      <ConfettiBurst
        nonce={sweepEvent?.nonce ?? 0}
        accentColor={celebrationColor}
        onComplete={clearSweepEvent}
      />

      <div className="space-y-6 sm:space-y-7">
        {/* 1. "X days left" and one colourful overall progress bar */}
        <section
          aria-label="Exam countdown and overall progress"
          className="rounded-3xl border border-line bg-surface p-5 shadow-[0_4px_18px_-8px_rgba(20,33,61,0.12)] sm:p-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-ink-muted sm:text-sm">
                {countdown.label}
                {countdown.targetDate &&
                  ` · ${formatShortDate(countdown.targetDate, true)}`}
              </p>
              <h1
                className={cn(
                  'mt-1 font-numeric text-4xl font-bold leading-none tracking-tight sm:text-5xl',
                  countdown.isUrgent ? 'text-[#C81E35]' : 'text-ink',
                )}
              >
                {countdown.allExcluded
                  ? 'No exams active'
                  : countdown.daysLeft === null
                    ? 'Set exam date'
                    : countdown.label === 'All exams passed'
                      ? 'All exams passed'
                      : countdown.daysLeft === 0
                        ? 'Exam today'
                        : countdown.daysLeft < 0
                          ? `${Math.abs(countdown.daysLeft)} ${Math.abs(countdown.daysLeft) === 1 ? 'day' : 'days'} ago`
                          : `${countdown.daysLeft} ${countdown.daysLeft === 1 ? 'day left' : 'days left'}`}
              </h1>
            </div>

            <div className="text-right tabular-nums">
              <span className="font-numeric text-3xl font-bold leading-none text-ink sm:text-4xl">
                {overall.examReadyPercent}%
              </span>
              <span className="ml-1.5 text-sm font-medium text-ink-muted">
                ready
              </span>
              <p className="mt-1 text-xs text-ink-muted">
                {overall.studiedUnits} of {overall.unitCount} units studied
              </p>
            </div>
          </div>

          {/* One colourful overall progress bar */}
          <div
            role="progressbar"
            aria-label="Overall exam ready"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={overall.examReadyPercent}
            aria-valuetext={`${overall.examReadyPercent}% ready`}
            className="mt-4 h-3.5 w-full overflow-hidden rounded-full bg-track sm:h-4"
          >
            <div
              className="glide-bar h-full w-full rounded-full"
              style={{
                background:
                  'linear-gradient(90deg, #176B9A 0%, #6845A8 28%, #167A5D 55%, #A84F13 78%, #AE3652 100%)',
                transform: `scaleX(${overall.examReadyPercent / 100})`,
              }}
            />
          </div>
        </section>

        {/* 2. "Today": max 5 units, each with one next-step button + Undo */}
        <section
          aria-labelledby="today-heading"
          className="rounded-3xl border border-line bg-surface p-5 shadow-[0_4px_18px_-8px_rgba(20,33,61,0.08)] sm:p-6"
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
                {todayItems.map((item) => {
                  const accent = getSubjectAccent(item.subjectId, 'light')
                  return (
                    <motion.li
                      key={`${item.subjectId}-${item.unitId}`}
                      layout="position"
                      initial={
                        prefersReducedMotion
                          ? false
                          : { opacity: 0, y: 6 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, x: 18, scale: 0.98 }
                      }
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
                      }
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper/75 px-3.5 py-2.5 sm:flex-nowrap sm:px-4"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenSubject(item.subjectId, item.unitId)}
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
                          <span className="tabular-nums">
                            {item.nextRevisionLabel}
                          </span>
                          {item.isUrgent && item.daysUntilExam !== null && (
                            <span className="font-semibold text-[#C81E35] tabular-nums">
                              {item.daysUntilExam === 0
                                ? 'Exam today'
                                : `Exam in ${item.daysUntilExam}d`}
                            </span>
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => advanceUnitStep(item.subjectId, item.unitId)}
                        style={{ backgroundColor: accent }}
                        className="btn-press inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white shadow-sm hover:opacity-95"
                      >
                        <Check className="size-4" aria-hidden="true" />
                        {item.nextStepLabel}
                      </button>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          )}
        </section>

        {/* 3. Semester 3, then Semester 2: picture cards */}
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
    </div>
  )
}
