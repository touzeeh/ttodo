import {
  EXAM_READY_COLUMNS,
  STUDY_NEXT_EXAM_DAYS,
  TICK_COLUMNS,
  URGENT_EXAM_DAYS,
  type ProgressFilter,
  type RevisionKey,
  type SemesterNumber,
  type SubjectRecord,
  type TickColumn,
  type UnitRecord,
} from '../types/tracker'
import { daysBetween, formatShortDate, isValidIsoDate } from './dates'

export interface ProgressStats {
  examReadyDone: number
  examReadyTotal: number
  examReadyPercent: number
  masteryDone: number
  masteryTotal: number
  masteryPercent: number
  unitCount: number
  studiedUnits: number
}

export interface StudyNextItem {
  subjectId: string
  subjectName: string
  semester: SemesterNumber
  unitId: string
  unitName: string
  reason: string
  tier: 0 | 1 | 2 | 3
  daysUntilExam: number | null
  examUrgentRed: boolean
}

export interface CountdownInfo {
  targetDate: string | null
  daysLeft: number | null
  label: string
  subjectId: string | null
  isUrgent: boolean
  isPast: boolean
  isFallback: boolean
  allExcluded: boolean
}

export function isCellUnlocked(unit: UnitRecord, column: TickColumn): boolean {
  switch (column) {
    case 'studied':
      return true
    case 'r1':
      return unit.studied
    case 'r2':
      return unit.r1
    case 'r3':
      return unit.r2
    case 'r4':
      return unit.r3
    case 'r5':
      return unit.r4
    case 'pyqs':
      return unit.studied
  }
}

export function getUnlockRequirementLabel(column: TickColumn): string | null {
  switch (column) {
    case 'studied':
      return null
    case 'r1':
      return 'Studied'
    case 'r2':
      return 'R1'
    case 'r3':
      return 'R2'
    case 'r4':
      return 'R3'
    case 'r5':
      return 'R4'
    case 'pyqs':
      return 'Studied'
  }
}

export function getCascadeClearColumns(column: TickColumn): TickColumn[] {
  switch (column) {
    case 'studied':
      return ['studied', 'r1', 'r2', 'r3', 'r4', 'r5', 'pyqs']
    case 'r1':
      return ['r1', 'r2', 'r3', 'r4', 'r5']
    case 'r2':
      return ['r2', 'r3', 'r4', 'r5']
    case 'r3':
      return ['r3', 'r4', 'r5']
    case 'r4':
      return ['r4', 'r5']
    case 'r5':
      return ['r5']
    case 'pyqs':
      return ['pyqs']
  }
}

export function hasAnyTick(unit: UnitRecord): boolean {
  return TICK_COLUMNS.some((col) => unit[col])
}

export function isRingComplete(
  subject: SubjectRecord,
  column: 'studied' | RevisionKey | 'pyqs',
): boolean {
  return subject.units.length > 0 && subject.units.every((u) => u[column])
}

export function countUnitMastery(unit: UnitRecord): number {
  let done = 0
  for (const col of TICK_COLUMNS) {
    if (unit[col]) done += 1
  }
  return done
}

function computeCompletionPercent(done: number, total: number): number {
  if (total <= 0 || done <= 0) return 0
  if (done >= total) return 100
  // Never display 100% when at least one revision stage is still incomplete (e.g. 299/300).
  return Math.min(99, Math.round((done / total) * 100))
}

export function computeUnitsProgress(units: readonly UnitRecord[]): ProgressStats {
  const unitCount = units.length
  const examReadyTotal = unitCount * EXAM_READY_COLUMNS.length
  const masteryTotal = unitCount * TICK_COLUMNS.length

  let examReadyDone = 0
  let masteryDone = 0
  let studiedUnits = 0

  for (const unit of units) {
    if (unit.studied) studiedUnits += 1
    for (const col of EXAM_READY_COLUMNS) {
      if (unit[col]) examReadyDone += 1
    }
    for (const col of TICK_COLUMNS) {
      if (unit[col]) masteryDone += 1
    }
  }

  return {
    examReadyDone,
    examReadyTotal,
    examReadyPercent: computeCompletionPercent(examReadyDone, examReadyTotal),
    masteryDone,
    masteryTotal,
    masteryPercent: computeCompletionPercent(masteryDone, masteryTotal),
    unitCount,
    studiedUnits,
  }
}

