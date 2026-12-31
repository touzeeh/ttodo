import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, Clock, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { burstConfettiFromElement } from '../lib/confetti'
import { playCelebrateChord, playTickSound } from '../lib/sound'
import type { RevisionStage } from '../types/tracker'
import {
  computeEbbinghausRetention,
  formatDateTimeCompact,
  formatRetentionPercent,
  getStabilityDays,
  MS_PER_DAY,
  RETENTION_CRITICAL_THRESHOLD,
} from '../utils/forgettingCurve'

interface RevisionDateTimePopoverProps {
  open: boolean
  anchorEl: HTMLElement | null
  title: string
  stageForPreview: RevisionStage
  hasPyqs: boolean
  accent: string
  theme: 'light' | 'dark'
  initialTimestampMs?: number
  confirmLabel?: string
  onClose: () => void
  onConfirm: (timestampMs: number) => void
}

function toDateInputValue(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function toTimeInputValue(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function parseLocalDateTime(dateStr: string, timeStr: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null
  if (!/^\d{2}:\d{2}$/.test(timeStr)) return null
  const [y, m, d] = dateStr.split('-').map(Number)
  const [hh, mm] = timeStr.split(':').map(Number)
  const dt = new Date(y, m - 1, d, hh, mm, 0, 0)
  if (Number.isNaN(dt.getTime())) return null
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null
  return dt.getTime()
}

const PRESETS: ReadonlyArray<{ id: string; label: string; offsetMs: number }> = [
  { id: 'now', label: 'Now', offsetMs: 0 },
  { id: '1h', label: '1h ago', offsetMs: 3_600_000 },
  { id: 'yday', label: 'Yesterday', offsetMs: MS_PER_DAY },
  { id: '2d', label: '2d ago', offsetMs: 2 * MS_PER_DAY },
]

export function RevisionDateTimePopover({
  open,
  anchorEl,
  title,
  stageForPreview,
  hasPyqs,
  accent,
  theme,
  initialTimestampMs,
  confirmLabel = 'Save revision',
  onClose,
  onConfirm,
}: RevisionDateTimePopoverProps) {
  const prefersReducedMotion = useReducedMotion()
  const panelRef = useRef<HTMLDivElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const [baseMs, setBaseMs] = useState<number>(() => initialTimestampMs ?? 0)
  const [dateStr, setDateStr] = useState<string>(() =>
    initialTimestampMs ? toDateInputValue(initialTimestampMs) : '',
  )
  const [timeStr, setTimeStr] = useState<string>(() =>
    initialTimestampMs ? toTimeInputValue(initialTimestampMs) : '',
  )
  const [activePreset, setActivePreset] = useState<string>('now')
  const [coords, setCoords] = useState<{
    top: number
    left: number
    origin: string
  }>({ top: 0, left: 0, origin: 'top right' })

  // Sync draft date/time whenever popover opens
  useEffect(() => {
    if (!open) return
    const now = Date.now()
    const seed = initialTimestampMs && initialTimestampMs > 0 ? Math.min(now, initialTimestampMs) : now
    const id = window.setTimeout(() => {
      setBaseMs(now)
      setDateStr(toDateInputValue(seed))
      setTimeStr(toTimeInputValue(seed))
      setActivePreset(initialTimestampMs ? 'custom' : 'now')
    }, 0)
    return () => window.clearTimeout(id)
  }, [open, initialTimestampMs])

  // Keep live "Now" display and reference clock accurate while popover remains open
  useEffect(() => {
    if (!open) return
    const timer = window.setInterval(() => {
      const now = Date.now()
      setBaseMs(now)
      if (activePreset === 'now') {
        setDateStr(toDateInputValue(now))
        setTimeStr(toTimeInputValue(now))
      }
    }, 10_000)
    return () => window.clearInterval(timer)
  }, [open, activePreset])

  useLayoutEffect(() => {
    if (!open || !anchorEl) return
    const position = () => {
      const rect = anchorEl.getBoundingClientRect()
      const panelW = Math.min(296, window.innerWidth - 16)
      const panelH = 312
      const left = Math.max(8, Math.min(window.innerWidth - panelW - 8, rect.right - panelW))
      const fitsBelow = rect.bottom + 8 + panelH <= window.innerHeight - 8
      const top = fitsBelow
        ? rect.bottom + 8
        : Math.max(8, rect.top - panelH - 8)
      setCoords({
        top,
        left,
        origin: fitsBelow ? 'top right' : 'bottom right',
      })
    }
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [open, anchorEl])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (panelRef.current?.contains(target) || anchorEl?.contains(target)) {
        return
      }
      onClose()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open, anchorEl, onClose])

  const parsedMs = useMemo(
    () => (dateStr && timeStr ? parseLocalDateTime(dateStr, timeStr) : null),
    [dateStr, timeStr],
  )

  const referenceNowMs = baseMs || parsedMs || 0
  const isFuture = parsedMs !== null && baseMs > 0 && parsedMs > baseMs + 60_000
  const valid = parsedMs !== null && !isFuture

  const preview = useMemo(() => {
    if (parsedMs === null || !referenceNowMs) return null
    const S = getStabilityDays(stageForPreview, hasPyqs)
    const elapsedDays = Math.max(0, (referenceNowMs - parsedMs) / MS_PER_DAY)
    const retention = computeEbbinghausRetention(elapsedDays, S)
    const t60Days = -S * Math.log(RETENTION_CRITICAL_THRESHOLD / 100)
    const cross60Ms = parsedMs + t60Days * MS_PER_DAY
    return {
      retention,
      cross60Label: formatDateTimeCompact(cross60Ms),
      isCritical: retention < RETENTION_CRITICAL_THRESHOLD,
      isDueSoon: retention >= RETENTION_CRITICAL_THRESHOLD && retention <= 75,
    }
  }, [parsedMs, referenceNowMs, stageForPreview, hasPyqs])

  const applyPreset = (id: string, offsetMs: number) => {
    playTickSound(true)
    const now = Date.now()
    const target = now - offsetMs
    setBaseMs(now)
    setDateStr(toDateInputValue(target))
    setTimeStr(toTimeInputValue(target))
    setActivePreset(id)
  }

  const handleSave = () => {
    const now = Date.now()
    let targetMs: number | null = parsedMs
    if (activePreset === 'now') {
      targetMs = now
    } else if (activePreset === '1h') {
      targetMs = now - 3_600_000
    } else if (activePreset === 'yday') {
      targetMs = now - MS_PER_DAY
    } else if (activePreset === '2d') {
      targetMs = now - 2 * MS_PER_DAY
    } else if (
      initialTimestampMs &&
      parsedMs !== null &&
      dateStr === toDateInputValue(initialTimestampMs) &&
      timeStr === toTimeInputValue(initialTimestampMs)
    ) {
      // Preserve original seconds when editing without changing hour/minute
      targetMs = initialTimestampMs
    }
    if (targetMs === null || targetMs > now + 60_000) return
    burstConfettiFromElement(submitRef.current, accent)
    playCelebrateChord()
    onConfirm(Math.min(now, targetMs))
    onClose()
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          role="dialog"
          aria-modal="false"
          aria-label={`Set revision date and time for ${title}`}
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.94, scaleY: 0.86, y: -8 }
          }
          animate={{ opacity: 1, scale: 1, scaleY: 1, y: 0 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.95, scaleY: 0.9, y: -5 }
          }
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: 'spring', stiffness: 420, damping: 28, mass: 0.7 }
          }
          style={{
            top: coords.top,
            left: coords.left,
            width: Math.min(296, window.innerWidth - 16),
            transformOrigin: coords.origin,
            backgroundColor: 'var(--surface-solid)',
          }}
          className="fixed z-[70] rounded-2xl border border-line-strong p-3.5 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Clock className="size-3.5 shrink-0" style={{ color: accent }} aria-hidden="true" />
                <span className="truncate">When did you revise?</span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-ink-muted">{title}</p>
            </div>
            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.88 }}
              onClick={onClose}
              aria-label="Close date and time picker"
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink"
            >
              <X className="size-3.5" aria-hidden="true" />
            </motion.button>
          </div>

          {/* Animated quick preset pills */}
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {PRESETS.map((preset, idx) => {
              const selected = activePreset === preset.id
              return (
                <motion.button
                  key={preset.id}
                  type="button"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: prefersReducedMotion ? 0 : idx * 0.025, duration: 0.16 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
                  onClick={() => applyPreset(preset.id, preset.offsetMs)}
                  style={
                    selected
                      ? {
                          backgroundColor: accent,
                          color: theme === 'dark' ? '#0B1120' : '#FFFFFF',
                          borderColor: 'transparent',
                        }
                      : undefined
                  }
                  className={`min-h-[32px] rounded-lg border px-1 text-[11px] font-semibold transition-colors ${
                    selected
                      ? 'shadow-sm'
                      : 'border-line bg-surface-subtle/60 text-ink hover:border-line-strong'
                  }`}
                >
                  {preset.label}
                </motion.button>
              )
            })}
          </div>

          {/* Exact date & time inputs */}
          <div className="mt-3 grid grid-cols-[1.2fr_1fr] gap-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-ink-muted">
                Date
              </span>
              <input
                type="date"
                value={dateStr}
                max={baseMs ? toDateInputValue(baseMs) : undefined}
                onChange={(e) => {
                  setDateStr(e.target.value)
                  setActivePreset('custom')
                }}
                className="min-h-[40px] w-full rounded-xl border border-line-strong bg-surface-subtle/50 px-2 text-xs font-medium text-ink tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-ink-muted">
                Time
              </span>
              <input
                type="time"
                value={timeStr}
                onChange={(e) => {
                  setTimeStr(e.target.value)
                  setActivePreset('custom')
                }}
                className="min-h-[40px] w-full rounded-xl border border-line-strong bg-surface-subtle/50 px-2 text-xs font-medium text-ink tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              />
            </label>
          </div>

          {/* Live Ebbinghaus curve impact preview */}
          <motion.div
            key={`${dateStr}-${timeStr}`}
            initial={prefersReducedMotion ? false : { opacity: 0.7, y: 2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14 }}
            className="mt-3 rounded-xl border border-line bg-surface-subtle/60 px-3 py-2 text-[11px] tabular-nums"
          >
            {isFuture ? (
              <p className="font-semibold text-[var(--exam-urgent)]">
                Pick a date and time in the past or Now.
              </p>
            ) : preview ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-ink-muted">
                  Crosses 60%:{' '}
                  <strong className="font-semibold text-ink">
                    {preview.cross60Label}
                  </strong>
                </span>
                <span
                  className="shrink-0 font-numeric text-xs font-bold"
                  style={{
                    color: preview.isCritical
                      ? theme === 'dark' ? '#FDA4AF' : '#B91C1C'
                      : preview.isDueSoon
                        ? theme === 'dark' ? '#FCD34D' : '#B45309'
                        : theme === 'dark' ? '#6EE7B7' : '#047857',
                  }}
                >
                  {formatRetentionPercent(preview.retention, true)} now
                </span>
              </div>
            ) : (
              <p className="text-ink-muted">Enter a valid date and time.</p>
            )}
          </motion.div>

          <motion.button
            ref={submitRef}
            type="button"
            disabled={!valid}
            whileTap={prefersReducedMotion || !valid ? undefined : { scale: 0.95 }}
            onClick={handleSave}
            style={
              valid
                ? {
                    backgroundColor: accent,
                    color: theme === 'dark' ? '#0B1120' : '#FFFFFF',
                  }
                : undefined
            }
            className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold shadow-sm transition-opacity hover:brightness-105 disabled:cursor-not-allowed disabled:bg-track disabled:text-ink-muted"
          >
            <Check className="size-4" strokeWidth={2.6} aria-hidden="true" />
            {confirmLabel}
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
