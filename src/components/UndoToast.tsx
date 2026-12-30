import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { RotateCcw, X } from 'lucide-react'
import { useEffect } from 'react'
import { useTrackerStore } from '../store/useTrackerStore'

const TOAST_DURATION_MS = 6000

export function UndoToast() {
  const undoToast = useTrackerStore((s) => s.undoToast)
  const applyUndo = useTrackerStore((s) => s.applyUndo)
  const dismissUndoToast = useTrackerStore((s) => s.dismissUndoToast)
  const prefersReducedMotion = useReducedMotion()

  useEffect(() => {
    if (!undoToast) return
    const timer = window.setTimeout(() => {
      dismissUndoToast()
    }, TOAST_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [undoToast, dismissUndoToast])

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[65] flex justify-center px-4 pb-safe"
      aria-live="polite"
      aria-atomic="true"
    >
      <AnimatePresence mode="wait">
        {undoToast && (
          <motion.div
            key={undoToast.id}
            role="status"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 18, scale: 0.95 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 12, scale: 0.96 }
            }
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            style={{
              backgroundColor: 'var(--toast-bg)',
              color: 'var(--toast-fg)',
              borderColor: 'var(--toast-border)',
            }}
            className="pointer-events-auto relative w-full max-w-md overflow-hidden rounded-2xl border px-4 py-2 text-sm shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 flex-1 leading-snug">{undoToast.message}</span>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={applyUndo}
                  className="btn-press inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold hover:bg-white/15"
                  style={{ color: 'var(--toast-fg)' }}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={dismissUndoToast}
                  aria-label="Dismiss notification"
                  className="btn-press inline-flex size-[44px] items-center justify-center rounded-xl opacity-75 hover:bg-white/10 hover:opacity-100"
                  style={{ color: 'var(--toast-fg)' }}
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Countdown progress bar */}
            <motion.div
              aria-hidden="true"
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: TOAST_DURATION_MS / 1000, ease: 'linear' }
              }
              style={{ transformOrigin: 'left center' }}
              className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-sky-400 via-indigo-400 to-violet-400"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
