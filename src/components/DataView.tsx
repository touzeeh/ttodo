import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  FileSpreadsheet,
  History,
  Loader2,
  LogOut,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Timer,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useId, useRef, useState } from 'react'
import { loadLatestAutoBackup, type AutoBackupRecord } from '../lib/backup-db'
import {
  createCloudSnapshot,
  deleteCloudSnapshot,
  fetchCloudSnapshotData,
  listCloudSnapshots,
  listStudySessions,
  type CloudSnapshotMeta,
  type StudySessionRow,
} from '../lib/cloud-sync'
import { cn } from '../lib/cn'
import { formatShortDate, formatTimeShort, getBackupStatus } from '../lib/dates'
import {
  createBackupPayload,
  validateBackupJson,
  type BackupSummary,
} from '../lib/schema'
import {
  buildStudyChecklistCsv,
  DAILY_GOAL_OPTIONS,
  downloadTextFile,
  PREFS_UPDATED_EVENT,
  readDailyGoal,
  writeDailyGoal,
} from '../lib/study-stats'
import { useTrackerStore } from '../store/useTrackerStore'
import {
  BACKUP_REMINDER_DAYS,
  SCHEMA_VERSION,
  type PersistedData,
} from '../types/tracker'
import { DateInputDMY } from './DateInputDMY'
import { ResetDialog } from './ResetDialog'

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error'

interface DataViewProps {
  today: string
  nowMs?: number
  userId?: string | null
  userEmail?: string | null
  cloudStatus?: CloudSyncStatus
  cloudError?: string | null
  lastSyncedAt?: string | null
  onNavigate?: (path: string) => void
  onSyncNow?: () => void
  onSignOut?: () => void
}

function formatSavedAgo(iso: string | null, nowMs?: number): string {
  if (!iso) return 'Saved locally'
  const savedMs = new Date(iso).getTime()
  if (!Number.isFinite(savedMs)) return 'Saved locally'
  if (nowMs === undefined) {
    const t = formatTimeShort(iso)
    return t ? `Saved at ${t}` : 'Saved locally'
  }
  const diffSec = Math.max(0, Math.floor((nowMs - savedMs) / 1000))
  if (diffSec < 45) return 'Last saved: just now'
  if (diffSec < 3600) return `Last saved: ${Math.floor(diffSec / 60)}m ago`
  const t = formatTimeShort(iso)
  return t ? `Saved at ${t}` : 'Saved locally'
}

