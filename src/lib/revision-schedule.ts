import { addDaysIso, daysBetween, formatShortDate, getTodayLocal, isValidIsoDate } from './dates'
import { DEFAULT_FIRST_EXAM_DATE } from '../types/tracker'
import type { RevisionKey, SubjectRecord, UnitRecord } from '../types/tracker'

export type AutomaticUnitStatus = 'not-started' | 'weak' | 'ok' | 'strong'
export type RevisionStage = 'studied' | RevisionKey
export type NextRevisionStage = RevisionKey | null

export const REVISION_CADENCE_DAYS: Readonly<Record<Exclude<RevisionStage, 'r5'>, number>> = {
  studied: 1,
  r1: 3,
  r2: 5,
  r3: 7,
  r4: 10,
}

const REVISION_ORDER: readonly RevisionKey[] = ['r1', 'r2', 'r3', 'r4', 'r5']
const NEXT_STEP_ACTION_LABELS: Record<RevisionKey, string> = {
  r1: 'Finish R1',
  r2: 'Finish R2',
  r3: 'Finish R3',
  r4: 'Finish R4',
  r5: 'Finish R5',
}

const STATUS_LABELS: Record<AutomaticUnitStatus, string> = {
  'not-started': 'Not started',
  weak: 'Weak',
  ok: 'OK',
  strong: 'Strong',
}

export interface UnitRevisionSchedule {
  status: AutomaticUnitStatus
  statusLabel: string
  lastCompletedStage: RevisionStage | null
  nextRevision: NextRevisionStage
  intervalDays: number | null
  nextRevisionDate: string | null
  daysUntilNextRevision: number | null
  nextRevisionLabel: string
  nextStepActionLabel: string
  isDone: boolean
}

export interface SubjectRevisionSchedule {
  nextRevisionDate: string | null
  nextRevisionLabel: string
  remainingUnits: number
  completedUnits: number
}

/** Status follows the saved tick progression: unstudied, studied only, revisions, all five revisions. */
export function getAutomaticUnitStatus(unit: UnitRecord): AutomaticUnitStatus {
  if (!unit.studied) return 'not-started'
  if (REVISION_ORDER.every((key) => unit[key])) return 'strong'
  if (REVISION_ORDER.some((key) => unit[key])) return 'ok'
  return 'weak'
}

/**
 * Shows overdue scheduled dates as Today. Future dates include a short date and
 * the number of calendar days remaining, for example "2 Jan, in 4 days".
 */
export function formatNextRevisionLabel(nextRevisionDate: string, today: string): string {
  const safeToday = isValidIsoDate(today) ? today : getTodayLocal()
  if (!isValidIsoDate(nextRevisionDate)) return 'Today'
  const daysUntil = daysBetween(safeToday, nextRevisionDate)
  if (daysUntil <= 0) return 'Today'

  const includeYear = nextRevisionDate.slice(0, 4) !== safeToday.slice(0, 4)
  const dateLabel = formatShortDate(nextRevisionDate, includeYear)
  const dayLabel = daysUntil === 1 ? 'day' : 'days'
  return `${dateLabel}, in ${daysUntil} ${dayLabel}`
}

function getLastContiguousStage(unit: UnitRecord): RevisionStage {
  let completed: RevisionStage = 'studied'
  for (const key of REVISION_ORDER) {
    if (!unit[key]) break
    completed = key
  }
  return completed
}

function getNextStage(stage: RevisionStage): NextRevisionStage {
  switch (stage) {
    case 'studied':
      return 'r1'
    case 'r1':
      return 'r2'
    case 'r2':
      return 'r3'
    case 'r3':
      return 'r4'
    case 'r4':
      return 'r5'
    case 'r5':
      return null
  }
}

function resolveExamDate(examDate: string | null, fallbackExamDate: string): string {
  if (examDate && isValidIsoDate(examDate)) return examDate
  if (isValidIsoDate(fallbackExamDate)) return fallbackExamDate
  return DEFAULT_FIRST_EXAM_DATE
}

