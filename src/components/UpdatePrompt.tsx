import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { RefreshCw, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'

export function UpdatePrompt() {
  const prefersReducedMotion = useReducedMotion()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-safe"
      aria-live="polite"
    >
      <AnimatePresence>
        {needRefresh && (
          <motion.div
            key="pwa-update-prompt"
            role="status"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="glass-surface pointer-events-auto flex w-full max-w-md items-center justify-between gap-2 rounded-2xl px-4 py-2 text-sm text-ink shadow-xl"
          >
            <span className="min-w-0 flex-1 leading-snug">
              New version ready. Saved data stays untouched.
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <motion.button
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                onClick={() => updateServiceWorker(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-ink px-3 text-sm font-medium text-[var(--ink-inverse)] transition-opacity hover:opacity-90"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Update
              </motion.button>
              <motion.button
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
                onClick={() => setNeedRefresh(false)}
                aria-label="Dismiss update notification"
                className="inline-flex size-[44px] items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
