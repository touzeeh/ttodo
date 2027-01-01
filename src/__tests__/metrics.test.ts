import { describe, expect, it } from 'vitest'
import { createInitialSeedData } from '../data/seed'
import {
  daysBetween,
  formatDateDMY,
  formatLastTouched,
  getBackupStatus,
  getFreshnessOpacity,
  getTodayLocal,
  isValidIsoDate,
  parseDateDMY,
} from '../lib/dates'
import {
  countFilterMatches,
  getCascadeClearColumns,
  getCountdownInfo,
  getOverallProgress,
  getSemesterProgress,
  getStudyNext,
  getSubjectProgress,
  isCellUnlocked,
  unitMatchesFilter,
} from '../lib/metrics'

const TODAY = '2026-12-28'

describe('dates & IST local boundary', () => {
  it('validates ISO calendar dates including leap years', () => {
    expect(isValidIsoDate('2026-12-28')).toBe(true)
    expect(isValidIsoDate('2028-02-29')).toBe(true)
    expect(isValidIsoDate('2026-02-29')).toBe(false)
    expect(isValidIsoDate('2026-13-01')).toBe(false)
    expect(isValidIsoDate('28-12-2026')).toBe(false)
  })

  it('uses local calendar components (handles 00:00–05:30 IST without rolling back to UTC yesterday)', () => {
    // Construct local Dates explicitly representing 00:01 and 05:29 local time
    const justAfterMidnight = new Date(2027, 0, 15, 0, 1, 0)
    const beforeFiveThirty = new Date(2027, 0, 15, 5, 29, 0)
    expect(getTodayLocal(justAfterMidnight)).toBe('2027-01-15')
    expect(getTodayLocal(beforeFiveThirty)).toBe('2027-01-15')
  })

  it('computes freshness opacity curve (full days 0–3, linear to 60% by day 14)', () => {
    expect(getFreshnessOpacity(null, TODAY)).toBe(0)
    expect(getFreshnessOpacity('2026-12-28', TODAY)).toBe(1)
    expect(getFreshnessOpacity('2026-12-25', TODAY)).toBe(1) // day 3
    expect(getFreshnessOpacity('2026-12-14', TODAY)).toBe(0.6) // day 14
    expect(getFreshnessOpacity('2026-05-15', TODAY)).toBe(0.6) // long ago
    const mid = getFreshnessOpacity('2026-12-20', TODAY) // day 8
    expect(mid).toBeGreaterThan(0.6)
    expect(mid).toBeLessThan(1)
    expect(getFreshnessOpacity('2026-12-15', TODAY)).toBeCloseTo(0.636, 2)
  })

  it('formats and parses dd/mm/yyyy exam dates strictly', () => {
    expect(formatDateDMY('2027-01-15')).toBe('15/01/2027')
    expect(formatDateDMY(null)).toBe('')
    expect(parseDateDMY('15/01/2027')).toBe('2027-01-15')
    expect(parseDateDMY('29/02/2028')).toBe('2028-02-29')
    expect(parseDateDMY('29/02/2026')).toBeNull()
    expect(parseDateDMY('32/01/2027')).toBeNull()
    expect(parseDateDMY('2027-01-15')).toBeNull()
  })

  it('computes daysBetween and backup reminder status', () => {
    expect(daysBetween('2026-12-28', '2027-01-15')).toBe(18)
    expect(getBackupStatus(null, TODAY)).toEqual({
      label: 'Last backup: Never',
      daysAgo: null,
      needsReminder: false,
    })
    const sameDay = new Date(2026, 11, 28, 0, 5, 0).toISOString()
    expect(getBackupStatus(sameDay, TODAY).label).toBe('Last backup: Today')
    expect(getBackupStatus(sameDay, TODAY).needsReminder).toBe(false)

    const sixDaysAgo = new Date(2026, 11, 22, 10, 0, 0).toISOString()
    expect(getBackupStatus(sixDaysAgo, TODAY).daysAgo).toBe(6)
    expect(getBackupStatus(sixDaysAgo, TODAY).needsReminder).toBe(false)

    const sevenDaysAgo = new Date(2026, 11, 21, 10, 0, 0).toISOString()
    expect(getBackupStatus(sevenDaysAgo, TODAY).label).toBe('Last backup: 7 days ago')
    expect(getBackupStatus(sevenDaysAgo, TODAY).needsReminder).toBe(true)

    const oneDayAgo = new Date(2026, 11, 27, 23, 55, 0).toISOString()
    expect(getBackupStatus(oneDayAgo, TODAY).label).toBe('Last backup: 1 day ago')
  })

  it('formats lastTouched cleanly', () => {
    expect(formatLastTouched(null, TODAY).primary).toBe('Never')
    expect(formatLastTouched('2026-12-28', TODAY).primary).toBe('Today')
    expect(formatLastTouched('2026-12-27', TODAY).primary).toBe('Yesterday')
    expect(formatLastTouched('2026-12-15', TODAY).primary).toBe('13d ago')
  })
})

