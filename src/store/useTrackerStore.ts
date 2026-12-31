import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import {
  createBlankResetData,
  createInitialSeedData,
  detectPreferredTheme,
} from '../data/seed'
import { getUnitRevisionSchedule } from '../lib/revision-schedule'
import { getNextStepColumn } from '../lib/today-queue'
import { saveAutoBackupSnapshot } from '../lib/backup-db'
import { getTodayLocal, isValidIsoDate } from '../lib/dates'
import {
  getCascadeClearColumns,
  isCellUnlocked,
  isRingComplete,
} from '../lib/metrics'
import { migratePersistedData } from '../lib/schema'
import { isSoundMuted, setSoundMuted } from '../lib/sound'
import {
  getHighestRevisionStage,
  getNormalizedRevisionLog,
} from '../utils/forgettingCurve'
import {
  DEFAULT_FIRST_EXAM_DATE,
  SCHEMA_VERSION,
  STORAGE_KEY,
  TICK_COLUMNS,
  type ConfidenceLevel,
  type PersistedData,
  type RevisionKey,
  type RevisionLogEntry,
  type StorageLoadError,
  type ThemeMode,
  type TickColumn,
  type UnitRecord,
} from '../types/tracker'

export type UndoPayload =
  | {
      kind: 'restore-tick-columns'
      subjectId: string
      unitId: string
      restoredColumns: Partial<Record<TickColumn, boolean>>
      previousLastTouched: string | null
      previousRevisionLog?: RevisionLogEntry[]
      previousPyqsTimestamp?: number | null
    }
  | {
      kind: 'restore-removed-unit'
      subjectId: string
      unit: UnitRecord
      index: number
    }
  | {
      kind: 'restore-last-touched'
      subjectId: string
      unitId: string
      previousLastTouched: string | null
      previousRevisionLog?: RevisionLogEntry[]
    }
  | {
      kind: 'restore-step-unticked'
      subjectId: string
      unitId: string
      column: 'studied' | RevisionKey
      previousLastTouched: string | null
      previousRevisionLog?: RevisionLogEntry[]
    }
  | {
      kind: 'restore-revision-log'
      subjectId: string
      unitId: string
      previousLastTouched: string | null
      previousRevisionLog: RevisionLogEntry[]
      previousColumns?: Partial<Record<TickColumn, boolean>>
      previousPyqsTimestamp?: number | null
    }

export interface UndoToastItem {
  id: string
  message: string
  payload: UndoPayload
}

export interface SweepEvent {
  subjectId: string
  ring: 'studied' | RevisionKey
  nonce: number
}

interface TrackerState extends PersistedData {
  loadError: StorageLoadError | null
  saveError: string | null
  undoToast: UndoToastItem | null
  sweepEvent: SweepEvent | null
  highlightedUnit: { subjectId: string; unitId: string } | null
  pendingCurveUnit: { subjectId: string; unitId: string } | null
  soundMuted: boolean
  hydratedFromSeed: boolean

  toggleTick: (subjectId: string, unitId: string, column: TickColumn) => void
  reviseUnitToday: (subjectId: string, unitId: string, timestampMs?: number) => void
  advanceUnitStep: (subjectId: string, unitId: string, timestampMs?: number) => void
  markUnitRevisedNow: (subjectId: string, unitId: string, timestampMs?: number) => void
  updateRevisionEventTimestamp: (
    subjectId: string,
    unitId: string,
    eventIndex: number,
    newTimestampMs: number,
  ) => void
  deleteRevisionEvent: (
    subjectId: string,
    unitId: string,
    eventIndex: number,
  ) => void
  setUnitConfidence: (
    subjectId: string,
    unitId: string,
    confidence: ConfidenceLevel,
  ) => void
  setUnitNotes: (subjectId: string, unitId: string, notes: string) => void
  renameUnit: (subjectId: string, unitId: string, newName: string) => void
  addUnit: (subjectId: string, name?: string) => string | null
  removeUnit: (subjectId: string, unitId: string) => void
  setSubjectExamDate: (subjectId: string, examDate: string | null) => void
  setSubjectInEndSems: (subjectId: string, inEndSems: boolean) => void
  setFirstExamDate: (examDate: string) => void
  setTheme: (theme: ThemeMode) => void
  toggleTheme: () => void
  toggleSoundMuted: () => void
  recordBackup: () => void
  applyUndo: () => void
  dismissUndoToast: () => void
  dismissSaveError: () => void
  setHighlightedUnit: (subjectId: string, unitId: string | null) => void
  setPendingCurveUnit: (subjectId: string, unitId: string | null) => void
  clearSweepEvent: () => void
  replaceAllData: (data: PersistedData) => void
  resetAllData: () => void
}

// Module-level corruption guard: when true, storage writes/removals are strictly blocked
// so existing unreadable/newer-version localStorage content is NEVER overwritten.
let storageBlocked = false
let bootLoadError: StorageLoadError | null = null
let bootSaveError: string | null = null
let lastSeenRaw: string | null = null

