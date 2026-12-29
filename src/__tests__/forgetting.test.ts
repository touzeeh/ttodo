import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createInitialSeedData } from '../data/seed'
import { addDaysIso, daysBetween, getTodayLocal } from '../lib/dates'
import {
  computeRecall,
  computeReviewIntervalDays,
  getAverageRecallToday,
  getDailyPlan,
  getStabilityDays,
  getUnitMemoryEstimate,
  STABILITY_BASE_DAYS,
} from '../lib/forgetting'
import { migratePersistedData } from '../lib/schema'
import { STORAGE_KEY } from '../types/tracker'

const TODAY = '2026-12-28'

describe('forgetting-curve math', () => {
  it('returns exactly 90.0% when t = S for every revision and confidence level', () => {
    for (const baseS of Object.values(STABILITY_BASE_DAYS)) {
      for (const mult of [0.6, 1, 1.5]) {
        const s = baseS * mult
        expect(computeRecall(s, s) * 100).toBeCloseTo(90.0, 6)
      }
    }
  })

  it('gives 22.1% for Studied, OK, t = 166 (15 July 2026 to 28 Dec 2026)', () => {
    expect(daysBetween('2026-07-15', TODAY)).toBe(166)
    const r = computeRecall(166, 2) * 100
    expect(r.toFixed(1)).toBe('22.1')
  })

  it('gives 62.9% for Studied, OK, t = 13 (15 Dec 2026 to 28 Dec 2026)', () => {
    expect(daysBetween('2026-12-15', TODAY)).toBe(13)
    const r = computeRecall(13, 2) * 100
    expect(r.toFixed(1)).toBe('62.9')
  })

  it('enforces minimum 1-day review interval and applies confidence multipliers', () => {
    expect(computeReviewIntervalDays(0.1)).toBe(1)
    expect(computeReviewIntervalDays(1.2)).toBe(1) // Studied + Weak
    expect(computeReviewIntervalDays(2)).toBe(3) // Studied + OK
    expect(computeReviewIntervalDays(3)).toBe(4) // Studied + Strong
    expect(computeReviewIntervalDays(5)).toBe(8) // R1 + OK
    expect(computeReviewIntervalDays(90)).toBe(147) // R5 + OK

    const seed = createInitialSeedData('light')
    const u = seed.subjects[0].units[0]
    u.studied = true
    u.confidence = 'weak'
    expect(getStabilityDays(u)).toBeCloseTo(1.2)
    u.r3 = true
    u.r2 = true
    u.r1 = true
    u.confidence = 'strong'
    expect(getStabilityDays(u)).toBeCloseTo(31.5)
  })

  it('returns null for unstudied units (displays "Not studied", not 0%)', () => {
    const seed = createInitialSeedData('light')
    const unstudied = seed.subjects[0].units[2]
    expect(getUnitMemoryEstimate(unstudied, TODAY, '2027-01-15')).toBeNull()
  })

  it('handles leap years accurately for addDaysIso and due dates', () => {
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDaysIso('2028-02-28', 2)).toBe('2028-03-01')
    expect(addDaysIso('2027-02-28', 1)).toBe('2027-03-01')
    const seed = createInitialSeedData('light')
    const u = seed.subjects[0].units[0]
    u.lastTouched = '2028-02-26' // Studied OK -> interval 3 days -> 2028-02-29!
    const est = getUnitMemoryEstimate(u, '2028-02-29', '2028-03-10')!
    expect(est.dueDate).toBe('2028-02-29')
    expect(est.isDueToday).toBe(true)
    expect(est.dueLabel).toBe('Due today')
  })

  it('handles IST midnight–05:30 local date and past exam dates cleanly', () => {
    const localMidnight = new Date(2027, 0, 15, 0, 2, 0)
    const beforeUtcRoll = new Date(2027, 0, 15, 5, 29, 0)
    expect(getTodayLocal(localMidnight)).toBe('2027-01-15')
    expect(getTodayLocal(beforeUtcRoll)).toBe('2027-01-15')

    const seed = createInitialSeedData('light')
    const u = seed.subjects[0].units[0] // lastTouched = 2026-12-15
    const pastEst = getUnitMemoryEstimate(u, TODAY, '2026-12-20')!
    expect(pastEst.examPassed).toBe(true)
    expect(pastEst.isOverdue).toBe(true)
    expect(pastEst.dueLabel).toMatch(/^Overdue by \d+ days?$/)
  })
})

