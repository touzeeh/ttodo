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
                : { opacity: 0, y: 18, scale: 0.96 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 12, scale: 0.96 }
            }
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="hud hud-sm hud-neon pointer-events-auto relative w-full max-w-md overflow-hidden px-4 py-2 font-mono text-xs text-[#e6f0ea]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 flex-1 leading-snug">{undoToast.message}</span>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={applyUndo}
                  className="btn-press inline-flex min-h-[44px] items-center gap-1.5 px-3 font-mono text-xs font-bold uppercase tracking-wider text-[#3dfc8a] hover:bg-[#3dfc8a]/15"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={dismissUndoToast}
                  aria-label="Dismiss notification"
                  className="btn-press inline-flex size-[44px] items-center justify-center text-[#90a299] hover:text-[#e6f0ea]"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Countdown neon progress bar */}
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
              className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#3dfc8a] to-[#fd9432]"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
