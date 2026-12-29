import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, CheckCircle2 } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { cn } from '../lib/cn'
import {
  buildSnapshotFromPlan,
  loadDailyPlanSnapshot,
  saveDailyPlanSnapshot,
} from '../lib/daily-plan-tracker'
import { formatShortDate, getBackupStatus } from '../lib/dates'
import {
  getAverageRecallToday,
  getDailyPlan,
  type DailyPlanItem,
} from '../lib/forgetting'
import {
  getCountdownInfo,
  getOverallProgress,
  getSemesterProgress,
  getSubjectDaysUntilExam,
  getSubjectProgress,
  isSubjectExamUrgent,
} from '../lib/metrics'
import { getSemesterAccent, getSubjectColorTokens } from '../lib/subject-colors'
import { useTrackerStore } from '../store/useTrackerStore'
import {
  BACKUP_REMINDER_DAYS,
  REVISION_KEYS,
  RING_COLORS,
  type SemesterNumber,
  type SubjectRecord,
  type ThemeMode,
} from '../types/tracker'
import { ElectricFireTotalBar } from './ElectricFireTotalBar'
import { GrowthRingDial } from './GrowthRingDial'
import { RollingNumber } from './RollingNumber'
import { Solid3DBar } from './Solid3DBar'

interface HomeViewProps {
  today: string
  onOpenSubject: (subjectId: string, highlightUnitId?: string) => void
  onOpenData?: () => void
}

function SubjectCard({
  subject,
  today,
  theme,
  index,
  onSelect,
}: {
  subject: SubjectRecord
  today: string
  theme: ThemeMode
  index: number
  onSelect: () => void
}) {
  const progress = getSubjectProgress(subject)
  const tokens = getSubjectColorTokens(subject.id, theme)
  const daysUntil = getSubjectDaysUntilExam(subject, today)
  const isUrgent = isSubjectExamUrgent(subject, today)

  let metaText: string | null = null
  if (!subject.inEndSems) {
    metaText = 'Off end-sems'
  } else if (subject.examDate && daysUntil !== null) {
    if (daysUntil === 0) metaText = 'Exam today'
    else if (daysUntil === 1) metaText = 'Exam tomorrow'
    else if (daysUntil > 1) metaText = formatShortDate(subject.examDate)
    else metaText = `Passed · ${formatShortDate(subject.examDate)}`
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      style={{
        borderColor: 'var(--line)',
        borderTopColor: tokens.accent,
      }}
      className={cn(
        'dial-tile group flex h-full min-h-[44px] w-full flex-col items-center rounded-2xl border border-t-[3px] bg-surface px-2.5 py-2 text-center transition-transform active:scale-[0.97] lg:px-3 lg:py-2',
        // At mobile 2-column grid, center the 5th card with equal width to cards 1-4.
        index === 4 &&
          'col-span-2 w-[calc(50%-4px)] justify-self-center sm:col-span-1 sm:w-full',
        !subject.inEndSems && 'opacity-70',
      )}
    >
      <div className="relative aspect-square w-full max-w-[92px] lg:max-w-[78px]">
        <GrowthRingDial
          subject={subject}
          today={today}
          layoutId={`dial-${subject.id}`}
          className="size-full"
          decorative
        />
      </div>

      <span
        className="dial-title mt-1 line-clamp-1 w-full font-display text-[13px] font-bold tracking-tight sm:text-[14px]"
        style={{ color: tokens.accent }}
      >
        {subject.name}
      </span>

      <div className="mt-0.5 flex items-baseline justify-center gap-1">
        <RollingNumber
          value={progress.examReadyPercent}
          suffix="%"
          className="font-numeric text-lg font-bold leading-none tracking-tight text-ink sm:text-[20px]"
        />
        <span className="text-[11px] font-medium text-ink-muted">ready</span>
      </div>

      <span className="mt-0.5 text-[11px] font-medium text-ink-muted tabular-nums">
        {progress.studiedUnits}/{progress.unitCount} studied
      </span>

      <div className="mt-1.5 w-full">
        <Solid3DBar
          label={`${subject.name} exam ready`}
          value={progress.examReadyPercent}
          fillColor={tokens.accent}
          shadeColor={tokens.accent}
          size="sm"
          hideHeader
        />
      </div>

      {metaText && (
        <span
          className={cn(
            'mt-1.5 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums',
            isUrgent
              ? 'bg-[var(--status-urgent-bg)] text-[var(--status-urgent-fg)]'
              : 'bg-surface-subtle text-ink-muted',
          )}
        >
          {metaText}
        </span>
      )}
    </button>
  )
}