function parseAndValidateRaw(
  raw: string,
): { ok: true; data: PersistedData; version: number } | { ok: false; error: StorageLoadError } {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return {
      ok: false,
      error: {
        kind: 'corrupted',
        message:
          'Your saved revision data could not be read because the JSON is corrupted. Nothing has been overwritten.',
        rawContent: raw,
      },
    }
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      error: {
        kind: 'corrupted',
        message:
          'Your saved revision data has an unexpected format. Nothing has been overwritten.',
        rawContent: raw,
      },
    }
  }

  const envelope = parsed as { state?: unknown; version?: unknown }
  const version =
    typeof envelope.version === 'number' && Number.isInteger(envelope.version)
      ? envelope.version
      : 0

  if (version > SCHEMA_VERSION) {
    return {
      ok: false,
      error: {
        kind: 'newer-version',
        message: `Your saved data uses schema v${version}, which is newer than this version of the app (v${SCHEMA_VERSION}). Nothing has been overwritten.`,
        rawContent: raw,
      },
    }
  }

  const migrated = migratePersistedData(envelope.state, version)
  if (!migrated.ok) {
    return {
      ok: false,
      error: {
        kind: 'corrupted',
        message: `Your saved revision data failed validation (${migrated.error}). Nothing has been overwritten.`,
        rawContent: raw,
      },
    }
  }

  return { ok: true, data: migrated.value, version }
}

function inspectRawStorage(): void {
  storageBlocked = false
  bootLoadError = null
  lastSeenRaw = null
  if (typeof window === 'undefined') return

  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    storageBlocked = true
    bootLoadError = {
      kind: 'unavailable',
      message:
        'Browser storage is blocked or unavailable. Changes will not be saved until storage access is restored.',
      rawContent: null,
    }
    return
  }

  if (raw === null) return

  const check = parseAndValidateRaw(raw)
  if (!check.ok) {
    storageBlocked = true
    bootLoadError = check.error
    return
  }

  lastSeenRaw = raw
}

inspectRawStorage()

function toSaveErrorMessage(error: unknown): string {
  if (error instanceof Error && error.name === 'QuotaExceededError') {
    return 'Browser storage is full. Export a JSON backup now.'
  }
  return 'Could not save changes to browser storage. Export a JSON backup.'
}

let autoBackupTimer = 0
function scheduleAutoBackup(serialized: string): void {
  if (typeof window === 'undefined') return
  window.clearTimeout(autoBackupTimer)
  autoBackupTimer = window.setTimeout(() => {
    try {
      const parsed = JSON.parse(serialized) as { state?: PersistedData }
      if (parsed?.state) {
        void saveAutoBackupSnapshot(parsed.state)
      }
    } catch {
      // ignore backup snapshot parse error
    }
  }, 350)
}

const safeLocalStorage: StateStorage = {
  getItem: (name: string): string | null => {
    if (storageBlocked || typeof window === 'undefined') return null
    try {
      const raw = window.localStorage.getItem(name)
      if (name === STORAGE_KEY) lastSeenRaw = raw
      return raw
    } catch {
      return null
    }
  },
  setItem: (name: string, value: string): void => {
    // CRITICAL: never overwrite unreadable/corrupted/newer-version saved data.
    if (storageBlocked || typeof window === 'undefined') return
    // Skip redundant writes when only transient UI state (toast/sweep/saveError) changed.
    if (name === STORAGE_KEY && value === lastSeenRaw) return
    try {
      window.localStorage.setItem(name, value)
      if (name === STORAGE_KEY) {
        lastSeenRaw = value
        scheduleAutoBackup(value)
      }
      if (bootSaveError !== null) {
        bootSaveError = null
        queueMicrotask(() => {
          if (useTrackerStore.getState().saveError !== null) {
            useTrackerStore.setState({ saveError: null })
          }
        })
      }
    } catch (error) {
      const msg = toSaveErrorMessage(error)
      // Only notify once per distinct error message to prevent infinite persist retry loops.
      if (bootSaveError !== msg) {
        bootSaveError = msg
        queueMicrotask(() => {
          if (useTrackerStore.getState().saveError !== msg) {
            useTrackerStore.setState({ saveError: msg })
          }
        })
      }
    }
  },
  removeItem: (name: string): void => {
    if (storageBlocked || typeof window === 'undefined') return
    try {
      window.localStorage.removeItem(name)
      if (name === STORAGE_KEY) lastSeenRaw = null
    } catch {
      // ignore removal failures when storage is locked
    }
  },
}

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return
  document.documentElement.setAttribute('data-theme', theme)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#0D1017' : '#F5F6F8')
  }
}