export function getSubjectProgress(subject: SubjectRecord): ProgressStats {
  return computeUnitsProgress(subject.units)
}

export function getSemesterProgress(
  subjects: readonly SubjectRecord[],
  semester: SemesterNumber,
): ProgressStats {
  const units = subjects
    .filter((s) => s.semester === semester)
    .flatMap((s) => s.units)
  return computeUnitsProgress(units)
}

export function getOverallProgress(subjects: readonly SubjectRecord[]): ProgressStats {
  return computeUnitsProgress(subjects.flatMap((s) => s.units))
}

export function getSubjectDaysUntilExam(
  subject: SubjectRecord,
  today: string,
): number | null {
  if (!subject.inEndSems || !subject.examDate || !isValidIsoDate(subject.examDate)) {
    return null
  }
  return daysBetween(today, subject.examDate)
}

export function isSubjectExamUrgent(
  subject: SubjectRecord,
  today: string,
): boolean {
  const days = getSubjectDaysUntilExam(subject, today)
  return days !== null && days >= 0 && days <= URGENT_EXAM_DAYS
}

export function getCountdownInfo(
  subjects: readonly SubjectRecord[],
  firstExamDate: string,
  today: string,
): CountdownInfo {
  const activeSubjects = subjects.filter((s) => s.inEndSems)

  if (activeSubjects.length === 0) {
    return {
      targetDate: null,
      daysLeft: null,
      label: 'No subjects in end-sems',
      subjectId: null,
      isUrgent: false,
      isPast: false,
      isFallback: false,
      allExcluded: true,
    }
  }

  const upcomingDated = activeSubjects
    .map((subject) => {
      const days = getSubjectDaysUntilExam(subject, today)
      return days !== null && days >= 0 ? { subject, days } : null
    })
    .filter((entry): entry is { subject: SubjectRecord; days: number } => entry !== null)
    .sort((a, b) => a.days - b.days)

  if (upcomingDated.length > 0) {
    const nearest = upcomingDated[0]
    return {
      targetDate: nearest.subject.examDate,
      daysLeft: nearest.days,
      label: nearest.subject.name,
      subjectId: nearest.subject.id,
      isUrgent: nearest.days <= URGENT_EXAM_DAYS,
      isPast: false,
      isFallback: false,
      allExcluded: false,
    }
  }

  // If every active subject has an explicit exam date and all of them have passed,
  // report "All exams passed" rather than falling back to the generic firstExamDate.
  const allExplicitDates = activeSubjects.every(
    (s) => s.examDate !== null && isValidIsoDate(s.examDate),
  )
  if (allExplicitDates) {
    const latestPast = activeSubjects
      .map((s) => ({ subject: s, days: getSubjectDaysUntilExam(s, today) ?? -1 }))
      .sort((a, b) => b.days - a.days)[0]
    if (latestPast && latestPast.days < 0) {
      return {
        targetDate: latestPast.subject.examDate,
        daysLeft: latestPast.days,
        label: 'All exams passed',
        subjectId: null,
        isUrgent: false,
        isPast: true,
        isFallback: false,
        allExcluded: false,
      }
    }
  }

  if (isValidIsoDate(firstExamDate)) {
    const days = daysBetween(today, firstExamDate)
    return {
      targetDate: firstExamDate,
      daysLeft: days,
      label: 'First end-sem exam',
      subjectId: null,
      isUrgent: days >= 0 && days <= URGENT_EXAM_DAYS,
      isPast: days < 0,
      isFallback: true,
      allExcluded: false,
    }
  }

  return {
    targetDate: null,
    daysLeft: null,
    label: 'Set an exam date',
    subjectId: null,
    isUrgent: false,
    isPast: false,
    isFallback: true,
    allExcluded: false,
  }
}

