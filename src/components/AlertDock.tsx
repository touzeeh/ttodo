import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { burstConfettiFromElement } from '../lib/confetti'
import { playCelebrateChord } from '../lib/sound'
import { getSubjectAccent } from '../lib/subject-colors'
import { useTrackerStore } from '../store/useTrackerStore'
import {
  formatDateTimeCompact,
  formatRetentionPercent,
  getLiveAlertQueue,
  type LiveAlertItem,
} from '../utils/forgettingCurve'
import { MagneticButton } from './MagneticButton'
import { RevisionDateTimePopover } from './RevisionDateTimePopover'

interface AlertDockProps {
  open: boolean
  onClose: () => void
  nowMs: number
  today: string
  onJumpToCurve: (subjectId: string, unitId: string) => void
}

type SemesterFilter = 'all' | 3 | 2

function QueueRow({
  item,
  accent,
  theme,
  onJump,
  onRevise,
}: {
  item: LiveAlertItem
  accent: string
  theme: 'light' | 'dark'
  onJump: () => void
  onRevise: (timestampMs?: number) => void
}) {
  const prefersReducedMotion = useReducedMotion()
  const [pickerAnchor, setPickerAnchor] = useState<HTMLElement | null>(null)
  const pickerOpen = pickerAnchor !== null
  const retentionText = formatRetentionPercent(item.metrics.retentionPercent, true)
  const isCritical = item.metrics.tier === 'critical'
  const isDueSoon = item.metrics.tier === 'due-soon'
  const dotColor = isCritical ? '#DC2626' : isDueSoon ? '#D97706' : '#16A34A'
  const lastStudiedShort = item.metrics.lastTimestampMs
    ? formatDateTimeCompact(item.metrics.lastTimestampMs).split(',')[0]
    : null

  return (
    <motion.li
      layout="position"
      initial={prefersReducedMotion ? false : { opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 24, height: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="py-3.5 first:pt-2"
    >
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={onJump}
          className="group min-w-0 flex-1 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <div className="flex items-center gap-2">
            <span className="relative flex size-2.5 shrink-0 items-center justify-center" aria-hidden="true">
              {isCritical && !prefersReducedMotion && (
                <span className="absolute inset-0 animate-ping rounded-full bg-red-500/75" />
              )}
              <span
                className="relative size-2 rounded-full"
                style={{ backgroundColor: dotColor }}
              />
            </span>
            <span className="truncate text-sm font-medium text-ink group-hover:underline group-hover:underline-offset-2">
              {item.subjectName} · {item.unitName}
            </span>
          </div>
          <p className="mt-1 pl-[18px] text-xs text-ink-muted tabular-nums">
            {lastStudiedShort ? `Last ${lastStudiedShort} · ` : ''}
            {item.metrics.overdueLabel}
          </p>
        </button>

        <span
          className={`shrink-0 font-numeric text-sm font-medium tabular-nums ${
            isCritical ? 'text-[var(--exam-urgent)]' : 'text-ink'
          }`}
        >
          {retentionText}
        </span>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 pl-[18px]">
        <button
          type="button"
          onClick={onJump}
          className="btn-press inline-flex min-h-[36px] items-center rounded-lg text-xs font-medium text-ink-muted hover:text-ink"
        >
          View curve
        </button>

        <div className="inline-flex shrink-0 items-stretch overflow-hidden rounded-lg border border-line-strong bg-surface-subtle">
          <MagneticButton
            pull={3}
            onClick={(e) => {
              burstConfettiFromElement(e.currentTarget, accent)
              playCelebrateChord()
              onRevise()
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 px-3 text-xs font-medium text-ink transition-colors hover:bg-surface"
          >
            <Check className="size-3.5" strokeWidth={2} aria-hidden="true" />
            <span>Revise Done</span>
          </MagneticButton>

          <button
            type="button"
            onClick={(e) => setPickerAnchor((prev) => (prev ? null : e.currentTarget))}
            aria-label={`Choose date and time for ${item.subjectName} ${item.unitName}`}
            aria-expanded={pickerOpen}
            aria-haspopup="dialog"
            title="Log exact date & time"
            className="btn-press inline-flex min-h-[36px] w-8 items-center justify-center border-l border-line text-ink-muted hover:bg-surface hover:text-ink"
          >
            <ChevronDown
              className={`size-3.5 transition-transform duration-150 ${pickerOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        <RevisionDateTimePopover
          open={pickerOpen}
          anchorEl={pickerAnchor}
          title={`${item.subjectName} · ${item.unitName}`}
          stageForPreview={item.metrics.highestStage ?? 'studied'}
          hasPyqs={item.metrics.hasPyqBonus}
          accent={accent}
          theme={theme}
          onClose={() => setPickerAnchor(null)}
          onConfirm={(ts) => onRevise(ts)}
        />
      </div>
    </motion.li>
  )
}

export function AlertDock({
  open,
  onClose,
  nowMs,
  today,
  onJumpToCurve,
}: AlertDockProps) {
  const prefersReducedMotion = useReducedMotion()
  const subjects = useTrackerStore((s) => s.subjects)
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const theme = useTrackerStore((s) => s.theme)
  const markUnitRevisedNow = useTrackerStore((s) => s.markUnitRevisedNow)

  const [search, setSearch] = useState('')
  const [semFilter, setSemFilter] = useState<SemesterFilter>('all')

  const { items, criticalCount } = useMemo(
    () => getLiveAlertQueue(subjects, firstExamDate, nowMs, today),
    [subjects, firstExamDate, nowMs, today],
  )

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (semFilter !== 'all' && item.semester !== semFilter) return false
      if (!q) return true
      return (
        item.subjectName.toLowerCase().includes(q) ||
        item.unitName.toLowerCase().includes(q)
      )
    })
  }, [items, search, semFilter])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Revise queue"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/35"
          />

          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { x: '100%' }}
            animate={{ x: 0, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { x: '100%' }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 360, damping: 36 }
            }
            className="relative z-10 flex h-full w-full max-w-[390px] flex-col border-l border-line-strong bg-[var(--surface-solid)] shadow-2xl"
          >
            <div className="shrink-0 border-b border-line px-5 pb-3.5 pt-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold tracking-tight text-ink">
                    Revise queue
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                    {criticalCount} below 60% retention · sorted by urgency
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close revise queue"
                  className="btn-press inline-flex size-10 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>

              {/* Search + Semester filter */}
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-surface-subtle/70 px-3">
                <Search className="size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by subject or unit"
                  aria-label="Filter revise queue"
                  className="min-h-[38px] w-full bg-transparent text-xs text-ink placeholder:text-ink-muted focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="text-ink-muted hover:text-ink"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="mt-2 flex items-center gap-1">
                {(['all', 3, 2] as const).map((opt) => {
                  const active = semFilter === opt
                  return (
                    <button
                      key={String(opt)}
                      type="button"
                      onClick={() => setSemFilter(opt)}
                      className={`btn-press min-h-[32px] rounded-lg px-2.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-ink text-[var(--ink-inverse)]'
                          : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
                      }`}
                    >
                      {opt === 'all' ? 'All' : `Semester ${opt}`}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="relative flex min-h-0 flex-1 flex-col">
              <div className="subtle-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-1">
                {filteredItems.length === 0 ? (
                  <p className="py-12 text-center text-sm text-ink-muted">
                    {items.length === 0
                      ? 'No studied units yet. Mark a unit studied to track retention here.'
                      : 'No units match this filter.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-line">
                    <AnimatePresence initial={false} mode="popLayout">
                      {filteredItems.slice(0, 40).map((item) => (
                        <QueueRow
                          key={`${item.subjectId}-${item.unitId}`}
                          item={item}
                          accent={getSubjectAccent(item.subjectId, theme)}
                          theme={theme}
                          onJump={() => {
                            onClose()
                            onJumpToCurve(item.subjectId, item.unitId)
                          }}
                          onRevise={(ts) => markUnitRevisedNow(item.subjectId, item.unitId, ts)}
                        />
                      ))}
                    </AnimatePresence>
                  </ul>
                )}
              </div>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-8"
                style={{
                  background: 'linear-gradient(to top, var(--surface) 0%, transparent 100%)',
                }}
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
