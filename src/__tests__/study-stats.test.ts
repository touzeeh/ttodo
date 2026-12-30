import { describe, expect, it } from 'vitest'
import { createInitialSeedData } from '../data/seed'
import { buildStudyChecklistCsv, getDailyStudySummary } from '../lib/study-stats'
import { MS_PER_DAY } from '../utils/forgettingCurve'

describe('study-stats', () => {
  it('computes revisedToday, currentStreak, longestStreak, and 7-day cadence accurately', () => {
    const seed = createInitialSeedData('light')
    const base = new Date(2026, 11, 30, 10, 0, 0, 0).getTime()
    seed.subjects[0].units[0] = {
      ...seed.subjects[0].units[0],
      studied: true,
      r1: true,
      r2: true,
      revisionLog: [
        { stage: 'studied', timestamp: base - 2 * MS_PER_DAY },
        { stage: 'r1', timestamp: base - 1 * MS_PER_DAY },
        { stage: 'r2', timestamp: base },
      ],
    }
    seed.subjects[0].units[1] = {
      ...seed.subjects[0].units[1],
      studied: true,
      revisionLog: [{ stage: 'studied', timestamp: base }],
    }

    const summary = getDailyStudySummary(seed.subjects, '2026-12-30', 5)
    expect(summary.revisedToday).toBe(2)
    expect(summary.goalPercent).toBe(40)
    expect(summary.currentStreak).toBe(3)
    expect(summary.longestStreak).toBeGreaterThanOrEqual(3)
    expect(summary.last7Days).toHaveLength(7)
    expect(summary.last7Days[6]).toEqual({ date: '2026-12-30', count: 2 })
  })

  it('builds valid CSV checklist including unit notes', () => {
    const seed = createInitialSeedData('light')
    seed.subjects[0].units[0].notes = 'Revise "AVL" rotations, balance factor'
    const csv = buildStudyChecklistCsv([seed.subjects[0]], Date.now())
    expect(csv.split('\n')[0]).toBe('Semester,Subject,Unit,Stage,Retention,Next revision,Exam date,In end-sems,Notes')
    expect(csv).toContain('""AVL"" rotations, balance factor')
  })
})