interface Candidate {
  subject: SubjectRecord
  unit: UnitRecord
  subjectIndex: number
  unitIndex: number
  tier: 0 | 1 | 2 | 3
  daysUntilExam: number | null
  daysSinceTouched: number | null
  masteryDone: number
  isWeak: boolean
  isNeverStudied: boolean
}

function compareUpcomingExam(
  a: number | null,
  b: number | null,
): number {
  const aValid = a !== null && a >= 0 ? a : Number.POSITIVE_INFINITY
  const bValid = b !== null && b >= 0 ? b : Number.POSITIVE_INFINITY
  return aValid - bValid
}

function buildStudyNextReason(candidate: Candidate): string {
  const { tier, daysUntilExam, daysSinceTouched, isNeverStudied, isWeak, subject } =
    candidate

  if (tier === 0 && daysUntilExam !== null) {
    const dayText =
      daysUntilExam === 0
        ? 'Exam today'
        : daysUntilExam === 1
          ? 'Exam tomorrow'
          : `Exam in ${daysUntilExam} days`
    if (isNeverStudied) return `${dayText} · Not studied`
    if (isWeak) return `${dayText} · Weak`
    return dayText
  }

  if (tier === 1) {
    if (daysUntilExam !== null && daysUntilExam >= 0 && subject.examDate) {
      return `Never studied · ${formatShortDate(subject.examDate)}`
    }
    return 'Never studied'
  }

  if (tier === 2) {
    if (daysSinceTouched !== null && daysSinceTouched > 0) {
      return `Weak · ${daysSinceTouched}d ago`
    }
    return 'Marked Weak'
  }

  if (daysSinceTouched === null) return 'Not touched yet'
  if (daysSinceTouched <= 0) return 'Touched today'
  if (daysSinceTouched === 1) return 'Untouched 1 day'
  return `Untouched ${daysSinceTouched} days`
}

/**
 * Returns top N units by strict priority:
 * 1) Exam within 3 days
 * 2) Never studied (nearest exam first)
 * 3) Weak
 * 4) Longest untouched
 * Subjects with `inEndSems === false` are excluded.
 */
