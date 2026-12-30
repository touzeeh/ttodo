import {
  BACKUP_APP_ID,
  DEFAULT_FIRST_EXAM_DATE,
  SCHEMA_VERSION,
  TICK_COLUMNS,
  type BackupEnvelope,
  type ConfidenceLevel,
  type PersistedData,
  type SemesterNumber,
  type SubjectRecord,
  type ThemeMode,
  type UnitRecord,
} from '../types/tracker'
import { isValidIsoDate } from './dates'
import { synthesizeRevisionLogForUnit } from '../utils/forgettingCurve'
import type { RevisionLogEntry, RevisionStage } from '../types/tracker'

const VALID_STAGES = new Set<RevisionStage>(['studied', 'r1', 'r2', 'r3', 'r4', 'r5'])

type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string }

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isConfidenceLevel(value: unknown): value is ConfidenceLevel {
  return value === 'weak' || value === 'ok' || value === 'strong'
}

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark'
}

function isSemesterNumber(value: unknown): value is SemesterNumber {
  return value === 2 || value === 3
}

function validateUnit(
  raw: unknown,
  subjectLabel: string,
  unitIndex: number,
): ValidationResult<UnitRecord> {
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      error: `${subjectLabel}, unit ${unitIndex + 1} is not a valid object.`,
    }
  }
  if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
    return {
      ok: false,
      error: `${subjectLabel}, unit ${unitIndex + 1} is missing an id.`,
    }
  }
  if (typeof raw.name !== 'string' || raw.name.trim().length === 0) {
    return {
      ok: false,
      error: `${subjectLabel}, unit ${unitIndex + 1} is missing a name.`,
    }
  }
  for (const col of TICK_COLUMNS) {
    if (typeof raw[col] !== 'boolean') {
      return {
        ok: false,
        error: `${subjectLabel} / "${raw.name}" has an invalid "${col}" flag.`,
      }
    }
  }
  if (!isConfidenceLevel(raw.confidence)) {
    return {
      ok: false,
      error: `${subjectLabel} / "${raw.name}" has an invalid confidence level.`,
    }
  }
  if (
    raw.lastTouched !== null &&
    (typeof raw.lastTouched !== 'string' || !isValidIsoDate(raw.lastTouched))
  ) {
    return {
      ok: false,
      error: `${subjectLabel} / "${raw.name}" has an invalid lastTouched date.`,
    }
  }

  let revisionLog: RevisionLogEntry[] | undefined
  if (Array.isArray(raw.revisionLog)) {
    const validEntries: RevisionLogEntry[] = []
    for (const entry of raw.revisionLog) {
      if (
        isPlainObject(entry) &&
        typeof entry.stage === 'string' &&
        VALID_STAGES.has(entry.stage as RevisionStage) &&
        typeof entry.timestamp === 'number' &&
        Number.isFinite(entry.timestamp) &&
        entry.timestamp > 0
      ) {
        validEntries.push({
          stage: entry.stage as RevisionStage,
          timestamp: entry.timestamp,
        })
      }
    }
    revisionLog = validEntries
  }

  const pyqsTimestamp =
    typeof raw.pyqsTimestamp === 'number' && Number.isFinite(raw.pyqsTimestamp) && raw.pyqsTimestamp > 0
      ? raw.pyqsTimestamp
      : raw.pyqsTimestamp === null
        ? null
        : undefined

  const notes = typeof raw.notes === 'string' ? raw.notes : undefined

  return {
    ok: true,
    value: {
      id: raw.id,
      name: raw.name.trim(),
      studied: raw.studied as boolean,
      r1: raw.r1 as boolean,
      r2: raw.r2 as boolean,
      r3: raw.r3 as boolean,
      r4: raw.r4 as boolean,
      r5: raw.r5 as boolean,
      pyqs: raw.pyqs as boolean,
      confidence: raw.confidence,
      lastTouched: raw.lastTouched,
      ...(revisionLog !== undefined ? { revisionLog } : {}),
      ...(pyqsTimestamp !== undefined ? { pyqsTimestamp } : {}),
      ...(notes !== undefined ? { notes } : {}),
    },
  }
}

