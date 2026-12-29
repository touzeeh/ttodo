import {
  DEFAULT_FIRST_EXAM_DATE,
  type ConfidenceLevel,
  type PersistedData,
  type SubjectRecord,
  type ThemeMode,
  type UnitRecord,
} from '../types/tracker'
import { synthesizeRevisionLogForUnit } from '../utils/forgettingCurve'

const MID_DEC_2026 = '2026-12-15'
const EARLY_DEC_2026 = '2026-12-05'
const JULY_2026 = '2026-07-15'

interface UnitSeedConfig {
  studied?: number[]
  r1?: number[]
  r2?: number[]
  r3?: number[]
  r4?: number[]
  r5?: number[]
  pyqs?: number[]
  confidence?: ConfidenceLevel
  dateForUnit?: (unitNumber: number, studied: boolean, r1: boolean) => string | null
}

function makeUnits(subjectId: string, config: UnitSeedConfig = {}): UnitRecord[] {
  const studiedSet = new Set(config.studied ?? [])
  const r1Set = new Set(config.r1 ?? [])
  const r2Set = new Set(config.r2 ?? [])
  const r3Set = new Set(config.r3 ?? [])
  const r4Set = new Set(config.r4 ?? [])
  const r5Set = new Set(config.r5 ?? [])
  const pyqsSet = new Set(config.pyqs ?? [])

  return [1, 2, 3, 4, 5].map((num) => {
    const studied = studiedSet.has(num)
    const r1 = studied && r1Set.has(num)
    const r2 = r1 && r2Set.has(num)
    const r3 = r2 && r3Set.has(num)
    const r4 = r3 && r4Set.has(num)
    const r5 = r4 && r5Set.has(num)
    const pyqs = studied && pyqsSet.has(num)
    const touched = studied || r1 || r2 || r3 || r4 || r5 || pyqs

    const lastTouched = config.dateForUnit
      ? config.dateForUnit(num, studied, r1)
      : touched
        ? MID_DEC_2026
        : null

    const baseUnit: UnitRecord = {
      id: `${subjectId}-u${num}`,
      name: `Unit ${num}`,
      studied,
      r1,
      r2,
      r3,
      r4,
      r5,
      pyqs,
      confidence: config.confidence ?? 'ok',
      lastTouched,
    }
    return {
      ...baseUnit,
      revisionLog: synthesizeRevisionLogForUnit(baseUnit),
      pyqsTimestamp: null,
    }
  })
}

export function detectPreferredTheme(): ThemeMode {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
  }
  return 'light'
}

export const SUBJECT_BLUEPRINTS: ReadonlyArray<{
  id: string
  name: string
  semester: 2 | 3
}> = [
  { id: 'data-structures', name: 'Data Structures', semester: 3 },
  { id: 'discrete-maths', name: 'Discrete Maths', semester: 3 },
  { id: 'oopm', name: 'OOPM', semester: 3 },
  { id: 'digital-system', name: 'Digital System', semester: 3 },
  { id: 'eees', name: 'EEES', semester: 3 },
  { id: 'bcem', name: 'BCEM', semester: 2 },
  { id: 'maths-2', name: 'Maths 2', semester: 2 },
  { id: 'engineering-physics', name: 'Engineering Physics', semester: 2 },
  { id: 'bme', name: 'BME', semester: 2 },
  { id: 'bce', name: 'BCE', semester: 2 },
] as const

/**
 * First-visit starting data matching the user's exact revision log:
 * - Data Structures: units 1-2 studied (mid-Dec 2026)
 * - Discrete Maths: units 1, 2, 4 studied (mid-Dec 2026)
 * - OOPM: units 1-5 studied (mid-Dec 2026)
 * - Digital System: unit 5 studied (mid-Dec 2026)
 * - EEES: units 1-5 studied (mid-Dec 2026)
 * - BCE: units 1-5 studied, Strong (mid-Dec 2026)
 * - BCEM, BME: units 1-5 studied (15 July 2026, day assumed)
 * - Maths 2: units 1-5 studied (15 July 2026), R1 done for units 1-2 (mid-Dec 2026)
 * - Engineering Physics: units 1-5 studied, R1 done for all (early Dec 2026)
 */