export function getStudyNext(
  subjects: readonly SubjectRecord[],
  today: string,
  limit = 3,
): StudyNextItem[] {
  const candidates: Candidate[] = []

  subjects.forEach((subject, subjectIndex) => {
    if (!subject.inEndSems) return
    const daysUntilExam = getSubjectDaysUntilExam(subject, today)
    // Skip subjects whose explicit exam date has already passed.
    if (daysUntilExam !== null && daysUntilExam < 0) return
    const examWithin3 =
      daysUntilExam !== null &&
      daysUntilExam >= 0 &&
      daysUntilExam <= STUDY_NEXT_EXAM_DAYS

    subject.units.forEach((unit, unitIndex) => {
      const isNeverStudied = !unit.studied
      const isWeak = unit.confidence === 'weak'
      const daysSinceTouched =
        unit.lastTouched && isValidIsoDate(unit.lastTouched)
          ? daysBetween(unit.lastTouched, today)
          : null

      let tier: 0 | 1 | 2 | 3 = 3
      if (examWithin3) {
        tier = 0
      } else if (isNeverStudied) {
        tier = 1
      } else if (isWeak) {
        tier = 2
      }

      candidates.push({
        subject,
        unit,
        subjectIndex,
        unitIndex,
        tier,
        daysUntilExam,
        daysSinceTouched,
        masteryDone: countUnitMastery(unit),
        isWeak,
        isNeverStudied,
      })
    })
  })

  candidates.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier

    if (a.tier === 0) {
      const examCmp = compareUpcomingExam(a.daysUntilExam, b.daysUntilExam)
      if (examCmp !== 0) return examCmp
      if (a.isNeverStudied !== b.isNeverStudied) {
        return a.isNeverStudied ? -1 : 1
      }
      if (a.isWeak !== b.isWeak) return a.isWeak ? -1 : 1
      const ageCmp = (b.daysSinceTouched ?? 99999) - (a.daysSinceTouched ?? 99999)
      if (ageCmp !== 0) return ageCmp
      if (a.masteryDone !== b.masteryDone) return a.masteryDone - b.masteryDone
    } else if (a.tier === 1) {
      const examCmp = compareUpcomingExam(a.daysUntilExam, b.daysUntilExam)
      if (examCmp !== 0) return examCmp
    } else if (a.tier === 2) {
      const examCmp = compareUpcomingExam(a.daysUntilExam, b.daysUntilExam)
      if (examCmp !== 0) return examCmp
      const ageCmp = (b.daysSinceTouched ?? 99999) - (a.daysSinceTouched ?? 99999)
      if (ageCmp !== 0) return ageCmp
      if (a.masteryDone !== b.masteryDone) return a.masteryDone - b.masteryDone
    } else {
      const ageCmp = (b.daysSinceTouched ?? -1) - (a.daysSinceTouched ?? -1)
      if (ageCmp !== 0) return ageCmp
      const examCmp = compareUpcomingExam(a.daysUntilExam, b.daysUntilExam)
      if (examCmp !== 0) return examCmp
      if (a.masteryDone !== b.masteryDone) return a.masteryDone - b.masteryDone
    }

    if (a.subjectIndex !== b.subjectIndex) return a.subjectIndex - b.subjectIndex
    return a.unitIndex - b.unitIndex
  })

  // Spread ties across distinct subjects within the same priority tier so
  // "Study next" doesn't show 3 units of the same subject when others tie.
  const picked: Candidate[] = []
  const remaining = [...candidates]
  while (picked.length < limit && remaining.length > 0) {
    const topTier = remaining[0].tier
    const seenInPicked = new Set(
      picked.filter((p) => p.tier === topTier).map((p) => p.subject.id),
    )
    let pickIdx = remaining.findIndex(
      (c) => c.tier === topTier && !seenInPicked.has(c.subject.id),
    )
    if (pickIdx === -1) {
      // Every distinct subject in this tier is already represented; take the highest remaining item.
      pickIdx = 0
    }
    picked.push(remaining.splice(pickIdx, 1)[0])
  }

  return picked.map((c) => ({
    subjectId: c.subject.id,
    subjectName: c.subject.name,
    semester: c.subject.semester,
    unitId: c.unit.id,
    unitName: c.unit.name,
    reason: buildStudyNextReason(c),
    tier: c.tier,
    daysUntilExam: c.daysUntilExam,
    examUrgentRed:
      c.daysUntilExam !== null &&
      c.daysUntilExam >= 0 &&
      c.daysUntilExam <= URGENT_EXAM_DAYS,
  }))
}

export function getSubjectLastTouched(subject: SubjectRecord): string | null {
  let latest: string | null = null
  for (const unit of subject.units) {
    if (unit.lastTouched && isValidIsoDate(unit.lastTouched)) {
      if (latest === null || unit.lastTouched > latest) {
        latest = unit.lastTouched
      }
    }
  }
  return latest
}

export function getSubjectNextUnit(
  subject: SubjectRecord,
  today: string,
): StudyNextItem | null {
  if (subject.units.length === 0) return null
  // Reuse the same priority rules scoped to this subject (even if exam passed or off end-sems).
  const scoped: SubjectRecord = { ...subject, inEndSems: true, examDate: subject.examDate && daysBetween(today, subject.examDate) >= 0 ? subject.examDate : null }
  const picks = getStudyNext([scoped], today, 1)
  return picks[0] ?? null
}

export function unitMatchesFilter(
  unit: UnitRecord,
  filter: ProgressFilter,
  today: string,
): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'not-started':
      return !unit.studied && !hasAnyTick(unit)
    case 'weak':
      return unit.confidence === 'weak'
    case 'untouched-7':
      return (
        unit.lastTouched !== null &&
        isValidIsoDate(unit.lastTouched) &&
        daysBetween(unit.lastTouched, today) >= 7
      )
  }
}

export function countFilterMatches(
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
      if (unitMatchesFilter(unit, 'not-started', today)) counts['not-started'] += 1
      if (unitMatchesFilter(unit, 'weak', today)) counts.weak += 1
      if (unitMatchesFilter(unit, 'untouched-7', today)) counts['untouched-7'] += 1
    }
  }
  return counts
}
