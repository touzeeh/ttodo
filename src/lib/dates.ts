import {
  FADE_FLOOR_DAYS,
  FADE_FLOOR_OPACITY,
  FRESH_FULL_DAYS,
} from '../types/tracker'

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const MS_PER_DAY = 86_400_000

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const check = new Date(Date.UTC(year, month - 1, day))
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  )
}

function isoToUtcMs(iso: string): number {
  const match = ISO_DATE_RE.exec(iso)
  if (!match) return Number.NaN
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

/**
 * Returns today's local calendar date formatted as YYYY-MM-DD.
 */
export function getTodayLocal(now: Date = new Date()): string {
  const y = String(now.getFullYear()).padStart(4, '0')
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Whole calendar days from `fromIso` to `toIso` (positive if `toIso` is later).
 * Uses UTC midnight so DST transitions never cause off-by-one errors.
 */
export function daysBetween(fromIso: string, toIso: string): number {
  const start = isoToUtcMs(fromIso)
  const end = isoToUtcMs(toIso)
  if (Number.isNaN(start) || Number.isNaN(end)) return 0
  return Math.round((end - start) / MS_PER_DAY)
}

/**
 * Adds whole calendar days to an ISO YYYY-MM-DD string using UTC calendar math
 * so leap years (e.g., 2028-02-29) and DST boundaries are always exact.
 */
export function addDaysIso(iso: string, days: number): string {
  const base = isoToUtcMs(iso)
  if (Number.isNaN(base)) return iso
  const next = new Date(base + days * MS_PER_DAY)
  const y = String(next.getUTCFullYear()).padStart(4, '0')
  const m = String(next.getUTCMonth() + 1).padStart(2, '0')
  const d = String(next.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Arc opacity based on days since last touching a unit:
 * - Days 0..3: 1.0 (full colour)
 * - Days 3..14: linear fade from 1.0 to 0.60
 * - Day 14+: 0.60
 */
export function getFreshnessOpacity(
  lastTouched: string | null,
  today: string,
): number {
  if (!lastTouched || !isValidIsoDate(lastTouched)) return 0
  const age = daysBetween(lastTouched, today)
  if (age <= FRESH_FULL_DAYS) return 1
  if (age >= FADE_FLOOR_DAYS) return FADE_FLOOR_OPACITY
  const ratio = (age - FRESH_FULL_DAYS) / (FADE_FLOOR_DAYS - FRESH_FULL_DAYS)
  return 1 - ratio * (1 - FADE_FLOOR_OPACITY)
}

export function formatShortDate(iso: string, includeYear = false): string {
  const match = ISO_DATE_RE.exec(iso)
  if (!match) return iso
  const year = Number(match[1])
  const monthIdx = Number(match[2]) - 1
  const day = Number(match[3])
  const month = MONTH_SHORT[monthIdx] ?? ''
  return includeYear ? `${day} ${month} ${year}` : `${day} ${month}`
}

export function formatDateDMY(iso: string | null): string {
  if (!iso) return ''
  const match = ISO_DATE_RE.exec(iso)
  if (!match) return ''
  return `${match[3]}/${match[2]}/${match[1]}`
}

/**
 * Parses dd/mm/yyyy (strict calendar validation) into ISO YYYY-MM-DD, or null if invalid.
 */
export function parseDateDMY(input: string): string | null {
  const trimmed = input.trim()
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed)
  if (!match) return null
  const iso = `${match[3]}-${match[2]}-${match[1]}`
  return isValidIsoDate(iso) ? iso : null
}

export function formatLastTouched(
  lastTouched: string | null,
  today: string,
): { primary: string; secondary: string | null; ageDays: number | null } {
  if (!lastTouched || !isValidIsoDate(lastTouched)) {
    return { primary: 'Never', secondary: null, ageDays: null }
  }
  const age = daysBetween(lastTouched, today)
  const dateLabel = formatShortDate(
    lastTouched,
    lastTouched.slice(0, 4) !== today.slice(0, 4),
  )
  if (age <= 0) {
    return { primary: 'Today', secondary: dateLabel, ageDays: 0 }
  }
  if (age === 1) {
    return { primary: 'Yesterday', secondary: dateLabel, ageDays: 1 }
  }
  return { primary: `${age}d ago`, secondary: dateLabel, ageDays: age }
}

export function formatRelativeDays(days: number): string {
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return '1 day ago'
  if (days < -1) return `${Math.abs(days)} days ago`
  return `In ${days} days`
}

export function formatTimeShort(isoTimestamp: string | null): string | null {
  if (!isoTimestamp) return null
  const date = new Date(isoTimestamp)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

export function getBackupStatus(
  lastBackupAt: string | null,
  today: string,
  reminderDays = 7,
): {
  label: string
  daysAgo: number | null
  needsReminder: boolean
} {
  if (!lastBackupAt) {
    return {
      label: 'Last backup: Never',
      daysAgo: null,
      needsReminder: false,
    }
  }
  const date = new Date(lastBackupAt)
  if (Number.isNaN(date.getTime())) {
    return {
      label: 'Last backup: Never',
      daysAgo: null,
      needsReminder: false,
    }
  }
  const backupLocalDay = getTodayLocal(date)
  const days = Math.max(0, daysBetween(backupLocalDay, today))
  const label =
    days === 0
      ? 'Last backup: Today'
      : days === 1
        ? 'Last backup: 1 day ago'
        : `Last backup: ${days} days ago`
  return {
    label,
    daysAgo: days,
    needsReminder: days >= reminderDays,
  }
}
