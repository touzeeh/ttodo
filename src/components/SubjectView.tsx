import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, Activity, Download, FileText, Lock, LockOpen, Plus } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { cn } from '../lib/cn'
import {
  getSubjectDaysUntilExam,
  getSubjectProgress,
  getUnlockRequirementLabel,
  isCellUnlocked,
  isSubjectExamUrgent,
} from '../lib/metrics'
import { getUnitRevisionSchedule } from '../lib/revision-schedule'
import { playTickSound, playUnlockChime } from '../lib/sound'
import { buildStudyChecklistCsv, downloadTextFile } from '../lib/study-stats'
import { getSubjectAccent } from '../lib/subject-colors'
import { useTrackerStore } from '../store/useTrackerStore'
import {
  RING_COLORS,
  TICK_COLUMN_LABELS,
  TICK_COLUMNS,
  type TickColumn,
  type UnitRecord,
} from '../types/tracker'
import {
  formatRetentionPercent,
  getNextRevisionDisplay,
  getUnitRetentionMetrics,
} from '../utils/forgettingCurve'
import { ConfettiBurst } from './ConfettiBurst'
import { DateInputDMY } from './DateInputDMY'
import { RollingNumber } from './RollingNumber'
import { StatusBadge } from './StatusBadge'
import { SubjectArtwork3D } from './SubjectArtwork3D'
import { UnitCurveModal } from './UnitCurveModal'
import { UnitRowMenu } from './UnitRowMenu'

interface SubjectViewProps {
  subjectId: string
  today: string
  nowMs: number
  onBack: () => void
}

const VISIBLE_TICK_COLUMNS: readonly TickColumn[] = TICK_COLUMNS.filter(
  (col) => col !== 'pyqs',
)

function getTickColor(col: TickColumn, subjectAccent: string): {
  bg: string
  checkColor: string
  border: string
} {
  if (col === 'studied' || col === 'pyqs') {
    return {
      bg: subjectAccent,
      checkColor: '#060907',
      border: subjectAccent,
    }
  }
  const color = RING_COLORS[col]
  const darkCheck = col === 'r1' || col === 'r2'
  return {
    bg: color,
    checkColor: darkCheck ? '#14213D' : '#FFFFFF',
    border: col === 'r1' ? '#5B9BEF' : color,
  }
}

