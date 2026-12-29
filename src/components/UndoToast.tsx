import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { RotateCcw, X } from 'lucide-react'
import { useEffect } from 'react'
import { useTrackerStore } from '../store/useTrackerStore'

export function UndoToast() {
  const undoToast = useTrackerStore((s) => s.undoToast)
  const applyUndo = useTrackerStore((s) => s.applyUndo)
  const dismissUndoToast = useTrackerStore((s) => s.dismissUndoToast)
  const prefersReducedMotion = useReducedMotion()

  useEffect(() => {
    if (!undoToast) return
    const timer = window.setTimeout(() => {
      dismissUndoToast()
    }, 6000)
    return () => window.clearTimeout(timer)
  }, [undoToast, dismissUndoToast])

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-safe"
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
                : { opacity: 0, y: 14, scale: 0.97 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 10, scale: 0.97 }
            }
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-2 rounded-lg bg-ink px-4 py-2 text-sm text-[var(--ink-inverse)] shadow-lg"
          >
            <span className="min-w-0 flex-1 leading-snug">{undoToast.message}</span>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={applyUndo}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 text-sm font-medium text-[var(--ink-inverse)] transition-opacity hover:opacity-85 active:scale-[0.97]"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Undo
              </button>
              <button
                type="button"
                onClick={dismissUndoToast}
                aria-label="Dismiss notification"
                className="inline-flex size-[44px] items-center justify-center rounded-md text-[var(--ink-inverse)] opacity-75 transition-opacity hover:opacity-100 active:scale-[0.97]"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
