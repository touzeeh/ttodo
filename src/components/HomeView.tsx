import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowRight, Check, ChevronDown, Flag, Timer } from 'lucide-react'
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
import { HeroOrb3D } from './HeroOrb3D'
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
  if (hasRed) return '#ff4d5a'
  if (hasAmber) return '#fd9432'
  if (hasGreen) return '#3dfc8a'
  return '#385046'
}

function SubjectCard({
  subject,
  index,
  today,
  nowMs,
  delay,
  onSelect,
}: {
  subject: SubjectRecord
  index: number
  today: string
  nowMs: number
  delay: number
  onSelect: () => void
}) {
  const prefersReducedMotion = useReducedMotion()
  const progress = getSubjectProgress(subject)
  const accent = getSubjectAccent(subject.id, 'dark')
  const nextInfo = getSubjectNextRevisionLabel(subject, nowMs)
  const dotColor = getSubjectDotColor(subject, nowMs)
  const daysUntil = getSubjectDaysUntilExam(subject, today)
  const isUrgent = isSubjectExamUrgent(subject, today)
  const idxLabel = String(index + 1).padStart(2, '0')

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { duration: 0.22, delay, ease: [0.22, 1, 0.36, 1] }
      }
      className="h-full"
    >
      <TiltCard3D accentColor={accent}>
        <button
          type="button"
          onClick={onSelect}
          className={cn(
            'group hud hud-hover relative flex h-full min-h-[44px] w-full flex-col p-4 text-left focus-visible:outline-2 focus-visible:outline-[#fd9432]',
            !subject.inEndSems && 'opacity-55',
          )}
        >
          {/* Header row: amber index + status / date */}
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold tracking-[0.16em] text-[#fd9432] tabular-nums">
              {idxLabel}
            </span>
            {subject.examDate && subject.inEndSems && daysUntil !== null ? (
              <span
                className={cn(
                  'border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider tabular-nums',
                  isUrgent
                    ? 'border-[#ff4d5a]/60 bg-[#ff4d5a]/12 text-[#ff6b76]'
                    : 'border-[#223029] bg-[#080c0a] text-[#90a299]',
                )}
              >
                {daysUntil === 0
                  ? 'TODAY'
                  : daysUntil > 0
                    ? formatShortDate(subject.examDate)
                    : 'PAST'}
              </span>
            ) : (
              <span className="border border-[#223029] bg-[#080c0a] px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#90a299] tabular-nums">
                {progress.studiedUnits}/{progress.unitCount}
              </span>
            )}
          </div>

          {/* Icon frame */}
          <div className="mt-3 flex items-center gap-3">
            <motion.div
              layoutId={`subject-art-${subject.id}`}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 360, damping: 32 }
              }
              className="size-12 shrink-0 overflow-hidden border border-[#223029] bg-[#080c0a]"
              style={{ borderColor: `color-mix(in srgb, ${accent} 45%, #223029)`, transform: 'translateZ(18px)' }}
            >
              <SubjectArtwork3D subjectId={subject.id} theme="dark" />
            </motion.div>
            <div className="min-w-0 flex-1">
              <RollingNumber
                value={progress.examReadyPercent}
                suffix="%"
                className="font-mono text-2xl font-bold leading-none text-[#e6f0ea]"
              />
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299] tabular-nums">
                {progress.studiedUnits}/{progress.unitCount} units
              </p>
            </div>
          </div>

          <h3 className="mt-3.5 font-display text-[15px] font-bold uppercase leading-snug tracking-[0.06em] text-[#e6f0ea] transition-colors group-hover:text-[#3dfc8a]">
            {subject.name}
          </h3>

          {/* Progress rail */}
          <div
            role="progressbar"
            aria-label={`${subject.name} ready`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress.examReadyPercent}
            className="mt-3 h-1.5 w-full overflow-hidden bg-[#141d1a]"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: progress.examReadyPercent / 100 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.45, delay: delay + 0.06, ease: [0.22, 1, 0.36, 1] }
              }
              className="h-full w-full origin-left"
              style={{ backgroundColor: accent }}
            />
          </div>

          {/* Footer status row */}
          <div className="mt-auto flex w-full items-center justify-between gap-1.5 border-t border-[#223029] pt-2.5 text-[11px] font-mono tabular-nums">
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: nextInfo.isDone ? '#3dfc8a' : dotColor }}
                aria-hidden="true"
              />
              <span
                className={cn(
                  'truncate uppercase tracking-wider',
                  nextInfo.isDone
                    ? 'font-semibold text-[#3dfc8a]'
                    : nextInfo.isOverdue
                      ? 'font-semibold text-[#ff6b76]'
                      : 'text-[#90a299]',
                )}
              >
                {nextInfo.label}
              </span>
            </span>
            <ArrowRight
              className="size-3.5 shrink-0 text-[#90a299] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#3dfc8a]"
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
  const topAccent = topItem ? getSubjectAccent(topItem.subjectId, 'dark') : '#3dfc8a'

  const semesters: ReadonlyArray<{
    num: SemesterNumber
    title: string
    eyebrow: string
    percent: number
    studied: number
    total: number
  }> = [
    {
      num: 3,
      title: 'Semester 3',
      eyebrow: 'Core Systems · 05 Modules',
      percent: sem3Progress.examReadyPercent,
      studied: sem3Progress.studiedUnits,
      total: sem3Progress.unitCount,
    },
    {
      num: 2,
      title: 'Semester 2',
      eyebrow: 'Foundations · 05 Modules',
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
    <div className="mx-auto max-w-[1200px] px-4 pb-24 pt-6 sm:px-6 sm:pt-10 lg:px-8">
      <ConfettiBurst
        nonce={sweepEvent?.nonce ?? 0}
        accentColor={sweepEvent ? getSubjectAccent(sweepEvent.subjectId, 'dark') : '#3dfc8a'}
        onComplete={clearSweepEvent}
      />

      <div className="space-y-12">
        {/* 1. Asymmetric Dexter Tactical Hero */}
        <section
          aria-label="Exam countdown and overall progress"
          className="grid items-center gap-10 lg:grid-cols-[1.2fr_0.9fr] lg:gap-12"
        >
          {/* Left column: Display headline, tagline, CTAs, terminal boot readout */}
          <div className="min-w-0">
            <p className="label">
              {countdown.label}
              {countdown.targetDate &&
                ` · ${formatShortDate(countdown.targetDate, true)}`}
            </p>

            <h1
              className={cn(
                'mt-3 font-display text-[clamp(2.9rem,6.6vw,5.25rem)] font-bold uppercase leading-[0.94] tracking-[-0.02em]',
                countdown.isUrgent ? 'text-[#ff6b76]' : 'text-[#e6f0ea]',
              )}
            >
              {countdown.allExcluded ? (
                <>
                  NO EXAMS<span className="text-[#3dfc8a]">.</span>
                </>
              ) : numericDaysLeft === null ? (
                <>
                  SET DATE<span className="text-[#3dfc8a]">.</span>
                </>
              ) : countdown.label === 'All exams passed' ? (
                <>
                  EXAMS DONE<span className="text-[#3dfc8a]">.</span>
                </>
              ) : numericDaysLeft === 0 ? (
                <>
                  EXAM TODAY<span className="text-[#ff4d5a]">.</span>
                </>
              ) : numericDaysLeft < 0 ? (
                <>
                  <OdometerNumber value={Math.abs(numericDaysLeft)} />{' '}
                  {Math.abs(numericDaysLeft) === 1 ? 'DAY' : 'DAYS'} AGO
                  <span className="text-[#3dfc8a]">.</span>
                </>
              ) : (
                <>
                  <OdometerNumber value={numericDaysLeft} />{' '}
                  {numericDaysLeft === 1 ? 'DAY' : 'DAYS'} LEFT
                  <span className="text-[#3dfc8a]">.</span>
                </>
              )}
            </h1>

            <p className="mt-4 font-display text-lg font-bold uppercase tracking-[0.06em] sm:text-2xl">
              <span className="text-[#e6f0ea]">STUDY. </span>
              <span className="text-[#3dfc8a]">REVISE. </span>
              <span className="text-[#fd9432]">DOMINATE.</span>
            </p>

            <p className="mt-3 max-w-[52ch] text-[15px] leading-relaxed text-[#90a299] tabular-nums">
              B.Tech CSE end-sem command center tracking{' '}
              <strong className="font-semibold text-[#e6f0ea]">
                {overall.studiedUnits}/{overall.unitCount}
              </strong>{' '}
              studied units and{' '}
              <strong className="font-semibold text-[#3dfc8a]">
                {overall.examReadyPercent}%
              </strong>{' '}
              exam readiness across 6 spaced-repetition stages.
              {!countdown.allExcluded &&
                numericDaysLeft !== null &&
                numericDaysLeft > 0 &&
                forecast.revisionsPerDayFor100 > 0 && (
                  <>
                    {' '}Target pace:{' '}
                    <strong className="font-semibold text-[#fd9432]">
                      {forecast.revisionsPerDayFor100} rev/day
                    </strong>{' '}
                    for 100%.
                  </>
                )}
            </p>

            {/* Primary Neon + Flag Amber CTA pair */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setQueueOpen(true)}
                className="btn-primary min-h-[46px]"
              >
                <span>Revise queue</span>
                <span className="bg-[#060907]/20 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums">
                  {queue.criticalCount > 0 ? queue.criticalCount : queue.items.length}
                </span>
              </button>

              {onOpenTimer && (
                <button
                  type="button"
                  onClick={() => onOpenTimer(topItem?.subjectId, topItem?.unitId)}
                  className="btn-flag min-h-[46px]"
                >
                  <Timer className="size-4" aria-hidden="true" />
                  <span>Focus timer</span>
                </button>
              )}
            </div>

            {/* Dexter monospace boot log */}
            <div
              aria-label="Study status log"
              className="mt-6 space-y-1 font-mono text-xs text-[#90a299] tabular-nums"
            >
              <p>
                <span className="text-[#3dfc8a]">&gt; </span>
                loaded {subjects.length} subjects, {overall.unitCount} units...
              </p>
              <p>
                <span className="text-[#3dfc8a]">&gt; </span>
                readiness: {overall.examReadyPercent}% ({overall.examReadyDone}/
                {overall.examReadyTotal} stages)...
              </p>
              <p>
                <span className="text-[#3dfc8a]">&gt; </span>
                daily goal: {dailySummary.revisedToday}/{dailySummary.dailyGoal} · streak:{' '}
                {dailySummary.currentStreak}d
              </p>
              <p className="text-[#fd9432]">
                <span className="text-[#3dfc8a]">&gt; </span>
                {queue.criticalCount > 0
                  ? `alert protocol: ${queue.criticalCount} CRITICAL`
                  : 'all units status: STABLE'}
                <span className="cursor" aria-hidden="true" />
              </p>
            </div>
          </div>

          {/* Right column: Floating HUD telemetry chips flanking tactical orbital dial */}
          <div className="relative flex min-h-[290px] flex-col items-center justify-center gap-5 py-4 sm:min-h-[340px] lg:min-h-[404px]">
            {/* Top-left floating chip */}
            <div
              className="hud hud-sm hud-neon hidden w-[212px] p-3.5 sm:block sm:self-start lg:absolute lg:left-0 lg:top-0 lg:z-20 float"
              style={{ animationDelay: '0s' }}
            >
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#3dfc8a]">
                Semester Readiness
              </p>
              <div className="mt-2 space-y-1.5 font-mono text-xs tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-[#e6f0ea]">SEMESTER 3</span>
                  <span className="font-bold text-[#fd9432]">
                    {sem3Progress.examReadyPercent}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#e6f0ea]">SEMESTER 2</span>
                  <span className="font-bold text-[#3dfc8a]">
                    {sem2Progress.examReadyPercent}%
                  </span>
                </div>
              </div>
            </div>

            {/* Center tactical wireframe readiness dial */}
            <HeroOrb3D
              percent={overall.examReadyPercent}
              isUrgent={countdown.isUrgent}
            />

            {/* Top-right floating status chip */}
            <div
              className="hud hud-sm hud-flag hidden w-[188px] p-3.5 sm:block sm:self-end lg:absolute lg:right-0 lg:top-12 lg:z-20 float"
              style={{ animationDelay: '-2s' }}
            >
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#fd9432]">
                Daily Quota
              </p>
              <p className="mt-1 font-display text-lg font-bold uppercase tracking-wider text-[#e6f0ea] tabular-nums">
                {dailySummary.revisedToday >= dailySummary.dailyGoal
                  ? 'STATUS: CLEARED'
                  : `${dailySummary.revisedToday}/${dailySummary.dailyGoal} DONE`}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-[#90a299] tabular-nums">
                {dailySummary.currentStreak}-day active streak
              </p>
            </div>

            {/* Bottom-left floating 7-day cadence chip */}
            <div
              className="hud hud-sm hud-neon hidden w-[216px] p-3.5 lg:absolute lg:bottom-0 lg:left-2 lg:z-20 lg:block float"
              style={{ animationDelay: '-4s' }}
            >
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#3dfc8a]">
                7-Day Cadence
              </p>
              <div className="mt-2 flex items-center gap-1.5" aria-label="Last 7 days activity">
                {dailySummary.last7Days.map((day) => (
                  <span
                    key={day.date}
                    title={`${day.date}: ${day.count} ${day.count === 1 ? 'revision' : 'revisions'}`}
                    className={cn(
                      'h-4 flex-1 border border-[#223029]',
                      day.count === 0
                        ? 'bg-[#080c0a]'
                        : day.count >= 4
                          ? 'bg-[#3dfc8a]'
                          : day.count >= 2
                            ? 'bg-[#1f8a4c]'
                            : 'bg-[#12472b]',
                    )}
                  />
                ))}
              </div>
            </div>

            {/* Mobile compact 2-col telemetry summary */}
            <div className="grid w-full grid-cols-2 gap-3 sm:hidden">
              <div className="hud hud-sm hud-neon p-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#3dfc8a]">
                  Sem 3 / Sem 2
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-[#e6f0ea] tabular-nums">
                  {sem3Progress.examReadyPercent}% / {sem2Progress.examReadyPercent}%
                </p>
              </div>
              <div className="hud hud-sm hud-flag p-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#fd9432]">
                  Today · Streak
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-[#e6f0ea] tabular-nums">
                  {dailySummary.revisedToday}/{dailySummary.dailyGoal} · {dailySummary.currentStreak}d
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Full-width overall readiness HUD bar */}
        <section aria-label="Overall stage completion" className="hud hud-sm p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="label">Overall Readiness · 6 Stages</span>
            <span className="font-mono text-xs font-semibold text-[#e6f0ea] tabular-nums">
              {overall.examReadyPercent}% ({overall.examReadyDone}/{overall.examReadyTotal} ticks)
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Overall exam ready"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={overall.examReadyPercent}
            className="mt-3 h-2.5 w-full overflow-hidden border border-[#223029] bg-[#080c0a]"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { width: '0%' }}
              animate={{
                width: `${Math.max(0, Math.min(100, overall.examReadyPercent))}%`,
              }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.72, ease: [0.22, 1, 0.36, 1] }
              }
              className="liquid-shimmer relative h-full overflow-hidden bg-gradient-to-r from-[#1f8a4c] via-[#3dfc8a] to-[#fd9432]"
            >
              {overall.examReadyPercent > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 right-0 w-1.5 bg-[#e6f0ea] shadow-[0_0_12px_2px_rgba(61,252,138,0.85)]"
                />
              )}
            </motion.div>
          </div>
        </section>

        {/* 2. Up Next Flag Priority Banner */}
        <AnimatePresence mode="popLayout">
          {topItem && (
            <motion.section
              key={`${topItem.subjectId}-${topItem.unitId}`}
              layout="position"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={
                prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0, y: -8 }
              }
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              aria-label="Next unit to revise"
              className="hud hud-flag scan flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <button
                type="button"
                onClick={() => onOpenUnitCurve(topItem.subjectId, topItem.unitId)}
                className="group relative z-10 flex min-w-0 flex-1 items-center gap-3.5 text-left focus-visible:outline-2 focus-visible:outline-[#fd9432]"
              >
                <span
                  className="relative flex size-3 shrink-0 items-center justify-center"
                  aria-hidden="true"
                >
                  {topItem.metrics.tier === 'critical' && !prefersReducedMotion && (
                    <span className="absolute inset-0 animate-ping rounded-full bg-[#ff4d5a]/80" />
                  )}
                  <span
                    className="relative size-2 rounded-full"
                    style={{
                      backgroundColor:
                        topItem.metrics.tier === 'critical'
                          ? '#ff4d5a'
                          : topItem.metrics.tier === 'due-soon'
                            ? '#fd9432'
                            : '#3dfc8a',
                    }}
                  />
                </span>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#fd9432]">
                    <Flag className="size-3" aria-hidden="true" />
                    <span>Priority Target · Revise Now</span>
                  </p>
                  <p className="mt-1 truncate font-display text-base font-bold uppercase tracking-[0.06em] text-[#e6f0ea] group-hover:text-[#3dfc8a]">
                    {topItem.subjectName} · {topItem.unitName}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-[#90a299] tabular-nums">
                    {formatRetentionPercent(topItem.metrics.retentionPercent, true)}{' '}
                    retention · {topItem.metrics.overdueLabel}
                  </p>
                </div>
              </button>

              <div className="relative z-10 flex shrink-0 flex-wrap items-center gap-2">
                <div className="inline-flex items-stretch">
                  <MagneticButton
                    pull={4}
                    onClick={(e) => {
                      burstConfettiFromElement(e.currentTarget, topAccent)
                      playCelebrateChord()
                      markUnitRevisedNow(topItem.subjectId, topItem.unitId)
                    }}
                    className="btn-flag min-h-[42px] whitespace-nowrap px-3.5 py-2 text-[11px] sm:px-4 sm:text-xs"
                  >
                    <Check className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Revise Done</span>
                  </MagneticButton>
                  <button
                    type="button"
                    onClick={(e) => setPickerAnchor((prev) => (prev ? null : e.currentTarget))}
                    aria-label={`Choose date and time for ${topItem.subjectName} ${topItem.unitName}`}
                    aria-expanded={pickerAnchor !== null}
                    aria-haspopup="dialog"
                    className="btn-press ml-1 inline-flex min-h-[42px] w-9 items-center justify-center border border-[#fd9432]/65 bg-[#080c0a] text-[#fd9432] hover:bg-[#fd9432]/15"
                  >
                    <ChevronDown
                      className={`size-4 transition-transform duration-150 ${pickerAnchor ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setQueueOpen(true)}
                  className="btn-ghost hidden min-h-[42px] px-3 py-2 text-xs sm:inline-flex"
                >
                  <span>Queue</span>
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
                theme="dark"
                onClose={() => setPickerAnchor(null)}
                onConfirm={(ts) => markUnitRevisedNow(topItem.subjectId, topItem.unitId, ts)}
              />
            </motion.section>
          )}
        </AnimatePresence>

        {/* 3. Semester Subject Grids */}
        {semesters.map(({ num, title, eyebrow, percent, studied, total }, semIdx) => {
          const semSubjects = subjects.filter((s) => s.semester === num)
          const baseDelay = semIdx === 0 ? 0.02 : 0.08
          return (
            <section key={`sem-${num}`} aria-labelledby={`sem-heading-${num}`}>
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-[#223029] pb-3">
                <div>
                  <p className="label">{eyebrow}</p>
                  <h2
                    id={`sem-heading-${num}`}
                    className="mt-1 font-display text-2xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea] sm:text-3xl"
                  >
                    {title}
                  </h2>
                </div>
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#90a299] tabular-nums">
                  <span className="text-[#3dfc8a]">{percent}%</span> ready · {studied}/
                  {total} studied
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                {semSubjects.map((subject, idx) => (
                  <SubjectCard
                    key={subject.id}
                    subject={subject}
                    index={idx}
                    today={today}
                    nowMs={nowMs}
                    delay={baseDelay + idx * 0.02}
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
              className="flex flex-wrap items-center gap-2 border-t border-[#223029] pt-4 font-mono text-xs text-[#90a299]"
            >
              <span>&gt; {backupStatus.label}.</span>
              {onOpenData ? (
                <button
                  type="button"
                  onClick={onOpenData}
                  className="min-h-[40px] font-semibold uppercase tracking-wider text-[#fd9432] underline underline-offset-4 hover:text-[#3dfc8a]"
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
