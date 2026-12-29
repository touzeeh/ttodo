import type { DailyPlanItem, DailyPlanSummary } from './forgetting'

export const DAILY_PLAN_SNAPSHOT_KEY = 't-to-do-daily-plan-snapshot'

export interface DailyPlanSnapshot {
  date: string
  items: DailyPlanItem[]
  overdueTotal: number
  spreadDays: number
}

export function loadDailyPlanSnapshot(today: string): DailyPlanSnapshot | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(DAILY_PLAN_SNAPSHOT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<DailyPlanSnapshot>
    if (
      parsed &&
      parsed.date === today &&
      Array.isArray(parsed.items) &&
      typeof parsed.overdueTotal === 'number' &&
      typeof parsed.spreadDays === 'number'
    ) {
      return parsed as DailyPlanSnapshot
    }
    return null
  } catch {
    return null
  }
}

export function saveDailyPlanSnapshot(snapshot: DailyPlanSnapshot): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(DAILY_PLAN_SNAPSHOT_KEY, JSON.stringify(snapshot))
  } catch {
    // Non-critical UI snapshot — silently ignore if storage quota is tight.
  }
}

export function clearDailyPlanSnapshot(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(DAILY_PLAN_SNAPSHOT_KEY)
  } catch {
    // ignore
  }
}

export function buildSnapshotFromPlan(
  today: string,
  plan: DailyPlanSummary,
): DailyPlanSnapshot {
  return {
    date: today,
    items: plan.items,
    overdueTotal: plan.overdueTotal,
    spreadDays: plan.spreadDays,
  }
}
