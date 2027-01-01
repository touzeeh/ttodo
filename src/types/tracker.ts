export type SemesterNumber = 2 | 3

export type ConfidenceLevel = 'weak' | 'ok' | 'strong'

export type RevisionKey = 'r1' | 'r2' | 'r3' | 'r4' | 'r5'

export type RevisionStage = 'studied' | RevisionKey

export interface RevisionLogEntry {
  stage: RevisionStage
  timestamp: number
}

export type TickColumn = 'studied' | RevisionKey | 'pyqs'

export type ThemeMode = 'light' | 'dark'

export type ProgressFilter = 'all' | 'not-started' | 'weak' | 'untouched-7'

export interface UnitRecord {
  id: string
  name: string
  studied: boolean
  r1: boolean
  r2: boolean
  r3: boolean
  r4: boolean
  r5: boolean
  pyqs: boolean
  confidence: ConfidenceLevel
  lastTouched: string | null
  revisionLog?: RevisionLogEntry[]
  pyqsTimestamp?: number | null
  notes?: string
}

export interface SubjectRecord {
  id: string
  name: string
  semester: SemesterNumber
  examDate: string | null
  inEndSems: boolean
  units: UnitRecord[]
}

export interface PersistedData {
  firstExamDate: string
  subjects: SubjectRecord[]
  theme: ThemeMode
  lastSavedAt: string | null
  lastBackupAt: string | null
}

export interface BackupEnvelope {
  app: 'revision-tracker'
  schemaVersion: number
  exportedAt: string
  data: PersistedData
}

export interface StorageLoadError {
  kind: 'corrupted' | 'newer-version' | 'unavailable'
  message: string
  rawContent: string | null
}

export const STORAGE_KEY = 'btech-revision-tracker-data'
export const SCHEMA_VERSION = 4
export const BACKUP_APP_ID = 'revision-tracker'
export const DEFAULT_FIRST_EXAM_DATE = '2027-01-15'
export const BACKUP_REMINDER_DAYS = 7

export const TICK_COLUMNS: readonly TickColumn[] = [
  'studied',
  'r1',
  'r2',
  'r3',
  'r4',
  'r5',
  'pyqs',
] as const

export const REVISION_KEYS: readonly RevisionKey[] = [
  'r1',
  'r2',
  'r3',
  'r4',
  'r5',
] as const

export const EXAM_READY_COLUMNS: readonly TickColumn[] = [
  'studied',
  'r1',
  'r2',
  'r3',
  'r4',
  'r5',
] as const

export const TICK_COLUMN_LABELS: Record<TickColumn, string> = {
  studied: 'Studied',
  r1: 'R1',
  r2: 'R2',
  r3: 'R3',
  r4: 'R4',
  r5: 'R5',
  pyqs: 'PYQs',
}

export const RING_COLORS: Record<RevisionKey, string> = {
  r1: '#9CC3F7',
  r2: '#5B9BEF',
  r3: '#2F6FD6',
  r4: '#5A4BD1',
  r5: '#8B2FD0',
}

export const CONFIDENCE_LABELS: Record<ConfidenceLevel, string> = {
  weak: 'Weak',
  ok: 'OK',
  strong: 'Strong',
}

export const URGENT_EXAM_DAYS = 5
export const STUDY_NEXT_EXAM_DAYS = 3
export const FRESH_FULL_DAYS = 3
export const FADE_FLOOR_DAYS = 14
export const FADE_FLOOR_OPACITY = 0.6
