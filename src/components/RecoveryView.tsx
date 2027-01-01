import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Download, RotateCcw, ShieldAlert, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { validateBackupJson, type BackupSummary } from '../lib/schema'
import { useTrackerStore } from '../store/useTrackerStore'
import type { PersistedData, StorageLoadError } from '../types/tracker'
import { ResetDialog } from './ResetDialog'

interface RecoveryViewProps {
  error: StorageLoadError
}

export function RecoveryView({ error }: RecoveryViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const replaceAllData = useTrackerStore((s) => s.replaceAllData)
  const resetAllData = useTrackerStore((s) => s.resetAllData)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [pendingImport, setPendingImport] = useState<{
    fileName: string
    data: PersistedData
    summary: BackupSummary
  } | null>(null)
  const [resetOpen, setResetOpen] = useState(false)

  const handleDownloadRaw = () => {
    if (!error.rawContent) return
    const blob = new Blob([error.rawContent], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'revision-tracker-raw-recovery.txt'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null)
    setPendingImport(null)
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const res = validateBackupJson(text)
      if (!res.ok) setImportError(res.error)
      else {
        setPendingImport({
          fileName: file.name,
          data: res.value.data,
          summary: res.value.summary,
        })
      }
    } catch {
      setImportError('Could not read the selected file.')
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-12 sm:px-6">
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="glass-surface relative overflow-hidden rounded-2xl p-6 sm:p-8"
      >
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-ink" />

        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-subtle text-ink">
            <ShieldAlert className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink text-balance">
              Saved data could not be loaded
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted text-pretty">
              {error.message}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          {error.rawContent !== null && (
            <button
              type="button"
              onClick={handleDownloadRaw}
              className="btn-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-white shadow-[0_2px_6px_rgba(17,19,24,0.16)] hover:opacity-92"
            >
              <Download className="size-4" aria-hidden="true" />
              Download raw saved data
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line-strong bg-white px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
          >
            <Upload className="size-4" aria-hidden="true" />
            Import a valid JSON backup
          </button>

          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="btn-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface-subtle/60 px-4 text-sm font-medium text-ink-muted hover:border-line-strong hover:text-ink"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Reset and replace saved data
          </button>
        </div>

        <AnimatePresence>
          {importError && (
            <motion.p
              key="recovery-import-error"
              role="alert"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[var(--exam-urgent)]"
            >
              {importError}
            </motion.p>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {pendingImport && (
            <motion.div
              key="recovery-pending-import"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              className="mt-4 rounded-xl border border-line-strong bg-surface-subtle/60 p-4"
            >
              <p className="text-sm font-medium text-ink">
                Valid backup: {pendingImport.summary.subjects} subjects,{' '}
                {pendingImport.summary.totalTicks} ticks.
              </p>
              <button
                type="button"
                onClick={() => replaceAllData(pendingImport.data)}
                className="btn-press mt-3 min-h-[44px] w-full rounded-xl bg-ink px-4 text-sm font-medium text-white hover:opacity-92"
              >
                Restore &ldquo;{pendingImport.fileName}&rdquo;
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <ResetDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={resetAllData}
        title="Replace unreadable data?"
        description="Download the raw saved data above first if you want a copy. Typing RESET clears the unreadable browser entry and starts fresh with the 10 subjects at 0%."
      />
    </main>
  )
}