function PlanCompleteCelebration({ totalCount }: { totalCount: number }) {
  const prefersReducedMotion = useReducedMotion()
  const sparks = [
    { angle: 0, dx: 24, dy: -2 },
    { angle: 60, dx: 12, dy: -19 },
    { angle: 120, dx: -12, dy: -19 },
    { angle: 180, dx: -24, dy: -2 },
    { angle: 240, dx: -13, dy: 18 },
    { angle: 300, dx: 13, dy: 18 },
  ]

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.25 }}
      className="mt-1.5 flex items-center gap-3 rounded-xl border border-[var(--status-ontrack-border)] bg-[var(--status-ontrack-bg)] px-3.5 py-2.5 text-sm text-[var(--status-ontrack-fg)]"
    >
      <span className="relative inline-flex size-6 shrink-0 items-center justify-center">
        {!prefersReducedMotion &&
          sparks.map((s) => (
            <motion.span
              key={s.angle}
              initial={{ x: 0, y: 0, scale: 1, opacity: 0.95 }}
              animate={{ x: s.dx, y: s.dy, scale: 0.3, opacity: 0 }}
              transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute size-1.5 rounded-full bg-[var(--status-ontrack)]"
              aria-hidden="true"
            />
          ))}
        <motion.span
          initial={prefersReducedMotion ? false : { scale: 0.6 }}
          animate={{ scale: 1 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: 'spring', stiffness: 460, damping: 20 }
          }
          className="inline-flex"
        >
          <CheckCircle2 className="size-5" aria-hidden="true" />
        </motion.span>
      </span>
      <span className="font-semibold">
        All {totalCount} {totalCount === 1 ? 'unit' : 'units'} done today.
      </span>
      <span className="text-xs opacity-90">
        On track — next plan updates at midnight.
      </span>
    </motion.div>
  )
}

function isPlanItemDone(
  item: DailyPlanItem,
  subjects: readonly SubjectRecord[],
  today: string,
): boolean {
  const subject = subjects.find((s) => s.id === item.subjectId)
  const unit = subject?.units.find((u) => u.id === item.unitId)
  if (!unit) return false
  if (item.kind === 'new') return unit.studied
  return unit.studied && unit.lastTouched === today
}

