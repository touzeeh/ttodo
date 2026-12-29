import { daysBetween, addDaysIso, isValidIsoDate } from './dates'
import type {
  ConfidenceLevel,
  RevisionKey,
  SubjectRecord,
  UnitRecord,
} from '../types/tracker'

export type HighestRevision = 'studied' | RevisionKey

export const STABILITY_BASE_DAYS: Record<HighestRevision, number> = {
  studied: 2,
  r1: 5,
  r2: 10,
  r3: 21,
  r4: 45,
  r5: 90,
}

export const CONFIDENCE_MULTIPLIER: Record<ConfidenceLevel, number> = {
  weak: 0.6,
  ok: 1,
  strong: 1.5,
}

/** Constant k = 19/81 so R(t = S) = (1 + 19/81)^(-0.5) = 0.90 exactly. */
export const FORGETTING_K = 19 / 81
export const REVIEW_THRESHOLD = 0.85

export interface UnitMemoryEstimate {
  highestRevision: HighestRevision
  stabilityDays: number
  daysSinceReview: number
  /** Current recall fraction in (0, 1]. */
  recall: number
  /** Current remembered percentage (0..100, unrounded float for display/rolling). */
  rememberedPercent: number
  /** Current forgotten percentage (100 - rememberedPercent). */
  forgottenPercent: number
  /** Interval length (whole days >= 1) until recall hits 85%. */
  intervalDays: number
  /** ISO YYYY-MM-DD deadline date. */
  dueDate: string
  /** Whole calendar days from `today` to `dueDate` (negative = overdue). */
  daysUntilDue: number
  dueStatus: 'upcoming' | 'due-today' | 'overdue'
  dueLabel: string
  isOverdue: boolean
  isDueToday: boolean
  /** Exam date used for prediction (subject.examDate if valid, else firstExamDate). */
  examDate: string | null
  examPassed: boolean
  /** Predicted recall fraction on exam date if not revised again (null if no exam date). */
  predictedExamRecall: number | null
  /** Predicted remembered percentage on exam date (0..100). */
  predictedExamPercent: number | null
}

export interface DailyPlanItem {
  subjectId: string
  subjectName: string
  semester: 2 | 3
  unitId: string
  unitName: string
  kind: 'review' | 'new'
  reason: string
  examDate: string | null
  daysUntilExam: number | null
  examUrgentRed: boolean
  isOverdue: boolean
  isDueToday: boolean
  rememberedPercent: number | null
  predictedExamPercent: number | null
  priorityRank: number
}

export interface DailyPlanSummary {
  items: DailyPlanItem[]
  todayCount: number
  reviewCount: number
  unstudiedCount: number
  overdueTotal: number
  dueTodayTotal: number
  unstudiedTotal: number
  spreadDays: number
}

export function getHighestRevision(unit: UnitRecord): HighestRevision | null {
  if (!unit.studied) return null
  if (unit.r5) return 'r5'
  if (unit.r4) return 'r4'
  if (unit.r3) return 'r3'
  if (unit.r2) return 'r2'
  if (unit.r1) return 'r1'
  return 'studied'
}

export function getStabilityDays(unit: UnitRecord): number | null {
  const highest = getHighestRevision(unit)
  if (!highest) return null
  return STABILITY_BASE_DAYS[highest] * CONFIDENCE_MULTIPLIER[unit.confidence]
}

/**
 * R(t) = (1 + (19/81) * t / S)^(-0.5)
 */
export function computeRecall(tDays: number, stabilityDays: number): number {
  const safeT = Math.max(0, tDays)
  const safeS = Math.max(0.01, stabilityDays)
  return Math.pow(1 + (FORGETTING_K * safeT) / safeS, -0.5)
}

/**
 * Review deadline interval (days until recall hits 85%), at least 1 day:
 * floor(S * (0.85^-2 - 1) / (19/81))
 */
export function computeReviewIntervalDays(stabilityDays: number): number {
  const raw =
    (stabilityDays * (Math.pow(REVIEW_THRESHOLD, -2) - 1)) / FORGETTING_K
  return Math.max(1, Math.floor(raw))
}

