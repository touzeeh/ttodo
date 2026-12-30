import { addDaysIso } from './dates'
import type { SubjectRecord, UnitRecord } from '../types/tracker'
import {
  formatRetentionPercent,
  getHighestRevisionStage,
  getNextRevisionDisplay,
  getNormalizedRevisionLog,
  getUnitRetentionMetrics,
} from '../utils/forgettingCurve'

const DAILY_GOAL_KEY = 't-todo-daily-goal'
export const DAILY_GOAL_OPTIONS = [3, 5, 8, 10, 12] as const

export function readDailyGoal(): number {
  if (typeof window === 'undefined') return 5
  try {
    const n = Number(window.localStorage.getItem(DAILY_GOAL_KEY))
    if (Number.isInteger(n) && n >= 1 && n <= 30) return n
    return 5
  } catch {
    return 5
  }
}

export const PREFS_UPDATED_EVENT = 't-todo-prefs-updated'

export function writeDailyGoal(goal: number): void {
  if (typeof window === 'undefined') return
  try {
    const clamped = Math.max(1, Math.min(30, Math.round(goal)))
    window.localStorage.setItem(DAILY_GOAL_KEY, String(clamped))
    window.dispatchEvent(new Event(PREFS_UPDATED_EVENT))
  } catch {
    // ignore storage errors for preference
  }
}

function toLocalIsoDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface DailyStudySummary {
  revisedToday: number
  dailyGoal: number
  goalPercent: number
  currentStreak: number
  longestStreak: number
  last7Days: Array<{ date: string; count: number }>
}

/**
 * Counts real revision events from every unit's revisionLog (local calendar dates)
 * to calculate today's completed units, active streak, and 7-day cadence.
 */
export function getDailyStudySummary(
  subjects: readonly SubjectRecord[],
  todayIso: string,
  dailyGoal: number,
): DailyStudySummary {
  const uniqueByDay = new Map<string, number>()

  for (const subject of subjects) {
    for (const unit of subject.units) {
      if (!unit.studied) continue
      const log = getNormalizedRevisionLog(unit)
      for (const entry of log) {
        const iso = toLocalIsoDate(entry.timestamp)
        uniqueByDay.set(iso, (uniqueByDay.get(iso) ?? 0) + 1)
      }
    }
  }

  const revisedToday = uniqueByDay.get(todayIso) ?? 0
  const safeGoal = Math.max(1, dailyGoal)
  const goalPercent = Math.min(100, Math.round((revisedToday / safeGoal) * 100))

  const last7Days: Array<{ date: string; count: number }> = []
  for (let i = 6; i >= 0; i -= 1) {
    const iso = addDaysIso(todayIso, -i)
    last7Days.push({ date: iso, count: uniqueByDay.get(iso) ?? 0 })
  }

  // Current consecutive streak (allows today to still be in progress if yesterday had activity)
  let currentStreak = 0
  let cursor = todayIso
  if ((uniqueByDay.get(cursor) ?? 0) === 0) {
    cursor = addDaysIso(todayIso, -1)
  }
  while ((uniqueByDay.get(cursor) ?? 0) > 0) {
    currentStreak += 1
    cursor = addDaysIso(cursor, -1)
    if (currentStreak > 3650) break
  }

  // Longest streak across all recorded dates
  const sortedDates = [...uniqueByDay.keys()].sort()
  let longestStreak = 0
  let run = 0
  let prev: string | null = null
  for (const iso of sortedDates) {
    if ((uniqueByDay.get(iso) ?? 0) <= 0) continue
    if (prev && addDaysIso(prev, 1) === iso) run += 1
    else run = 1
    if (run > longestStreak) longestStreak = run
    prev = iso
  }

  return {
    revisedToday,
    dailyGoal: safeGoal,
    goalPercent,
    currentStreak,
    longestStreak,
    last7Days,
  }
}

function csvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, ' ').replace(/"/g, '""')
  return `"${safe}"`
}

function unitStageText(unit: UnitRecord): string {
  const stage = getHighestRevisionStage(unit)
  if (!stage) return 'Not started'
  if (stage === 'studied') return 'Studied'
  return stage.toUpperCase()
}

export function buildStudyChecklistCsv(
  subjects: readonly SubjectRecord[],
  nowMs: number,
): string {
  const header = [
    'Semester',
    'Subject',
    'Unit',
    'Stage',
    'Retention',
    'Next revision',
    'Exam date',
    'In end-sems',
    'Notes',
  ].join(',')

  const rows: string[] = [header]
  for (const s of subjects) {
    for (const u of s.units) {
      const m = getUnitRetentionMetrics(u, nowMs)
      const next = getNextRevisionDisplay(u, nowMs)
      rows.push(
        [
          csvCell(`Semester ${s.semester}`),
          csvCell(s.name),
          csvCell(u.name),
          csvCell(unitStageText(u)),
          csvCell(formatRetentionPercent(m.retentionPercent, u.studied)),
          csvCell(next.label),
          csvCell(s.examDate ?? ''),
          csvCell(s.inEndSems ? 'Yes' : 'No'),
          csvCell(u.notes ?? ''),
        ].join(','),
      )
    }
  }
  return rows.join('\n')
}

export function downloadTextFile(
  content: string,
  fileName: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
