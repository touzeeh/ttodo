import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../lib/cn'
import { formatDateDMY, getTodayLocal, parseDateDMY } from '../lib/dates'

interface DateInputDMYProps {
  id: string
  value: string | null
  onChange: (isoDate: string | null) => void
  urgent?: boolean
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const

function autoFormatDMY(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}

function toIso(y: number, mZero: number, d: number): string {
  return `${y}-${String(mZero + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function parseYearMonth(iso: string | null): { year: number; month: number } {
  const ref = iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : getTodayLocal()
  const [y, m] = ref.split('-').map(Number)
  return { year: y || 2027, month: (m || 1) - 1 }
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
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<{ year: number; month: number }>(() => parseYearMonth(value))
  const [coords, setCoords] = useState<{ top: number; left: number; origin: string }>({
    top: 0,
    left: 0,
    origin: 'top left',
  })

  const anchorRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const todayIso = getTodayLocal()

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

  const toggleCalendar = () => {
    if (!open) {
      setView(parseYearMonth(value))
    }
    setOpen((prev) => !prev)
  }

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return
    const place = () => {
      const rect = anchorRef.current?.getBoundingClientRect()
      if (!rect) return
      const panelW = Math.min(284, window.innerWidth - 16)
      const panelH = 332
      const left = Math.max(8, Math.min(window.innerWidth - panelW - 8, rect.left))
      const fitsBelow = rect.bottom + 8 + panelH <= window.innerHeight - 8
      const top = fitsBelow
        ? rect.bottom + 8
        : Math.max(8, rect.top - panelH - 8)
      setCoords({
        top,
        left,
        origin: fitsBelow ? 'top left' : 'bottom left',
      })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (panelRef.current?.contains(target) || anchorRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const cells = useMemo(() => {
    const firstDay = new Date(view.year, view.month, 1).getDay()
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate()
    const out: Array<{ iso: string; day: number } | null> = []
    for (let i = 0; i < firstDay; i += 1) out.push(null)
    for (let d = 1; d <= daysInMonth; d += 1) {
      out.push({ iso: toIso(view.year, view.month, d), day: d })
    }
    return out
  }, [view])

  const shiftMonth = (delta: number) => {
    setView((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1)
      return { year: next.getFullYear(), month: next.getMonth() }
    })
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        <div ref={anchorRef} className="relative flex items-center">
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
              'min-h-[44px] w-[160px] rounded-md border bg-surface pl-3 pr-11 text-sm font-medium text-ink tabular-nums placeholder:font-normal placeholder:text-ink-muted/70 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
              urgent ? 'border-exam-urgent' : open ? 'border-[var(--focus-ring)]' : 'border-line-strong',
            )}
          />

          <motion.button
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
            aria-label="Open calendar picker"
            aria-expanded={open}
            aria-haspopup="dialog"
            onMouseDown={(e) => e.preventDefault()}
            onClick={toggleCalendar}
            className={cn(
              'absolute right-0 inline-flex size-[44px] items-center justify-center rounded-r-md transition-colors hover:text-ink',
              open ? 'text-ink' : 'text-ink-muted',
            )}
          >
            <Calendar className="size-4" aria-hidden="true" />
          </motion.button>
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
                setOpen(false)
                onChange(null)
              }}
              aria-label="Clear exam date"
              className="inline-flex size-[44px] items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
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

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={panelRef}
                role="dialog"
                aria-modal="false"
                aria-label="Choose exam date"
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.94, scaleY: 0.86, y: -6 }
                }
                animate={{ opacity: 1, scale: 1, scaleY: 1, y: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.96, scaleY: 0.9, y: -4 }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 430, damping: 30, mass: 0.7 }
                }
                style={{
                  top: coords.top,
                  left: coords.left,
                  width: Math.min(284, window.innerWidth - 16),
                  transformOrigin: coords.origin,
                  backgroundColor: 'var(--surface-solid)',
                }}
                className="fixed z-[70] overflow-hidden rounded-md border border-line-strong p-3 shadow-2xl"
              >
                {/* Month / Year header */}
                <div className="flex items-center justify-between border-b border-line pb-2.5">
                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.88 }}
                    onClick={() => shiftMonth(-1)}
                    aria-label="Previous month"
                    className="inline-flex size-8 items-center justify-center rounded-sm border border-line text-ink-muted transition-colors hover:border-line-strong hover:bg-surface-subtle hover:text-ink"
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" />
                  </motion.button>

                  <motion.span
                    key={`${view.year}-${view.month}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                    className="font-display text-sm font-bold text-ink tabular-nums"
                  >
                    {MONTHS[view.month]} {view.year}
                  </motion.span>

                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.88 }}
                    onClick={() => shiftMonth(1)}
                    aria-label="Next month"
                    className="inline-flex size-8 items-center justify-center rounded-sm border border-line text-ink-muted transition-colors hover:border-line-strong hover:bg-surface-subtle hover:text-ink"
                  >
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </motion.button>
                </div>

                {/* Weekday strip */}
                <div className="mt-2.5 grid grid-cols-7 text-center text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                  {WEEKDAYS.map((wd) => (
                    <span key={wd} className="py-1">
                      {wd}
                    </span>
                  ))}
                </div>

                {/* Animated day grid */}
                <motion.div
                  key={`grid-${view.year}-${view.month}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-0.5 grid grid-cols-7 gap-1"
                >
                  {cells.map((cell, idx) => {
                    if (!cell) return <span key={`empty-${idx}`} />
                    const isSelected = cell.iso === value
                    const isToday = cell.iso === todayIso
                    return (
                      <motion.button
                        key={cell.iso}
                        type="button"
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.88 }}
                        onClick={() => {
                          onChange(cell.iso)
                          setDraft(null)
                          setError(null)
                          setOpen(false)
                        }}
                        aria-label={formatDateDMY(cell.iso)}
                        aria-pressed={isSelected}
                        className={cn(
                          'flex size-9 items-center justify-center rounded-sm text-xs font-semibold tabular-nums transition-colors',
                          isSelected
                            ? 'bg-ink text-[var(--ink-inverse)] shadow-xs'
                            : isToday
                              ? 'border border-line-strong bg-surface-subtle text-ink hover:bg-ink/10'
                              : 'text-ink hover:bg-surface-subtle',
                        )}
                      >
                        {cell.day}
                      </motion.button>
                    )
                  })}
                </motion.div>

                {/* Footer actions */}
                <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-xs">
                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                    onClick={() => {
                      onChange(todayIso)
                      setDraft(null)
                      setError(null)
                      setOpen(false)
                    }}
                    className="min-h-[34px] rounded-sm border border-line bg-surface-subtle/60 px-2.5 font-semibold text-ink hover:border-line-strong"
                  >
                    Today
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                    onClick={() => {
                      onChange(null)
                      setDraft(null)
                      setError(null)
                      setOpen(false)
                    }}
                    className="min-h-[34px] rounded-sm px-2.5 font-semibold text-ink-muted hover:bg-surface-subtle hover:text-ink"
                  >
                    Clear
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  )
}