function validateSubject(
  raw: unknown,
  subjectIndex: number,
): ValidationResult<SubjectRecord> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: `Subject ${subjectIndex + 1} is not a valid object.` }
  }
  if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
    return { ok: false, error: `Subject ${subjectIndex + 1} is missing an id.` }
  }
  if (typeof raw.name !== 'string' || raw.name.trim().length === 0) {
    return { ok: false, error: `Subject ${subjectIndex + 1} is missing a name.` }
  }
  if (!isSemesterNumber(raw.semester)) {
    return {
      ok: false,
      error: `Subject "${raw.name}" has an invalid semester (expected 2 or 3).`,
    }
  }
  if (
    raw.examDate !== null &&
    (typeof raw.examDate !== 'string' || !isValidIsoDate(raw.examDate))
  ) {
    return {
      ok: false,
      error: `Subject "${raw.name}" has an invalid exam date.`,
    }
  }
  if (typeof raw.inEndSems !== 'boolean') {
    return {
      ok: false,
      error: `Subject "${raw.name}" is missing a valid inEndSems switch.`,
    }
  }
  if (!Array.isArray(raw.units)) {
    return {
      ok: false,
      error: `Subject "${raw.name}" has an invalid units list.`,
    }
  }

  const unitIds = new Set<string>()
  const units: UnitRecord[] = []
  for (let i = 0; i < raw.units.length; i += 1) {
    const result = validateUnit(raw.units[i], raw.name, i)
    if (!result.ok) return result
    if (unitIds.has(result.value.id)) {
      return {
        ok: false,
        error: `Subject "${raw.name}" contains duplicate unit id "${result.value.id}".`,
      }
    }
    unitIds.add(result.value.id)
    units.push(result.value)
  }

  return {
    ok: true,
    value: {
      id: raw.id,
      name: raw.name.trim(),
      semester: raw.semester,
      examDate: raw.examDate,
      inEndSems: raw.inEndSems,
      units,
    },
  }
}

export function validatePersistedData(raw: unknown): ValidationResult<PersistedData> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Saved data root must be an object.' }
  }
  if (
    typeof raw.firstExamDate !== 'string' ||
    !isValidIsoDate(raw.firstExamDate)
  ) {
    return { ok: false, error: 'Missing or invalid firstExamDate.' }
  }
  if (!Array.isArray(raw.subjects) || raw.subjects.length === 0) {
    return { ok: false, error: 'Saved data must contain at least one subject.' }
  }
  if (!isThemeMode(raw.theme)) {
    return { ok: false, error: 'Invalid theme setting.' }
  }
  if (
    raw.lastSavedAt !== null &&
    raw.lastSavedAt !== undefined &&
    (typeof raw.lastSavedAt !== 'string' ||
      Number.isNaN(new Date(raw.lastSavedAt).getTime()))
  ) {
    return { ok: false, error: 'Invalid lastSavedAt timestamp.' }
  }
  if (
    raw.lastBackupAt !== null &&
    raw.lastBackupAt !== undefined &&
    (typeof raw.lastBackupAt !== 'string' ||
      Number.isNaN(new Date(raw.lastBackupAt).getTime()))
  ) {
    return { ok: false, error: 'Invalid lastBackupAt timestamp.' }
  }

  const subjectIds = new Set<string>()
  const subjects: SubjectRecord[] = []
  for (let i = 0; i < raw.subjects.length; i += 1) {
    const result = validateSubject(raw.subjects[i], i)
    if (!result.ok) return result
    if (subjectIds.has(result.value.id)) {
      return {
        ok: false,
        error: `Duplicate subject id "${result.value.id}" found.`,
      }
    }
    subjectIds.add(result.value.id)
    subjects.push(result.value)
  }

  return {
    ok: true,
    value: {
      firstExamDate: raw.firstExamDate,
      subjects,
      theme: raw.theme,
      lastSavedAt: typeof raw.lastSavedAt === 'string' ? raw.lastSavedAt : null,
      lastBackupAt: typeof raw.lastBackupAt === 'string' ? raw.lastBackupAt : null,
    },
  }
}

/**
 * Versioned migration runner. Preserves existing user data across schema changes.
 */