function TickCell({
  unit,
  column,
  subjectAccent,
  theme: _theme,
  onToggle,
  onLockedAttempt,
  compactLabel,
}: {
  unit: UnitRecord
  column: TickColumn
  subjectAccent: string
  theme: 'light' | 'dark'
  onToggle: () => void
  onLockedAttempt: (message: string) => void
  compactLabel?: string
}) {
  const prefersReducedMotion = useReducedMotion()
  void _theme
  const checked = unit[column]
  const unlocked = isCellUnlocked(unit, column)
  const reqLabel = getUnlockRequirementLabel(column)
  const colLabel = TICK_COLUMN_LABELS[column]
  const { bg, checkColor, border } = getTickColor(column, subjectAccent)
  const locked = !checked && !unlocked

  // Track padlock unlock transition & ripple pulse
  const prevLockedRef = useRef(locked)
  const [justUnlocked, setJustUnlocked] = useState(false)
  const [rippleKey, setRippleKey] = useState(0)

  useEffect(() => {
    if (prevLockedRef.current && !locked) {
      setJustUnlocked(true)
      playUnlockChime()
      const timer = window.setTimeout(() => setJustUnlocked(false), 480)
      prevLockedRef.current = locked
      return () => window.clearTimeout(timer)
    }
    prevLockedRef.current = locked
  }, [locked])

  const unlockMessage = `Tick ${reqLabel} first to unlock ${colLabel} on ${unit.name}.`

  const ariaLabel = locked
    ? `${unit.name}, ${colLabel} locked. Tick ${reqLabel} first.`
    : checked
      ? `${unit.name}, ${colLabel} done. Tap to untick.`
      : `${unit.name}, ${colLabel} not done. Tap to mark done.`

  return (
    <button
      type="button"
      aria-disabled={locked ? true : undefined}
      onClick={() => {
        if (locked) {
          onLockedAttempt(unlockMessage)
          return
        }
        if (!prefersReducedMotion) setRippleKey((k) => k + 1)
        playTickSound(!checked)
        onToggle()
      }}
      aria-label={ariaLabel}
      aria-pressed={checked}
      title={locked ? `Tick ${reqLabel} first to unlock ${colLabel}` : undefined}
      className={cn(
        'btn-press relative inline-flex items-center justify-center transition-colors',
        compactLabel
          ? 'min-h-[52px] w-full flex-col gap-1 border border-[#223029] bg-[#080c0a] px-1.5 py-1.5'
          : 'size-[44px]',
        locked
          ? 'opacity-65'
          : compactLabel
            ? 'hover:border-[#3dfc8a]/60 hover:bg-[#141d1a]'
            : 'hover:bg-[#141d1a]',
      )}
    >
      {compactLabel && (
        <span className="text-[11px] font-semibold leading-none text-ink-muted">
          {compactLabel}
        </span>
      )}

      {locked ? (
        <span
          className="inline-flex size-7 items-center justify-center"
          aria-hidden="true"
        >
          <Lock className="size-4 text-ink-muted" strokeWidth={2} />
        </span>
      ) : (
        <span
          style={
            !checked
              ? {
                  borderColor: border,
                  boxShadow: justUnlocked ? `0 0 14px ${border}88` : undefined,
                }
              : {
                  boxShadow: `0 4px 12px -4px ${bg}AA`,
                }
          }
          className={cn(
            'relative flex size-8 items-center justify-center overflow-hidden transition-shadow duration-300',
            checked ? 'border border-transparent' : 'border-2 bg-[#080c0a]',
            justUnlocked && !prefersReducedMotion && 'unlock-shake',
          )}
        >
          {rippleKey > 0 && !prefersReducedMotion && (
            <span
              key={rippleKey}
              aria-hidden="true"
              className="checkbox-ripple pointer-events-none absolute inset-0 rounded-full"
              style={{ backgroundColor: `${bg}55` }}
            />
          )}

          {justUnlocked && !checked && !prefersReducedMotion && (
            <span
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
              style={{ color: border }}
              aria-hidden="true"
            >
              <LockOpen className="size-3.5" strokeWidth={2.2} />
            </span>
          )}

          <motion.span
            initial={false}
            animate={{
              scale: checked ? 1 : 0.15,
              opacity: checked ? 1 : 0,
            }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 520, damping: 28, mass: 0.65 }
            }
            style={{ backgroundColor: bg }}
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          />

          <svg
            viewBox="0 0 24 24"
            className="pointer-events-none relative z-10 size-[18px]"
            fill="none"
            aria-hidden="true"
          >
            <motion.path
              d="M5 12.5 9.6 17 19 7"
              stroke={checkColor}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={false}
              animate={{
                pathLength: checked ? 1 : 0,
                opacity: checked ? 1 : 0,
              }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 420, damping: 26 }
              }
            />
          </svg>
        </span>
      )}
    </button>
  )
}