/**
 * Computes the next spaced revision date without changing any saved tick or date.
 * The schedule is capped at the day before the exam; missed or past dates display Today.
 */
export function getUnitRevisionSchedule(
  unit: UnitRecord,
  today: string,
  examDate: string | null,
  fallbackExamDate = DEFAULT_FIRST_EXAM_DATE,
): UnitRevisionSchedule {
  const safeToday = isValidIsoDate(today) ? today : getTodayLocal()
  const status = getAutomaticUnitStatus(unit)
  const statusLabel = STATUS_LABELS[status]

  if (!unit.studied) {
    return {
      status,
      statusLabel,
      lastCompletedStage: null,
      nextRevision: 'r1',
      intervalDays: 0,
      nextRevisionDate: safeToday,
      daysUntilNextRevision: 0,
      nextRevisionLabel: 'Today',
      nextStepActionLabel: 'Mark studied',
      isDone: false,
    }
  }

  if (REVISION_ORDER.every((key) => unit[key])) {
    return {
      status,
      statusLabel,
      lastCompletedStage: 'r5',
      nextRevision: null,
      intervalDays: null,
      nextRevisionDate: null,
      daysUntilNextRevision: null,
      nextRevisionLabel: 'Done',
      nextStepActionLabel: 'Done',
      isDone: true,
    }
  }

  const lastCompletedStage = getLastContiguousStage(unit)
  const nextRevision = getNextStage(lastCompletedStage)
  const intervalDays = REVISION_CADENCE_DAYS[lastCompletedStage as keyof typeof REVISION_CADENCE_DAYS]
  const lastTouched = unit.lastTouched && isValidIsoDate(unit.lastTouched)
    ? unit.lastTouched
    : safeToday
  const selectedExamDate = resolveExamDate(examDate, fallbackExamDate)
  const lastAllowedDate = addDaysIso(selectedExamDate, -1)
  const scheduledDate = addDaysIso(lastTouched, intervalDays)
  const nextRevisionDate = scheduledDate <= lastAllowedDate ? scheduledDate : lastAllowedDate

  return {
    status,
    statusLabel,
    lastCompletedStage,
    nextRevision,
    intervalDays,
    nextRevisionDate,
    daysUntilNextRevision: Math.max(0, daysBetween(safeToday, nextRevisionDate)),
    nextRevisionLabel: formatNextRevisionLabel(nextRevisionDate, safeToday),
    nextStepActionLabel: nextRevision ? NEXT_STEP_ACTION_LABELS[nextRevision] : 'Done',
    isDone: false,
  }
}

/** Returns the earliest actionable next date for a subject's card. */
export function getSubjectRevisionSchedule(
  subject: SubjectRecord,
  today: string,
  fallbackExamDate = DEFAULT_FIRST_EXAM_DATE,
): SubjectRevisionSchedule {
  if (subject.units.length === 0) {
    return {
      nextRevisionDate: null,
      nextRevisionLabel: 'Not started',
      remainingUnits: 0,
      completedUnits: 0,
    }
  }

  const schedules = subject.units.map((unit) =>
    getUnitRevisionSchedule(unit, today, subject.examDate, fallbackExamDate),
  )
  const pending = schedules.filter((schedule) => !schedule.isDone)
  const completedUnits = schedules.length - pending.length

  if (pending.length === 0) {
    return {
      nextRevisionDate: null,
      nextRevisionLabel: 'Done',
      remainingUnits: 0,
      completedUnits,
    }
  }

  const nextRevisionDate = pending.reduce((earliest, schedule) => {
    const candidate = schedule.nextRevisionDate
    if (!candidate) return earliest
    return candidate < earliest ? candidate : earliest
  }, pending[0].nextRevisionDate ?? today)

  return {
    nextRevisionDate,
    nextRevisionLabel: formatNextRevisionLabel(nextRevisionDate, today),
    remainingUnits: pending.length,
    completedUnits,
  }
}