export function createInitialSeedData(theme?: ThemeMode): PersistedData {
  const subjects: SubjectRecord[] = [
    {
      id: 'data-structures',
      name: 'Data Structures',
      semester: 3,
      examDate: null,
      inEndSems: true,
      units: makeUnits('data-structures', { studied: [1, 2] }),
    },
    {
      id: 'discrete-maths',
      name: 'Discrete Maths',
      semester: 3,
      examDate: null,
      inEndSems: true,
      units: makeUnits('discrete-maths', { studied: [1, 2, 4] }),
    },
    {
      id: 'oopm',
      name: 'OOPM',
      semester: 3,
      examDate: null,
      inEndSems: true,
      units: makeUnits('oopm', { studied: [1, 2, 3, 4, 5] }),
    },
    {
      id: 'digital-system',
      name: 'Digital System',
      semester: 3,
      examDate: null,
      inEndSems: true,
      units: makeUnits('digital-system', { studied: [5] }),
    },
    {
      id: 'eees',
      name: 'EEES',
      semester: 3,
      examDate: null,
      inEndSems: true,
      units: makeUnits('eees', { studied: [1, 2, 3, 4, 5] }),
    },
    {
      id: 'bcem',
      name: 'BCEM',
      semester: 2,
      examDate: null,
      inEndSems: true,
      units: makeUnits('bcem', {
        studied: [1, 2, 3, 4, 5],
        dateForUnit: () => JULY_2026,
      }),
    },
    {
      id: 'maths-2',
      name: 'Maths 2',
      semester: 2,
      examDate: null,
      inEndSems: true,
      units: makeUnits('maths-2', {
        studied: [1, 2, 3, 4, 5],
        r1: [1, 2],
        dateForUnit: (_num, _studied, r1) => (r1 ? MID_DEC_2026 : JULY_2026),
      }),
    },
    {
      id: 'engineering-physics',
      name: 'Engineering Physics',
      semester: 2,
      examDate: null,
      inEndSems: true,
      units: makeUnits('engineering-physics', {
        studied: [1, 2, 3, 4, 5],
        r1: [1, 2, 3, 4, 5],
        dateForUnit: () => EARLY_DEC_2026,
      }),
    },
    {
      id: 'bme',
      name: 'BME',
      semester: 2,
      examDate: null,
      inEndSems: true,
      units: makeUnits('bme', {
        studied: [1, 2, 3, 4, 5],
        dateForUnit: () => JULY_2026,
      }),
    },
    {
      id: 'bce',
      name: 'BCE',
      semester: 2,
      examDate: null,
      inEndSems: true,
      units: makeUnits('bce', {
        studied: [1, 2, 3, 4, 5],
        confidence: 'strong',
      }),
    },
  ]

  return {
    firstExamDate: DEFAULT_FIRST_EXAM_DATE,
    subjects,
    theme: theme ?? detectPreferredTheme(),
    lastSavedAt: null,
    lastBackupAt: null,
  }
}

/**
 * Clean blank state used when the user confirms "RESET".
 * Keeps the 10 subjects with 5 untouched units each.
 */
export function createBlankResetData(
  theme: ThemeMode,
  lastBackupAt: string | null = null,
): PersistedData {
  return {
    firstExamDate: DEFAULT_FIRST_EXAM_DATE,
    subjects: SUBJECT_BLUEPRINTS.map((bp) => ({
      id: bp.id,
      name: bp.name,
      semester: bp.semester,
      examDate: null,
      inEndSems: true,
      units: makeUnits(bp.id),
    })),
    theme,
    lastSavedAt: new Date().toISOString(),
    lastBackupAt,
  }
}