function EditableUnitName({
  name,
  editing,
  onStartEdit,
  onStopEdit,
  onSave,
}: {
  name: string
  editing: boolean
  onStartEdit: () => void
  onStopEdit: () => void
  onSave: (value: string) => void
}) {
  const [draft, setDraft] = useState(name)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }, [editing])

  const commit = () => {
    const trimmed = draft.trim()
    if (trimmed && trimmed !== name) onSave(trimmed)
    else setDraft(name)
    onStopEdit()
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        aria-label={`Edit name for ${name}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commit()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            setDraft(name)
            onStopEdit()
          }
        }}
        className="field min-h-[44px] w-full min-w-[110px] px-3 text-sm font-medium"
      />
    )
  }

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(name)
        onStartEdit()
      }}
      title="Tap to rename unit"
      className="btn-press flex min-h-[44px] w-full items-center px-2 text-left text-sm font-semibold leading-snug text-[#e6f0ea] hover:bg-[#141d1a] hover:text-[#3dfc8a]"
    >
      <span className="line-clamp-2 break-words [overflow-wrap:anywhere]">
        {name}
      </span>
    </button>
  )
}

export function SubjectView({ subjectId, today, nowMs, onBack }: SubjectViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const subjects = useTrackerStore((s) => s.subjects)
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const theme = 'dark' as const
  const toggleTick = useTrackerStore((s) => s.toggleTick)
  const markUnitRevisedNow = useTrackerStore((s) => s.markUnitRevisedNow)
  const updateRevisionEventTimestamp = useTrackerStore((s) => s.updateRevisionEventTimestamp)
  const deleteRevisionEvent = useTrackerStore((s) => s.deleteRevisionEvent)
  const setUnitNotes = useTrackerStore((s) => s.setUnitNotes)
  const renameUnit = useTrackerStore((s) => s.renameUnit)
  const addUnit = useTrackerStore((s) => s.addUnit)
  const removeUnit = useTrackerStore((s) => s.removeUnit)
  const setSubjectExamDate = useTrackerStore((s) => s.setSubjectExamDate)
  const setSubjectInEndSems = useTrackerStore((s) => s.setSubjectInEndSems)
  const sweepEvent = useTrackerStore((s) => s.sweepEvent)
  const clearSweepEvent = useTrackerStore((s) => s.clearSweepEvent)
  const highlightedUnit = useTrackerStore((s) => s.highlightedUnit)
  const setHighlightedUnit = useTrackerStore((s) => s.setHighlightedUnit)
  const pendingCurveUnit = useTrackerStore((s) => s.pendingCurveUnit)
  const setPendingCurveUnit = useTrackerStore((s) => s.setPendingCurveUnit)

  const [editingUnitId, setEditingUnitId] = useState<string | null>(null)
  const [curveUnitId, setCurveUnitId] = useState<string | null>(null)
  const [lockNotice, setLockNotice] = useState<string | null>(null)
  const [unitFilter, setUnitFilter] = useState<'all' | 'critical' | 'due-soon' | 'not-started'>('all')
  const activeCurveUnitId =
    curveUnitId ??
    (pendingCurveUnit && pendingCurveUnit.subjectId === subjectId
      ? pendingCurveUnit.unitId
      : null)
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 768px)').matches
      : true,
  )
  const examDateInputId = useId()
  const switchId = useId()

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(min-width: 768px)')
    const onChange = () => setIsDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const subject = subjects.find((s) => s.id === subjectId)
  const rowRefs = useRef<Map<string, HTMLElement>>(new Map())
  const activeHighlightUnitId =
    highlightedUnit?.subjectId === subjectId ? highlightedUnit.unitId : null

  useEffect(() => {
    if (!activeHighlightUnitId) return
    const el = rowRefs.current.get(activeHighlightUnitId)
    if (el) {
      el.scrollIntoView({
        block: 'center',
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      })
    }
    const timer = window.setTimeout(() => {
      setHighlightedUnit(subjectId, null)
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [activeHighlightUnitId, prefersReducedMotion, setHighlightedUnit, subjectId])

  useEffect(() => {
    if (!lockNotice) return
    const timer = window.setTimeout(() => setLockNotice(null), 4000)
    return () => window.clearTimeout(timer)
  }, [lockNotice])

  const progress = useMemo(
    () => (subject ? getSubjectProgress(subject) : null),
    [subject],
  )
  const filteredUnits = useMemo(() => {
    if (!subject) return []
    if (unitFilter === 'all') return subject.units
    return subject.units.filter((u) => getUnitRetentionMetrics(u, nowMs).tier === unitFilter)
  }, [subject, unitFilter, nowMs])

  if (!subject || !progress) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          className="btn-press inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-ink-muted hover:bg-surface hover:text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Home
        </button>
        <h1 className="mt-6 font-display text-2xl font-bold text-ink">
          Subject not found
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          That subject does not exist in your current saved data.
        </p>
      </div>
    )
  }

  const accent = getSubjectAccent(subject.id, 'dark')
  const daysUntilExam = getSubjectDaysUntilExam(subject, today)
  const isUrgent = isSubjectExamUrgent(subject, today)
  const activeConfettiNonce =
    sweepEvent && sweepEvent.subjectId === subject.id ? sweepEvent.nonce : 0

  return (
    <div className="mx-auto max-w-[1200px] px-4 pb-20 pt-5 sm:px-6 lg:px-8">
      <ConfettiBurst
        nonce={activeConfettiNonce}
        accentColor={accent}
        onComplete={clearSweepEvent}
      />

      <motion.button
        type="button"
        whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
        onClick={onBack}
        className="inline-flex min-h-[44px] items-center gap-2 pr-3 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#90a299] transition-colors hover:text-[#3dfc8a]"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Home
      </motion.button>

      {/* Dexter HUD Subject Header */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
        }
        className="hud hud-neon mt-2 p-5 sm:p-6"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="group flex min-w-0 items-start gap-4">
            <motion.div
              layoutId={`subject-art-${subject.id}`}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 360, damping: 32 }
              }
              className="size-14 shrink-0 overflow-hidden border bg-[#080c0a] sm:size-16"
              style={{ borderColor: `color-mix(in srgb, ${accent} 55%, #223029)` }}
            >
              <SubjectArtwork3D subjectId={subject.id} theme="dark" />
            </motion.div>

            <div className="min-w-0 flex-1">
              <p className="label">
                Semester {subject.semester}
                {!subject.inEndSems && ' · Off end-sems'}
                {isUrgent && daysUntilExam !== null && (
                  <span className="ml-2 text-[#ff6b76] tabular-nums">
                    {daysUntilExam === 0
                      ? 'Exam today'
                      : daysUntilExam === 1
                        ? 'Exam tomorrow'
                        : `Exam in ${daysUntilExam}d`}
                  </span>
                )}
              </p>

              <h1 className="mt-1 font-display text-2xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea] sm:text-3xl">
                {subject.name}<span className="text-[#3dfc8a]">.</span>
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <div className="flex items-baseline gap-1.5 tabular-nums">
                  <RollingNumber
                    value={progress.examReadyPercent}
                    suffix="%"
                    className="font-mono text-2xl font-bold leading-none text-[#3dfc8a]"
                  />
                  <span className="font-mono text-xs text-[#90a299]">
                    ready · {progress.examReadyDone}/{progress.examReadyTotal} done
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label={`${subject.name} exam ready`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress.examReadyPercent}
                  className="h-2 min-w-[120px] max-w-[240px] flex-1 overflow-hidden border border-[#223029] bg-[#080c0a]"
                >
                  <motion.div
                    initial={prefersReducedMotion ? false : { scaleX: 0 }}
                    animate={{ scaleX: progress.examReadyPercent / 100 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
                    }
                    className="h-full w-full origin-left"
                    style={{ backgroundColor: accent }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor={examDateInputId}
                className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#90a299]"
              >
                Exam date
              </label>
              <DateInputDMY
                id={examDateInputId}
                value={subject.examDate}
                urgent={isUrgent}
                onChange={(iso) => setSubjectExamDate(subject.id, iso)}
              />
              {subject.examDate &&
                subject.inEndSems &&
                daysUntilExam !== null &&
                !isUrgent && (
                  <span className="font-mono text-xs text-[#90a299] tabular-nums">
                    {daysUntilExam < 0
                      ? `${Math.abs(daysUntilExam)}d ago`
                      : `in ${daysUntilExam}d`}
                  </span>
                )}
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor={switchId}
                className="cursor-pointer font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#90a299]"
              >
                In end-sems
              </label>
              <button
                id={switchId}
                type="button"
                role="switch"
                aria-checked={subject.inEndSems}
                onClick={() =>
                  setSubjectInEndSems(subject.id, !subject.inEndSems)
                }
                className="btn-press inline-flex min-h-[44px] min-w-[48px] items-center justify-center"
              >
                <span
                  className={cn(
                    'relative flex h-6 w-11 items-center border p-0.5 transition-colors',
                    subject.inEndSems
                      ? 'border-[#3dfc8a] bg-[#3dfc8a]/20'
                      : 'border-[#385046] bg-[#080c0a]',
                  )}
                  aria-hidden="true"
                >
                  <motion.span
                    layout
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 520, damping: 32 }
                    }
                    className={cn(
                      'size-4',
                      subject.inEndSems
                        ? 'ml-auto bg-[#3dfc8a]'
                        : 'mr-auto bg-[#90a299]',
                    )}
                  />
                </span>
              </button>
            </div>
          </div>
        </div>
      </motion.section>

      <AnimatePresence>
        {lockNotice && (
          <motion.div
            key="lock-notice"
            role="status"
            aria-live="polite"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, x: -4 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, x: [0, -4, 4, -2, 0] }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="hud hud-sm hud-flag mt-4 flex items-center gap-2 px-4 py-2.5 font-mono text-xs text-[#fd9432]"
          >
            <Lock className="size-4 shrink-0" aria-hidden="true" />
            <span>{lockNotice}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Units section */}
      <section className="mt-6" aria-label={`${subject.name} units`}>
        {subject.units.length > 0 && (
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 border border-[#223029] bg-[#080c0a] p-1" role="group" aria-label="Filter units">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'critical', label: 'Critical' },
                  { id: 'due-soon', label: 'Due soon' },
                  { id: 'not-started', label: 'Not started' },
                ] as const
              ).map((f) => {
                const active = unitFilter === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setUnitFilter(f.id)}
                    className={cn(
                      'relative min-h-[34px] whitespace-nowrap px-2 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors sm:px-3 sm:text-[11px]',
                      active
                        ? 'text-[#060907]'
                        : 'text-[#90a299] hover:text-[#e6f0ea]',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="subject-filter-pill"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 460, damping: 34 }
                        }
                        className="absolute inset-0 bg-[#3dfc8a]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{f.label}</span>
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                const csv = buildStudyChecklistCsv([subject], nowMs)
                downloadTextFile(csv, `${subject.id}-checklist-${today}.csv`, 'text/csv;charset=utf-8')
              }}
              className="btn-ghost min-h-[38px] px-3 py-1.5 text-[11px]"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        )}

        {subject.units.length === 0 ? (
          <div className="hud hud-sm px-6 py-12 text-center font-mono text-xs text-[#90a299]">
            &gt; no units yet. add a unit below to start tracking.
          </div>
        ) : filteredUnits.length === 0 ? (
          <div className="hud hud-sm px-6 py-10 text-center font-mono text-xs text-[#90a299]">
            &gt; no units match this filter.
          </div>
        ) : isDesktop ? (
          /* DESKTOP / TABLET TABLE (md+) */
          <div className="hud hud-sm overflow-x-auto">
            <table className="w-full table-auto border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#223029] bg-[#141d1a] font-mono text-[11px] font-semibold uppercase tracking-wider text-[#90a299]">
                  <th scope="col" className="w-[240px] max-w-[260px] px-4 py-3 text-left">
                    Unit
                  </th>
                  {VISIBLE_TICK_COLUMNS.map((col) => (
                    <th
                      key={col}
                      scope="col"
                      className="w-[58px] px-1 py-2.5 text-center"
                    >
                      <span className="inline-flex flex-col items-center gap-1">
                        <span>{TICK_COLUMN_LABELS[col]}</span>
                        <span
                          className="h-[3px] w-7"
                          style={{
                            backgroundColor:
                              col === 'studied' || col === 'pyqs'
                                ? accent
                                : RING_COLORS[col],
                          }}
                          aria-hidden="true"
                        />
                      </span>
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-3 text-left">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-3 text-left">
                    Curve
                  </th>
                  <th scope="col" className="px-3 py-3 text-left">
                    Next revision
                  </th>
                  <th scope="col" className="w-[52px] px-1 py-3 text-center">
                    <span className="sr-only">Unit actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223029]">
                {filteredUnits.map((unit, idx) => {
                  const isHighlighted = activeHighlightUnitId === unit.id
                  const schedule = getUnitRevisionSchedule(
                    unit,
                    today,
                    subject.examDate,
                    firstExamDate,
                  )
                  return (
                    <motion.tr
                      key={unit.id}
                      layout="position"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { duration: 0.22, delay: Math.min(0.24, idx * 0.03), ease: [0.22, 1, 0.36, 1] }
                      }
                      ref={(el) => {
                        if (el) rowRefs.current.set(unit.id, el)
                        else rowRefs.current.delete(unit.id)
                      }}
                      className={cn(
                        'transition-colors hover:bg-[#141d1a]/70',
                        isHighlighted && 'bg-[#141d1a] ring-1 ring-inset ring-[#3dfc8a]',
                      )}
                    >
                      <td className="max-w-[260px] px-2 py-2">
                        <div className="flex items-center gap-1">
                          <EditableUnitName
                            name={unit.name}
                            editing={editingUnitId === unit.id}
                            onStartEdit={() => setEditingUnitId(unit.id)}
                            onStopEdit={() =>
                              setEditingUnitId((prev) =>
                                prev === unit.id ? null : prev,
                              )
                            }
                            onSave={(next) =>
                              renameUnit(subject.id, unit.id, next)
                            }
                          />
                          {unit.notes && unit.notes.trim().length > 0 && (
                            <button
                              type="button"
                              onClick={() => setCurveUnitId(unit.id)}
                              aria-label={`View notes for ${unit.name}`}
                              title={unit.notes.trim()}
                              className="shrink-0 rounded-md p-1 text-ink-muted hover:bg-surface-subtle hover:text-ink"
                            >
                              <FileText className="size-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>

                      {VISIBLE_TICK_COLUMNS.map((col) => (
                        <td
                          key={col}
                          className="px-1 py-2 text-center align-middle"
                        >
                          <TickCell
                            unit={unit}
                            column={col}
                            subjectAccent={accent}
                            theme={theme}
                            onToggle={() => {
                              setLockNotice(null)
                              toggleTick(subject.id, unit.id, col)
                            }}
                            onLockedAttempt={(msg) => setLockNotice(msg)}
                          />
                        </td>
                      ))}

                      <td className="px-3 py-2 align-middle">
                        <StatusBadge
                          status={schedule.status}
                          label={schedule.statusLabel}
                        />
                      </td>

                      <td className="px-3 py-2 align-middle">
                        {(() => {
                          const m = getUnitRetentionMetrics(unit, nowMs)
                          const retLabel = formatRetentionPercent(
                            m.retentionPercent,
                            unit.studied,
                          )
                          return (
                            <button
                              type="button"
                              onClick={() => setCurveUnitId(unit.id)}
                              aria-label={`View forgetting curve for ${unit.name} (${retLabel})`}
                              className="btn-press inline-flex min-h-[36px] items-center gap-1.5 border border-[#223029] bg-[#080c0a] px-2.5 font-mono text-xs font-semibold text-[#e6f0ea] tabular-nums hover:border-[#3dfc8a]"
                            >
                              <Activity
                                className="size-3.5"
                                style={{
                                  color:
                                    m.tier === 'critical'
                                      ? '#ff4d5a'
                                      : m.tier === 'due-soon'
                                        ? '#fd9432'
                                        : m.tier === 'safe'
                                          ? '#3dfc8a'
                                          : '#6b7d74',
                                }}
                                aria-hidden="true"
                              />
                              <span>{retLabel}</span>
                            </button>
                          )
                        })()}
                      </td>

                      <td className="px-3 py-2 align-middle font-mono text-xs font-medium tabular-nums">
                        {(() => {
                          const next = getNextRevisionDisplay(unit, nowMs)
                          return (
                            <span
                              className={cn(
                                next.isDone
                                  ? 'badge-done-text font-semibold text-[#3dfc8a]'
                                  : next.isOverdue
                                    ? 'font-semibold text-[#ff6b76]'
                                    : 'text-[#e6f0ea]',
                              )}
                            >
                              {next.label}
                            </span>
                          )
                        })()}
                      </td>

                      <td className="px-1 py-2 text-center align-middle">
                        <UnitRowMenu
                          unitName={unit.name}
                          onRename={() => setEditingUnitId(unit.id)}
                          onDelete={() => removeUnit(subject.id, unit.id)}
                        />
                      </td>
                    </motion.tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* PHONE STACKED UNIT BLOCKS (< md) — ZERO sideways scrolling */
          <ul className="grid gap-3">
            {filteredUnits.map((unit, idx) => {
              const isHighlighted = activeHighlightUnitId === unit.id
              const schedule = getUnitRevisionSchedule(
                unit,
                today,
                subject.examDate,
                firstExamDate,
              )
              return (
                <motion.li
                  key={unit.id}
                  layout="position"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 0.24, delay: Math.min(0.24, idx * 0.035), ease: [0.22, 1, 0.36, 1] }
                  }
                  ref={(el) => {
                    if (el) rowRefs.current.set(unit.id, el)
                    else rowRefs.current.delete(unit.id)
                  }}
                  className={cn(
                    'hud hud-sm relative overflow-hidden p-3.5',
                    isHighlighted && 'hud-neon',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-[3px]"
                    style={{ backgroundColor: accent }}
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <EditableUnitName
                        name={unit.name}
                        editing={editingUnitId === unit.id}
                        onStartEdit={() => setEditingUnitId(unit.id)}
                        onStopEdit={() =>
                          setEditingUnitId((prev) =>
                            prev === unit.id ? null : prev,
                          )
                        }
                        onSave={(next) => renameUnit(subject.id, unit.id, next)}
                      />
                    </div>
                    <UnitRowMenu
                      unitName={unit.name}
                      onRename={() => setEditingUnitId(unit.id)}
                      onDelete={() => removeUnit(subject.id, unit.id)}
                    />
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-2 text-xs">
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        status={schedule.status}
                        label={schedule.statusLabel}
                      />
                      <button
                        type="button"
                        onClick={() => setCurveUnitId(unit.id)}
                        aria-label={`View forgetting curve for ${unit.name}`}
                        className="inline-flex min-h-[32px] items-center gap-1 border border-[#223029] bg-[#080c0a] px-2 font-mono text-[11px] font-semibold text-[#e6f0ea] tabular-nums hover:border-[#3dfc8a]"
                      >
                        {(() => {
                          const m = getUnitRetentionMetrics(unit, nowMs)
                          return (
                            <>
                              <Activity
                                className="size-3"
                                style={{
                                  color:
                                    m.tier === 'critical'
                                      ? '#ff4d5a'
                                      : m.tier === 'due-soon'
                                        ? '#fd9432'
                                        : m.tier === 'safe'
                                          ? '#3dfc8a'
                                          : '#6b7d74',
                                }}
                                aria-hidden="true"
                              />
                              <span>
                                {formatRetentionPercent(m.retentionPercent, unit.studied)}
                              </span>
                            </>
                          )
                        })()}
                      </button>
                    </div>
                    <span className="font-mono text-[11px] text-[#90a299] tabular-nums">
                      Next:{' '}
                      {(() => {
                        const next = getNextRevisionDisplay(unit, nowMs)
                        return (
                          <strong
                            className={cn(
                              'font-semibold',
                              next.isDone
                                ? 'badge-done-text text-[#3dfc8a]'
                                : next.isOverdue
                                  ? 'text-[#ff6b76]'
                                  : 'text-[#e6f0ea]',
                            )}
                          >
                            {next.label}
                          </strong>
                        )
                      })()}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                    {VISIBLE_TICK_COLUMNS.map((col) => (
                      <TickCell
                        key={col}
                        unit={unit}
                        column={col}
                        subjectAccent={accent}
                        theme={theme}
                        compactLabel={TICK_COLUMN_LABELS[col]}
                        onToggle={() => {
                          setLockNotice(null)
                          toggleTick(subject.id, unit.id, col)
                        }}
                        onLockedAttempt={(msg) => setLockNotice(msg)}
                      />
                    ))}
                  </div>
                </motion.li>
              )
            })}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <motion.button
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            onClick={() => {
              const id = addUnit(subject.id)
              if (id) setEditingUnitId(id)
            }}
            className="btn-ghost min-h-[44px]"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add unit
          </motion.button>
        </div>
      </section>

      <UnitCurveModal
        open={activeCurveUnitId !== null}
        subjectName={subject.name}
        accent={accent}
        theme={theme}
        unit={subject.units.find((u) => u.id === activeCurveUnitId) ?? null}
        nowMs={nowMs}
        onClose={() => {
          setCurveUnitId(null)
          if (pendingCurveUnit?.subjectId === subjectId) {
            setPendingCurveUnit(subjectId, null)
          }
        }}
        onReviseDone={(ts) => {
          if (activeCurveUnitId) markUnitRevisedNow(subject.id, activeCurveUnitId, ts)
        }}
        onUpdateEventTimestamp={(idx, ts) => {
          if (activeCurveUnitId) {
            updateRevisionEventTimestamp(subject.id, activeCurveUnitId, idx, ts)
          }
        }}
        onDeleteEvent={(idx) => {
          if (activeCurveUnitId) {
            deleteRevisionEvent(subject.id, activeCurveUnitId, idx)
          }
        }}
        onUpdateNotes={(notes) => {
          if (activeCurveUnitId) {
            setUnitNotes(subject.id, activeCurveUnitId, notes)
          }
        }}
      />
    </div>
  )
}
