import { describe, expect, it } from 'vitest'
import {
  formatNextRevisionLabel,
  getAutomaticUnitStatus,
  getSubjectRevisionSchedule,
  getUnitRevisionSchedule,
} from '../lib/revision-schedule'
import type { SubjectRecord, UnitRecord } from '../types/tracker'

function makeUnit(): UnitRecord {
  return {
    id: 'unit-1',
    name: 'Unit 1',
    studied: true,
    r1: false,
    r2: false,
    r3: false,
    r4: false,
    r5: false,
    pyqs: false,
    confidence: 'ok',
    lastTouched: '2026-12-01',
  }
}

function makeSubject(units: UnitRecord[]): SubjectRecord {
  return {
    id: 'subject-1',
    name: 'Subject',
    semester: 3,
    examDate: '2027-01-15',
    inEndSems: true,
    units,
  }
}

describe('automatic unit status', () => {
  it('maps unstudied, studied-only, revision, and all-five states', () => {
    const unit = makeUnit()
    unit.studied = false
    expect(getAutomaticUnitStatus(unit)).toBe('not-started')

    unit.studied = true
    expect(getAutomaticUnitStatus(unit)).toBe('weak')

    unit.r1 = true
    expect(getAutomaticUnitStatus(unit)).toBe('ok')

    unit.r2 = true
    unit.r3 = true
    unit.r4 = true
    unit.r5 = true
    expect(getAutomaticUnitStatus(unit)).toBe('strong')
  })
})

describe('spaced revision schedule', () => {
  it.each([
    ['Studied', [], 1, 'r1', '2026-12-02'],
    ['R1', ['r1'], 3, 'r2', '2026-12-04'],
    ['R2', ['r1', 'r2'], 5, 'r3', '2026-12-06'],
    ['R3', ['r1', 'r2', 'r3'], 7, 'r4', '2026-12-08'],
    ['R4', ['r1', 'r2', 'r3', 'r4'], 10, 'r5', '2026-12-11'],
  ] as const)(
    'schedules %s for %i days and advances to %s',
    (_stage, completed, intervalDays, nextRevision, expectedDate) => {
      const unit = makeUnit()
      for (const key of completed) unit[key] = true

      const before = JSON.stringify(unit)
      const schedule = getUnitRevisionSchedule(unit, '2026-12-01', '2027-01-15')

      expect(schedule.intervalDays).toBe(intervalDays)
      expect(schedule.nextRevision).toBe(nextRevision)
      expect(schedule.nextRevisionDate).toBe(expectedDate)
      expect(schedule.nextRevisionLabel).toBe(
        formatNextRevisionLabel(expectedDate, '2026-12-01'),
      )
      expect(schedule.nextStepActionLabel).toBe('Finish ' + nextRevision.toUpperCase())
      expect(JSON.stringify(unit)).toBe(before)
    },
  )

  it('caps a revision at the day before the subject exam', () => {
    const unit = makeUnit()
    unit.r1 = true
    unit.r2 = true
    unit.r3 = true
    unit.r4 = true
    unit.lastTouched = '2027-01-10'

    const schedule = getUnitRevisionSchedule(unit, '2027-01-10', '2027-01-15')

    expect(schedule.nextRevisionDate).toBe('2027-01-14')
    expect(schedule.nextRevisionLabel).toBe('14 Jan, in 4 days')
  })

  it('uses the default exam date and displays passed due dates as Today', () => {
    const unit = makeUnit()
    unit.r1 = true
    unit.r2 = true
    unit.r3 = true
    unit.r4 = true
    unit.lastTouched = '2027-01-10'

    const cappedByDefault = getUnitRevisionSchedule(
      unit,
      '2027-01-10',
      null,
      '2027-01-15',
    )
    expect(cappedByDefault.nextRevisionDate).toBe('2027-01-14')

    const pastExam = getUnitRevisionSchedule(
      unit,
      '2027-01-16',
      '2027-01-15',
    )
    expect(pastExam.nextRevisionDate).toBe('2027-01-14')
    expect(pastExam.daysUntilNextRevision).toBe(0)
    expect(pastExam.nextRevisionLabel).toBe('Today')
  })

  it('starts units with no valid last-touch date today', () => {
    const unit = makeUnit()
    unit.lastTouched = null

    const schedule = getUnitRevisionSchedule(unit, '2026-12-01', '2027-01-15')

    expect(schedule.nextRevisionDate).toBe('2026-12-02')
  })

  it('marks all five revisions Done and strong', () => {
    const unit = makeUnit()
    unit.r1 = true
    unit.r2 = true
    unit.r3 = true
    unit.r4 = true
    unit.r5 = true

    const schedule = getUnitRevisionSchedule(unit, '2026-12-01', '2027-01-15')

    expect(schedule.status).toBe('strong')
    expect(schedule.nextRevision).toBeNull()
    expect(schedule.nextRevisionDate).toBeNull()
    expect(schedule.nextRevisionLabel).toBe('Done')
    expect(schedule.nextStepActionLabel).toBe('Done')
    expect(schedule.isDone).toBe(true)
  })

  it('uses Today for unstudied work and picks the earliest date on a subject card', () => {
    const reviewed = makeUnit()
    const unstudied = makeUnit()
    unstudied.studied = false
    const unstudiedSchedule = getUnitRevisionSchedule(unstudied, '2026-12-01', '2027-01-15')
    expect(unstudiedSchedule.nextStepActionLabel).toBe('Mark studied')

    const summary = getSubjectRevisionSchedule(
      makeSubject([reviewed, unstudied]),
      '2026-12-01',
    )

    expect(summary.nextRevisionDate).toBe('2026-12-01')
    expect(summary.nextRevisionLabel).toBe('Today')
    expect(summary.remainingUnits).toBe(2)
    expect(summary.completedUnits).toBe(0)
  })

  it('shows Done for a subject when every unit has all five revisions', () => {
    const unit = makeUnit()
    unit.r1 = true
    unit.r2 = true
    unit.r3 = true
    unit.r4 = true
    unit.r5 = true

    const summary = getSubjectRevisionSchedule(makeSubject([unit]), '2026-12-01')

    expect(summary.nextRevisionDate).toBeNull()
    expect(summary.nextRevisionLabel).toBe('Done')
    expect(summary.remainingUnits).toBe(0)
    expect(summary.completedUnits).toBe(1)
  })
})