function toIsoFromMs(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function resolveRevisionTimestamp(timestampMs?: number): {
  safeMs: number
  dateIso: string
  isCustom: boolean
} {
  const now = Date.now()
  if (timestampMs !== undefined && Number.isFinite(timestampMs) && timestampMs > 0) {
    const safeMs = Math.min(now, Math.round(timestampMs))
    return {
      safeMs,
      dateIso: toIsoFromMs(safeMs),
      isCustom: Math.abs(now - safeMs) > 60_000,
    }
  }
  return { safeMs: now, dateIso: toIsoFromMs(now), isCustom: false }
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

const seedData = createInitialSeedData(detectPreferredTheme())

let sweepCounter = 0

function unitHasAnyTick(unit: UnitRecord): boolean {
  return TICK_COLUMNS.some((col) => unit[col])
}

/**
 * Multi-tab safety: checks localStorage directly before mutating state so a stale tab
 * never overwrites newer changes written by another tab (even before the storage event fires).
 * Returns false if disk data became unreadable/corrupted/newer-version and writes were blocked.
 */
function reconcileFromDisk(): boolean {
  if (storageBlocked) return false
  if (typeof window === 'undefined') return true

  let raw: string | null
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch (error) {
    const msg = toSaveErrorMessage(error)
    bootSaveError = msg
    useTrackerStore.setState({ saveError: msg })
    return true
  }

  if (raw === null || raw === lastSeenRaw) return true

  const check = parseAndValidateRaw(raw)
  if (!check.ok) {
    storageBlocked = true
    bootLoadError = check.error
    useTrackerStore.setState({ loadError: check.error, undoToast: null })
    return false
  }

  lastSeenRaw = raw
  applyThemeToDocument(check.data.theme)
  useTrackerStore.setState({
    firstExamDate: check.data.firstExamDate,
    subjects: check.data.subjects,
    theme: check.data.theme,
    lastSavedAt: check.data.lastSavedAt,
    lastBackupAt: check.data.lastBackupAt,
    undoToast: null,
  })
  return true
}

function unlockAndWriteStorage(data: PersistedData): boolean {
  if (typeof window === 'undefined') return true
  const payload = JSON.stringify({ state: data, version: SCHEMA_VERSION })
  try {
    window.localStorage.setItem(STORAGE_KEY, payload)
    lastSeenRaw = payload
    storageBlocked = false
    bootLoadError = null
    bootSaveError = null
    return true
  } catch (error) {
    const msg =
      error instanceof Error && error.name === 'QuotaExceededError'
        ? 'Browser storage is full and could not save the new data.'
        : 'Browser storage could not be written.'
    bootSaveError = msg
    useTrackerStore.setState({ saveError: msg })
    return false
  }
}

export const useTrackerStore = create<TrackerState>()(
  persist(
    (set, get) => ({
      firstExamDate: seedData.firstExamDate,
      subjects: seedData.subjects,
      theme: seedData.theme,
      lastSavedAt: seedData.lastSavedAt,
      lastBackupAt: seedData.lastBackupAt,
      loadError: bootLoadError,
      saveError: bootSaveError,
      undoToast: null,
      sweepEvent: null,
      highlightedUnit: null,
      pendingCurveUnit: null,
      soundMuted: isSoundMuted(),
      hydratedFromSeed: false,

      toggleTick: (subjectId, unitId, column) => {
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        const subject = state.subjects.find((s) => s.id === subjectId)
        if (!subject) return
        const unit = subject.units.find((u) => u.id === unitId)
        if (!unit) return

        const currentlyChecked = unit[column]

        if (!currentlyChecked) {
          if (!isCellUnlocked(unit, column)) return

          const wasCompleteBefore =
            column !== 'pyqs' && isRingComplete(subject, column)

          const nowMs = Date.now()
          const today = toIsoFromMs(nowMs)
          const nextSubjects = state.subjects.map((s) => {
            if (s.id !== subjectId) return s
            return {
              ...s,
              units: s.units.map((u) => {
                if (u.id !== unitId) return u
                if (column === 'pyqs') {
                  return {
                    ...u,
                    pyqs: true,
                    lastTouched: today,
                    pyqsTimestamp: nowMs,
                  }
                }
                const prevLog = getNormalizedRevisionLog(u)
                const nextLog = [
                  ...prevLog,
                  { stage: column, timestamp: nowMs },
                ].sort((a, b) => a.timestamp - b.timestamp)
                return {
                  ...u,
                  [column]: true,
                  lastTouched: toIsoFromMs(nextLog[nextLog.length - 1].timestamp),
                  revisionLog: nextLog,
                }
              }),
            }
          })

          const nextSubject = nextSubjects.find((s) => s.id === subjectId)
          const completedNow =
            column !== 'pyqs' &&
            !wasCompleteBefore &&
            nextSubject !== undefined &&
            isRingComplete(nextSubject, column)

          let nextSweep = state.sweepEvent
          if (completedNow) {
            sweepCounter += 1
            nextSweep = { subjectId, ring: column, nonce: sweepCounter }
          }

          set({
            subjects: nextSubjects,
            lastSavedAt: new Date().toISOString(),
            sweepEvent: nextSweep,
          })
          return
        }

        // Unticking: cascade-clear dependent columns and record a SCOPED undo payload
        // so undoing never wipes changes made to other units/subjects afterwards.
        const toClear = getCascadeClearColumns(column)
        const restoredColumns: Partial<Record<TickColumn, boolean>> = {}
        const clearedExtra: TickColumn[] = []
        for (const col of toClear) {
          if (unit[col]) {
            restoredColumns[col] = true
            if (col !== column) clearedExtra.push(col)
          }
        }
        const previousLastTouched = unit.lastTouched
        const previousRevisionLog = unit.revisionLog
          ? [...unit.revisionLog]
          : undefined
        const previousPyqsTimestamp = unit.pyqsTimestamp ?? null
        const clearedSet = new Set(toClear)

        const nextSubjects = state.subjects.map((s) => {
          if (s.id !== subjectId) return s
          return {
            ...s,
            units: s.units.map((u) => {
              if (u.id !== unitId) return u
              const updated: UnitRecord = { ...u }
              for (const col of toClear) {
                updated[col] = false
              }
              if (Array.isArray(updated.revisionLog)) {
                updated.revisionLog = updated.revisionLog.filter(
                  (entry) => !clearedSet.has(entry.stage),
                )
              }
              if (clearedSet.has('pyqs')) {
                updated.pyqsTimestamp = null
              }
              if (!unitHasAnyTick(updated)) {
                updated.lastTouched = null
                updated.revisionLog = []
              } else {
                const remainingLog = Array.isArray(updated.revisionLog)
                  ? [...updated.revisionLog].sort((a, b) => a.timestamp - b.timestamp)
                  : []
                updated.revisionLog = remainingLog
                const latestLogMs =
                  remainingLog.length > 0
                    ? remainingLog[remainingLog.length - 1].timestamp
                    : 0
                const pyqMs =
                  updated.pyqs && updated.pyqsTimestamp ? updated.pyqsTimestamp : 0
                const maxMs = Math.max(latestLogMs, pyqMs)
                if (maxMs > 0) {
                  updated.lastTouched = toIsoFromMs(maxMs)
                }
              }
              return updated
            }),
          }
        })

        const colLabel =
          column === 'studied'
            ? 'Studied'
            : column === 'pyqs'
              ? 'PYQs'
              : column.toUpperCase()
        const toastMsg =
          clearedExtra.length > 0
            ? `Cleared ${colLabel} and ${clearedExtra.length} later ${clearedExtra.length === 1 ? 'column' : 'columns'} on ${unit.name}`
            : `Unticked ${colLabel} on ${unit.name}`

        set({
          subjects: nextSubjects,
          lastSavedAt: new Date().toISOString(),
          undoToast: {
            id: createId('undo'),
            message: toastMsg,
            payload: {
              kind: 'restore-tick-columns',
              subjectId,
              unitId,
              restoredColumns,
              previousLastTouched,
              previousRevisionLog,
              previousPyqsTimestamp,
            },
          },
        })
      },

      reviseUnitToday: (subjectId, unitId, timestampMs) => {
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        const subject = state.subjects.find((s) => s.id === subjectId)
        const unit = subject?.units.find((u) => u.id === unitId)
        if (!subject || !unit || !unit.studied) return

        const { safeMs, dateIso, isCustom } = resolveRevisionTimestamp(timestampMs)
        const previousLastTouched = unit.lastTouched
        const previousRevisionLog = unit.revisionLog
          ? [...unit.revisionLog]
          : undefined
        const highestStage = getHighestRevisionStage(unit) ?? 'studied'

        set({
          subjects: state.subjects.map((s) =>
            s.id !== subjectId
              ? s
              : {
                  ...s,
                  units: s.units.map((u) => {
                    if (u.id !== unitId) return u
                    const prevLog = getNormalizedRevisionLog(u)
                    const nextLog = [
                      ...prevLog,
                      { stage: highestStage, timestamp: safeMs },
                    ].sort((a, b) => a.timestamp - b.timestamp)
                    const latestIso = toIsoFromMs(nextLog[nextLog.length - 1].timestamp)
                    return {
                      ...u,
                      lastTouched: latestIso,
                      revisionLog: nextLog,
                    }
                  }),
                },
          ),
          lastSavedAt: new Date().toISOString(),
          undoToast: {
            id: createId('undo'),
            message: isCustom
              ? `Logged ${unit.name} revised on ${dateIso}`
              : `Marked ${unit.name} revised today`,
            payload: {
              kind: 'restore-last-touched',
              subjectId,
              unitId,
              previousLastTouched,
              previousRevisionLog,
            },
          },
        })
      },

      advanceUnitStep: (subjectId, unitId, timestampMs) => {
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        const subject = state.subjects.find((s) => s.id === subjectId)
        const unit = subject?.units.find((u) => u.id === unitId)
        if (!subject || !unit) return
        const today = getTodayLocal()
        const schedule = getUnitRevisionSchedule(
          unit,
          today,
          subject.examDate,
          state.firstExamDate,
        )
        const nextColumn = getNextStepColumn(unit, schedule.nextRevision)
        if (!nextColumn) return

        const previousLastTouched = unit.lastTouched
        const previousRevisionLog = unit.revisionLog
          ? [...unit.revisionLog]
          : undefined
        const { safeMs, dateIso, isCustom } = resolveRevisionTimestamp(timestampMs)
        const wasCompleteBefore = isRingComplete(subject, nextColumn)

        const nextSubjects = state.subjects.map((s) =>
          s.id !== subjectId
            ? s
            : {
                ...s,
                units: s.units.map((u) => {
                  if (u.id !== unitId) return u
                  const prevLog = getNormalizedRevisionLog(u)
                  const nextLog = [
                    ...prevLog,
                    { stage: nextColumn, timestamp: safeMs },
                  ].sort((a, b) => a.timestamp - b.timestamp)
                  const latestIso = toIsoFromMs(nextLog[nextLog.length - 1].timestamp)
                  return {
                    ...u,
                    [nextColumn]: true,
                    lastTouched: latestIso,
                    revisionLog: nextLog,
                  }
                }),
              },
        )
        const nextSubject = nextSubjects.find((s) => s.id === subjectId)
        let nextSweep = state.sweepEvent
        if (
          !wasCompleteBefore &&
          nextSubject &&
          isRingComplete(nextSubject, nextColumn)
        ) {
          sweepCounter += 1
          nextSweep = { subjectId, ring: nextColumn, nonce: sweepCounter }
        }

        const stageLabel =
          nextColumn === 'studied' ? 'Studied' : nextColumn.toUpperCase()

        set({
          subjects: nextSubjects,
          lastSavedAt: new Date().toISOString(),
          sweepEvent: nextSweep,
          undoToast: {
            id: createId('undo'),
            message: isCustom
              ? `${subject.name} · ${unit.name}: ${stageLabel} logged (${dateIso})`
              : `${subject.name} · ${unit.name}: ${stageLabel} done`,
            payload: {
              kind: 'restore-step-unticked',
              subjectId,
              unitId,
              column: nextColumn,
              previousLastTouched,
              previousRevisionLog,
            },
          },
        })
      },

      markUnitRevisedNow: (subjectId, unitId, timestampMs) => {
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        const subject = state.subjects.find((s) => s.id === subjectId)
        const unit = subject?.units.find((u) => u.id === unitId)
        if (!subject || !unit) return
        const today = getTodayLocal()
        const schedule = getUnitRevisionSchedule(
          unit,
          today,
          subject.examDate,
          state.firstExamDate,
        )
        const nextColumn = getNextStepColumn(unit, schedule.nextRevision)
        if (nextColumn) {
          get().advanceUnitStep(subjectId, unitId, timestampMs)
        } else {
          get().reviseUnitToday(subjectId, unitId, timestampMs)
        }
      },

      updateRevisionEventTimestamp: (subjectId, unitId, eventIndex, newTimestampMs) => {
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        const subject = state.subjects.find((s) => s.id === subjectId)
        const unit = subject?.units.find((u) => u.id === unitId)
        if (!subject || !unit || !unit.studied) return

        const currentLog = getNormalizedRevisionLog(unit)
        if (eventIndex < 0 || eventIndex >= currentLog.length) return
        const { safeMs, dateIso } = resolveRevisionTimestamp(newTimestampMs)
        const previousLastTouched = unit.lastTouched
        const previousRevisionLog = [...currentLog]

        const nextLog = currentLog
          .map((entry, idx) =>
            idx === eventIndex ? { ...entry, timestamp: safeMs } : entry,
          )
          .sort((a, b) => a.timestamp - b.timestamp)
        const latestIso = toIsoFromMs(nextLog[nextLog.length - 1].timestamp)

        set({
          subjects: state.subjects.map((s) =>
            s.id !== subjectId
              ? s
              : {
                  ...s,
                  units: s.units.map((u) =>
                    u.id === unitId
                      ? { ...u, lastTouched: latestIso, revisionLog: nextLog }
                      : u,
                  ),
                },
          ),
          lastSavedAt: new Date().toISOString(),
          undoToast: {
            id: createId('undo'),
            message: `Updated ${unit.name} revision time (${dateIso})`,
            payload: {
              kind: 'restore-revision-log',
              subjectId,
              unitId,
              previousLastTouched,
              previousRevisionLog,
            },
          },
        })
      },

      deleteRevisionEvent: (subjectId, unitId, eventIndex) => {
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        const subject = state.subjects.find((s) => s.id === subjectId)
        const unit = subject?.units.find((u) => u.id === unitId)
        if (!subject || !unit || !unit.studied) return

        const currentLog = getNormalizedRevisionLog(unit)
        if (eventIndex < 0 || eventIndex >= currentLog.length) return

        const deleted = currentLog[eventIndex]
        const previousLastTouched = unit.lastTouched
        const previousRevisionLog = [...currentLog]
        const previousColumns: Partial<Record<TickColumn, boolean>> = {}
        for (const col of TICK_COLUMNS) previousColumns[col] = unit[col]
        const previousPyqsTimestamp = unit.pyqsTimestamp ?? null

        let nextLog = currentLog.filter((_, idx) => idx !== eventIndex)
        const stillHasStage = nextLog.some((e) => e.stage === deleted.stage)
        const clearedCols = stillHasStage
          ? []
          : getCascadeClearColumns(deleted.stage)
        const clearedSet = new Set(clearedCols)

        if (clearedCols.length > 0) {
          nextLog = nextLog.filter((e) => !clearedSet.has(e.stage))
        }
        nextLog.sort((a, b) => a.timestamp - b.timestamp)
        const nextLastTouched =
          nextLog.length > 0
            ? toIsoFromMs(nextLog[nextLog.length - 1].timestamp)
            : null

        const stageLabel =
          deleted.stage === 'studied' ? 'Studied' : deleted.stage.toUpperCase()

        set({
          subjects: state.subjects.map((s) => {
            if (s.id !== subjectId) return s
            return {
              ...s,
              units: s.units.map((u) => {
                if (u.id !== unitId) return u
                const updated: UnitRecord = {
                  ...u,
                  revisionLog: nextLog,
                  lastTouched: nextLastTouched,
                }
                for (const col of clearedCols) {
                  updated[col] = false
                }
                if (clearedSet.has('pyqs')) {
                  updated.pyqsTimestamp = null
                }
                if (nextLog.length === 0) {
                  for (const col of TICK_COLUMNS) updated[col] = false
                  updated.pyqsTimestamp = null
                  updated.lastTouched = null
                }
                return updated
              }),
            }
          }),
          lastSavedAt: new Date().toISOString(),
          undoToast: {
            id: createId('undo'),
            message: stillHasStage
              ? `Deleted ${stageLabel} revision log on ${unit.name}`
              : `Deleted ${stageLabel} revision on ${unit.name}`,
            payload: {
              kind: 'restore-revision-log',
              subjectId,
              unitId,
              previousLastTouched,
              previousRevisionLog,
              previousColumns,
              previousPyqsTimestamp,
            },
          },
        })
      },

      setUnitConfidence: (subjectId, unitId, confidence) => {
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        set({
          subjects: state.subjects.map((s) =>
            s.id !== subjectId
              ? s
              : {
                  ...s,
                  units: s.units.map((u) =>
                    u.id === unitId ? { ...u, confidence } : u,
                  ),
                },
          ),
          lastSavedAt: new Date().toISOString(),
        })
      },

      setUnitNotes: (subjectId, unitId, notes) => {
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        set({
          subjects: state.subjects.map((s) =>
            s.id !== subjectId
              ? s
              : {
                  ...s,
                  units: s.units.map((u) =>
                    u.id === unitId ? { ...u, notes } : u,
                  ),
                },
          ),
          lastSavedAt: new Date().toISOString(),
        })
      },

      renameUnit: (subjectId, unitId, newName) => {
        const trimmed = newName.trim()
        if (!trimmed) return
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        set({
          subjects: state.subjects.map((s) =>
            s.id !== subjectId
              ? s
              : {
                  ...s,
                  units: s.units.map((u) =>
                    u.id === unitId ? { ...u, name: trimmed } : u,
                  ),
                },
          ),
          lastSavedAt: new Date().toISOString(),
        })
      },

      addUnit: (subjectId, name) => {
        if (!reconcileFromDisk()) return null
        const state = get()
        if (state.loadError) return null
        const subject = state.subjects.find((s) => s.id === subjectId)
        if (!subject) return null
        const newId = createId(`${subjectId}-u`)
        const unitName = name?.trim() || `Unit ${subject.units.length + 1}`
        const newUnit: UnitRecord = {
          id: newId,
          name: unitName,
          studied: false,
          r1: false,
          r2: false,
          r3: false,
          r4: false,
          r5: false,
          pyqs: false,
          confidence: 'ok',
          lastTouched: null,
        }
        set({
          subjects: state.subjects.map((s) =>
            s.id === subjectId ? { ...s, units: [...s.units, newUnit] } : s,
          ),
          lastSavedAt: new Date().toISOString(),
        })
        return newId
      },

      removeUnit: (subjectId, unitId) => {
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        const subject = state.subjects.find((s) => s.id === subjectId)
        if (!subject) return
        const index = subject.units.findIndex((u) => u.id === unitId)
        if (index === -1) return
        const unit = subject.units[index]

        set({
          subjects: state.subjects.map((s) =>
            s.id === subjectId
              ? { ...s, units: s.units.filter((u) => u.id !== unitId) }
              : s,
          ),
          lastSavedAt: new Date().toISOString(),
          undoToast: {
            id: createId('undo'),
            message: `Removed "${unit.name}" from ${subject.name}`,
            payload: {
              kind: 'restore-removed-unit',
              subjectId,
              unit: { ...unit },
              index,
            },
          },
        })
      },

      setSubjectExamDate: (subjectId, examDate) => {
        if (examDate !== null && !isValidIsoDate(examDate)) return
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        set({
          subjects: state.subjects.map((s) =>
            s.id === subjectId ? { ...s, examDate } : s,
          ),
          lastSavedAt: new Date().toISOString(),
        })
      },

      setSubjectInEndSems: (subjectId, inEndSems) => {
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        set({
          subjects: state.subjects.map((s) =>
            s.id === subjectId ? { ...s, inEndSems } : s,
          ),
          lastSavedAt: new Date().toISOString(),
        })
      },

      setFirstExamDate: (examDate) => {
        if (!isValidIsoDate(examDate)) return
        if (!reconcileFromDisk()) return
        const state = get()
        if (state.loadError) return
        set({
          firstExamDate: examDate,
          lastSavedAt: new Date().toISOString(),
        })
      },

      setTheme: (theme) => {
        applyThemeToDocument(theme)
        if (get().loadError) {
          set({ theme })
          return
        }
        if (!reconcileFromDisk()) {
          applyThemeToDocument(theme)
          return
        }
        applyThemeToDocument(theme)
        set({ theme, lastSavedAt: new Date().toISOString() })
      },

      toggleTheme: () => {
        const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark'
        get().setTheme(next)
      },

      toggleSoundMuted: () => {
        const next = !get().soundMuted
        setSoundMuted(next)
        set({ soundMuted: next })
      },

      recordBackup: () => {
        if (!reconcileFromDisk()) return
        if (get().loadError) return
        const now = new Date().toISOString()
        set({ lastBackupAt: now, lastSavedAt: now })
      },

      applyUndo: () => {
        if (!reconcileFromDisk()) return
        const toast = get().undoToast
        if (!toast) return
        const { payload } = toast

        if (payload.kind === 'restore-tick-columns') {
          const nextSubjects = get().subjects.map((s) => {
            if (s.id !== payload.subjectId) return s
            return {
              ...s,
              units: s.units.map((u) => {
                if (u.id !== payload.unitId) return u
                const updated: UnitRecord = { ...u, ...payload.restoredColumns }
                if (payload.previousRevisionLog !== undefined) {
                  const sorted = [...payload.previousRevisionLog].sort(
                    (a, b) => a.timestamp - b.timestamp,
                  )
                  updated.revisionLog = sorted
                  if (sorted.length > 0) {
                    const latestMs = sorted[sorted.length - 1].timestamp
                    const pyqMs =
                      payload.previousPyqsTimestamp && payload.restoredColumns.pyqs
                        ? payload.previousPyqsTimestamp
                        : 0
                    updated.lastTouched = toIsoFromMs(Math.max(latestMs, pyqMs))
                  }
                } else if (payload.previousLastTouched) {
                  updated.lastTouched = payload.previousLastTouched
                }
                if (payload.previousPyqsTimestamp !== undefined) {
                  updated.pyqsTimestamp = payload.previousPyqsTimestamp
                }
                return updated
              }),
            }
          })

          set({
            subjects: nextSubjects,
            lastSavedAt: new Date().toISOString(),
            undoToast: null,
          })
          return
        }

        if (payload.kind === 'restore-last-touched') {
          const nextSubjects = get().subjects.map((s) => {
            if (s.id !== payload.subjectId) return s
            return {
              ...s,
              units: s.units.map((u) =>
                u.id === payload.unitId
                  ? {
                      ...u,
                      lastTouched: payload.previousLastTouched,
                      ...(payload.previousRevisionLog !== undefined
                        ? { revisionLog: payload.previousRevisionLog }
                        : {}),
                    }
                  : u,
              ),
            }
          })
          set({
            subjects: nextSubjects,
            lastSavedAt: new Date().toISOString(),
            undoToast: null,
          })
          return
        }

        if (payload.kind === 'restore-step-unticked') {
          const toClear = getCascadeClearColumns(payload.column)
          const nextSubjects = get().subjects.map((s) => {
            if (s.id !== payload.subjectId) return s
            return {
              ...s,
              units: s.units.map((u) => {
                if (u.id !== payload.unitId) return u
                const updated: UnitRecord = { ...u }
                for (const col of toClear) updated[col] = false
                if (toClear.includes('pyqs')) {
                  updated.pyqsTimestamp = null
                }
                updated.lastTouched = payload.previousLastTouched
                if (payload.previousRevisionLog !== undefined) {
                  updated.revisionLog = payload.previousRevisionLog
                }
                return updated
              }),
            }
          })
          set({
            subjects: nextSubjects,
            lastSavedAt: new Date().toISOString(),
            undoToast: null,
          })
          return
        }

        if (payload.kind === 'restore-revision-log') {
          const nextSubjects = get().subjects.map((s) => {
            if (s.id !== payload.subjectId) return s
            return {
              ...s,
              units: s.units.map((u) => {
                if (u.id !== payload.unitId) return u
                const updated: UnitRecord = {
                  ...u,
                  ...(payload.previousColumns ?? {}),
                  lastTouched: payload.previousLastTouched,
                  revisionLog: payload.previousRevisionLog,
                }
                if (payload.previousPyqsTimestamp !== undefined) {
                  updated.pyqsTimestamp = payload.previousPyqsTimestamp
                }
                return updated
              }),
            }
          })
          set({
            subjects: nextSubjects,
            lastSavedAt: new Date().toISOString(),
            undoToast: null,
          })
          return
        }

        // restore-removed-unit: re-insert without disturbing any other unit/subject edits
        const nextSubjects = get().subjects.map((s) => {
          if (s.id !== payload.subjectId) return s
          if (s.units.some((u) => u.id === payload.unit.id)) return s
          const nextUnits = [...s.units]
          const insertAt = Math.min(Math.max(0, payload.index), nextUnits.length)
          nextUnits.splice(insertAt, 0, { ...payload.unit })
          return { ...s, units: nextUnits }
        })

        set({
          subjects: nextSubjects,
          lastSavedAt: new Date().toISOString(),
          undoToast: null,
        })
      },

      dismissUndoToast: () => set({ undoToast: null }),
      dismissSaveError: () => set({ saveError: null }),
      setHighlightedUnit: (subjectId, unitId) =>
        set({
          highlightedUnit: unitId ? { subjectId, unitId } : null,
        }),
      setPendingCurveUnit: (subjectId, unitId) =>
        set({
          pendingCurveUnit: unitId ? { subjectId, unitId } : null,
        }),
      clearSweepEvent: () => set({ sweepEvent: null }),

      replaceAllData: (data) => {
        const next: PersistedData = {
          firstExamDate: isValidIsoDate(data.firstExamDate)
            ? data.firstExamDate
            : DEFAULT_FIRST_EXAM_DATE,
          subjects: data.subjects,
          theme: data.theme,
          lastSavedAt: new Date().toISOString(),
          lastBackupAt: data.lastBackupAt ?? null,
        }
        if (!unlockAndWriteStorage(next)) return
        applyThemeToDocument(next.theme)
        set({
          ...next,
          loadError: null,
          saveError: null,
          undoToast: null,
          sweepEvent: null,
          highlightedUnit: null,
          pendingCurveUnit: null,
        })
      },

      resetAllData: () => {
        const theme = get().theme
        const lastBackupAt = get().lastBackupAt
        const blank = createBlankResetData(theme, lastBackupAt)
        if (!unlockAndWriteStorage(blank)) return
        applyThemeToDocument(theme)
        set({
          ...blank,
          loadError: null,
          saveError: null,
          undoToast: null,
          sweepEvent: null,
          highlightedUnit: null,
          pendingCurveUnit: null,
        })
      },
    }),
    {
      name: STORAGE_KEY,
      version: SCHEMA_VERSION,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state): PersistedData => ({
        firstExamDate: state.firstExamDate,
        subjects: state.subjects,
        theme: state.theme,
        lastSavedAt: state.lastSavedAt,
        lastBackupAt: state.lastBackupAt,
      }),
      migrate: (persistedState: unknown, version: number): PersistedData => {
        const res = migratePersistedData(persistedState, version)
        if (res.ok) return res.value
        storageBlocked = true
        bootLoadError = {
          kind: 'corrupted',
          message: `Migration failed (${res.error}). Existing data was not overwritten.`,
          rawContent: null,
        }
        return createInitialSeedData(detectPreferredTheme())
      },
      onRehydrateStorage: () => (state) => {
        if (!state) return
        if (bootLoadError) {
          useTrackerStore.setState({ loadError: bootLoadError })
          applyThemeToDocument(detectPreferredTheme())
          return
        }
        applyThemeToDocument(state.theme)
        // First visit: explicitly write initial seed so reload/reopen keeps the exact snapshot
        if (typeof window !== 'undefined' && !storageBlocked) {
          try {
            if (window.localStorage.getItem(STORAGE_KEY) === null) {
              const snapshot: PersistedData = {
                firstExamDate: state.firstExamDate,
                subjects: state.subjects,
                theme: state.theme,
                lastSavedAt: new Date().toISOString(),
                lastBackupAt: state.lastBackupAt,
              }
              const serialized = JSON.stringify({
                state: snapshot,
                version: SCHEMA_VERSION,
              })
              window.localStorage.setItem(STORAGE_KEY, serialized)
              lastSeenRaw = serialized
              useTrackerStore.setState({
                lastSavedAt: snapshot.lastSavedAt,
                hydratedFromSeed: true,
              })
            }
          } catch (error) {
            const msg = toSaveErrorMessage(error)
            bootSaveError = msg
            useTrackerStore.setState({ saveError: msg })
          }
        }
      },
    },
  ),
)

// Live cross-tab sync so changes in another open tab appear immediately without stale overwrites.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return
    if (event.newValue === null) {
      lastSeenRaw = null
      return
    }
    if (event.newValue === lastSeenRaw) return
    const check = parseAndValidateRaw(event.newValue)
    if (!check.ok) {
      storageBlocked = true
      bootLoadError = check.error
      useTrackerStore.setState({ loadError: check.error, undoToast: null })
      return
    }
    lastSeenRaw = event.newValue
    storageBlocked = false
    bootLoadError = null
    applyThemeToDocument(check.data.theme)
    useTrackerStore.setState({
      firstExamDate: check.data.firstExamDate,
      subjects: check.data.subjects,
      theme: check.data.theme,
      lastSavedAt: check.data.lastSavedAt,
      lastBackupAt: check.data.lastBackupAt,
      loadError: null,
      undoToast: null,
    })
  })
}
