import { addDaysIso, daysBetween, isValidIsoDate } from '../lib/dates'

function toIsoDateLocal(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
import type {
  RevisionLogEntry,
  RevisionStage,
  SubjectRecord,
  UnitRecord,
} from '../types/tracker'
import { EXAM_READY_COLUMNS } from '../types/tracker'

export const MS_PER_DAY = 86_400_000
export const RETENTION_CRITICAL_THRESHOLD = 60
export const RETENTION_SAFE_THRESHOLD = 75
export const PYQ_STABILITY_MULTIPLIER = 1.2

/** Memory stability S (in days) for each completed stage. */
export const STAGE_STABILITY_DAYS: Readonly<Record<RevisionStage, number>> = {
  studied: 1.5,
  r1: 3.5,
  r2: 7.5,
  r3: 15,
  r4: 30,
  r5: 60,
}

const STAGE_ORDER: readonly RevisionStage[] = [
  'studied',
  'r1',
  'r2',
  'r3',
  'r4',
  'r5',
]

export type RetentionTier = 'not-started' | 'critical' | 'due-soon' | 'safe'

export interface UnitRetentionMetrics {
  retentionPercent: number
  stabilityDays: number
  baseStabilityDays: number
  hasPyqBonus: boolean
  tier: RetentionTier
  highestStage: RevisionStage | null
  lastTimestampMs: number | null
  elapsedDays: number
  daysUntil60: number
  projected60Ms: number | null
  overdueMs: number
  overdueLabel: string
}

export function isoToLocalNoonMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0).getTime()
}

export function getHighestRevisionStage(unit: UnitRecord): RevisionStage | null {
  if (!unit.studied) return null
  if (unit.r5) return 'r5'
  if (unit.r4) return 'r4'
  if (unit.r3) return 'r3'
  if (unit.r2) return 'r2'
  if (unit.r1) return 'r1'
  return 'studied'
}

/**
 * Returns the exact stage that `markUnitRevisedNow` / "Revise Done" will record next.
 * Matches `getNextStepColumn` + `getUnitRevisionSchedule` cleanly for popover previews.
 */
export function getNextRevisionStageForAction(unit: UnitRecord): RevisionStage {
  if (!unit.studied) return 'studied'
  if (!unit.r1) return 'r1'
  if (!unit.r2) return 'r2'
  if (!unit.r3) return 'r3'
  if (!unit.r4) return 'r4'
  if (!unit.r5) return 'r5'
  return 'r5'
}

/**
 * Pure Ebbinghaus exponential retention formula: R(t) = 100 * exp(-t / S).
 * Always clamped to [0, 100] and safe against NaN / negative elapsed time.
 */
export function computeEbbinghausRetention(
  elapsedDays: number,
  stabilityDays: number,
): number {
  if (!Number.isFinite(stabilityDays) || stabilityDays <= 0) return 0
  if (!Number.isFinite(elapsedDays) || elapsedDays <= 0) return 100
  const raw = 100 * Math.exp(-elapsedDays / stabilityDays)
  if (!Number.isFinite(raw)) return 0
  return Math.max(0, Math.min(100, raw))
}

export function getStabilityDays(
  stage: RevisionStage,
  hasPyqs: boolean,
): number {
  const base = STAGE_STABILITY_DAYS[stage]
  return hasPyqs ? base * PYQ_STABILITY_MULTIPLIER : base
}

/** Synthesizes ordered historical timestamps for migrated/legacy units with a real lastTouched date. */
export function synthesizeRevisionLogForUnit(unit: UnitRecord): RevisionLogEntry[] {
  const completed = STAGE_ORDER.filter((s) => unit[s])
  if (completed.length === 0) return []
  // Strictly refuse to invent a fake fallback date when no real lastTouched exists.
  if (!unit.lastTouched || !isValidIsoDate(unit.lastTouched)) return []
  const anchorMs = isoToLocalNoonMs(unit.lastTouched)
  const count = completed.length
  return completed.map((stage, idx) => {
    const stepsBack = count - 1 - idx
    const dayOffset = stepsBack === 0 ? 0 : stepsBack * 2
    return {
      stage,
      timestamp: anchorMs - dayOffset * MS_PER_DAY,
    }
  })
}