describe('daily plan spreading and v2 -> v3 migration', () => {
  it('spreads overdue units across remaining days and reserves slots for unstudied units', () => {
    const seed = createInitialSeedData('light')
    const plan = getDailyPlan(seed.subjects, '2027-01-15', TODAY)

    // 41 overdue studied / 18 days => ceil(2.28) = 3 review; 9 unstudied / 18 days => ceil(0.5) = 1 new
    expect(plan.overdueTotal).toBe(41)
    expect(plan.unstudiedTotal).toBe(9)
    expect(plan.reviewCount).toBe(3)
    expect(plan.unstudiedCount).toBe(1)
    expect(plan.todayCount).toBe(4)

    // Top 3 reviews are spread across distinct subjects at lowest exam-day recall (July 2026: BCEM, BME, Maths 2)
    const reviewSubjects = plan.items.filter((i) => i.kind === 'review').map((i) => i.subjectId)
    expect(new Set(reviewSubjects).size).toBe(3)
    expect(reviewSubjects).toEqual(['bcem', 'maths-2', 'bme'])
    expect(plan.items[0].reason).toBe('Recall on exam day: 21%')
    expect(plan.items.some((i) => i.kind === 'new')).toBe(true)

    // Average recall across studied units matches whole-number range (~52% on seed)
    const avg = getAverageRecallToday(seed.subjects, '2027-01-15', TODAY)
    expect(avg).not.toBeNull()
    expect(Math.round(avg!)).toBe(52)
  })

  it('migrates v2 -> v3 updating only seeded 2026-05-15 dates on BCEM, BME, and Maths 2 without changing ticks', () => {
    const v2 = createInitialSeedData('light')
    const bcem = v2.subjects.find((s) => s.id === 'bcem')!
    const bme = v2.subjects.find((s) => s.id === 'bme')!
    const maths2 = v2.subjects.find((s) => s.id === 'maths-2')!

    // Restore v2 seeded 2026-05-15 dates, while leaving one unit user-updated!
    bcem.units.forEach((u, i) => {
      u.lastTouched = i === 0 ? '2026-12-22' : '2026-05-15'
    })
    bme.units.forEach((u) => {
      u.lastTouched = '2026-05-15'
    })
    maths2.units.forEach((u, i) => {
      u.lastTouched = i < 2 ? '2026-12-15' : '2026-05-15'
    })

    // Also place a 2026-05-15 date on an unrelated subject to verify it's NOT touched
    const eees = v2.subjects.find((s) => s.id === 'eees')!
    eees.units[0].lastTouched = '2026-05-15'

    const res = migratePersistedData(v2, 2)
    expect(res.ok).toBe(true)
    if (!res.ok) return

    const mBcem = res.value.subjects.find((s) => s.id === 'bcem')!
    const mBme = res.value.subjects.find((s) => s.id === 'bme')!
    const mMaths2 = res.value.subjects.find((s) => s.id === 'maths-2')!
    const mEees = res.value.subjects.find((s) => s.id === 'eees')!

    // User-edited BCEM u1 kept; seeded u2-u5 moved to 2026-07-15
    expect(mBcem.units[0].lastTouched).toBe('2026-12-22')
    expect(mBcem.units.slice(1).every((u) => u.lastTouched === '2026-07-15')).toBe(true)
    // BME u1-u5 moved to 2026-07-15
    expect(mBme.units.every((u) => u.lastTouched === '2026-07-15')).toBe(true)
    // Maths 2 u1-u2 (Dec R1) untouched, u3-u5 moved to 2026-07-15, ticks unchanged
    expect(mMaths2.units[0].lastTouched).toBe('2026-12-15')
    expect(mMaths2.units[0].r1).toBe(true)
    expect(mMaths2.units.slice(2).every((u) => u.lastTouched === '2026-07-15')).toBe(true)
    expect(mMaths2.units.slice(2).every((u) => u.r1 === false)).toBe(true)
    // Unrelated subject untouched
    expect(mEees.units[0].lastTouched).toBe('2026-05-15')
  })

  beforeEach(() => {
    vi.resetModules()
  })

  it('reviseUnitToday resets clock without altering ticks and Undo restores the old date', async () => {
    const map = new Map<string, string>()
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => { map.set(k, v) },
      removeItem: (k: string) => { map.delete(k) },
      clear: () => map.clear(),
      key: () => null,
      get length() { return map.size },
    }
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: storage,
        matchMedia: () => ({ matches: false }),
        addEventListener: () => {},
        removeEventListener: () => {},
      },
      configurable: true,
    })

    const { useTrackerStore } = await import('../store/useTrackerStore')
    const beforeDate = useTrackerStore.getState().subjects.find((s) => s.id === 'bcem')!.units[0].lastTouched
    expect(beforeDate).toBe('2026-07-15')

    useTrackerStore.getState().reviseUnitToday('bcem', 'bcem-u1')
    const revised = useTrackerStore.getState().subjects.find((s) => s.id === 'bcem')!.units[0]
    expect(revised.lastTouched).toBe(getTodayLocal())
    expect(revised.r1).toBe(false)
    expect(revised.studied).toBe(true)
    expect(map.get(STORAGE_KEY)).toContain(getTodayLocal())

    useTrackerStore.getState().applyUndo()
    expect(useTrackerStore.getState().subjects.find((s) => s.id === 'bcem')!.units[0].lastTouched).toBe('2026-07-15')
  })
})
