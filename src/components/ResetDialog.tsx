import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useId, useRef, useState } from 'react'

interface ResetDialogProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title?: string
  description?: string
}

export function ResetDialog({
  open,
  onClose,
  onConfirm,
  title = 'Reset all progress?',
  description = 'This clears every tick, confidence rating, custom unit, and exam date back to 0% across all 10 subjects. Export a JSON backup first if you want a copy.',
}: ResetDialogProps) {
  const [typed, setTyped] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<Element | null>(null)
  const titleId = useId()
  const descId = useId()
  const inputId = useId()
  const prefersReducedMotion = useReducedMotion()

  const canConfirm = typed === 'RESET'

  const closeWithReset = () => {
    setTyped('')
    onClose()
  }

  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement
      const id = window.setTimeout(() => {
        inputRef.current?.focus()
      }, 20)
      return () => window.clearTimeout(id)
    }
    if (triggerRef.current instanceof HTMLElement) {
      triggerRef.current.focus()
      triggerRef.current = null
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setTyped('')
        onClose()
        return
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'input:not(:disabled), button:not(:disabled), [tabindex]:not([tabindex="-1"])',
          ),
        )
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descId}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="absolute inset-0 bg-ink/45"
            onClick={closeWithReset}
            aria-hidden="true"
          />
          <motion.div
            ref={panelRef}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 6 }
            }
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-md rounded-xl border border-line-strong bg-[var(--surface-solid)] p-6 shadow-xl"
          >
            <h2
              id={titleId}
              className="font-display text-xl font-semibold tracking-tight text-ink text-balance"
            >
              {title}
            </h2>
            <p
              id={descId}
              className="mt-2 text-sm leading-relaxed text-ink-muted text-pretty"
            >
              {description}
            </p>

            <form
              className="mt-5"
              onSubmit={(e) => {
                e.preventDefault()
                if (!canConfirm) return
                setTyped('')
                onConfirm()
                onClose()
              }}
            >
              <label
                htmlFor={inputId}
                className="block text-sm font-medium text-ink"
              >
                Type <span className="font-mono font-semibold">RESET</span> to confirm
              </label>
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="RESET"
                className="mt-2 min-h-[44px] w-full rounded-lg border border-line-strong bg-paper px-3 font-mono text-sm text-ink placeholder:text-ink-muted/60"
              />
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeWithReset}
                  className="min-h-[44px] rounded-lg border border-line px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle active:scale-[0.98]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canConfirm}
                  className="min-h-[44px] rounded-lg bg-ink px-4 text-sm font-medium text-[var(--ink-inverse)] transition-opacity hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  Reset all data
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