export function getNormalizedRevisionLog(unit: UnitRecord): RevisionLogEntry[] {
  if (!unit.studied) return []
  const raw = Array.isArray(unit.revisionLog) && unit.revisionLog.length > 0
    ? unit.revisionLog.filter(
        (entry) =>
          STAGE_ORDER.includes(entry.stage) &&
          Number.isFinite(entry.timestamp) &&
          entry.timestamp > 0,
      )
    : synthesizeRevisionLogForUnit(unit)

  if (raw.length === 0) return []
  return [...raw].sort((a, b) => a.timestamp - b.timestamp)
}

export function formatRetentionPercent(percent: number, isStudied: boolean): string {
  if (!isStudied) return '0%'
  if (!Number.isFinite(percent) || percent <= 0) return '< 1%'
  const rounded = Math.round(percent)
  return rounded === 0 ? '< 1%' : `${rounded}%`
}

export function formatRelativeSpan(ms: number): string {
  const abs = Math.abs(ms)
  if (!Number.isFinite(abs) || abs < 60_000) {
    return '< 1m'
  }
  if (abs < 3_600_000) {
    return `${Math.floor(abs / 60_000)}m`
  }
  if (abs < MS_PER_DAY) {
    const hours = Math.floor(abs / 3_600_000)
    const mins = Math.floor((abs % 3_600_000) / 60_000)
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
  }
  const days = Math.floor(abs / MS_PER_DAY)
  const remHours = Math.floor((abs - days * MS_PER_DAY) / 3_600_000)
  if (remHours > 0 && days < 7) {
    return `${days}d ${remHours}h`
  }
  return `${days}d`
}

export function formatDateTimeCompact(ms: number): string {
  const d = new Date(ms)
  const day = d.getDate()
  const mon = d.toLocaleString('en-IN', { month: 'short' })
  const time = d.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
  return `${day} ${mon}, ${time}`
}

export function getUnitRetentionMetrics(
  unit: UnitRecord,
  nowMs: number,
): UnitRetentionMetrics {
  const highestStage = getHighestRevisionStage(unit)
  if (!highestStage) {
    return {
      retentionPercent: 0,
      stabilityDays: 0,
      baseStabilityDays: 0,
      hasPyqBonus: false,
      tier: 'not-started',
      highestStage: null,
      lastTimestampMs: null,
      elapsedDays: 0,
      daysUntil60: 0,
      projected60Ms: null,
      overdueMs: 0,
      overdueLabel: 'Not started',
    }
  }

  const log = getNormalizedRevisionLog(unit)
  const lastTimestampMs = log[log.length - 1]?.timestamp ?? null
  if (lastTimestampMs === null || !Number.isFinite(lastTimestampMs)) {
    return {
      retentionPercent: 0,
      stabilityDays: 0,
      baseStabilityDays: 0,
      hasPyqBonus: unit.pyqs,
      tier: 'not-started',
      highestStage,
      lastTimestampMs: null,
      elapsedDays: 0,
      daysUntil60: 0,
      projected60Ms: null,
      overdueMs: 0,
      overdueLabel: 'No date recorded',
    }
  }
  const elapsedMs = Math.max(0, nowMs - lastTimestampMs)
  const elapsedDays = elapsedMs / MS_PER_DAY
  const baseStabilityDays = STAGE_STABILITY_DAYS[highestStage]
  const stabilityDays = getStabilityDays(highestStage, unit.pyqs)
  const retentionPercent = computeEbbinghausRetention(elapsedDays, stabilityDays)

  // Time from last revision until R(t) crosses 60%: -S * ln(0.6)
  const t60Days = -stabilityDays * Math.log(RETENTION_CRITICAL_THRESHOLD / 100)
  const projected60Ms = lastTimestampMs + t60Days * MS_PER_DAY
  const overdueMs = nowMs - projected60Ms
  const daysUntil60 = -overdueMs / MS_PER_DAY

  let tier: RetentionTier = 'safe'
  if (retentionPercent < RETENTION_CRITICAL_THRESHOLD) tier = 'critical'
  else if (retentionPercent <= RETENTION_SAFE_THRESHOLD) tier = 'due-soon'

  let overdueLabel: string
  if (overdueMs > 0) {
    overdueLabel = `${formatRelativeSpan(overdueMs)} overdue`
  } else {
    overdueLabel = `Due in ${formatRelativeSpan(Math.abs(overdueMs))}`
  }

  return {
    retentionPercent,
    stabilityDays,
    baseStabilityDays,
    hasPyqBonus: unit.pyqs,
    tier,
    highestStage,
    lastTimestampMs,
    elapsedDays,
    daysUntil60,
    projected60Ms,
    overdueMs,
    overdueLabel,
  }
}