export function DataView({
  today,
  nowMs,
  userId = null,
  userEmail = null,
  cloudStatus = 'idle',
  cloudError = null,
  lastSyncedAt = null,
  onNavigate,
  onSyncNow,
  onSignOut,
}: DataViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const subjects = useTrackerStore((s) => s.subjects)
  const lastSavedAt = useTrackerStore((s) => s.lastSavedAt)
  const lastBackupAt = useTrackerStore((s) => s.lastBackupAt)
  const saveError = useTrackerStore((s) => s.saveError)
  const setFirstExamDate = useTrackerStore((s) => s.setFirstExamDate)
  const setSubjectExamDate = useTrackerStore((s) => s.setSubjectExamDate)
  const setSubjectInEndSems = useTrackerStore((s) => s.setSubjectInEndSems)
  const soundMuted = useTrackerStore((s) => s.soundMuted)
  const toggleSoundMuted = useTrackerStore((s) => s.toggleSoundMuted)
  const recordBackup = useTrackerStore((s) => s.recordBackup)
  const replaceAllData = useTrackerStore((s) => s.replaceAllData)
  const resetAllData = useTrackerStore((s) => s.resetAllData)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const firstExamInputId = useId()

  const [dailyGoal, setDailyGoal] = useState<number>(() => readDailyGoal())

  useEffect(() => {
    const syncGoal = () => setDailyGoal(readDailyGoal())
    window.addEventListener(PREFS_UPDATED_EVENT, syncGoal)
    window.addEventListener('storage', syncGoal)
    return () => {
      window.removeEventListener(PREFS_UPDATED_EVENT, syncGoal)
      window.removeEventListener('storage', syncGoal)
    }
  }, [])
  const [exportNotice, setExportNotice] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [importNotice, setImportNotice] = useState<string | null>(null)
  const [pendingImport, setPendingImport] = useState<{
    fileName: string
    data: PersistedData
    summary: BackupSummary
  } | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetNotice, setResetNotice] = useState<string | null>(null)
  const [confirmRecover, setConfirmRecover] = useState(false)
  const [autoBackup, setAutoBackup] = useState<AutoBackupRecord | null>(null)
  const [snapshots, setSnapshots] = useState<CloudSnapshotMeta[]>([])
  const [sessions, setSessions] = useState<StudySessionRow[]>([])
  const [snapshotBusy, setSnapshotBusy] = useState(false)
  const [cloudNotice, setCloudNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    let alive = true
    void Promise.all([
      listCloudSnapshots(userId, 6),
      listStudySessions(userId, 8),
    ]).then(([snapRes, sessRes]) => {
      if (!alive) return
      if (snapRes.ok) setSnapshots(snapRes.value)
      if (sessRes.ok) setSessions(sessRes.value)
    })
    return () => {
      alive = false
    }
  }, [userId, lastSyncedAt])

  const handleSaveSnapshot = async () => {
    if (!userId) return
    setSnapshotBusy(true)
    setCloudNotice(null)
    const res = await createCloudSnapshot(
      userId,
      {
        firstExamDate,
        subjects,
        theme: 'light',
        lastSavedAt,
        lastBackupAt,
      },
      `Saved ${formatShortDate(today)}`,
    )
    if (res.ok) {
      setSnapshots((prev) => [res.value, ...prev].slice(0, 6))
      setCloudNotice('Saved cloud snapshot to Supabase.')
    } else {
      setCloudNotice(`Snapshot failed: ${res.error}`)
    }
    setSnapshotBusy(false)
  }

  const handleRestoreSnapshot = async (snap: CloudSnapshotMeta) => {
    if (!userId) return
    setSnapshotBusy(true)
    setCloudNotice(null)
    const res = await fetchCloudSnapshotData(userId, snap.id)
    if (res.ok) {
      replaceAllData(res.value)
      setCloudNotice(`Restored "${snap.label}" (${snap.total_ticks} ticks).`)
    } else {
      setCloudNotice(`Restore failed: ${res.error}`)
    }
    setSnapshotBusy(false)
  }

  const handleDeleteSnapshot = async (snapId: string) => {
    if (!userId) return
    const res = await deleteCloudSnapshot(userId, snapId)
    if (res.ok) {
      setSnapshots((prev) => prev.filter((s) => s.id !== snapId))
    }
  }

  useEffect(() => {
    let alive = true
    void loadLatestAutoBackup().then((rec) => {
      if (alive) setAutoBackup(rec)
    })
    return () => {
      alive = false
    }
  }, [lastSavedAt])

  const lastSavedLabel = formatSavedAgo(lastSavedAt, nowMs)
  const backupStatus = getBackupStatus(lastBackupAt, today, BACKUP_REMINDER_DAYS)

  const handleExport = () => {
    const exportedIso = new Date().toISOString()
    const payload = createBackupPayload({
      firstExamDate,
      subjects,
      theme: 'light',
      lastSavedAt,
      lastBackupAt: exportedIso,
    })
    downloadTextFile(
      JSON.stringify(payload, null, 2),
      `revision-tracker-backup-${today}.json`,
      'application/json',
    )
    recordBackup()
    setExportNotice(`Downloaded revision-tracker-backup-${today}.json`)
    setResetNotice(null)
  }

  const handleExportCsv = () => {
    const csv = buildStudyChecklistCsv(subjects, nowMs ?? Date.now())
    downloadTextFile(csv, `t-to-do-checklist-${today}.csv`, 'text/csv;charset=utf-8')
    setExportNotice(`Downloaded t-to-do-checklist-${today}.csv`)
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null)
    setImportNotice(null)
    setPendingImport(null)
    setResetNotice(null)

    const file = e.target.files?.[0]
    if (!file) return

    try {
      const text = await file.text()
      const result = validateBackupJson(text)
      if (!result.ok) {
        setImportError(result.error)
      } else {
        setPendingImport({
          fileName: file.name,
          data: result.value.data,
          summary: result.value.summary,
        })
      }
    } catch {
      setImportError('Could not read the selected file.')
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const confirmImport = () => {
    if (!pendingImport) return
    replaceAllData(pendingImport.data)
    setImportNotice(
      `Restored ${pendingImport.summary.subjects} subjects and ${pendingImport.summary.totalTicks} ticks from ${pendingImport.fileName}.`,
    )
    setPendingImport(null)
  }

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto max-w-[920px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8"
    >
      <div className="glass-surface relative overflow-hidden rounded-2xl p-5 sm:p-8">
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-ink" />
        <header className="border-b border-line pb-6">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Data &amp; Timetable
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Everything saves automatically in this browser. Sign in to sync across
            devices, manage exam dates, daily targets, and backups below.
          </p>
        </header>

        <div className="divide-y divide-line">
          {/* Account & Cloud Sync */}
          <section className="py-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-ink">
                  Account &amp; cloud sync
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  {userEmail
                    ? 'Your subjects, ticks, notes, and forgetting curves sync automatically via Supabase.'
                    : 'Sign in once on any browser to back up and restore all your progress automatically.'}
                </p>
              </div>
              {userEmail && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink">
                  {cloudStatus === 'syncing' ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin text-ink-muted" aria-hidden="true" />
                      <span>Syncing...</span>
                    </>
                  ) : cloudStatus === 'error' ? (
                    <>
                      <CloudOff className="size-3.5 text-[var(--exam-urgent)]" aria-hidden="true" />
                      <span className="text-[var(--exam-urgent)]">Sync error</span>
                    </>
                  ) : (
                    <>
                      <Cloud className="size-3.5 text-[var(--status-done-fg)]" aria-hidden="true" />
                      <span>Synced</span>
                    </>
                  )}
                </span>
              )}
            </div>

            {userEmail ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle/60 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{userEmail}</p>
                  <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                    {cloudError
                      ? cloudError
                      : lastSyncedAt
                        ? `Last cloud sync: ${formatSavedAgo(lastSyncedAt, nowMs).replace(/^Last saved:\s*/i, '')}`
                        : 'Connected to Supabase'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onSyncNow && (
                    <button
                      type="button"
                      onClick={onSyncNow}
                      disabled={cloudStatus === 'syncing'}
                      className="btn-press inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-subtle disabled:opacity-60"
                    >
                      <RefreshCw className={`size-3.5 ${cloudStatus === 'syncing' ? 'animate-spin' : ''}`} aria-hidden="true" />
                      Sync now
                    </button>
                  )}
                  {onSignOut && (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="btn-press inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-subtle"
                    >
                      <LogOut className="size-3.5" aria-hidden="true" />
                      Sign out
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate?.('/login')}
                  className="btn-press inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-[var(--ink-inverse)] hover:opacity-92"
                >
                  <Cloud className="size-4" aria-hidden="true" />
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate?.('/signup')}
                  className="btn-press inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
                >
                  Create account
                </button>
              </div>
            )}

            {userEmail && userId && (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {/* Cloud Recovery Snapshots */}
                <div className="rounded-xl border border-line bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <History className="size-3.5 text-ink-muted" aria-hidden="true" />
                      Cloud snapshots
                    </span>
                    <button
                      type="button"
                      disabled={snapshotBusy}
                      onClick={() => void handleSaveSnapshot()}
                      className="btn-press inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-line-strong bg-surface-subtle px-2.5 text-[11px] font-medium text-ink hover:bg-track disabled:opacity-55"
                    >
                      <Save className="size-3" aria-hidden="true" />
                      Save snapshot
                    </button>
                  </div>
                  {cloudNotice && (
                    <p className="mt-2 text-[11px] font-medium text-ink-muted" role="status">
                      {cloudNotice}
                    </p>
                  )}
                  {snapshots.length === 0 ? (
                    <p className="mt-2.5 text-xs text-ink-muted">
                      Save a snapshot anytime to roll back from any device.
                    </p>
                  ) : (
                    <ul className="mt-2.5 divide-y divide-line">
                      {snapshots.map((snap) => (
                        <li key={snap.id} className="flex items-center justify-between gap-2 py-2 text-xs tabular-nums">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">{snap.label}</p>
                            <p className="text-[11px] text-ink-muted">
                              {snap.studied_units} studied · {snap.total_ticks} ticks
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={snapshotBusy}
                              onClick={() => void handleRestoreSnapshot(snap)}
                              className="btn-press min-h-[28px] rounded-md border border-line px-2 text-[11px] font-medium text-ink hover:bg-surface-subtle"
                            >
                              Restore
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete snapshot ${snap.label}`}
                              onClick={() => void handleDeleteSnapshot(snap.id)}
                              className="btn-press inline-flex size-7 items-center justify-center rounded-md text-ink-muted hover:bg-red-50 hover:text-[var(--exam-urgent)]"
                            >
                              <Trash2 className="size-3" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Focus Timer Sessions Log */}
                <div className="rounded-xl border border-line bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <Timer className="size-3.5 text-ink-muted" aria-hidden="true" />
                      Focus sessions
                    </span>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      {Math.round(sessions.reduce((acc, s) => acc + s.duration_seconds, 0) / 60)} min total
                    </span>
                  </div>
                  {sessions.length === 0 ? (
                    <p className="mt-2.5 text-xs text-ink-muted">
                      Complete a Focus Timer session to track your deep-work history here.
                    </p>
                  ) : (
                    <ul className="mt-2.5 divide-y divide-line">
                      {sessions.slice(0, 5).map((sess) => {
                        const subj = subjects.find((s) => s.id === sess.subject_id)
                        return (
                          <li key={sess.id} className="flex items-center justify-between gap-2 py-2 text-xs tabular-nums">
                            <span className="truncate font-medium text-ink">
                              {subj?.name ?? sess.subject_id}
                            </span>
                            <span className="shrink-0 text-ink-muted">
                              {Math.max(1, Math.round(sess.duration_seconds / 60))}m ·{' '}
                              {formatTimeShort(sess.completed_at) ?? ''}
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Autosave status */}
          <section className="py-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-ink">
                  Autosave status
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Every tick, note, exam date, and preference saves instantly.
                  Schema v{SCHEMA_VERSION}.
                </p>
              </div>
              {saveError ? (
                <span role="alert" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                  <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                  Save failed — export a backup
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink tabular-nums">
                  <CheckCircle2 className="size-4 text-ink-muted" aria-hidden="true" />
                  {lastSavedLabel}
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-ink-muted tabular-nums">
              {backupStatus.label}
              {backupStatus.needsReminder &&
                ' — consider saving a fresh JSON copy.'}
            </p>
            <AnimatePresence>
              {autoBackup && (
                <motion.div
                  key="auto-backup-banner"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5 text-xs"
                >
                  <span className="text-ink-muted tabular-nums">
                    {confirmRecover
                      ? 'Replace current progress with the IndexedDB snapshot?'
                      : `IndexedDB auto-backup snapshot (${formatTimeShort(autoBackup.savedAt) ?? 'recent'}).`}
                  </span>
                  {confirmRecover ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          replaceAllData(autoBackup.data)
                          setConfirmRecover(false)
                          setPendingImport(null)
                          setImportError(null)
                          setResetNotice(null)
                          setImportNotice('Restored from rolling IndexedDB auto-backup snapshot.')
                        }}
                        className="btn-press min-h-[36px] rounded-lg bg-ink px-3 font-medium text-[var(--ink-inverse)]"
                      >
                        Confirm restore
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRecover(false)}
                        className="btn-press min-h-[36px] rounded-lg border border-line-strong bg-surface px-3 font-medium text-ink hover:bg-surface-subtle"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRecover(true)}
                      className="btn-press min-h-[36px] rounded-lg border border-line-strong bg-surface px-3 font-medium text-ink hover:bg-surface-subtle"
                    >
                      Recover snapshot
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Preferences (Light-only: Daily goal + Sound) */}
          <section className="py-6">
            <h2 className="font-display text-base font-semibold text-ink">
              Preferences
            </h2>
            <div className="mt-4 flex flex-wrap items-center gap-6">
              <div>
                <span className="mb-1.5 block text-xs font-medium text-ink-muted">
                  Daily revision goal (units/day)
                </span>
                <div className="inline-flex rounded-xl border border-line bg-surface-subtle p-0.5" role="group" aria-label="Daily revision goal">
                  {DAILY_GOAL_OPTIONS.map((opt) => {
                    const active = dailyGoal === opt
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setDailyGoal(opt)
                          writeDailyGoal(opt)
                          onSyncNow?.()
                        }}
                        aria-pressed={active}
                        className={cn(
                          'btn-press min-h-[38px] min-w-[40px] rounded-lg px-2.5 text-xs font-medium tabular-nums transition-colors',
                          active
                            ? 'bg-ink text-[var(--ink-inverse)]'
                            : 'text-ink-muted hover:text-ink',
                        )}
                      >
                        {opt}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-ink-muted">
                  Click &amp; chime audio
                </span>
                <button
                  type="button"
                  onClick={() => {
                    toggleSoundMuted()
                    onSyncNow?.()
                  }}
                  aria-pressed={!soundMuted}
                  className="btn-press inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
                >
                  {soundMuted ? (
                    <>
                      <VolumeX className="size-4 text-ink-muted" aria-hidden="true" />
                      <span>Sound off</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="size-4 text-ink" aria-hidden="true" />
                      <span>Sound on</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Default first exam date */}
          <section className="py-6">
            <label
              htmlFor={firstExamInputId}
              className="block font-display text-base font-semibold text-ink"
            >
              Default first exam date
            </label>
            <p className="mt-1 text-sm text-ink-muted">
              Used for countdown and urgency until individual subject dates are set.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <input
                id={firstExamInputId}
                type="date"
                value={firstExamDate}
                onChange={(e) => {
                  if (e.target.value) setFirstExamDate(e.target.value)
                }}
                className="min-h-[44px] rounded-xl border border-line-strong bg-surface px-3 text-sm text-ink tabular-nums"
              />
              <span className="text-sm text-ink-muted">
                {formatShortDate(firstExamDate, true)}
              </span>
            </div>
          </section>

          {/* Bulk Exam Timetable Editor */}
          <section className="py-6">
            <h2 className="font-display text-base font-semibold text-ink">
              Exam timetable
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Set exam dates for all 10 subjects in one place. Switching a subject off
              removes it from countdown and Revise queue.
            </p>

            <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
              {subjects.map((subject) => (
                <li
                  key={subject.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-[160px]">
                    <p className="text-sm font-medium text-ink">{subject.name}</p>
                    <p className="text-xs text-ink-muted">Semester {subject.semester}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <DateInputDMY
                      id={`timetable-date-${subject.id}`}
                      value={subject.examDate}
                      onChange={(iso) => setSubjectExamDate(subject.id, iso)}
                    />
                    <button
                      type="button"
                      role="switch"
                      aria-checked={subject.inEndSems}
                      aria-label={`${subject.name} in end-sems`}
                      onClick={() => setSubjectInEndSems(subject.id, !subject.inEndSems)}
                      className={cn(
                        'btn-press min-h-[38px] rounded-lg border px-2.5 text-xs font-medium transition-colors',
                        subject.inEndSems
                          ? 'border-ink bg-ink text-[var(--ink-inverse)]'
                          : 'border-line-strong bg-surface text-ink-muted hover:text-ink',
                      )}
                    >
                      {subject.inEndSems ? 'Active' : 'Off'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Export */}
          <section className="py-6">
            <h2 className="font-display text-base font-semibold text-ink">
              Export &amp; Print
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Save a full JSON backup, download a spreadsheet CSV checklist, or print a
              clean black-and-white study plan.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="btn-press inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-[var(--ink-inverse)] hover:opacity-92"
              >
                <Download className="size-4" aria-hidden="true" />
                Export JSON backup
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="btn-press inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
              >
                <FileSpreadsheet className="size-4" aria-hidden="true" />
                Export CSV checklist
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-press no-print inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
              >
                <Printer className="size-4" aria-hidden="true" />
                Print study plan
              </button>
            </div>
            {exportNotice && (
              <p className="mt-2.5 text-sm text-ink-muted" role="status">
                {exportNotice}
              </p>
            )}
          </section>

          {/* Import */}
          <section className="py-6">
            <h2 className="font-display text-base font-semibold text-ink">
              Import backup
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Validates the JSON file strictly before replacing anything currently saved.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="sr-only"
              aria-label="Choose JSON backup file"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-press mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
            >
              <Upload className="size-4" aria-hidden="true" />
              Choose backup file
            </button>

            <AnimatePresence>
              {importError && (
                <motion.div
                  key="import-error"
                  role="alert"
                  initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-3 rounded-xl border border-line-strong bg-surface-subtle px-4 py-3 text-sm text-ink"
                >
                  <strong className="font-medium">Import rejected:</strong>{' '}
                  {importError} Your existing data was not changed.
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {pendingImport && (
                <motion.div
                  key="pending-import"
                  initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-4 rounded-xl border border-line-strong bg-surface p-4"
                >
                  <p className="font-display text-base font-semibold text-ink">
                    Ready to restore &ldquo;{pendingImport.fileName}&rdquo;
                  </p>
                  <p className="mt-1 text-sm text-ink-muted tabular-nums">
                    {pendingImport.summary.subjects} subjects ·{' '}
                    {pendingImport.summary.units} units ·{' '}
                    {pendingImport.summary.studiedUnits} studied ·{' '}
                    {pendingImport.summary.totalTicks} total ticks · schema v
                    {pendingImport.summary.schemaVersion}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={confirmImport}
                      className="btn-press min-h-[44px] rounded-xl bg-ink px-4 text-sm font-medium text-[var(--ink-inverse)] hover:opacity-92"
                    >
                      Replace current data
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingImport(null)}
                      className="btn-press min-h-[44px] rounded-xl border border-line px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
                    >
                      Cancel
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {importNotice && (
              <p className="mt-2.5 text-sm font-medium text-ink" role="status">
                {importNotice}
              </p>
            )}
          </section>

          {/* Reset all */}
          <section className="py-6">
            <h2 className="font-display text-base font-semibold text-ink">
              Reset all
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Clears every tick, note, date, and custom unit back to 0% across the 10
              subjects. Requires typing <span className="font-mono font-medium text-ink">RESET</span>.
            </p>
            <button
              type="button"
              onClick={() => setResetOpen(true)}
              className="btn-press mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-ink px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Reset all data
            </button>
            {resetNotice && (
              <p className="mt-2.5 text-sm text-ink-muted" role="status">
                {resetNotice}
              </p>
            )}
          </section>
        </div>

        <ResetDialog
          open={resetOpen}
          onClose={() => setResetOpen(false)}
          onConfirm={() => {
            resetAllData()
            setImportNotice(null)
            setPendingImport(null)
            setResetNotice('All progress has been reset to 0%.')
          }}
        />
      </div>
    </motion.div>
  )
}