describe('seed data, unlock rules, percentages, and priorities', () => {
  it('matches exact starting data counts (41 studied, 48 ticks, 16% ready across 6 visible stages, 14% mastery)', () => {
    const seed = createInitialSeedData('light')
    const overall = getOverallProgress(seed.subjects)
    const sem3 = getSemesterProgress(seed.subjects, 3)
    const sem2 = getSemesterProgress(seed.subjects, 2)

    expect(seed.subjects).toHaveLength(10)
    expect(overall.unitCount).toBe(50)
    expect(overall.studiedUnits).toBe(41)
    expect(overall.examReadyTotal).toBe(300)
    expect(overall.examReadyDone).toBe(48)
    expect(overall.examReadyPercent).toBe(16)
    expect(overall.masteryDone).toBe(48)
    expect(overall.masteryPercent).toBe(14)
    expect(sem3.studiedUnits).toBe(16)
    expect(sem3.examReadyPercent).toBe(11)
    expect(sem2.studiedUnits).toBe(25)
    expect(sem2.examReadyPercent).toBe(21)

    const byId = Object.fromEntries(seed.subjects.map((s) => [s.id, s]))
    expect(getSubjectProgress(byId['data-structures']).examReadyPercent).toBe(7)
    expect(getSubjectProgress(byId['discrete-maths']).examReadyPercent).toBe(10)
    expect(getSubjectProgress(byId['oopm']).examReadyPercent).toBe(17)
    expect(getSubjectProgress(byId['digital-system']).examReadyPercent).toBe(3)
    expect(getSubjectProgress(byId['eees']).examReadyPercent).toBe(17)
    expect(getSubjectProgress(byId['bcem']).examReadyPercent).toBe(17)
    expect(getSubjectProgress(byId['maths-2']).examReadyPercent).toBe(23)
    expect(getSubjectProgress(byId['engineering-physics']).examReadyPercent).toBe(33)
    expect(getSubjectProgress(byId['engineering-physics']).masteryPercent).toBe(29)
    expect(getSubjectProgress(byId['bme']).examReadyPercent).toBe(17)
    expect(getSubjectProgress(byId['bce']).examReadyPercent).toBe(17)
    expect(byId['bce'].units.every((u) => u.confidence === 'strong')).toBe(true)
    expect(byId['bcem'].units[0].lastTouched).toBe('2026-07-15')
    expect(byId['maths-2'].units[0].lastTouched).toBe('2026-12-15')
    expect(byId['maths-2'].units[2].lastTouched).toBe('2026-07-15')
    expect(byId['engineering-physics'].units[0].lastTouched).toBe('2026-12-05')
  })

  it('reaches exact 100% only when Studied + R1–R5 are all complete and never rounds 299/300 to 100%', () => {
    const seed = createInitialSeedData('light')
    const ds = seed.subjects[0]
    // Complete all 6 visible stages (Studied + R1..R5, pyqs stays false) on 1 unit => 17,33,50,67,83,100
    const singleUnit = {
      ...ds.units[0],
      studied: false,
      r1: false,
      r2: false,
      r3: false,
      r4: false,
      r5: false,
      pyqs: false,
    }
    const dsSingle = { ...ds, units: [singleUnit] }
    expect(getSubjectProgress(dsSingle).examReadyPercent).toBe(0)
    singleUnit.studied = true
    expect(getSubjectProgress(dsSingle).examReadyPercent).toBe(17)
    singleUnit.r1 = true
    expect(getSubjectProgress(dsSingle).examReadyPercent).toBe(33)
    singleUnit.r2 = true
    expect(getSubjectProgress(dsSingle).examReadyPercent).toBe(50)
    singleUnit.r3 = true
    expect(getSubjectProgress(dsSingle).examReadyPercent).toBe(67)
    singleUnit.r4 = true
    expect(getSubjectProgress(dsSingle).examReadyPercent).toBe(83)
    singleUnit.r5 = true
    expect(getSubjectProgress(dsSingle).examReadyPercent).toBe(100)

    // Complete all 50 units (300/300) => 100%, with 1 single R5 missing (299/300) => 99% (never fake 100%)
    const allComplete = seed.subjects.map((s) => ({
      ...s,
      units: s.units.map((u) => ({
        ...u,
        studied: true,
        r1: true,
        r2: true,
        r3: true,
        r4: true,
        r5: true,
        pyqs: false,
      })),
    }))
    expect(getOverallProgress(allComplete).examReadyPercent).toBe(100)
    expect(getSubjectProgress(allComplete[0]).examReadyPercent).toBe(100)

    allComplete[9].units[4].r5 = false
    const almostDone = getOverallProgress(allComplete)
    expect(almostDone.examReadyDone).toBe(299)
    expect(almostDone.examReadyTotal).toBe(300)
    expect(almostDone.examReadyPercent).toBe(99)
  })

  it('handles 0-unit subjects without NaN', () => {
    const seed = createInitialSeedData('light')
    const ds = seed.subjects.find((s) => s.id === 'data-structures')!
    ds.units = []
    expect(getSubjectProgress(ds)).toEqual({
      examReadyDone: 0,
      examReadyTotal: 0,
      examReadyPercent: 0,
      masteryDone: 0,
      masteryTotal: 0,
      masteryPercent: 0,
      unitCount: 0,
      studiedUnits: 0,
    })
  })

  it('enforces sequential unlock rules and cascade clearing', () => {
    const seed = createInitialSeedData('light')
    const u = seed.subjects[0].units[0] // studied=true, r1..r5=false, pyqs=false
    expect(isCellUnlocked(u, 'studied')).toBe(true)
    expect(isCellUnlocked(u, 'r1')).toBe(true)
    expect(isCellUnlocked(u, 'pyqs')).toBe(true)
    expect(isCellUnlocked(u, 'r2')).toBe(false)
    expect(isCellUnlocked(u, 'r5')).toBe(false)

    u.r1 = true
    expect(isCellUnlocked(u, 'r2')).toBe(true)
    expect(isCellUnlocked(u, 'r3')).toBe(false)

    expect(getCascadeClearColumns('studied')).toEqual([
      'studied',
      'r1',
      'r2',
      'r3',
      'r4',
      'r5',
      'pyqs',
    ])
    expect(getCascadeClearColumns('r1')).toEqual(['r1', 'r2', 'r3', 'r4', 'r5'])
    expect(getCascadeClearColumns('r3')).toEqual(['r3', 'r4', 'r5'])
    expect(getCascadeClearColumns('pyqs')).toEqual(['pyqs'])
  })

  it('prioritizes Study next, spreads ties across subjects, and handles exam day/passed/excluded', () => {
    const seed = createInitialSeedData('light')

    // On fresh seed, Tier 1 (never studied) spreads across 3 distinct subjects
    const spread = getStudyNext(seed.subjects, TODAY, 3)
    expect(new Set(spread.map((i) => i.subjectId)).size).toBe(3)
    expect(spread.map((i) => i.subjectId)).toEqual([
      'data-structures',
      'discrete-maths',
      'digital-system',
    ])

    // Urgent exam within 3 days wins over everything
    const bme = seed.subjects.find((s) => s.id === 'bme')!
    bme.examDate = '2026-12-30' // 2 days left
    const next = getStudyNext(seed.subjects, TODAY, 3)
    expect(next[0].subjectId).toBe('bme')
    expect(next[0].examUrgentRed).toBe(true)

    // Exam day (0 days left)
    bme.examDate = TODAY
    const examDayCd = getCountdownInfo(seed.subjects, seed.firstExamDate, TODAY)
    expect(examDayCd.daysLeft).toBe(0)
    expect(examDayCd.isUrgent).toBe(true)
    expect(getStudyNext(seed.subjects, TODAY, 3)[0].reason).toBe('Exam today')

    // Passed exam is skipped from Study next
    bme.examDate = '2026-12-20'
    expect(getStudyNext(seed.subjects, TODAY, 3).some((i) => i.subjectId === 'bme')).toBe(false)

    // Weak beats longest untouched when all units are studied; oldest ties spread across subjects
    const allStudied = createInitialSeedData('light').subjects.map((s) => ({
      ...s,
      units: s.units.map((u) => ({
        ...u,
        studied: true,
        lastTouched: u.lastTouched ?? '2026-12-20',
      })),
    }))
    allStudied.find((s) => s.id === 'oopm')!.units[1].confidence = 'weak'
    const weakFirst = getStudyNext(allStudied, TODAY, 3)
    expect(weakFirst[0].subjectId).toBe('oopm')
    expect(weakFirst[0].unitId).toBe('oopm-u2')
    expect(weakFirst[1].subjectId).toBe('bcem') // May 2026 oldest
    expect(weakFirst[2].subjectId).toBe('maths-2') // distinct subject tie spread

    // All subjects switched off
    const noneActive = seed.subjects.map((s) => ({ ...s, inEndSems: false }))
    expect(getCountdownInfo(noneActive, seed.firstExamDate, TODAY).allExcluded).toBe(true)
    expect(getStudyNext(noneActive, TODAY, 3)).toHaveLength(0)

    // All active subjects have explicit past exam dates
    const allPassed = seed.subjects.map((s) => ({ ...s, examDate: '2026-12-10' }))
    const passedCd = getCountdownInfo(allPassed, seed.firstExamDate, TODAY)
    expect(passedCd.label).toBe('All exams passed')
    expect(passedCd.isPast).toBe(true)
    expect(passedCd.isUrgent).toBe(false)
    expect(getStudyNext(allPassed, TODAY, 3)).toHaveLength(0)

    // Fallback firstExamDate passed
    const fallbackPast = getCountdownInfo(seed.subjects.map((s) => ({ ...s, examDate: null })), '2026-12-20', TODAY)
    expect(fallbackPast.isPast).toBe(true)
    expect(fallbackPast.isUrgent).toBe(false)
    expect(fallbackPast.daysLeft).toBe(-8)
  })

  it('filters units accurately', () => {
    const seed = createInitialSeedData('light')
    const counts = countFilterMatches(seed.subjects, TODAY)
    expect(counts.all).toBe(50)
    expect(counts['not-started']).toBe(9)
    expect(counts.weak).toBe(0)
    expect(counts['untouched-7']).toBe(41)

    const dsU3 = seed.subjects[0].units[2]
    expect(unitMatchesFilter(dsU3, 'not-started', TODAY)).toBe(true)
    expect(unitMatchesFilter(dsU3, 'untouched-7', TODAY)).toBe(false)
  })
})