export interface NextRevisionDisplay {
  label: string
  projectedLabel: string
  isOverdue: boolean
  isDone: boolean
}

/**
 * Single source of truth for both the Subject Detail table "Next revision"
 * column and the Ebbinghaus Curve modal's "Crosses 60%" date/time.
 */
export function getNextRevisionDisplay(
  unit: UnitRecord,
  nowMs: number,
): NextRevisionDisplay {
  const m = getUnitRetentionMetrics(unit, nowMs)
  if (!unit.studied || m.projected60Ms === null) {
    return {
      label: 'Not started',
      projectedLabel: '—',
      isOverdue: false,
      isDone: false,
    }
  }
  const projectedLabel = formatDateTimeCompact(m.projected60Ms)
  if (unit.r5 && m.overdueMs <= 0) {
    return {
      label: 'Done',
      projectedLabel,
      isOverdue: false,
      isDone: true,
    }
  }
  if (m.overdueMs > 0) {
    return {
      label: `${projectedLabel} (overdue)`,
      projectedLabel,
      isOverdue: true,
      isDone: false,
    }
  }
  return {
    label: projectedLabel,
    projectedLabel,
    isOverdue: false,
    isDone: false,
  }
}

export function getSubjectNextRevisionLabel(
  subject: SubjectRecord,
  nowMs: number,
): { label: string; isDone: boolean; isOverdue: boolean } {
  const studied = subject.units.filter((u) => u.studied)
  if (studied.length === 0) {
    return { label: 'Not started', isDone: false, isOverdue: false }
  }
  const entries = studied
    .map((u) => ({ unit: u, m: getUnitRetentionMetrics(u, nowMs) }))
    .filter((e) => e.m.projected60Ms !== null)

  if (entries.length === 0) {
    return { label: 'Not started', isDone: false, isOverdue: false }
  }
  const allCompleteSafe =
    studied.length === subject.units.length &&
    entries.every((e) => e.unit.r5 && e.m.overdueMs <= 0)
  if (allCompleteSafe) {
    return { label: 'Done', isDone: true, isOverdue: false }
  }
  const earliest = entries.reduce((a, b) =>
    (a.m.projected60Ms ?? Infinity) < (b.m.projected60Ms ?? Infinity) ? a : b,
  )
  if (earliest.m.overdueMs > 0) {
    return { label: 'Revise now', isDone: false, isOverdue: true }
  }
  return {
    label: formatDateTimeCompact(earliest.m.projected60Ms!),
    isDone: false,
    isOverdue: false,
  }
}

export interface LiveAlertItem {
  subjectId: string
  subjectName: string
  semester: 2 | 3
  unitId: string
  unitName: string
  nextStage: RevisionStage
  metrics: UnitRetentionMetrics
  daysUntilExam: number
  urgencyScore: number
}

/**
 * Ranks all studied units (from active end-sem subjects) by urgency score:
 * lowest retention % weighted inversely by days until that subject's exam date.
 */
export function getLiveAlertQueue(
  subjects: readonly SubjectRecord[],
  firstExamDate: string,
  nowMs: number,
  todayIso: string,
): {
  items: LiveAlertItem[]
  criticalCount: number
  dueSoonCount: number
} {
  const items: LiveAlertItem[] = []
  let criticalCount = 0
  let dueSoonCount = 0

  for (const subject of subjects) {
    if (!subject.inEndSems) continue
    const targetExam = subject.examDate ?? firstExamDate
    const daysUntilExam = Math.max(0, daysBetween(todayIso, targetExam))
    const examWeight = 1 + 8 / Math.max(1, daysUntilExam)

    for (const unit of subject.units) {
      if (!unit.studied) continue
      const metrics = getUnitRetentionMetrics(unit, nowMs)
      // Exclude unstarted units or units without a real completed timestamp from decay alerts.
      if (metrics.tier === 'not-started' || metrics.lastTimestampMs === null) continue
      if (metrics.tier === 'critical') criticalCount += 1
      else if (metrics.tier === 'due-soon') dueSoonCount += 1
      const urgencyScore = (100 - metrics.retentionPercent) * examWeight
      items.push({
        subjectId: subject.id,
        subjectName: subject.name,
        semester: subject.semester,
        unitId: unit.id,
        unitName: unit.name,
        nextStage: getNextRevisionStageForAction(unit),
        metrics,
        daysUntilExam,
        urgencyScore,
      })
    }
  }

  items.sort(
    (a, b) =>
      b.urgencyScore - a.urgencyScore ||
      a.metrics.retentionPercent - b.metrics.retentionPercent,
  )

  return { items, criticalCount, dueSoonCount }
}