function formatDueDateShort(iso: string, today: string): string {
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ]
  const [y, m, d] = iso.split('-').map(Number)
  const monthLabel = months[(m ?? 1) - 1] ?? ''
  return iso.slice(0, 4) !== today.slice(0, 4)
    ? `${d} ${monthLabel} ${y}`
    : `${d} ${monthLabel}`
}

export function getUnitMemoryEstimate(
  unit: UnitRecord,
  today: string,
  examDate: string | null,
): UnitMemoryEstimate | null {
  const highestRevision = getHighestRevision(unit)
  const stabilityDays = getStabilityDays(unit)
  if (!highestRevision || stabilityDays === null || !unit.lastTouched || !isValidIsoDate(unit.lastTouched)) {
    return null
  }

  const daysSinceReview = Math.max(0, daysBetween(unit.lastTouched, today))
  const recall = computeRecall(daysSinceReview, stabilityDays)
  const rememberedPercent = Math.max(0, Math.min(100, recall * 100))
  const forgottenPercent = Math.max(0, 100 - rememberedPercent)

  const intervalDays = computeReviewIntervalDays(stabilityDays)
  const dueDate = addDaysIso(unit.lastTouched, intervalDays)
  const daysUntilDue = daysBetween(today, dueDate)

  let dueStatus: UnitMemoryEstimate['dueStatus'] = 'upcoming'
  let dueLabel = `Revise before ${formatDueDateShort(dueDate, today)}`
  if (daysUntilDue === 0) {
    dueStatus = 'due-today'
    dueLabel = 'Due today'
  } else if (daysUntilDue < 0) {
    dueStatus = 'overdue'
    const overdue = Math.abs(daysUntilDue)
    dueLabel = overdue === 1 ? 'Overdue by 1 day' : `Overdue by ${overdue} days`
  }

  const validExamDate = examDate && isValidIsoDate(examDate) ? examDate : null
  const examPassed = validExamDate ? daysBetween(today, validExamDate) < 0 : false
  let predictedExamRecall: number | null = null
  let predictedExamPercent: number | null = null
  if (validExamDate) {
    const tExam = Math.max(0, daysBetween(unit.lastTouched, validExamDate))
    predictedExamRecall = computeRecall(tExam, stabilityDays)
    predictedExamPercent = Math.max(0, Math.min(100, predictedExamRecall * 100))
  }

  return {
    highestRevision,
    stabilityDays,
    daysSinceReview,
    recall,
    rememberedPercent,
    forgottenPercent,
    intervalDays,
    dueDate,
    daysUntilDue,
    dueStatus,
    dueLabel,
    isOverdue: dueStatus === 'overdue',
    isDueToday: dueStatus === 'due-today',
    examDate: validExamDate,
    examPassed,
    predictedExamRecall,
    predictedExamPercent,
  }
}

export function getEffectiveExamDate(
  subject: SubjectRecord,
  firstExamDate: string,
): string | null {
  if (subject.examDate && isValidIsoDate(subject.examDate)) {
    return subject.examDate
  }
  return isValidIsoDate(firstExamDate) ? firstExamDate : null
}

/**
 * Generates a realistic daily study plan by spreading overdue/at-risk units
 * across the days left before each exam (lowest predicted exam-day recall first)
 * while reserving time for unstudied units.
 */
