import { daysBetween, isValidIsoDate } from './dates'
import {
  getAutomaticUnitStatus,
  getUnitRevisionSchedule,
  type AutomaticUnitStatus,
} from './revision-schedule'
import {
  URGENT_EXAM_DAYS,
  type ProgressFilter,
  type RevisionKey,
  type SemesterNumber,
  type SubjectRecord,
  type UnitRecord,
} from '../types/tracker'

export interface TodayQueueItem {
  subjectId: string
  subjectName: string
  semester: SemesterNumber
  unitId: string
  unitName: string
  status: AutomaticUnitStatus
  statusLabel: string
  nextColumn: 'studied' | RevisionKey
  nextStepLabel: string
  nextRevisionLabel: string
  isToday: boolean
  daysUntilExam: number | null
  isUrgent: boolean
}

function statusPriority(status: AutomaticUnitStatus): number {
  switch (status) {
    case 'weak':
      return 0
    case 'not-started':
      return 1
    case 'ok':
      return 2
    case 'strong':
      return 3
  }
}

export function getNextStepColumn(unit: UnitRecord, nextRevision: RevisionKey | null): 'studied' | RevisionKey | null {
  if (!unit.studied) return 'studied'
  return nextRevision
}

/**
 * Picks up to `limit` (max 5) units for Home "Today" using the automatic status
 * and revision schedule from `src/lib/revision-schedule.ts`.
 * Spreads ties across distinct subjects.
 */
export function getTodayQueue(
  subjects: readonly SubjectRecord[],
  firstExamDate: string,
  today: string,
  limit = 5,
): TodayQueueItem[] {
  interface Candidate {
    subject: SubjectRecord
    unit: UnitRecord
    status: AutomaticUnitStatus
    statusLabel: string
    nextColumn: 'studied' | RevisionKey
    nextStepLabel: string
    nextRevisionDate: string | null
    nextRevisionLabel: string
    daysUntilNextRevision: number | null
    isToday: boolean
    daysUntilExam: number | null
    isUrgent: boolean
    tier: number
    subjectIdx: number
    unitIdx: number
  }

  const candidates: Candidate[] = []

  subjects.forEach((subject, subjectIdx) => {
    if (!subject.inEndSems) return
    const effectiveExam =
      subject.examDate && isValidIsoDate(subject.examDate)
        ? subject.examDate
        : isValidIsoDate(firstExamDate)
          ? firstExamDate
          : null
    const daysUntilExam = effectiveExam ? daysBetween(today, effectiveExam) : null
    if (subject.examDate && daysUntilExam !== null && daysUntilExam < 0) return

    const isUrgent =
      daysUntilExam !== null &&
      daysUntilExam >= 0 &&
      daysUntilExam <= URGENT_EXAM_DAYS

    subject.units.forEach((unit, unitIdx) => {
      const schedule = getUnitRevisionSchedule(
        unit,
        today,
        subject.examDate,
        firstExamDate,
      )
      const nextColumn = getNextStepColumn(unit, schedule.nextRevision)
      if (schedule.isDone || !nextColumn) return

      const isToday = schedule.nextRevisionLabel === 'Today'
      let tier = 4
      if (isUrgent) tier = 0
      else if (isToday && schedule.status === 'weak') tier = 1
      else if (schedule.status === 'not-started') tier = 2
      else if (isToday && schedule.status === 'ok') tier = 3

      candidates.push({
        subject,
        unit,
        status: schedule.status,
        statusLabel: schedule.statusLabel,
        nextColumn,
        nextStepLabel: schedule.nextStepActionLabel,
        nextRevisionDate: schedule.nextRevisionDate,
        nextRevisionLabel: schedule.nextRevisionLabel,
        daysUntilNextRevision: schedule.daysUntilNextRevision,
        isToday,
        daysUntilExam,
        isUrgent,
        tier,
        subjectIdx,
        unitIdx,
      })
    })
  })

  candidates.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier

    const aExam =
      a.daysUntilExam !== null && a.daysUntilExam >= 0
        ? a.daysUntilExam
        : Number.POSITIVE_INFINITY
    const bExam =
      b.daysUntilExam !== null && b.daysUntilExam >= 0
        ? b.daysUntilExam
        : Number.POSITIVE_INFINITY

    if (a.tier === 0) {
      if (aExam !== bExam) return aExam - bExam
      const stCmp = statusPriority(a.status) - statusPriority(b.status)
      if (stCmp !== 0) return stCmp
    } else if (a.tier === 4) {
      const dueCmp =
        (a.daysUntilNextRevision ?? Number.POSITIVE_INFINITY) -
        (b.daysUntilNextRevision ?? Number.POSITIVE_INFINITY)
      if (dueCmp !== 0) return dueCmp
      const stCmp = statusPriority(a.status) - statusPriority(b.status)
      if (stCmp !== 0) return stCmp
    } else if (aExam !== bExam) {
      return aExam - bExam
    }

    if (a.subjectIdx !== b.subjectIdx) return a.subjectIdx - b.subjectIdx
    return a.unitIdx - b.unitIdx
  })

  const picked: Candidate[] = []
  const remaining = [...candidates]
  while (picked.length < limit && remaining.length > 0) {
    const topTier = remaining[0].tier
    const seen = new Set(
      picked.filter((p) => p.tier === topTier).map((p) => p.subject.id),
    )
    let idx = remaining.findIndex(
      (c) => c.tier === topTier && !seen.has(c.subject.id),
    )
    if (idx === -1) idx = 0
    picked.push(remaining.splice(idx, 1)[0])
  }

  return picked.map((c) => ({
    subjectId: c.subject.id,
    subjectName: c.subject.name,
    semester: c.subject.semester,
    unitId: c.unit.id,
    unitName: c.unit.name,
    status: c.status,
    statusLabel: c.statusLabel,
    nextColumn: c.nextColumn,
    nextStepLabel: c.nextStepLabel,
    nextRevisionLabel: c.nextRevisionLabel,
    isToday: c.isToday,
    daysUntilExam: c.daysUntilExam,
    isUrgent: c.isUrgent,
  }))
}

export function unitMatchesAutoFilter(
  unit: UnitRecord,
  filter: ProgressFilter,
  today: string,
): boolean {
  const status = getAutomaticUnitStatus(unit)
  switch (filter) {
    case 'all':
      return true
    case 'not-started':
      return status === 'not-started'
    case 'weak':
      return status === 'weak'
    case 'untouched-7':
      return (
        unit.lastTouched !== null &&
        isValidIsoDate(unit.lastTouched) &&
        daysBetween(unit.lastTouched, today) >= 7
      )
  }
}

export function countAutoFilterMatches(
  subjects: readonly SubjectRecord[],
  today: string,
): Record<ProgressFilter, number> {
  const counts: Record<ProgressFilter, number> = {
    all: 0,
    'not-started': 0,
    weak: 0,
    'untouched-7': 0,
  }
  for (const subject of subjects) {
    for (const unit of subject.units) {
      counts.all += 1
      if (unitMatchesAutoFilter(unit, 'not-started', today)) counts['not-started'] += 1
      if (unitMatchesAutoFilter(unit, 'weak', today)) counts.weak += 1
      if (unitMatchesAutoFilter(unit, 'untouched-7', today)) counts['untouched-7'] += 1
    }
  }
  return counts
}
