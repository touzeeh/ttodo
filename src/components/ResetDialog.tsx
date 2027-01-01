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
            className="absolute inset-0 bg-black/75"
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
            className="hud hud-danger relative z-10 w-full max-w-md p-6"
          >
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#ff6b76]">
              Danger Zone
            </p>
            <h2
              id={titleId}
              className="mt-1 font-display text-2xl font-bold uppercase tracking-[0.04em] text-[#e6f0ea] text-balance"
            >
              {title}
            </h2>
            <p
              id={descId}
              className="mt-2 font-mono text-xs leading-relaxed text-[#90a299] text-pretty"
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
                className="block font-mono text-xs text-[#e6f0ea]"
              >
                Type <span className="font-bold text-[#ff6b76]">RESET</span> to confirm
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
                className="field mt-2 min-h-[44px] w-full px-3 text-sm"
              />
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeWithReset}
                  className="btn-ghost min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canConfirm}
                  className="btn-danger-hud min-h-[44px] disabled:cursor-not-allowed disabled:opacity-35"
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
