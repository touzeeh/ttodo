import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Calendar, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { cn } from '../lib/cn'
import { formatDateDMY, parseDateDMY } from '../lib/dates'

interface DateInputDMYProps {
  id: string
  value: string | null
  onChange: (isoDate: string | null) => void
  urgent?: boolean
}

function autoFormatDMY(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}

export function DateInputDMY({
  id,
  value,
  onChange,
  urgent = false,
}: DateInputDMYProps) {
  const prefersReducedMotion = useReducedMotion()
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pickerRef = useRef<HTMLInputElement>(null)

  const displayValue = draft !== null ? draft : formatDateDMY(value)

  const commit = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      setError(null)
      setDraft(null)
      onChange(null)
      return
    }
    const parsed = parseDateDMY(trimmed)
    if (parsed) {
      setError(null)
      setDraft(null)
      onChange(parsed)
    } else {
      setError('Use dd/mm/yyyy')
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        <div className="relative flex items-center">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            placeholder="dd/mm/yyyy"
            value={displayValue}
            aria-invalid={error ? true : undefined}
            onChange={(e) => {
              const formatted = autoFormatDMY(e.target.value)
              setDraft(formatted)
              if (formatted === '') {
                setError(null)
                onChange(null)
              } else if (formatted.length === 10) {
                commit(formatted)
              } else {
                setError(null)
              }
            }}
            onBlur={() => {
              if (draft !== null) commit(draft)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commit(displayValue)
              }
            }}
            className={cn(
              'min-h-[44px] w-[156px] rounded-lg border bg-surface pl-3 pr-11 text-sm font-medium text-ink tabular-nums placeholder:font-normal placeholder:text-ink-muted/70',
              urgent ? 'border-exam-urgent' : 'border-line-strong',
            )}
          />

          <input
            ref={pickerRef}
            type="date"
            tabIndex={-1}
            aria-hidden="true"
            value={value ?? ''}
            onChange={(e) => {
              const iso = e.target.value || null
              onChange(iso)
              setDraft(null)
              setError(null)
            }}
            className="pointer-events-none sr-only"
          />

          <button
            type="button"
            aria-label="Open calendar picker"
            onClick={() => {
              const el = pickerRef.current
              if (!el) return
              if (typeof el.showPicker === 'function') {
                try {
                  el.showPicker()
                } catch {
                  el.focus()
                }
              } else {
                el.focus()
              }
            }}
            className="absolute right-0 inline-flex size-[44px] items-center justify-center rounded-r-lg text-ink-muted transition-all hover:text-ink active:scale-[0.94]"
          >
            <Calendar className="size-4" aria-hidden="true" />
          </button>
        </div>

        <AnimatePresence>
          {value && (
            <motion.button
              key="clear-date"
              type="button"
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
              transition={{ duration: 0.15 }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setDraft(null)
                setError(null)
                onChange(null)
              }}
              aria-label="Clear exam date"
              className="inline-flex size-[44px] items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
            >
              <X className="size-4" aria-hidden="true" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {error && (
          <motion.span
            key="date-error"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="text-xs font-medium text-ink-muted"
            role="alert"
          >
            {error}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}