export function migratePersistedData(
  rawState: unknown,
  fromVersion: number,
): ValidationResult<PersistedData> {
  if (fromVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Data schema version ${fromVersion} is newer than this app supports (v${SCHEMA_VERSION}).`,
    }
  }

  let candidate: unknown = rawState

  // Migration v0 -> v1: fill fields added in v1 without wiping ticks or unit names.
  if (fromVersion < 1 && isPlainObject(candidate)) {
    const subjects = Array.isArray(candidate.subjects)
      ? candidate.subjects.map((subj) => {
          if (!isPlainObject(subj)) return subj
          const units = Array.isArray(subj.units)
            ? subj.units.map((unit) => {
                if (!isPlainObject(unit)) return unit
                return {
                  ...unit,
                  pyqs: typeof unit.pyqs === 'boolean' ? unit.pyqs : false,
                  confidence: isConfidenceLevel(unit.confidence)
                    ? unit.confidence
                    : 'ok',
                  lastTouched:
                    unit.lastTouched === null ||
                    (typeof unit.lastTouched === 'string' &&
                      isValidIsoDate(unit.lastTouched))
                      ? unit.lastTouched
                      : null,
                }
              })
            : subj.units
          return {
            ...subj,
            examDate:
              subj.examDate === null ||
              (typeof subj.examDate === 'string' && isValidIsoDate(subj.examDate))
                ? subj.examDate
                : null,
            inEndSems:
              typeof subj.inEndSems === 'boolean' ? subj.inEndSems : true,
            units,
          }
        })
      : candidate.subjects

    candidate = {
      firstExamDate:
        typeof candidate.firstExamDate === 'string' &&
        isValidIsoDate(candidate.firstExamDate)
          ? candidate.firstExamDate
          : DEFAULT_FIRST_EXAM_DATE,
      subjects,
      theme: isThemeMode(candidate.theme) ? candidate.theme : 'light',
      lastSavedAt:
        typeof candidate.lastSavedAt === 'string' ? candidate.lastSavedAt : null,
    }
  }

  // Migration v1 -> v2: add lastBackupAt without touching any existing progress.
  if (fromVersion < 2 && isPlainObject(candidate)) {
    candidate = {
      ...candidate,
      lastBackupAt:
        typeof candidate.lastBackupAt === 'string' &&
        !Number.isNaN(new Date(candidate.lastBackupAt).getTime())
          ? candidate.lastBackupAt
          : null,
    }
  }

  // Migration v2 -> v3: BCEM, BME, Maths 2 data fix — move seeded 2026-05-15 lastTouched
  // to 2026-07-15 (day assumed). Never alter ticks or dates already updated by the user.
  if (fromVersion < 3 && isPlainObject(candidate) && Array.isArray(candidate.subjects)) {
    const dataFixIds = new Set(['bcem', 'bme', 'maths-2'])
    candidate = {
      ...candidate,
      subjects: candidate.subjects.map((subj) => {
        if (!isPlainObject(subj) || !dataFixIds.has(String(subj.id))) return subj
        if (!Array.isArray(subj.units)) return subj
        return {
          ...subj,
          units: subj.units.map((unit) => {
            if (!isPlainObject(unit)) return unit
            if (unit.lastTouched === '2026-05-15') {
              return { ...unit, lastTouched: '2026-07-15' }
            }
            return unit
          }),
        }
      }),
    }
  }

  // Migration v3 -> v4: synthesize timestamped revisionLog for Ebbinghaus curves
  // without altering any existing ticks, confidence, or lastTouched dates.
  if (fromVersion < 4 && isPlainObject(candidate) && Array.isArray(candidate.subjects)) {
    candidate = {
      ...candidate,
      subjects: candidate.subjects.map((subj) => {
        if (!isPlainObject(subj) || !Array.isArray(subj.units)) return subj
        return {
          ...subj,
          units: subj.units.map((unit) => {
            if (!isPlainObject(unit)) return unit
            if (Array.isArray(unit.revisionLog) && unit.revisionLog.length > 0) {
              return unit
            }
            const unitTyped = unit as unknown as UnitRecord
            const log = synthesizeRevisionLogForUnit(unitTyped)
            return {
              ...unit,
              revisionLog: log,
              pyqsTimestamp:
                unit.pyqs && typeof unit.lastTouched === 'string' && isValidIsoDate(unit.lastTouched)
                  ? new Date(`${unit.lastTouched}T12:00:00`).getTime()
                  : null,
            }
          }),
        }
      }),
    }
  }

  return validatePersistedData(candidate)
}

export function createBackupPayload(data: PersistedData): BackupEnvelope {
  return {
    app: BACKUP_APP_ID,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      firstExamDate: data.firstExamDate,
      subjects: data.subjects,
      theme: data.theme,
      lastSavedAt: data.lastSavedAt,
      lastBackupAt: data.lastBackupAt,
    },
  }
}

export interface BackupSummary {
  subjects: number
  units: number
  totalTicks: number
  studiedUnits: number
  exportedAt: string | null
  schemaVersion: number
}

export function validateBackupJson(
  jsonText: string,
): ValidationResult<{ data: PersistedData; summary: BackupSummary }> {
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch {
    return { ok: false, error: 'File is not valid JSON.' }
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Backup file must contain a JSON object.' }
  }

  if (parsed.app !== BACKUP_APP_ID) {
    return {
      ok: false,
      error: 'This JSON file is not a T TO DO backup.',
    }
  }

  if (
    typeof parsed.schemaVersion !== 'number' ||
    !Number.isInteger(parsed.schemaVersion) ||
    parsed.schemaVersion < 0
  ) {
    return {
      ok: false,
      error: 'Backup file is missing a valid schemaVersion.',
    }
  }

  if (parsed.schemaVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Backup uses schema v${parsed.schemaVersion}, newer than supported v${SCHEMA_VERSION}.`,
    }
  }

  const migrated = migratePersistedData(parsed.data, parsed.schemaVersion)
  if (!migrated.ok) {
    return { ok: false, error: `Invalid backup data: ${migrated.error}` }
  }

  const data = migrated.value
  let units = 0
  let totalTicks = 0
  let studiedUnits = 0
  for (const subject of data.subjects) {
    units += subject.units.length
    for (const unit of subject.units) {
      if (unit.studied) studiedUnits += 1
      for (const col of TICK_COLUMNS) {
        if (unit[col]) totalTicks += 1
      }
    }
  }

  const exportedAt =
    typeof parsed.exportedAt === 'string' &&
    !Number.isNaN(new Date(parsed.exportedAt).getTime())
      ? parsed.exportedAt
      : null

  return {
    ok: true,
    value: {
      data,
      summary: {
        subjects: data.subjects.length,
        units,
        totalTicks,
        studiedUnits,
        exportedAt,
        schemaVersion: parsed.schemaVersion,
      },
    },
  }
}