export interface CurvePoint {
  tMs: number
  retention: number
  isSpike?: boolean
}

export interface UnitCurveData {
  historyPoints: CurvePoint[]
  forecastPoints: CurvePoint[]
  nowMs: number
  nowRetention: number
  projected60Ms: number | null
  minMs: number
  maxMs: number
  events: RevisionLogEntry[]
  stabilityDays: number
  hasPyqBonus: boolean
}

/**
 * Builds sawtooth historical Ebbinghaus curve + future decay forecast crossing 60%.
 */
export function buildEbbinghausCurveData(
  unit: UnitRecord,
  nowMs: number,
): UnitCurveData | null {
  if (!unit.studied) return null
  const events = getNormalizedRevisionLog(unit)
  if (events.length === 0) return null

  const lastEv = events[events.length - 1]
  // Never plot "You are here" left of the most recent revision event if caller passed a slightly stale clock.
  const effectiveNowMs = Math.max(nowMs, lastEv.timestamp)
  const metrics = getUnitRetentionMetrics(unit, effectiveNowMs)
  const historyPoints: CurvePoint[] = []

  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i]
    const nextMs = i < events.length - 1 ? Math.max(ev.timestamp, events[i + 1].timestamp) : effectiveNowMs
    const S = getStabilityDays(ev.stage, i === events.length - 1 ? unit.pyqs : false)
    const spanMs = Math.max(0, nextMs - ev.timestamp)
    const steps = Math.max(8, Math.min(28, Math.ceil((spanMs / MS_PER_DAY) * 3)))

    if (i > 0) {
      historyPoints.push({ tMs: ev.timestamp, retention: 100, isSpike: true })
    } else {
      historyPoints.push({ tMs: ev.timestamp, retention: 100 })
    }

    for (let s = 1; s <= steps; s += 1) {
      const tMs = ev.timestamp + (spanMs * s) / steps
      const elapsedDays = (tMs - ev.timestamp) / MS_PER_DAY
      historyPoints.push({
        tMs,
        retention: computeEbbinghausRetention(elapsedDays, S),
      })
    }
  }

  const currentS = getStabilityDays(metrics.highestStage ?? lastEv.stage, unit.pyqs)
  const minMs = events[0].timestamp
  const forecastHorizonDays = Math.max(
    6,
    Math.min(45, Math.ceil(currentS * 1.15)),
  )
  const targetEnd = Math.max(
    effectiveNowMs + forecastHorizonDays * MS_PER_DAY,
    metrics.projected60Ms ? metrics.projected60Ms + 2 * MS_PER_DAY : effectiveNowMs + 6 * MS_PER_DAY,
  )

  const forecastPoints: CurvePoint[] = []
  const fSpan = Math.max(0, targetEnd - effectiveNowMs)
  const fSteps = 32
  for (let i = 0; i <= fSteps; i += 1) {
    const tMs = effectiveNowMs + (fSpan * i) / fSteps
    const elapsedDays = Math.max(0, (tMs - lastEv.timestamp) / MS_PER_DAY)
    forecastPoints.push({
      tMs,
      retention: computeEbbinghausRetention(elapsedDays, currentS),
    })
  }

  return {
    historyPoints,
    forecastPoints,
    nowMs: effectiveNowMs,
    nowRetention: metrics.retentionPercent,
    projected60Ms: metrics.projected60Ms,
    minMs,
    maxMs: targetEnd,
    events,
    stabilityDays: currentS,
    hasPyqBonus: unit.pyqs,
  }
}

