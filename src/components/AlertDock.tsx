import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Activity, Check, ChevronDown, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { cn } from '../lib/cn'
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
import { RevisionDateTimePopover } from './RevisionDateTimePopover'

interface AlertDockProps {
  nowMs: number
  today: string
  onJumpToCurve: (subjectId: string, unitId: string) => void
}

function AlertRow({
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
  const btnRef = useRef<HTMLButtonElement>(null)
  const [pickerAnchor, setPickerAnchor] = useState<HTMLElement | null>(null)
  const pickerOpen = pickerAnchor !== null
  const retentionText = formatRetentionPercent(item.metrics.retentionPercent, true)
  const isCritical = item.metrics.tier === 'critical'
  const isDueSoon = item.metrics.tier === 'due-soon'
  const lastStudiedShort = item.metrics.lastTimestampMs
    ? formatDateTimeCompact(item.metrics.lastTimestampMs).split(',')[0]
    : null

  return (
    <motion.li
      layout="position"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 22, scale: 0.95 }}
      whileHover={prefersReducedMotion ? undefined : { y: -1.5 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'rounded-2xl border p-3 transition-colors',
        isCritical
          ? 'border-rose-500/35 bg-rose-500/8'
          : isDueSoon
            ? 'border-amber-500/30 bg-amber-500/8'
            : 'border-line bg-surface-subtle/50',
      )}
    >
      <button
        type="button"
        onClick={onJump}
        className="group flex w-full items-start justify-between gap-2 text-left"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: accent }}
              aria-hidden="true"
            />
            <span className="truncate text-xs font-bold text-ink group-hover:underline group-hover:underline-offset-2">
              {item.subjectName} · {item.unitName}
            </span>
          </div>
          <p className="mt-1 text-[11px] font-medium text-ink-muted tabular-nums">
            {lastStudiedShort ? `Last: ${lastStudiedShort} · ` : ''}
            {item.metrics.overdueLabel}
          </p>
        </div>

        <span
          className="shrink-0 font-numeric text-sm font-bold tabular-nums"
          style={
            theme === 'dark'
              ? { color: isCritical ? '#FDA4AF' : isDueSoon ? '#FCD34D' : '#6EE7B7' }
              : { color: isCritical ? '#B91C1C' : isDueSoon ? '#B45309' : '#047857' }
          }
        >
          {retentionText} ↓
        </span>
      </button>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onJump}
          className="inline-flex min-h-[36px] items-center gap-1 text-[11px] font-semibold text-ink-muted hover:text-ink"
        >
          <Activity className="size-3.5" aria-hidden="true" />
          Curve
        </button>

        <div className="inline-flex shrink-0 items-stretch overflow-hidden rounded-xl shadow-sm">
          <motion.button
            ref={btnRef}
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
            onClick={() => {
              burstConfettiFromElement(btnRef.current, accent)
              playCelebrateChord()
              onRevise()
            }}
            style={{
              backgroundColor: accent,
              color: theme === 'dark' ? '#0B1120' : '#FFFFFF',
            }}
            className="inline-flex min-h-[36px] items-center gap-1 px-2.5 text-xs font-semibold transition-[filter] hover:brightness-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]"
          >
            <Check className="size-3.5" strokeWidth={2.6} aria-hidden="true" />
            <span>Revise Done</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
            onClick={(e) => setPickerAnchor((prev) => (prev ? null : e.currentTarget))}
            aria-label={`Choose date and time for ${item.subjectName} ${item.unitName}`}
            aria-expanded={pickerOpen}
            aria-haspopup="dialog"
            title="Log exact date & time"
            style={{
              backgroundColor: accent,
              color: theme === 'dark' ? '#0B1120' : '#FFFFFF',
              borderLeftColor:
                theme === 'dark' ? 'rgba(11,17,32,0.2)' : 'rgba(255,255,255,0.32)',
            }}
            className="inline-flex min-h-[36px] w-7 items-center justify-center border-l transition-[filter] hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]"
          >
            <motion.span
              animate={{ rotate: pickerOpen ? 180 : 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center justify-center"
            >
              <ChevronDown className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
            </motion.span>
          </motion.button>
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

export function AlertDock({ nowMs, today, onJumpToCurve }: AlertDockProps) {
  const prefersReducedMotion = useReducedMotion()
  const subjects = useTrackerStore((s) => s.subjects)
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const theme = useTrackerStore((s) => s.theme)
  const markUnitRevisedNow = useTrackerStore((s) => s.markUnitRevisedNow)

  const [drawerOpen, setDrawerOpen] = useState(false)

  const { items, criticalCount, dueSoonCount } = useMemo(
    () => getLiveAlertQueue(subjects, firstExamDate, nowMs, today),
    [subjects, firstExamDate, nowMs, today],
  )

  const visibleItems = items.slice(0, 12)
  const hasCritical = criticalCount > 0

  const renderHeader = (rightSlot?: React.ReactNode) => (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-4 pb-3 pt-4">
      <div className="flex min-w-0 items-center gap-2">
        <span className="relative flex size-2.5 shrink-0" aria-hidden="true">
          {hasCritical && !prefersReducedMotion && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
          )}
          <span
            className={cn(
              'relative inline-flex size-2.5 rounded-full',
              hasCritical ? 'bg-rose-500' : dueSoonCount > 0 ? 'bg-amber-500' : 'bg-emerald-500',
            )}
          />
        </span>
        <h2 className="truncate font-display text-base font-bold tracking-tight text-ink">
          Revise Now
        </h2>
      </div>

      {rightSlot && <div className="flex shrink-0 items-center">{rightSlot}</div>}
    </div>
  )

  const renderList = () => (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="subtle-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
        {visibleItems.length === 0 ? (
          <p className="py-6 text-center text-xs text-ink-muted">
            No studied units yet. Mark a unit studied to track live retention.
          </p>
        ) : (
          <ul className="space-y-2.5">
            <AnimatePresence initial={false} mode="popLayout">
              {visibleItems.map((item) => (
                <AlertRow
                  key={`${item.subjectId}-${item.unitId}`}
                  item={item}
                  accent={getSubjectAccent(item.subjectId, theme)}
                  theme={theme}
                  onJump={() => {
                    setDrawerOpen(false)
                    onJumpToCurve(item.subjectId, item.unitId)
                  }}
                  onRevise={(ts) => markUnitRevisedNow(item.subjectId, item.unitId, ts)}
                />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>
      {/* Smooth bottom fade prevents clipped cards from slicing starkly against the panel border */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-10"
        style={{
          background:
            theme === 'dark'
              ? 'linear-gradient(to top, rgba(18, 27, 46, 0.96) 0%, rgba(18, 27, 46, 0) 100%)'
              : 'linear-gradient(to top, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0) 100%)',
        }}
      />
    </div>
  )

  return (
    <>
      {/* Desktop docked right-side panel (xl+) */}
      <aside
        aria-label="Live retention alerts"
        className="hidden xl:block"
      >
        <div
          className="sticky"
          style={{ top: 84 }}
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="bento-glass flex w-[310px] flex-col overflow-hidden rounded-2xl"
            style={{ maxHeight: 'calc(100vh - 108px)' }}
          >
            {renderHeader()}
            {renderList()}
          </motion.div>
        </div>
      </aside>

      {/* Mobile / Tablet floating trigger + slide-over glass drawer (< xl) */}
      <div className="xl:hidden">
        <motion.button
          type="button"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 20, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 420, damping: 28, delay: 0.16 }}
          onClick={() => setDrawerOpen(true)}
          aria-label={`Open Revise Now alerts (${criticalCount} below 60%)`}
          style={{ backgroundColor: 'var(--surface-solid)' }}
          className="fixed bottom-5 right-4 z-40 inline-flex min-h-[48px] items-center gap-2 rounded-full border border-line-strong px-4 text-sm font-bold text-ink shadow-2xl"
        >
          <span className="relative flex size-2.5" aria-hidden="true">
            {hasCritical && !prefersReducedMotion && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
            )}
            <span
              className={cn(
                'relative inline-flex size-2.5 rounded-full',
                hasCritical ? 'bg-rose-500' : 'bg-emerald-500',
              )}
            />
          </span>
          <span>Revise Now</span>
          <span
            className="rounded-full px-1.5 py-0.5 font-numeric text-xs font-bold tabular-nums"
            style={{
              backgroundColor: theme === 'dark' ? 'rgba(244,63,94,0.22)' : '#FDECEF',
              color: theme === 'dark' ? '#FDA4AF' : '#B91C1C',
            }}
          >
            {criticalCount}
          </span>
        </motion.button>

        <AnimatePresence>
          {drawerOpen && (
            <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Revise Now alerts">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDrawerOpen(false)}
                className="absolute inset-0 bg-black/45 backdrop-blur-xs"
              />
              <motion.div
                initial={prefersReducedMotion ? { opacity: 0 } : { x: '100%' }}
                animate={{ x: 0, opacity: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { x: '100%' }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="bento-glass relative z-10 flex h-full w-full max-w-[330px] flex-col overflow-hidden rounded-l-3xl shadow-2xl"
              >
                {renderHeader(
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Close alerts drawer"
                    className="inline-flex size-9 items-center justify-center rounded-xl text-ink-muted hover:bg-surface-subtle hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>,
                )}
                {renderList()}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </>
  )
}
