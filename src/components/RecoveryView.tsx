import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Download, RotateCcw, Upload } from 'lucide-react'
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
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-12 sm:px-6">
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="glass-surface rounded-3xl p-6 sm:p-8"
      >
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ink text-balance">
          Saved data could not be loaded
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted text-pretty">
          {error.message}
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          {error.rawContent !== null && (
            <button
              type="button"
              onClick={handleDownloadRaw}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-ink px-4 text-sm font-medium text-[var(--ink-inverse)] transition-opacity hover:opacity-90 active:scale-[0.98]"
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
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-line-strong bg-paper px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle active:scale-[0.98]"
          >
            <Upload className="size-4" aria-hidden="true" />
            Import a valid JSON backup
          </button>

          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-line px-4 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink active:scale-[0.98]"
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
              className="mt-4 rounded-lg bg-surface-subtle px-3 py-2 text-sm text-ink"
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
              className="mt-4 rounded-lg border border-line-strong bg-paper p-4"
            >
              <p className="text-sm font-medium text-ink">
                Valid backup: {pendingImport.summary.subjects} subjects,{' '}
                {pendingImport.summary.totalTicks} ticks.
              </p>
              <motion.button
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                onClick={() => replaceAllData(pendingImport.data)}
                className="mt-3 min-h-[44px] w-full rounded-lg bg-ink px-4 text-sm font-medium text-[var(--ink-inverse)] transition-opacity hover:opacity-90"
              >
                Restore &ldquo;{pendingImport.fileName}&rdquo;
              </motion.button>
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