export function HomeView({ today, onOpenSubject, onOpenData }: HomeViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const subjects = useTrackerStore((s) => s.subjects)
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const lastBackupAt = useTrackerStore((s) => s.lastBackupAt)
  const theme = useTrackerStore((s) => s.theme)
  const reviseUnitToday = useTrackerStore((s) => s.reviseUnitToday)
  const markPlanNewUnitStudied = useTrackerStore((s) => s.markPlanNewUnitStudied)

  const countdown = useMemo(
    () => getCountdownInfo(subjects, firstExamDate, today),
    [subjects, firstExamDate, today],
  )
  const overall = useMemo(() => getOverallProgress(subjects), [subjects])
  const sem3Progress = useMemo(() => getSemesterProgress(subjects, 3), [subjects])
  const sem2Progress = useMemo(() => getSemesterProgress(subjects, 2), [subjects])
  const liveDailyPlan = useMemo(
    () => getDailyPlan(subjects, firstExamDate, today),
    [subjects, firstExamDate, today],
  )
  const averageRecallToday = useMemo(
    () => getAverageRecallToday(subjects, firstExamDate, today),
    [subjects, firstExamDate, today],
  )
  const backupStatus = useMemo(
    () => getBackupStatus(lastBackupAt, today, BACKUP_REMINDER_DAYS),
    [lastBackupAt, today],
  )

  // Stable daily snapshot so "X of Y done today" persists across reloads and Undo.
  const activeSnapshot = useMemo(() => {
    const saved = loadDailyPlanSnapshot(today)
    if (saved) {
      const validItems = saved.items.filter((item) => {
        const subj = subjects.find((s) => s.id === item.subjectId)
        if (!subj || !subj.inEndSems) return false
        return subj.units.some((u) => u.id === item.unitId)
      })
      if (validItems.length > 0) {
        return {
          ...saved,
          items: validItems,
          overdueTotal: liveDailyPlan.overdueTotal,
          spreadDays: liveDailyPlan.spreadDays || saved.spreadDays,
          needsSave: false,
        }
      }
    }
    return {
      ...buildSnapshotFromPlan(today, liveDailyPlan),
      needsSave: liveDailyPlan.items.length > 0,
    }
  }, [today, subjects, liveDailyPlan])

  useEffect(() => {
    if (activeSnapshot.needsSave && activeSnapshot.items.length > 0) {
      saveDailyPlanSnapshot({
        date: activeSnapshot.date,
        items: activeSnapshot.items,
        overdueTotal: activeSnapshot.overdueTotal,
        spreadDays: activeSnapshot.spreadDays,
      })
    }
  }, [activeSnapshot])

  const planTotalCount = activeSnapshot.items.length
  const remainingPlanItems = useMemo(
    () => activeSnapshot.items.filter((item) => !isPlanItemDone(item, subjects, today)),
    [activeSnapshot.items, subjects, today],
  )
  const doneCount = planTotalCount - remainingPlanItems.length
  const visiblePlanItems = remainingPlanItems.slice(0, 4)

  const sem3Accent = getSemesterAccent(3, theme)
  const sem2Accent = getSemesterAccent(2, theme)

  const semesters: ReadonlyArray<{
    num: SemesterNumber
    code: string
    title: string
    accent: string
    progress: typeof sem3Progress
  }> = [
    {
      num: 3,
      code: 'S3',
      title: 'Semester 3',
      accent: sem3Accent,
      progress: sem3Progress,
    },
    {
      num: 2,
      code: 'S2',
      title: 'Semester 2',
      accent: sem2Accent,
      progress: sem2Progress,
    },
  ]

  const overdueCopy =
    activeSnapshot.overdueTotal > 0
      ? `${activeSnapshot.overdueTotal} ${activeSnapshot.overdueTotal === 1 ? 'unit' : 'units'} overdue, planned over ${activeSnapshot.spreadDays} ${activeSnapshot.spreadDays === 1 ? 'day' : 'days'}`
      : null

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-4 pt-1.5 sm:px-6 lg:px-8 lg:py-2">
      {/* Unified 12-column grid with 8px spacing */}
      <div className="grid grid-cols-12 gap-2">
        {/* ROW 1: Centered countdown */}
        <section
          aria-label="Exam countdown"
          className="col-span-12 flex flex-col items-center py-0.5 text-center"
        >
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-ink-muted">
            <span>{countdown.label}</span>
            {countdown.targetDate && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {formatShortDate(countdown.targetDate, true)}
                </span>
              </>
            )}
            {countdown.isUrgent && (
              <span className="inline-flex items-center rounded-full bg-[var(--status-urgent-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--status-urgent-fg)]">
                Within 5 days
              </span>
            )}
          </div>

          <h1
            className={cn(
              'mt-0.5 font-numeric text-3xl font-bold leading-none tracking-tight sm:text-4xl lg:text-[32px]',
              countdown.isUrgent ? 'text-[var(--status-urgent)]' : 'text-ink',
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
          <p className="mt-0.5 text-xs font-medium text-ink-muted tabular-nums">
            {overall.studiedUnits}/{overall.unitCount} studied · {overall.masteryPercent}% mastery
          </p>
        </section>

        {/* ROW 2: Dark electric-fire TOTAL exam-ready panel + Average recall today */}
        <section
          aria-label="Total exam-ready progress"
          className="col-span-12"
        >
          <ElectricFireTotalBar
            value={overall.examReadyPercent}
            doneTicks={overall.examReadyDone}
            totalTicks={overall.examReadyTotal}
            averageRecallToday={averageRecallToday}
          />
        </section>

        {/* ROW 3: Full-width Today's Plan with one-tap Revised + Undo + done counter */}
        <section
          aria-label="Today's plan"
          className="col-span-12 rounded-2xl border border-line bg-surface px-4 py-2 sm:px-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="font-display text-sm font-bold tracking-tight text-ink">
                Today: {planTotalCount} {planTotalCount === 1 ? 'unit' : 'units'}
              </h2>
              {planTotalCount > 0 && (
                <span
                  className={cn(
                    'text-xs font-semibold tabular-nums',
                    doneCount === planTotalCount
                      ? 'text-[var(--status-ontrack-fg)]'
                      : 'text-ink',
                  )}
                >
                  {doneCount} of {planTotalCount} done today
                </span>
              )}
              {overdueCopy && remainingPlanItems.length > 0 && (
                <span className="text-xs text-[var(--status-overdue-fg)] tabular-nums">
                  {overdueCopy}
                </span>
              )}
            </div>
            {remainingPlanItems.length > visiblePlanItems.length && (
              <span className="text-xs font-medium text-ink-muted tabular-nums">
                +{remainingPlanItems.length - visiblePlanItems.length} more queued
              </span>
            )}
          </div>

          {planTotalCount === 0 ? (
            <p className="mt-1.5 text-sm text-ink-muted">
              {countdown.allExcluded
                ? 'Turn on "In end-sems" for at least one subject with units to build today’s plan.'
                : countdown.isPast
                  ? 'All scheduled exams have passed.'
                  : 'All units are comfortably above 85% recall.'}
            </p>
          ) : remainingPlanItems.length === 0 ? (
            <PlanCompleteCelebration totalCount={planTotalCount} />
          ) : (
            <ul className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <AnimatePresence mode="popLayout" initial={false}>
                {visiblePlanItems.map((item) => {
                  const key = `${item.subjectId}-${item.unitId}`
                  return (
                    <motion.li
                      key={key}
                      layout="position"
                      initial={
                        prefersReducedMotion
                          ? false
                          : { opacity: 0, x: -12, scale: 0.97 }
                      }
                      animate={
                        !prefersReducedMotion && item.isOverdue
                          ? { opacity: [1, 0.8, 1], x: 0, scale: 1 }
                          : { opacity: 1, x: 0, scale: 1 }
                      }
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, x: 24, scale: 0.95 }
                      }
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
                      }
                      className={cn(
                        'flex min-h-[48px] items-stretch overflow-hidden rounded-xl border bg-paper',
                        item.isOverdue
                          ? 'border-[var(--status-overdue-border)]'
                          : 'border-line',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenSubject(item.subjectId, item.unitId)}
                        className="group flex min-w-0 flex-1 flex-col justify-center px-3 py-1.5 text-left transition-colors hover:bg-surface-subtle active:scale-[0.98]"
                      >
                        <span className="block truncate font-display text-[13px] font-semibold text-ink group-hover:underline group-hover:underline-offset-2">
                          {item.subjectName}{' '}
                          <span className="font-sans font-normal text-ink-muted">
                            · {item.unitName}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'mt-0.5 truncate text-[11px] font-semibold tabular-nums',
                            item.examUrgentRed
                              ? 'text-[var(--status-urgent)]'
                              : item.isOverdue
                                ? 'text-[var(--status-overdue-fg)]'
                                : 'text-ink-muted',
                          )}
                        >
                          {item.reason}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (item.kind === 'new') {
                            markPlanNewUnitStudied(item.subjectId, item.unitId)
                          } else {
                            reviseUnitToday(item.subjectId, item.unitId)
                          }
                        }}
                        aria-label={`Mark ${item.subjectName} ${item.unitName} revised`}
                        className="inline-flex min-h-[44px] shrink-0 items-center gap-1 border-l border-line bg-surface px-2.5 text-xs font-semibold text-[var(--status-ontrack-fg)] transition-all hover:bg-[var(--status-ontrack-bg)] active:scale-[0.94]"
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                        Revised
                      </button>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          )}
        </section>

        {/* Quiet one-line ring legend aligned cleanly to container */}
        <div
          className="col-span-12 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-[11px] text-ink-muted"
          aria-label="Growth ring key"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1 font-medium text-ink">
              <span
                className="size-2.5 rounded-full bg-[var(--ink-disc)]"
                aria-hidden="true"
              />
              Studied
            </span>
            {REVISION_KEYS.map((key) => (
              <span key={key} className="inline-flex items-center gap-1 font-medium text-ink">
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: RING_COLORS[key] }}
                  aria-hidden="true"
                />
                {key.toUpperCase()}
              </span>
            ))}
          </div>
          <span>Outline = not done · Filled = ticked · Shorter arc = drained recall</span>
        </div>

        {/* BELOW: Single unified heading + compact bar + 5 equal-size subject cards per semester */}
        {semesters.map(({ num, code, title, accent, progress }) => {
          const semSubjects = subjects.filter((s) => s.semester === num)
          return (
            <section
              key={`grid-${num}`}
              aria-labelledby={`sem-heading-${num}`}
              className="col-span-12"
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-line bg-surface px-3 py-1.5 sm:px-4">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex h-5 items-center rounded px-1.5 font-display text-[11px] font-bold text-[var(--ink-inverse)]"
                    style={{ backgroundColor: accent }}
                  >
                    {code}
                  </span>
                  <h2
                    id={`sem-heading-${num}`}
                    className="font-display text-sm font-bold tracking-tight text-ink sm:text-base"
                  >
                    {title}
                  </h2>
                </div>

                <div className="hidden min-w-[180px] flex-1 max-w-[320px] md:block">
                  <Solid3DBar
                    label={`${title} exam ready`}
                    value={progress.examReadyPercent}
                    fillColor={accent}
                    shadeColor={accent}
                    size="sm"
                    hideHeader
                  />
                </div>

                <div className="flex items-baseline gap-2.5 text-xs text-ink-muted tabular-nums">
                  <span className="font-numeric text-sm font-bold text-ink">
                    {progress.examReadyPercent}%
                  </span>
                  <span>
                    {progress.examReadyDone} of {progress.examReadyTotal} ticks
                  </span>
                  <span className="hidden sm:inline">
                    · {progress.studiedUnits}/{progress.unitCount} studied · {progress.masteryPercent}% mastery
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
                {semSubjects.map((subject, idx) => (
                  <SubjectCard
                    key={subject.id}
                    subject={subject}
                    today={today}
                    theme={theme}
                    index={idx}
                    onSelect={() => onOpenSubject(subject.id)}
                  />
                ))}
              </div>
            </section>
          )
        })}

        {backupStatus.needsReminder && (
          <div className="col-span-12 mt-1 flex flex-wrap items-center gap-2 px-1 text-xs text-ink-muted">
            <span>{backupStatus.label}.</span>
            {onOpenData ? (
              <button
                type="button"
                onClick={onOpenData}
                className="min-h-[44px] font-semibold text-ink underline underline-offset-2 transition-transform hover:opacity-80 active:scale-[0.97]"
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
