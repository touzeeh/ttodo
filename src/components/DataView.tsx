import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  Download,
  FileSpreadsheet,
  History,
  Loader2,
  LogOut,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Timer,
  Trash2,
  Upload,
  User,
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
import { getSubjectAccent } from '../lib/subject-colors'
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
    const syncGoal = () => setDailyGoal(readDailyGoal())
    window.addEventListener(PREFS_UPDATED_EVENT, syncGoal)
    window.addEventListener('storage', syncGoal)
    return () => {
      window.removeEventListener(PREFS_UPDATED_EVENT, syncGoal)
      window.removeEventListener('storage', syncGoal)
    }
  }, [])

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
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 pb-24 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      {/* Header Card */}
      <section className="hud hud-neon p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="label">Storage · Sync · Timetable</p>
            <h1 className="mt-1 font-display text-3xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea] sm:text-4xl">
              Data<span className="text-[#3dfc8a]">.</span>
            </h1>
            <p className="mt-1 font-mono text-xs text-[#90a299]">
              Autosave, cloud sync, recovery snapshots, exam timetable, and exports.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
            <span className="inline-flex items-center gap-1.5 border border-[#223029] bg-[#080c0a] px-2.5 py-1.5 font-semibold text-[#e6f0ea]">
              <Database className="size-3.5 text-[#fd9432]" aria-hidden="true" />
              Schema v{SCHEMA_VERSION}
            </span>
            {saveError ? (
              <span role="alert" className="inline-flex items-center gap-1.5 border border-[#ff4d5a]/60 bg-[#150d0e] px-2.5 py-1.5 font-semibold text-[#ff8e96]">
                <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                Save failed — export a backup
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 border border-[#3dfc8a]/50 bg-[#0b1f15] px-2.5 py-1.5 font-semibold text-[#3dfc8a]">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                {lastSavedLabel}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Account & Cloud Sync Card */}
      <section className="hud p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="label">Supabase Sync</p>
            <h2 className="mt-1 font-display text-xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
              Account &amp; Cloud Sync
            </h2>
            <p className="mt-0.5 font-mono text-xs text-[#90a299]">
              {userEmail
                ? 'Your subjects, ticks, notes, and forgetting curves sync automatically via Supabase.'
                : 'Sign in once on any browser to back up and restore all your progress automatically.'}
            </p>
          </div>
          {userEmail && (
            <span className="inline-flex items-center gap-1.5 border border-[#223029] bg-[#080c0a] px-2.5 py-1 font-mono text-xs font-semibold uppercase tracking-wider text-[#e6f0ea]">
              {cloudStatus === 'syncing' ? (
                <>
                  <Loader2 className="size-3.5 animate-spin text-[#fd9432]" aria-hidden="true" />
                  <span>Syncing...</span>
                </>
              ) : cloudStatus === 'error' ? (
                <>
                  <CloudOff className="size-3.5 text-[#ff4d5a]" aria-hidden="true" />
                  <span className="text-[#ff6b76]">Sync error</span>
                </>
              ) : (
                <>
                  <Cloud className="size-3.5 text-[#3dfc8a]" aria-hidden="true" />
                  <span className="text-[#3dfc8a]">Synced</span>
                </>
              )}
            </span>
          )}
        </div>

        {userEmail ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-[#223029] bg-[#080c0a] px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-mono text-sm font-semibold text-[#e6f0ea]">{userEmail}</p>
              <p className="mt-0.5 font-mono text-[11px] text-[#90a299] tabular-nums">
                {cloudError
                  ? cloudError
                  : lastSyncedAt
                    ? `Last cloud sync: ${formatSavedAgo(lastSyncedAt, nowMs).replace(/^Last saved:\s*/i, '')}`
                    : 'Connected to Supabase'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('/profile')}
                  className="btn-ghost min-h-[38px] px-3 py-1.5 text-[11px]"
                >
                  <User className="size-3.5" aria-hidden="true" />
                  Profile
                </button>
              )}
              {onSyncNow && (
                <button
                  type="button"
                  onClick={onSyncNow}
                  disabled={cloudStatus === 'syncing'}
                  className="btn-ghost min-h-[38px] px-3 py-1.5 text-[11px] disabled:opacity-60"
                >
                  <RefreshCw className={`size-3.5 ${cloudStatus === 'syncing' ? 'animate-spin' : ''}`} aria-hidden="true" />
                  Sync now
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="btn-danger-hud min-h-[38px] px-3 py-1.5 text-[11px]"
                >
                  <LogOut className="size-3.5" aria-hidden="true" />
                  Sign out
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate?.('/login')}
              className="btn-primary min-h-[42px]"
            >
              <Cloud className="size-4" aria-hidden="true" />
              Sign in
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('/signup')}
              className="btn-ghost min-h-[42px]"
            >
              Create account
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('/profile')}
              className="btn-flag min-h-[42px]"
            >
              <User className="size-4" aria-hidden="true" />
              Profile
            </button>
          </div>
        )}

        {userEmail && userId && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="border border-[#223029] bg-[#080c0a] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#e6f0ea]">
                  <History className="size-3.5 text-[#3dfc8a]" aria-hidden="true" />
                  Cloud snapshots
                </span>
                <button
                  type="button"
                  disabled={snapshotBusy}
                  onClick={() => void handleSaveSnapshot()}
                  className="btn-ghost min-h-[32px] px-2.5 py-1 text-[10px] disabled:opacity-55"
                >
                  <Save className="size-3" aria-hidden="true" />
                  Save snapshot
                </button>
              </div>
              {cloudNotice && (
                <p className="mt-2 font-mono text-[11px] text-[#3dfc8a]" role="status">
                  {cloudNotice}
                </p>
              )}
              {snapshots.length === 0 ? (
                <p className="mt-2.5 font-mono text-xs text-[#90a299]">
                  Save a snapshot anytime to roll back from any device.
                </p>
              ) : (
                <ul className="mt-2.5 divide-y divide-[#223029]">
                  {snapshots.map((snap) => (
                    <li key={snap.id} className="flex items-center justify-between gap-2 py-2 font-mono text-xs tabular-nums">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#e6f0ea]">{snap.label}</p>
                        <p className="text-[11px] text-[#90a299]">
                          {snap.studied_units} studied · {snap.total_ticks} ticks
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={snapshotBusy}
                          onClick={() => void handleRestoreSnapshot(snap)}
                          className="btn-press min-h-[28px] border border-[#223029] bg-[#0d1412] px-2 text-[10px] font-semibold uppercase text-[#3dfc8a] hover:border-[#3dfc8a]"
                        >
                          Restore
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete snapshot ${snap.label}`}
                          onClick={() => void handleDeleteSnapshot(snap.id)}
                          className="btn-press inline-flex size-7 items-center justify-center text-[#90a299] hover:text-[#ff6b76]"
                        >
                          <Trash2 className="size-3" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border border-[#223029] bg-[#080c0a] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#e6f0ea]">
                  <Timer className="size-3.5 text-[#fd9432]" aria-hidden="true" />
                  Focus sessions
                </span>
                <span className="font-mono text-[11px] text-[#90a299] tabular-nums">
                  {Math.round(sessions.reduce((acc, s) => acc + s.duration_seconds, 0) / 60)} min total
                </span>
              </div>
              {sessions.length === 0 ? (
                <p className="mt-2.5 font-mono text-xs text-[#90a299]">
                  Complete a Focus Timer session to track your deep-work history here.
                </p>
              ) : (
                <ul className="mt-2.5 divide-y divide-[#223029]">
                  {sessions.slice(0, 5).map((sess) => {
                    const subj = subjects.find((s) => s.id === sess.subject_id)
                    return (
                      <li key={sess.id} className="flex items-center justify-between gap-2 py-2 font-mono text-xs tabular-nums">
                        <span className="truncate font-semibold text-[#e6f0ea]">
                          {subj?.name ?? sess.subject_id}
                        </span>
                        <span className="shrink-0 text-[#90a299]">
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

        {/* Local Autosave & IndexedDB Snapshot */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-[#223029] bg-[#080c0a] px-4 py-3 font-mono text-xs">
          <span className="text-[#90a299] tabular-nums">
            {backupStatus.label}
            {backupStatus.needsReminder && ' — consider saving a fresh JSON copy.'}
          </span>
          <AnimatePresence>
            {autoBackup && (
              <motion.div
                key="auto-backup-inline"
                initial={prefersReducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-wrap items-center gap-2"
              >
                <span className="text-[#90a299] tabular-nums">
                  {confirmRecover
                    ? 'Replace current progress?'
                    : `Local snapshot (${formatTimeShort(autoBackup.savedAt) ?? 'recent'})`}
                </span>
                {confirmRecover ? (
                  <>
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
                      className="btn-primary min-h-[32px] px-2.5 py-1 text-[10px]"
                    >
                      Confirm restore
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRecover(false)}
                      className="btn-ghost min-h-[32px] px-2.5 py-1 text-[10px]"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRecover(true)}
                    className="btn-ghost min-h-[32px] px-2.5 py-1 text-[10px]"
                  >
                    Recover snapshot
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* Preferences + Default First Exam Date */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="hud p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-[#3dfc8a]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
              Preferences
            </h2>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-5">
            <div>
              <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#90a299]">
                Daily revision goal
              </span>
              <div className="inline-flex border border-[#223029] bg-[#080c0a] p-1" role="group" aria-label="Daily revision goal">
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
                        'btn-press min-h-[38px] min-w-[38px] px-2 font-mono text-xs font-bold tabular-nums transition-colors',
                        active ? 'bg-[#fd9432] text-[#1a0f05]' : 'text-[#90a299] hover:text-[#e6f0ea]',
                      )}
                    >
                      {opt}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#90a299]">
                Sound effects
              </span>
              <button
                type="button"
                onClick={() => {
                  toggleSoundMuted()
                  onSyncNow?.()
                }}
                aria-pressed={!soundMuted}
                className="btn-ghost min-h-[42px] text-xs"
              >
                {soundMuted ? (
                  <>
                    <VolumeX className="size-4 text-[#90a299]" aria-hidden="true" />
                    <span>Sound off</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="size-4 text-[#3dfc8a]" aria-hidden="true" />
                    <span>Sound on</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        <section className="hud p-5 sm:p-6">
          <label
            htmlFor={firstExamInputId}
            className="block font-display text-lg font-bold uppercase tracking-[0.06em] text-[#e6f0ea]"
          >
            Default First Exam Date
          </label>
          <p className="mt-1 font-mono text-xs text-[#90a299]">
            Used for countdown and urgency until individual subject dates are set.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input
              id={firstExamInputId}
              type="date"
              value={firstExamDate}
              onChange={(e) => {
                if (e.target.value) setFirstExamDate(e.target.value)
              }}
              className="field min-h-[44px] px-3 text-sm tabular-nums"
            />
            <span className="border border-[#223029] bg-[#080c0a] px-2.5 py-2 font-mono text-xs font-semibold text-[#3dfc8a]">
              {formatShortDate(firstExamDate, true)}
            </span>
          </div>
        </section>
      </div>

      {/* Exam Timetable */}
      <section className="hud p-5 sm:p-6">
        <div className="border-b border-[#223029] pb-3.5">
          <p className="label">Schedule Matrix</p>
          <h2 className="mt-1 font-display text-xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
            Exam Timetable
          </h2>
          <p className="mt-0.5 font-mono text-xs text-[#90a299]">
            Set exam dates for all 10 subjects in one place. Switching a subject off removes
            it from countdown and Revise queue.
          </p>
        </div>

        <ul className="mt-4 grid gap-2.5 md:grid-cols-2">
          {subjects.map((subject) => {
            const accent = getSubjectAccent(subject.id, 'dark')
            return (
              <li
                key={subject.id}
                className="flex flex-wrap items-center justify-between gap-3 border border-[#223029] bg-[#080c0a] px-3.5 py-3"
              >
                <div className="flex min-w-[140px] items-center gap-2.5">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: accent }}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-display text-sm font-bold uppercase tracking-[0.04em] leading-tight text-[#e6f0ea]">
                      {subject.name}
                    </p>
                    <p className="font-mono text-[10px] text-[#90a299]">
                      SEMESTER {subject.semester}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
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
                      'btn-press min-h-[38px] border px-2.5 font-mono text-[11px] font-bold uppercase tracking-wider transition-colors',
                      subject.inEndSems
                        ? 'border-[#3dfc8a] bg-[#3dfc8a] text-[#060907]'
                        : 'border-[#223029] bg-[#0d1412] text-[#90a299] hover:text-[#e6f0ea]',
                    )}
                  >
                    {subject.inEndSems ? 'Active' : 'Off'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      {/* Export & Import Bento */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="hud p-5 sm:p-6">
          <p className="label">Backup</p>
          <h2 className="mt-1 font-display text-lg font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
            Export &amp; Print
          </h2>
          <p className="mt-1 font-mono text-xs text-[#90a299]">
            Download a validated JSON backup, spreadsheet CSV checklist, or clean printable plan.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="btn-primary min-h-[42px] text-[11px]"
            >
              <Download className="size-4" aria-hidden="true" />
              Export JSON backup
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="btn-ghost min-h-[42px] text-[11px]"
            >
              <FileSpreadsheet className="size-4" aria-hidden="true" />
              Export CSV checklist
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-ghost no-print min-h-[42px] text-[11px]"
            >
              <Printer className="size-4" aria-hidden="true" />
              Print study plan
            </button>
          </div>
          {exportNotice && (
            <p className="mt-2.5 font-mono text-xs text-[#3dfc8a]" role="status">
              {exportNotice}
            </p>
          )}
        </section>

        <section className="hud p-5 sm:p-6">
          <p className="label-flag">Restore</p>
          <h2 className="mt-1 font-display text-lg font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
            Import Backup
          </h2>
          <p className="mt-1 font-mono text-xs text-[#90a299]">
            Strictly validates the JSON file before replacing anything currently saved.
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
            className="btn-ghost mt-4 min-h-[42px] text-[11px]"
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
                className="mt-3 border border-[#ff4d5a]/60 bg-[#150d0e] px-3.5 py-2.5 font-mono text-xs text-[#ff8e96]"
              >
                <strong className="font-bold">Import rejected:</strong> {importError} Your
                existing data was not changed.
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
                className="mt-4 border border-[#3dfc8a]/50 bg-[#080c0a] p-4"
              >
                <p className="font-display text-sm font-bold uppercase text-[#e6f0ea]">
                  Ready to restore &ldquo;{pendingImport.fileName}&rdquo;
                </p>
                <p className="mt-1 font-mono text-xs text-[#90a299] tabular-nums">
                  {pendingImport.summary.subjects} subjects · {pendingImport.summary.units} units ·{' '}
                  {pendingImport.summary.studiedUnits} studied · {pendingImport.summary.totalTicks}{' '}
                  ticks · schema v{pendingImport.summary.schemaVersion}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={confirmImport}
                    className="btn-primary min-h-[40px] px-4 py-1.5 text-[11px]"
                  >
                    Replace current data
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingImport(null)}
                    className="btn-ghost min-h-[40px] px-4 py-1.5 text-[11px]"
                  >
                    Cancel
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {importNotice && (
            <p className="mt-2.5 font-mono text-xs text-[#3dfc8a]" role="status">
              {importNotice}
            </p>
          )}
        </section>
      </div>

      {/* Danger Zone: Reset All */}
      <section className="hud hud-danger flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#ff6b76]">
            Destructive Action
          </p>
          <h2 className="mt-1 font-display text-lg font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
            Reset All
          </h2>
          <p className="mt-0.5 font-mono text-xs text-[#90a299]">
            Clears every tick, note, date, and custom unit back to 0%. Requires typing{' '}
            <span className="font-bold text-[#ff6b76]">RESET</span>.
          </p>
          {resetNotice && (
            <p className="mt-1.5 font-mono text-xs text-[#3dfc8a]" role="status">
              {resetNotice}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setResetOpen(true)}
          className="btn-danger-hud min-h-[44px]"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          Reset all data
        </button>
      </section>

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
  )
}
