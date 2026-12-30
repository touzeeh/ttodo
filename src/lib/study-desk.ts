import type { SubjectRecord, UnitRecord } from '../types/tracker'
import { getUnitRetentionMetrics } from '../utils/forgettingCurve'

export type MemoryZoneKey = 'red' | 'blue' | 'green' | 'idle'

export interface StackZoneSummary {
  zone: MemoryZoneKey
  label: string
  edgeColor: string
}

export const ZONE_META: Record<MemoryZoneKey, { label: string; edgeColor: string }> = {
  red: { label: 'Red', edgeColor: '#DC2626' },
  blue: { label: 'Blue', edgeColor: '#2563EB' },
  green: { label: 'Green', edgeColor: '#16A34A' },
  idle: { label: 'Unstudied', edgeColor: '#B3A795' },
}

export function getUnitStageHeight(unit: UnitRecord): number {
  if (!unit.studied) return 0
  if (unit.r5) return 6
  if (unit.r4) return 5
  if (unit.r3) return 4
  if (unit.r2) return 3
  if (unit.r1) return 2
  return 1
}

export function getUnitMemoryZone(unit: UnitRecord, nowMs: number): MemoryZoneKey {
  const m = getUnitRetentionMetrics(unit, nowMs)
  if (m.tier === 'critical') return 'red'
  if (m.tier === 'due-soon') return 'blue'
  if (m.tier === 'safe') return 'green'
  return 'idle'
}

export function getSubjectZoneSummary(
  subject: SubjectRecord,
  nowMs: number,
): StackZoneSummary {
  let hasRed = false
  let hasBlue = false
  let hasGreen = false
  for (const unit of subject.units) {
    const z = getUnitMemoryZone(unit, nowMs)
    if (z === 'red') hasRed = true
    else if (z === 'blue') hasBlue = true
    else if (z === 'green') hasGreen = true
  }
  const zone: MemoryZoneKey = hasRed
    ? 'red'
    : hasBlue
      ? 'blue'
      : hasGreen
        ? 'green'
        : 'idle'
  return { zone, ...ZONE_META[zone] }
}