export function getDailyPlan(
  subjects: readonly SubjectRecord[],
  firstExamDate: string,
  today: string,
): DailyPlanSummary {
  interface ReviewCandidate {
    subject: SubjectRecord
    unit: UnitRecord
    subjectIdx: number
    unitIdx: number
    est: UnitMemoryEstimate
    effectiveExamDate: string | null
    daysUntilExam: number | null
    spreadDays: number
  }
  interface NewCandidate {
    subject: SubjectRecord
    unit: UnitRecord
    subjectIdx: number
    unitIdx: number
    effectiveExamDate: string | null
    daysUntilExam: number | null
    spreadDays: number
  }

  const reviewCandidates: ReviewCandidate[] = []
  const newCandidates: NewCandidate[] = []
  let overdueTotal = 0
  let dueTodayTotal = 0
  let unstudiedTotal = 0

  subjects.forEach((subject, subjectIdx) => {
    if (!subject.inEndSems) return
    const effectiveExamDate = getEffectiveExamDate(subject, firstExamDate)
    const daysUntilExam = effectiveExamDate
      ? daysBetween(today, effectiveExamDate)
      : null

    // Skip subjects whose explicit exam date has already passed.
    if (subject.examDate && daysUntilExam !== null && daysUntilExam < 0) return
    // If no subject has an exam date and fallback firstExamDate passed, still treat spreadDays = 1.
    const spreadDays =
      daysUntilExam !== null && daysUntilExam > 0 ? daysUntilExam : 1

    subject.units.forEach((unit, unitIdx) => {
      if (!unit.studied) {
        unstudiedTotal += 1
        newCandidates.push({
          subject,
          unit,
          subjectIdx,
          unitIdx,
          effectiveExamDate,
          daysUntilExam,
          spreadDays,
        })
        return
      }

      const est = getUnitMemoryEstimate(unit, today, effectiveExamDate)
      if (!est) return
      if (est.isOverdue) overdueTotal += 1
      if (est.isDueToday) dueTodayTotal += 1

      const needsBeforeExam =
        est.isOverdue ||
        est.isDueToday ||
        (est.predictedExamRecall !== null &&
          !est.examPassed &&
          est.predictedExamRecall < REVIEW_THRESHOLD)

      if (needsBeforeExam) {
        reviewCandidates.push({
          subject,
          unit,
          subjectIdx,
          unitIdx,
          est,
          effectiveExamDate,
          daysUntilExam,
          spreadDays,
        })
      }
    })
  })

  // Sort reviews: exam within 3 days first, then lowest predicted exam-day recall first,
  // then lowest current recall, then earliest exam date, then subject/unit order.
  reviewCandidates.sort((a, b) => {
    const aUrgent = a.daysUntilExam !== null && a.daysUntilExam >= 0 && a.daysUntilExam <= 3
    const bUrgent = b.daysUntilExam !== null && b.daysUntilExam >= 0 && b.daysUntilExam <= 3
    if (aUrgent !== bUrgent) return aUrgent ? -1 : 1

    const aPred = a.est.predictedExamRecall ?? a.est.recall
    const bPred = b.est.predictedExamRecall ?? b.est.recall
    if (Math.abs(aPred - bPred) > 0.0005) return aPred - bPred

    if (Math.abs(a.est.recall - b.est.recall) > 0.0005) {
      return a.est.recall - b.est.recall
    }

    const aDays = a.daysUntilExam ?? Number.POSITIVE_INFINITY
    const bDays = b.daysUntilExam ?? Number.POSITIVE_INFINITY
    if (aDays !== bDays) return aDays - bDays

    if (a.subjectIdx !== b.subjectIdx) return a.subjectIdx - b.subjectIdx
    return a.unitIdx - b.unitIdx
  })

  // Sort unstudied: nearest exam first, then subject/unit order.
  newCandidates.sort((a, b) => {
    const aDays = a.daysUntilExam !== null && a.daysUntilExam >= 0 ? a.daysUntilExam : Number.POSITIVE_INFINITY
    const bDays = b.daysUntilExam !== null && b.daysUntilExam >= 0 ? b.daysUntilExam : Number.POSITIVE_INFINITY
    if (aDays !== bDays) return aDays - bDays
    if (a.subjectIdx !== b.subjectIdx) return a.subjectIdx - b.subjectIdx
    return a.unitIdx - b.unitIdx
  })

  // Calculate today's spread quota per distinct exam-date bucket:
  // load = sum(units in bucket / daysLeft in bucket), rounded up.
  let reviewDailyLoad = 0
  const reviewBuckets = new Map<number, number>()
  for (const c of reviewCandidates) {
    reviewBuckets.set(c.spreadDays, (reviewBuckets.get(c.spreadDays) ?? 0) + 1)
  }
  for (const [days, count] of reviewBuckets) {
    reviewDailyLoad += count / days
  }
  const reviewQuota =
    reviewCandidates.length === 0 ? 0 : Math.max(1, Math.ceil(reviewDailyLoad))

  let newDailyLoad = 0
  const newBuckets = new Map<number, number>()
  for (const c of newCandidates) {
    newBuckets.set(c.spreadDays, (newBuckets.get(c.spreadDays) ?? 0) + 1)
  }
  for (const [days, count] of newBuckets) {
    newDailyLoad += count / days
  }
  const newQuota =
    newCandidates.length === 0 ? 0 : Math.max(1, Math.ceil(newDailyLoad))

  // Spread selections across distinct subjects when priorities tie.
  function pickSpread<T extends { subject: SubjectRecord }>(
    list: T[],
    count: number,
  ): T[] {
    const picked: T[] = []
    const remaining = [...list]
    while (picked.length < count && remaining.length > 0) {
      const seen = new Set(picked.map((p) => p.subject.id))
      let idx = remaining.findIndex((item) => !seen.has(item.subject.id))
      if (idx === -1) idx = 0
      picked.push(remaining.splice(idx, 1)[0])
    }
    return picked
  }

  const chosenReviews = pickSpread(reviewCandidates, reviewQuota)
  const chosenNew = pickSpread(newCandidates, newQuota)

  const items: DailyPlanItem[] = []
  let rank = 0

  for (const r of chosenReviews) {
    const estPct = r.est.predictedExamPercent ?? r.est.rememberedPercent
    const reason = r.est.examPassed
      ? `Recall today: ${Math.round(r.est.rememberedPercent)}%`
      : `Recall on exam day: ${Math.round(estPct)}%`
    items.push({
      subjectId: r.subject.id,
      subjectName: r.subject.name,
      semester: r.subject.semester,
      unitId: r.unit.id,
      unitName: r.unit.name,
      kind: 'review',
      reason,
      examDate: r.effectiveExamDate,
      daysUntilExam: r.daysUntilExam,
      examUrgentRed:
        r.daysUntilExam !== null &&
        r.daysUntilExam >= 0 &&
        r.daysUntilExam <= 5,
      isOverdue: r.est.isOverdue,
      isDueToday: r.est.isDueToday,
      rememberedPercent: r.est.rememberedPercent,
      predictedExamPercent: r.est.predictedExamPercent,
      priorityRank: rank++,
    })
  }

  for (const n of chosenNew) {
    const reason =
      n.daysUntilExam !== null && n.daysUntilExam >= 0 && n.daysUntilExam <= 3
        ? n.daysUntilExam === 0
          ? 'Not studied · Exam today'
          : `Not studied · Exam in ${n.daysUntilExam}d`
        : 'Not studied'
    items.push({
      subjectId: n.subject.id,
      subjectName: n.subject.name,
      semester: n.subject.semester,
      unitId: n.unit.id,
      unitName: n.unit.name,
      kind: 'new',
      reason,
      examDate: n.effectiveExamDate,
      daysUntilExam: n.daysUntilExam,
      examUrgentRed:
        n.daysUntilExam !== null &&
        n.daysUntilExam >= 0 &&
        n.daysUntilExam <= 5,
      isOverdue: false,
      isDueToday: false,
      rememberedPercent: null,
      predictedExamPercent: null,
      priorityRank: rank++,
    })
  }

  const allSpreadDays = [
    ...reviewCandidates.map((c) => c.spreadDays),
    ...newCandidates.map((c) => c.spreadDays),
  ]
  const spreadDays =
    allSpreadDays.length > 0 ? Math.min(...allSpreadDays) : 0

  return {
    items,
    todayCount: items.length,
    reviewCount: chosenReviews.length,
    unstudiedCount: chosenNew.length,
    overdueTotal,
    dueTodayTotal,
    unstudiedTotal,
    spreadDays,
  }
}

/**
 * Computes mean estimated recall percentage across all studied units (null if none studied).
 * Uses the exact same per-unit forgetting curve helper — no maths changed.
 */
export function getAverageRecallToday(
  subjects: readonly SubjectRecord[],
  firstExamDate: string,
  today: string,
): number | null {
  let sum = 0
  let count = 0
  for (const subject of subjects) {
    const examDate = getEffectiveExamDate(subject, firstExamDate)
    for (const unit of subject.units) {
      if (!unit.studied) continue
      const est = getUnitMemoryEstimate(unit, today, examDate)
      if (!est) continue
      sum += est.rememberedPercent
      count += 1
    }
  }
  return count === 0 ? null : sum / count
}