export interface ReadinessForecast {
  currentReadyPercent: number
  projectedReadyPercent: number
  remainingReadyTicks: number
  daysLeft: number
  recentRevisionsPerDay: number
  revisionsPerDayFor100: number
}

export function getReadinessForecast(
  subjects: readonly SubjectRecord[],
  targetExamDate: string,
  todayIso: string,
  nowMs: number,
): ReadinessForecast {
  let totalReady = 0
  let doneReady = 0
  let recentTicks = 0
  const sevenDaysAgoMs = nowMs - 7 * MS_PER_DAY

  for (const subject of subjects) {
    for (const unit of subject.units) {
      totalReady += EXAM_READY_COLUMNS.length
      for (const col of EXAM_READY_COLUMNS) {
        if (unit[col]) doneReady += 1
      }
      if (unit.studied) {
        const log = getNormalizedRevisionLog(unit)
        for (const entry of log) {
          if (entry.timestamp >= sevenDaysAgoMs && entry.timestamp <= nowMs) {
            recentTicks += 1
          }
        }
      }
    }
  }

  const currentReadyPercent =
    totalReady === 0 || doneReady <= 0
      ? 0
      : doneReady >= totalReady
        ? 100
        : Math.min(99, Math.round((doneReady / totalReady) * 100))
  const remainingReadyTicks = Math.max(0, totalReady - doneReady)
  const daysLeft = Math.max(1, daysBetween(todayIso, targetExamDate))
  const recentRevisionsPerDay = recentTicks / 7

  const projectedDone = Math.min(
    totalReady,
    doneReady + recentRevisionsPerDay * daysLeft,
  )
  const projectedReadyPercent =
    totalReady === 0 || projectedDone <= 0
      ? 0
      : projectedDone >= totalReady
        ? 100
        : Math.min(99, Math.round((projectedDone / totalReady) * 100))
  const revisionsPerDayFor100 =
    remainingReadyTicks === 0
      ? 0
      : Math.ceil((remainingReadyTicks / daysLeft) * 10) / 10

  return {
    currentReadyPercent,
    projectedReadyPercent,
    remainingReadyTicks,
    daysLeft,
    recentRevisionsPerDay,
    revisionsPerDayFor100,
  }
}

export interface HeatmapDay {
  date: string
  count: number
}

export interface StudyHeatmapSummary {
  days: HeatmapDay[]
  totalRevisions: number
  currentStreak: number
  longestStreak: number
}

export function getStudyHeatmapData(
  subjects: readonly SubjectRecord[],
  todayIso: string,
  weeks = 12,
): StudyHeatmapSummary {
  const totalDays = weeks * 7
  const countsByDate = new Map<string, number>()

  for (const subject of subjects) {
    for (const unit of subject.units) {
      if (unit.studied) {
        const log = getNormalizedRevisionLog(unit)
        for (const entry of log) {
          const iso = toIsoDateLocal(new Date(entry.timestamp))
          countsByDate.set(iso, (countsByDate.get(iso) ?? 0) + 1)
        }
      }
      if (unit.pyqs && unit.pyqsTimestamp) {
        const iso = toIsoDateLocal(new Date(unit.pyqsTimestamp))
        countsByDate.set(iso, (countsByDate.get(iso) ?? 0) + 1)
      }
    }
  }

  const startIso = addDaysIso(todayIso, -(totalDays - 1))
  const days: HeatmapDay[] = []
  let totalRevisions = 0
  let longestStreak = 0
  let runningStreak = 0

  for (let i = 0; i < totalDays; i += 1) {
    const iso = addDaysIso(startIso, i)
    const count = countsByDate.get(iso) ?? 0
    days.push({ date: iso, count })
    totalRevisions += count
    if (count > 0) {
      runningStreak += 1
      if (runningStreak > longestStreak) longestStreak = runningStreak
    } else {
      runningStreak = 0
    }
  }

  let currentStreak = 0
  for (let i = days.length - 1; i >= 0; i -= 1) {
    if (days[i].count > 0) currentStreak += 1
    else if (i === days.length - 1) continue // allow today not yet started
    else break
  }

  return { days, totalRevisions, currentStreak, longestStreak }
}
