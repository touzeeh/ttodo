import { describe, expect, it } from 'vitest'
import { createInitialSeedData } from '../data/seed'
import { migratePersistedData } from '../lib/schema'
import {
  buildEbbinghausCurveData,
  computeEbbinghausRetention,
  formatDateTimeCompact,
  formatRelativeSpan,
  formatRetentionPercent,
  getLiveAlertQueue,
  getNextRevisionDisplay,
  getNextRevisionStageForAction,
  getReadinessForecast,
  getStabilityDays,
  getStudyHeatmapData,
  getUnitRetentionMetrics,
  MS_PER_DAY,
  STAGE_STABILITY_DAYS,
} from '../utils/forgettingCurve'
import type { UnitRecord } from '../types/tracker'

function makeUnit(overrides: Partial<UnitRecord>): UnitRecord {
  return {
    id: 'u1',
    name: 'Unit 1',
    studied: false,
    r1: false,
    r2: false,
    r3: false,
    r4: false,
    r5: false,
    pyqs: false,
    confidence: 'ok',
    lastTouched: null,
    ...overrides,
  }
}

describe('Ebbinghaus forgetting curve engine', () => {
  it('computes exact exponential decay R(t) = 100 * exp(-t / S)', () => {
    expect(computeEbbinghausRetention(0, 3.5)).toBeCloseTo(100, 4)
    expect(computeEbbinghausRetention(3.5, 3.5)).toBeCloseTo(100 * Math.exp(-1), 4)
    // Negative elapsed time clamps cleanly to 100%
    expect(computeEbbinghausRetention(-5, 3.5)).toBe(100)
    // Zero / NaN stability never returns NaN or negatives
    expect(computeEbbinghausRetention(5, 0)).toBe(0)
    expect(computeEbbinghausRetention(Number.NaN, 3.5)).toBe(100)
    expect(computeEbbinghausRetention(5, Number.NaN)).toBe(0)
  })

  it('uses exact stability progression and +20% PYQs multiplier', () => {
    expect(STAGE_STABILITY_DAYS).toEqual({
      studied: 1.5,
      r1: 3.5,
      r2: 7.5,
      r3: 15,
      r4: 30,
      r5: 60,
    })
    expect(getStabilityDays('studied', false)).toBe(1.5)
    expect(getStabilityDays('studied', true)).toBeCloseTo(1.8, 4)
    expect(getStabilityDays('r5', true)).toBeCloseTo(72, 4)
  })

  it('handles Not started units cleanly and hits 60% exactly at projected60Ms', () => {
    const now = Date.UTC(2026, 11, 29, 12, 0, 0)
    const blank = getUnitRetentionMetrics(makeUnit({}), now)
    expect(blank.tier).toBe('not-started')
    expect(blank.retentionPercent).toBe(0)
    expect(blank.projected60Ms).toBeNull()

    const r2Unit = makeUnit({
      studied: true,
      r1: true,
      r2: true,
      pyqs: true,
      lastTouched: '2026-12-29',
      revisionLog: [
        { stage: 'studied', timestamp: now - 6 * MS_PER_DAY },
        { stage: 'r1', timestamp: now - 3 * MS_PER_DAY },
        { stage: 'r2', timestamp: now },
      ],
    })
    const m = getUnitRetentionMetrics(r2Unit, now)
    expect(m.retentionPercent).toBeCloseTo(100, 3)
    expect(m.tier).toBe('safe')
    expect(m.hasPyqBonus).toBe(true)
    expect(m.stabilityDays).toBeCloseTo(9, 4) // 7.5 * 1.2

    // Evaluate at exact projected60Ms -> must equal 60.0%
    const at60 = getUnitRetentionMetrics(r2Unit, m.projected60Ms!)
    expect(at60.retentionPercent).toBeCloseTo(60, 2)
  })

  it('builds sawtooth curve history spiking back to 100% on each revision', () => {
    const now = Date.UTC(2026, 11, 29, 12, 0, 0)
    const u = makeUnit({
      studied: true,
      r1: true,
      lastTouched: '2026-12-28',
      revisionLog: [
        { stage: 'studied', timestamp: now - 4 * MS_PER_DAY },
        { stage: 'r1', timestamp: now - 1 * MS_PER_DAY },
      ],
    })
    const curve = buildEbbinghausCurveData(u, now)!
    expect(curve).not.toBeNull()
    expect(curve.historyPoints.some((p) => p.isSpike && p.retention === 100)).toBe(true)
    expect(curve.forecastPoints.length).toBeGreaterThan(10)
    expect(curve.nowMs).toBe(now)
  })

  it('ranks live alert queue by retention weighted inversely by exam date', () => {
    const seed = createInitialSeedData('light')
    // Make Data Structures exam tomorrow vs OOPM far away
    seed.subjects[0].examDate = '2026-12-30'
    seed.subjects[2].examDate = '2027-02-15'
    const now = Date.UTC(2026, 11, 29, 12, 0, 0)
    const queue = getLiveAlertQueue(seed.subjects, seed.firstExamDate, now, '2026-12-29')
    expect(queue.items.length).toBe(41)
    expect(queue.criticalCount).toBeGreaterThan(0)
    // Imminent exam subject ranks ahead of distant exam subject with identical date/retention
    const dsIdx = queue.items.findIndex((i) => i.subjectId === 'data-structures')
    const oopmIdx = queue.items.findIndex((i) => i.subjectId === 'oopm')
    expect(dsIdx).toBeLessThan(oopmIdx)
  })

  it('migrates v3 data to v4 losslessly and calculates forecast and streaks', () => {
    const v3 = createInitialSeedData('light')
    // Strip revisionLog to simulate real v3 browser storage
    v3.subjects.forEach((s) => {
      s.units.forEach((u) => {
        delete u.revisionLog
        delete u.pyqsTimestamp
      })
    })
    const migrated = migratePersistedData(v3, 3)
    expect(migrated.ok).toBe(true)
    if (!migrated.ok) return
    const dsU1 = migrated.value.subjects[0].units[0]
    expect(dsU1.studied).toBe(true)
    expect(dsU1.lastTouched).toBe('2026-12-15')
    expect(dsU1.revisionLog?.length).toBe(1)

    const now = Date.UTC(2026, 11, 29, 12, 0, 0)
    const forecast = getReadinessForecast(migrated.value.subjects, '2027-01-15', '2026-12-29', now)
    expect(forecast.currentReadyPercent).toBe(24)
    expect(forecast.revisionsPerDayFor100).toBeGreaterThan(0)

    const heatmap = getStudyHeatmapData(migrated.value.subjects, '2026-12-29', 12)
    expect(heatmap.days).toHaveLength(84)
    expect(heatmap.longestStreak).toBeGreaterThanOrEqual(1)
  })

  it('never marks unstarted or dateless units as overdue and syncs Next revision with Crosses 60%', () => {
    const now = Date.UTC(2026, 11, 29, 12, 0, 0)
    const dateless = makeUnit({ studied: true, lastTouched: null, revisionLog: [] })
    const mDateless = getUnitRetentionMetrics(dateless, now)
    expect(mDateless.tier).toBe('not-started')
    expect(mDateless.overdueMs).toBe(0)
    expect(mDateless.lastTimestampMs).toBeNull()

    expect(formatRetentionPercent(0, false)).toBe('0%')
    expect(formatRetentionPercent(0.02, true)).toBe('< 1%')
    expect(formatRetentionPercent(62.4, true)).toBe('62%')

    const active = makeUnit({
      studied: true,
      r1: true,
      lastTouched: '2026-12-29',
      revisionLog: [
        { stage: 'studied', timestamp: now - 2 * MS_PER_DAY },
        { stage: 'r1', timestamp: now },
      ],
    })
    const m = getUnitRetentionMetrics(active, now)
    const display = getNextRevisionDisplay(active, now)
    expect(display.projectedLabel).toBe(formatDateTimeCompact(m.projected60Ms!))
    expect(display.label).toBe(display.projectedLabel)

    const seed = createInitialSeedData('light')
    seed.subjects[0].units[0] = dateless
    const q = getLiveAlertQueue(seed.subjects, seed.firstExamDate, now, '2026-12-29')
    expect(q.items.some((i) => i.subjectId === seed.subjects[0].id && i.unitId === dateless.id)).toBe(false)
  })

  it('logs custom revision timestamps, clamps future dates, updates history chronologically, and supports Undo', async () => {
    const { useTrackerStore } = await import('../store/useTrackerStore')
    useTrackerStore.getState().resetAllData()

    const now = Date.now()
    const twoDaysAgo = now - 2 * MS_PER_DAY
    const oneDayAgo = now - 1 * MS_PER_DAY

    // Log Studied at an exact past timestamp (2 days ago)
    useTrackerStore.getState().markUnitRevisedNow('data-structures', 'data-structures-u1', twoDaysAgo)
    let unit = useTrackerStore.getState().subjects[0].units[0]
    expect(unit.studied).toBe(true)
    expect(unit.revisionLog).toHaveLength(1)
    expect(unit.revisionLog![0].timestamp).toBe(twoDaysAgo)

    // Ebbinghaus retention reflects exact 2-day decay under S=1.5d
    const rAfter2d = getUnitRetentionMetrics(unit, now).retentionPercent
    expect(rAfter2d).toBeCloseTo(100 * Math.exp(-2 / 1.5), 1)

    // Undo restores unstudied unit cleanly
    useTrackerStore.getState().applyUndo()
    unit = useTrackerStore.getState().subjects[0].units[0]
    expect(unit.studied).toBe(false)

    // Re-log Studied 2d ago, then R1 with a future timestamp (must clamp to <= now)
    useTrackerStore.getState().markUnitRevisedNow('data-structures', 'data-structures-u1', twoDaysAgo)
    const futureTs = now + 5 * MS_PER_DAY
    useTrackerStore.getState().markUnitRevisedNow('data-structures', 'data-structures-u1', futureTs)
    unit = useTrackerStore.getState().subjects[0].units[0]
    expect(unit.r1).toBe(true)
    expect(unit.revisionLog![1].timestamp).toBeLessThanOrEqual(Date.now())

    // Edit R1 timestamp to 1 day ago and verify retention recalculates + Undo restores
    useTrackerStore.getState().updateRevisionEventTimestamp('data-structures', 'data-structures-u1', 1, oneDayAgo)
    unit = useTrackerStore.getState().subjects[0].units[0]
    expect(unit.revisionLog![1].timestamp).toBe(oneDayAgo)
    expect(getUnitRetentionMetrics(unit, now).retentionPercent).toBeCloseTo(100 * Math.exp(-1 / 3.5), 1)

    useTrackerStore.getState().applyUndo()
    unit = useTrackerStore.getState().subjects[0].units[0]
    expect(unit.revisionLog![1].timestamp).toBeGreaterThan(oneDayAgo)
  })

  it('deletes duplicate or stage revisions, recalculates stability & curve accurately, and supports full Undo', async () => {
    const { useTrackerStore } = await import('../store/useTrackerStore')
    useTrackerStore.getState().resetAllData()

    const now = Date.now()
    const tStudied = now - 5 * MS_PER_DAY
    const tR1 = now - 3 * MS_PER_DAY
    const tR2a = now - 1 * MS_PER_DAY
    const tR2b = now - 2 * 3_600_000

    useTrackerStore.getState().markUnitRevisedNow('data-structures', 'data-structures-u1', tStudied)
    useTrackerStore.getState().markUnitRevisedNow('data-structures', 'data-structures-u1', tR1)
    useTrackerStore.getState().markUnitRevisedNow('data-structures', 'data-structures-u1', tR2a)
    useTrackerStore.getState().reviseUnitToday('data-structures', 'data-structures-u1', tR2b)

    let unit = useTrackerStore.getState().subjects[0].units[0]
    expect(unit.revisionLog).toHaveLength(4)
    expect(getUnitRetentionMetrics(unit, now).stabilityDays).toBe(7.5)

    // 1. Delete duplicate R2 entry -> keeps R2 true, rolls curve back to tR2a (1 day ago)
    useTrackerStore.getState().deleteRevisionEvent('data-structures', 'data-structures-u1', 3)
    unit = useTrackerStore.getState().subjects[0].units[0]
    expect(unit.r2).toBe(true)
    expect(unit.revisionLog).toHaveLength(3)
    expect(getUnitRetentionMetrics(unit, now).retentionPercent).toBeCloseTo(100 * Math.exp(-1 / 7.5), 1)

    // 2. Delete the only R2 entry -> clears R2, drops stability back to R1 (3.5d)
    useTrackerStore.getState().deleteRevisionEvent('data-structures', 'data-structures-u1', 2)
    unit = useTrackerStore.getState().subjects[0].units[0]
    expect(unit.r2).toBe(false)
    expect(unit.r1).toBe(true)
    expect(unit.revisionLog).toHaveLength(2)
    expect(getUnitRetentionMetrics(unit, now).stabilityDays).toBe(3.5)
    expect(getUnitRetentionMetrics(unit, now).retentionPercent).toBeCloseTo(100 * Math.exp(-3 / 3.5), 1)

    // Undo restores R2, exact revision log, and 7.5d stability
    useTrackerStore.getState().applyUndo()
    unit = useTrackerStore.getState().subjects[0].units[0]
    expect(unit.r2).toBe(true)
    expect(unit.revisionLog).toHaveLength(3)
    expect(getUnitRetentionMetrics(unit, now).stabilityDays).toBe(7.5)

    // 3. Delete sole Studied entry -> cascades to unstudied (clears R1, R2, lastTouched) + Undo restores all
    useTrackerStore.getState().deleteRevisionEvent('data-structures', 'data-structures-u1', 0)
    unit = useTrackerStore.getState().subjects[0].units[0]
    expect(unit.studied).toBe(false)
    expect(unit.r1).toBe(false)
    expect(unit.r2).toBe(false)
    expect(unit.lastTouched).toBeNull()
    expect(unit.revisionLog).toHaveLength(0)

    useTrackerStore.getState().applyUndo()
    unit = useTrackerStore.getState().subjects[0].units[0]
    expect(unit.studied).toBe(true)
    expect(unit.r2).toBe(true)
    expect(unit.revisionLog).toHaveLength(3)
  })

  it('keeps relative spans, next-action stage preview, stale-clock curve clamping, and untick lastTouched exact', async () => {
    // 1. Exact relative spans (no "0d 23h" or "0h ago" rounding glitches)
    expect(formatRelativeSpan(15_000)).toBe('< 1m')
    expect(formatRelativeSpan(4 * 60_000)).toBe('4m')
    expect(formatRelativeSpan(18 * 3_600_000 + 23 * 60_000)).toBe('18h 23m')
    expect(formatRelativeSpan(23 * 3_600_000 + 40 * 60_000)).toBe('23h 40m')
    expect(formatRelativeSpan(2 * MS_PER_DAY + 3 * 3_600_000)).toBe('2d 3h')

    // 2. Popover preview stage matches the stage markUnitRevisedNow actually saves next
    expect(getNextRevisionStageForAction(makeUnit({}))).toBe('studied')
    expect(getNextRevisionStageForAction(makeUnit({ studied: true }))).toBe('r1')
    expect(getNextRevisionStageForAction(makeUnit({ studied: true, r1: true }))).toBe('r2')
    expect(getNextRevisionStageForAction(makeUnit({ studied: true, r1: true, r2: true, r3: true, r4: true, r5: true }))).toBe('r5')

    const seed = createInitialSeedData('light')
    const queue = getLiveAlertQueue(seed.subjects, seed.firstExamDate, Date.now(), '2026-12-31')
    const bcemU1 = queue.items.find((i) => i.subjectId === 'bcem' && i.unitId === 'bcem-u1')
    expect(bcemU1?.nextStage).toBe('r1')

    // 3. Stale nowMs older than last revision still clamps curve nowMs >= last event
    const eventMs = Date.UTC(2026, 11, 31, 8, 10, 45)
    const staleNowMs = Date.UTC(2026, 11, 31, 8, 10, 0)
    const freshUnit = makeUnit({
      studied: true,
      lastTouched: '2026-12-31',
      revisionLog: [{ stage: 'studied', timestamp: eventMs }],
    })
    const curve = buildEbbinghausCurveData(freshUnit, staleNowMs)!
    expect(curve.nowMs).toBe(eventMs)
    expect(curve.nowRetention).toBe(100)

    // 4. toggleTick checking R1 uses exact Date.now(), unticking R1 reverts lastTouched to Studied date, Undo restores exact R1
    const { useTrackerStore } = await import('../store/useTrackerStore')
    useTrackerStore.getState().replaceAllData(createInitialSeedData('light'))
    const before = Date.now()
    useTrackerStore.getState().toggleTick('data-structures', 'data-structures-u1', 'r1')
    const after = Date.now()
    let dsU1 = useTrackerStore.getState().subjects[0].units[0]
    const r1Entry = dsU1.revisionLog!.find((e) => e.stage === 'r1')!
    expect(r1Entry.timestamp).toBeGreaterThanOrEqual(before)
    expect(r1Entry.timestamp).toBeLessThanOrEqual(after)

    // Untick R1 -> lastTouched MUST revert cleanly back to seeded 2026-12-15!
    useTrackerStore.getState().toggleTick('data-structures', 'data-structures-u1', 'r1')
    dsU1 = useTrackerStore.getState().subjects[0].units[0]
    expect(dsU1.r1).toBe(false)
    expect(dsU1.lastTouched).toBe('2026-12-15')

    // Undo restores exact R1 timestamp and today's lastTouched
    useTrackerStore.getState().applyUndo()
    dsU1 = useTrackerStore.getState().subjects[0].units[0]
    expect(dsU1.r1).toBe(true)
    expect(dsU1.revisionLog!.find((e) => e.stage === 'r1')!.timestamp).toBe(r1Entry.timestamp)
  })
})
