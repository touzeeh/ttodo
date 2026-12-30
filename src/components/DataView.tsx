import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Moon,
  RotateCcw,
  Sun,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useId, useRef, useState } from 'react'
import { loadLatestAutoBackup, type AutoBackupRecord } from '../lib/backup-db'
import { formatShortDate, formatTimeShort, getBackupStatus } from '../lib/dates'
import {
  createBackupPayload,
  validateBackupJson,
  type BackupSummary,
} from '../lib/schema'
import { useTrackerStore } from '../store/useTrackerStore'
import {
  BACKUP_REMINDER_DAYS,
  SCHEMA_VERSION,
  type PersistedData,
} from '../types/tracker'
import { ResetDialog } from './ResetDialog'

interface DataViewProps {
  today: string
  nowMs?: number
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

export function DataView({ today, nowMs }: DataViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const subjects = useTrackerStore((s) => s.subjects)
  const theme = useTrackerStore((s) => s.theme)
  const lastSavedAt = useTrackerStore((s) => s.lastSavedAt)
  const lastBackupAt = useTrackerStore((s) => s.lastBackupAt)
  const saveError = useTrackerStore((s) => s.saveError)
  const setFirstExamDate = useTrackerStore((s) => s.setFirstExamDate)
  const setTheme = useTrackerStore((s) => s.setTheme)
  const soundMuted = useTrackerStore((s) => s.soundMuted)
  const toggleSoundMuted = useTrackerStore((s) => s.toggleSoundMuted)
  const recordBackup = useTrackerStore((s) => s.recordBackup)
  const replaceAllData = useTrackerStore((s) => s.replaceAllData)
  const resetAllData = useTrackerStore((s) => s.resetAllData)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const firstExamInputId = useId()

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
      theme,
      lastSavedAt,
      lastBackupAt: exportedIso,
    })
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `revision-tracker-backup-${today}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    recordBackup()
    setExportNotice(`Downloaded revision-tracker-backup-${today}.json`)
    setResetNotice(null)
  }

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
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
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto max-w-3xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10"
    >
      <div className="bento-glass rounded-3xl p-5 sm:p-8">
      <header className="border-b border-line pb-6">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Data &amp; Backup
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted text-pretty">
          Everything saves automatically to this browser with no account and no
          server. Export a JSON copy before clearing browser data or switching
          devices.
        </p>
      </header>

      <div className="divide-y divide-line">
        {/* Autosave status */}
        <section className="py-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                Autosave status
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Every tick, rename, exam date, and preference saves immediately.
                Schema version v{SCHEMA_VERSION}.
              </p>
            </div>
            {saveError ? (
              <span
                role="alert"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-ink"
              >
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
              ' — it has been a week since your last export. Consider saving a fresh copy.'}
          </p>
          <AnimatePresence>
            {autoBackup && (
              <motion.div
                key="auto-backup-banner"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle/50 px-3.5 py-2.5 text-xs"
              >
                <span className="text-ink-muted tabular-nums">
                  {confirmRecover
                    ? 'Replace current progress with the IndexedDB snapshot?'
                    : `Rolling auto-backup snapshot saved in IndexedDB (${formatTimeShort(autoBackup.savedAt) ?? 'recent'}).`}
                </span>
                {confirmRecover ? (
                  <div className="flex items-center gap-1.5">
                    <motion.button
                      type="button"
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                      onClick={() => {
                        replaceAllData(autoBackup.data)
                        setConfirmRecover(false)
                        setPendingImport(null)
                        setImportError(null)
                        setResetNotice(null)
                        setImportNotice('Restored from rolling IndexedDB auto-backup snapshot.')
                      }}
                      className="min-h-[38px] rounded-lg bg-ink px-3 font-semibold text-[var(--ink-inverse)]"
                    >
                      Confirm restore
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                      onClick={() => setConfirmRecover(false)}
                      className="min-h-[38px] rounded-lg border border-line-strong bg-surface px-3 font-semibold text-ink hover:bg-surface-subtle"
                    >
                      Cancel
                    </motion.button>
                  </div>
                ) : (
                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                    onClick={() => setConfirmRecover(true)}
                    className="min-h-[38px] rounded-lg border border-line-strong bg-surface px-3 font-semibold text-ink hover:bg-surface-subtle"
                  >
                    Recover snapshot
                  </motion.button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Appearance & Sound preferences (accessible on phone & desktop without Ctrl+K) */}
        <section className="py-6">
          <h2 className="font-display text-lg font-semibold text-ink">
            Appearance &amp; Sound
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Choose your theme and soft click feedback. Both persist locally.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <div
              role="group"
              aria-label="Theme preference"
              className="inline-flex rounded-xl border border-line bg-surface-subtle/70 p-0.5"
            >
              {(['light', 'dark'] as const).map((mode) => {
                const active = theme === mode
                return (
                  <motion.button
                    key={mode}
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                    onClick={() => setTheme(mode)}
                    aria-pressed={active}
                    className={`relative inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] px-3.5 text-sm font-semibold transition-colors ${
                      active ? 'text-[var(--ink-inverse)]' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="data-theme-pill"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 460, damping: 32 }
                        }
                        className="absolute inset-0 rounded-[10px] bg-ink shadow-sm"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      {mode === 'light' ? (
                        <Sun className="size-4" aria-hidden="true" />
                      ) : (
                        <Moon className="size-4" aria-hidden="true" />
                      )}
                      {mode === 'light' ? 'Light' : 'Dark'}
                    </span>
                  </motion.button>
                )
              })}
            </div>

            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
              onClick={toggleSoundMuted}
              aria-pressed={!soundMuted}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-subtle"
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
            </motion.button>
          </div>
        </section>

        {/* First exam date */}
        <section className="py-6">
          <label
            htmlFor={firstExamInputId}
            className="block font-display text-lg font-semibold text-ink"
          >
            Default first exam date
          </label>
          <p className="mt-1 text-sm text-ink-muted text-pretty">
            Used for the Home countdown until you set individual subject exam
            dates.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <input
              id={firstExamInputId}
              type="date"
              value={firstExamDate}
              onChange={(e) => {
                if (e.target.value) setFirstExamDate(e.target.value)
              }}
              className="min-h-[44px] rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink tabular-nums"
            />
            <span className="text-sm text-ink-muted">
              {formatShortDate(firstExamDate, true)}
            </span>
          </div>
        </section>

        {/* Export */}
        <section className="py-6">
          <h2 className="font-display text-lg font-semibold text-ink">
            Export backup
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Saves all subjects, units, ticks, confidence levels, dates, and
            settings as a versioned JSON file.
          </p>
          <button
            type="button"
            onClick={handleExport}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-ink px-4 text-sm font-medium text-[var(--ink-inverse)] transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            <Download className="size-4" aria-hidden="true" />
            Export JSON backup
          </button>
          {exportNotice && (
            <p className="mt-2.5 text-sm text-ink-muted" role="status">
              {exportNotice}
            </p>
          )}
        </section>

        {/* Import */}
        <section className="py-6">
          <h2 className="font-display text-lg font-semibold text-ink">
            Import backup
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Validates the JSON file strictly before replacing anything currently
            saved.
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
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle active:scale-[0.98]"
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
                transition={{ duration: 0.18 }}
                className="mt-3 rounded-lg border border-line-strong bg-surface-subtle px-4 py-3 text-sm text-ink"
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
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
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
                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                    onClick={confirmImport}
                    className="min-h-[44px] rounded-lg bg-ink px-4 text-sm font-medium text-[var(--ink-inverse)] transition-opacity hover:opacity-90"
                  >
                    Replace current data
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                    onClick={() => setPendingImport(null)}
                    className="min-h-[44px] rounded-lg border border-line px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle"
                  >
                    Cancel
                  </motion.button>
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
          <h2 className="font-display text-lg font-semibold text-ink">
            Reset all
          </h2>
          <p className="mt-1 text-sm text-ink-muted text-pretty">
            Clears every tick, date, confidence rating, and custom unit back to
            0% across the 10 subjects. Requires typing{' '}
            <span className="font-mono font-medium text-ink">RESET</span>.
          </p>
          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-ink px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle active:scale-[0.98]"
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
