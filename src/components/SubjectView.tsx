import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Lock,
  Plus,
  RotateCw,
} from 'lucide-react'
import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react'
import { cn } from '../lib/cn'
import { formatLastTouched, formatShortDate } from '../lib/dates'
import {
  getDailyPlan,
  getEffectiveExamDate,
  getUnitMemoryEstimate,
} from '../lib/forgetting'
import {
  getSubjectDaysUntilExam,
  getSubjectLastTouched,
  getSubjectProgress,
  getUnlockRequirementLabel,
  isCellUnlocked,
  isSubjectExamUrgent,
} from '../lib/metrics'
import { getSubjectProgressSegments } from '../lib/progress-segments'
import { getSubjectColorTokens } from '../lib/subject-colors'
import { useTrackerStore } from '../store/useTrackerStore'
import {
  CONFIDENCE_LABELS,
  REVISION_KEYS,
  RING_COLORS,
  TICK_COLUMN_LABELS,
  TICK_COLUMNS,
  type ConfidenceLevel,
  type RevisionKey,
  type TickColumn,
  type UnitRecord,
} from '../types/tracker'
import { SegmentedProgressBar } from './AnimatedProgressBar'
import { DateInputDMY } from './DateInputDMY'
import { ForgettingCurveChart } from './ForgettingCurveChart'
import { GrowthRingDial } from './GrowthRingDial'
import { RollingNumber } from './RollingNumber'
import { UnitRowMenu } from './UnitRowMenu'

interface SubjectViewProps {
  subjectId: string
  today: string
  onBack: () => void
}

const UNLOCKED_RING_BORDERS: Record<RevisionKey, string> = {
  r1: 'var(--tick-border-r1)',
  r2: 'var(--tick-border-r2)',
  r3: 'var(--tick-border-r3)',
  r4: 'var(--tick-border-r4)',
  r5: 'var(--tick-border-r5)',
}

function getTickStyle(col: TickColumn): {
  bg: string
  checkColor: string
  unlockedBorder: string
} {
  if (col === 'studied' || col === 'pyqs') {
    return {
      bg: 'var(--ink-disc)',
      checkColor: 'var(--ink-inverse)',
      unlockedBorder: 'var(--ink-disc)',
    }
  }
  const color = RING_COLORS[col]
  const darkCheck = col === 'r1' || col === 'r2'
  return {
    bg: color,
    checkColor: darkCheck ? '#14213D' : '#FFFFFF',
    unlockedBorder: UNLOCKED_RING_BORDERS[col],
  }
}

function TickCell({
  unit,
  column,
  onToggle,
  onLockedAttempt,
}: {
  unit: UnitRecord
  column: TickColumn
  onToggle: () => void
  onLockedAttempt: (message: string) => void
}) {
  const prefersReducedMotion = useReducedMotion()
  const checked = unit[column]
  const unlocked = isCellUnlocked(unit, column)
  const reqLabel = getUnlockRequirementLabel(column)
  const colLabel = TICK_COLUMN_LABELS[column]
  const { bg, checkColor, unlockedBorder } = getTickStyle(column)

  const locked = !checked && !unlocked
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
        onToggle()
      }}
      aria-label={ariaLabel}
      aria-pressed={checked}
      title={locked ? `Tick ${reqLabel} first to unlock ${colLabel}` : undefined}
      className={cn(
        'relative inline-flex size-[44px] items-center justify-center rounded-lg transition-colors',
        locked
          ? 'cursor-not-allowed hover:bg-surface-subtle/50'
          : 'hover:bg-surface-subtle active:scale-[0.94]',
      )}
    >
      {locked ? (
        <span
          className="inline-flex size-8 items-center justify-center"
          aria-hidden="true"
        >
          <Lock
            className="size-4 text-ink-muted/85"
            strokeWidth={2}
          />
        </span>
      ) : (
        <span
          style={!checked ? { borderColor: unlockedBorder } : undefined}
          className={cn(
            'relative flex size-8 items-center justify-center overflow-hidden rounded-[7px] transition-colors',
            checked ? 'border border-transparent' : 'border-2 bg-surface',
          )}
        >
          <motion.span
            initial={false}
            animate={{
              scale: checked ? 1 : 0.12,
              opacity: checked ? 1 : 0,
              borderRadius: checked ? '6px' : '999px',
            }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 460, damping: 28, mass: 0.7 }
            }
            style={{ backgroundColor: bg }}
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          />

          <motion.span
            initial={false}
            animate={{
              scale: checked ? 1 : 0.4,
              opacity: checked ? 1 : 0,
            }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 520, damping: 26, delay: checked ? 0.04 : 0 }
            }
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
            style={{ color: checkColor }}
            aria-hidden="true"
          >
            <Check className="size-[18px]" strokeWidth={3} />
          </motion.span>
        </span>
      )}
    </button>
  )
}

function getConfidenceStyle(level: ConfidenceLevel, selected: boolean): string {
  if (!selected) {
    return 'border border-transparent text-ink-muted hover:bg-surface-subtle/60 hover:text-ink'
  }
  switch (level) {
    case 'weak':
      return 'border-[1.5px] border-[var(--conf-weak-border)] bg-[var(--conf-weak-bg)] text-[var(--conf-weak-fg)] font-semibold'
    case 'ok':
      return 'border-[1.5px] border-[var(--conf-ok-border)] bg-[var(--conf-ok-bg)] text-[var(--conf-ok-fg)] font-semibold'
    case 'strong':
      return 'border-[1.5px] border-[var(--conf-strong-border)] bg-[var(--conf-strong-bg)] text-[var(--conf-strong-fg)] font-semibold'
  }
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
    if (trimmed && trimmed !== name) {
      onSave(trimmed)
    } else {
      setDraft(name)
    }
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
        className="min-h-[44px] w-full min-w-[96px] rounded-md border border-line-strong bg-paper px-2 text-sm font-medium text-ink"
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
      className="flex min-h-[44px] w-full items-center rounded-md px-1.5 text-left text-sm font-semibold leading-snug text-ink transition-all hover:bg-surface-subtle active:scale-[0.98]"
    >
      <span className="line-clamp-2 break-words [overflow-wrap:anywhere]">
        {name}
      </span>
    </button>
  )
}

const CONFIDENCE_OPTIONS: readonly ConfidenceLevel[] = ['weak', 'ok', 'strong']

export function SubjectView({ subjectId, today, onBack }: SubjectViewProps) {
  const subjects = useTrackerStore((s) => s.subjects)
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const theme = useTrackerStore((s) => s.theme)
  const toggleTick = useTrackerStore((s) => s.toggleTick)
  const reviseUnitToday = useTrackerStore((s) => s.reviseUnitToday)
  const setUnitConfidence = useTrackerStore((s) => s.setUnitConfidence)
  const renameUnit = useTrackerStore((s) => s.renameUnit)
  const addUnit = useTrackerStore((s) => s.addUnit)
  const removeUnit = useTrackerStore((s) => s.removeUnit)
  const setSubjectExamDate = useTrackerStore((s) => s.setSubjectExamDate)
  const setSubjectInEndSems = useTrackerStore((s) => s.setSubjectInEndSems)
  const sweepEvent = useTrackerStore((s) => s.sweepEvent)
  const clearSweepEvent = useTrackerStore((s) => s.clearSweepEvent)
  const highlightedUnit = useTrackerStore((s) => s.highlightedUnit)
  const setHighlightedUnit = useTrackerStore((s) => s.setHighlightedUnit)

  const [hoveredUnitId, setHoveredUnitId] = useState<string | null>(null)
  const [expandedUnitId, setExpandedUnitId] = useState<string | null>(null)
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null)
  const [lockNotice, setLockNotice] = useState<string | null>(null)
  const examDateInputId = useId()
  const switchId = useId()
  const prefersReducedMotion = useReducedMotion()

  const subject = subjects.find((s) => s.id === subjectId)

  const rowRefs = useRef<Map<string, HTMLTableRowElement>>(new Map())
  const activeHighlightUnitId =
    highlightedUnit?.subjectId === subjectId ? highlightedUnit.unitId : null

  useEffect(() => {
    if (!activeHighlightUnitId) return
    const row = rowRefs.current.get(activeHighlightUnitId)
    if (row) {
      row.scrollIntoView({
        block: 'center',
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      })
    }
    const timer = window.setTimeout(() => {
      setHighlightedUnit(subjectId, null)
    }, 3500)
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
  const effectiveExamDate = useMemo(
    () => (subject ? getEffectiveExamDate(subject, firstExamDate) : null),
    [subject, firstExamDate],
  )
  const nextPlanItem = useMemo(() => {
    if (!subject || subject.units.length === 0) return null
    const scoped = { ...subject, inEndSems: true }
    return getDailyPlan([scoped], firstExamDate, today).items[0] ?? null
  }, [subject, firstExamDate, today])

  const subjectLastTouched = useMemo(
    () => (subject ? formatLastTouched(getSubjectLastTouched(subject), today) : null),
    [subject, today],
  )
  const subjectColors = useMemo(
    () => (subject ? getSubjectColorTokens(subject.id, theme) : null),
    [subject, theme],
  )
  const segments = useMemo(
    () => (subject ? getSubjectProgressSegments(subject, theme) : []),
    [subject, theme],
  )

  if (!subject || !progress) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-2 text-sm font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Home
        </button>
        <h1 className="mt-6 font-display text-2xl font-semibold text-ink">
          Subject not found
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          That subject does not exist in your current revision data.
        </p>
      </div>
    )
  }

  const daysUntilExam = getSubjectDaysUntilExam(subject, today)
  const isUrgent = isSubjectExamUrgent(subject, today)
  const activeSweep =
    sweepEvent && sweepEvent.subjectId === subject.id ? sweepEvent : null
  const semColor = subject.semester === 3 ? 'var(--sem3-accent)' : 'var(--sem2-accent)'

  const ringCounts = [
    {
      key: 'studied' as const,
      label: 'Studied',
      color: 'var(--ink-disc)',
      done: subject.units.filter((u) => u.studied).length,
    },
    ...REVISION_KEYS.map((key) => ({
      key,
      label: key.toUpperCase(),
      color: RING_COLORS[key],
      done: subject.units.filter((u) => u[key]).length,
    })),
  ]

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-16 pt-3 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md pr-3 text-sm font-medium text-ink-muted transition-colors hover:text-ink active:scale-[0.98]"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Home
      </button>

      {/* Hero band with shared-transition dial + summary panel */}
      <section
        style={
          subjectColors
            ? {
                borderColor: 'var(--line)',
                borderLeftColor: subjectColors.accent,
              }
            : undefined
        }
        className="mt-2 grid gap-6 rounded-2xl border border-l-4 bg-surface p-5 sm:p-6 lg:grid-cols-[auto_1fr_320px] lg:items-center lg:gap-8"
      >
        <div className="mx-auto aspect-square w-[196px] shrink-0 sm:w-[224px] lg:mx-0">
          <GrowthRingDial
            subject={subject}
            today={today}
            layoutId={`dial-${subject.id}`}
            className="size-full"
            sweepRing={activeSweep?.ring ?? null}
            sweepNonce={activeSweep?.nonce ?? 0}
            onSweepComplete={clearSweepEvent}
            highlightedUnitId={hoveredUnitId ?? activeHighlightUnitId}
            decorative={false}
          />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink-muted sm:text-sm">
            <span
              className="inline-flex h-6 items-center rounded-md px-2 font-display text-xs font-bold text-[var(--ink-inverse)]"
              style={{ backgroundColor: semColor }}
            >
              S{subject.semester}
            </span>
            <span>Semester {subject.semester}</span>
            {!subject.inEndSems && (
              <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-xs font-semibold text-ink-muted">
                Off end-sems
              </span>
            )}
            {isUrgent && daysUntilExam !== null && (
              <span className="inline-flex items-center rounded-full bg-exam-urgent px-2.5 py-0.5 text-xs font-semibold text-white tabular-nums">
                {daysUntilExam === 0
                  ? 'Exam today'
                  : daysUntilExam === 1
                    ? 'Exam tomorrow'
                    : `Exam in ${daysUntilExam} days`}
              </span>
            )}
          </div>

          <h1
            style={subjectColors ? { color: subjectColors.accent } : undefined}
            className="mt-1.5 font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl"
          >
            {subject.name}
          </h1>

          <div className="mt-2.5 flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <div>
              <RollingNumber
                value={progress.examReadyPercent}
                suffix="%"
                className="font-numeric text-4xl font-bold text-ink"
              />
              <span className="ml-2 text-sm font-medium text-ink-muted">
                exam ready
              </span>
            </div>
            <div className="text-sm text-ink-muted">
              <RollingNumber
                value={progress.masteryPercent}
                suffix="%"
                className="font-numeric text-base font-semibold text-ink"
              />{' '}
              mastery
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs tabular-nums">
            {ringCounts.map((ring) => (
              <span
                key={ring.key}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-ink-muted"
              >
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: ring.color }}
                  aria-hidden="true"
                />
                <span className="font-medium text-ink">{ring.label}</span>
                <span>
                  {ring.done}/{subject.units.length}
                </span>
              </span>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-start gap-x-6 gap-y-3 sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor={examDateInputId}
                className="text-sm font-semibold text-ink"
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
                  <span className="text-xs font-medium text-ink-muted tabular-nums">
                    {daysUntilExam < 0
                      ? `${Math.abs(daysUntilExam)}d ago`
                      : `in ${daysUntilExam}d`}
                  </span>
                )}
            </div>

            <div className="flex items-center gap-2.5">
              <label
                htmlFor={switchId}
                className="cursor-pointer text-sm font-semibold text-ink"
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
                className="inline-flex min-h-[44px] min-w-[52px] items-center justify-center rounded-full"
              >
                <span
                  className={cn(
                    'relative flex h-7 w-12 items-center rounded-full p-0.5 transition-colors',
                    subject.inEndSems ? 'bg-ink' : 'bg-line-strong',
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
                      'size-6 rounded-full bg-[var(--ink-inverse)] shadow-sm',
                      subject.inEndSems ? 'ml-auto' : 'mr-auto',
                    )}
                  />
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right summary card */}
        <aside
          aria-label="Subject revision snapshot"
          className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4"
        >
          <div>
            <p className="text-xs font-medium text-ink-muted">
              Next unit to revise
            </p>
            {nextPlanItem ? (
              <div className="mt-1 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-display text-lg font-bold text-ink">
                    {nextPlanItem.unitName}
                  </p>
                  <p className="text-xs font-medium text-ink-muted">
                    {nextPlanItem.reason}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHighlightedUnit(subject.id, nextPlanItem.unitId)}
                  aria-label={`Jump to ${nextPlanItem.unitName}`}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg border border-line-strong bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:bg-surface-subtle active:scale-[0.97]"
                >
                  Jump
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <p className="mt-1 font-display text-base font-semibold text-ink">
                {subject.units.length === 0 ? 'No units yet' : 'All caught up'}
              </p>
            )}
          </div>

          <div className="border-t border-line pt-3">
            <p className="text-xs font-medium text-ink-muted">
              Last touched
            </p>
            <div className="mt-0.5 flex items-baseline gap-2 tabular-nums">
              <span className="font-display text-lg font-bold text-ink">
                {subjectLastTouched?.primary ?? 'Never'}
              </span>
              {subjectLastTouched?.secondary && (
                <span className="text-xs font-medium text-ink-muted">
                  {subjectLastTouched.secondary}
                </span>
              )}
            </div>
          </div>

          <div className="border-t border-line pt-3">
            <p className="text-xs font-medium text-ink-muted">
              Exam prediction date
            </p>
            <p className="mt-0.5 font-numeric text-sm font-semibold text-ink">
              {effectiveExamDate
                ? `${formatShortDate(effectiveExamDate, true)}${subject.examDate ? '' : ' (default)'}`
                : 'Not set'}
            </p>
          </div>
        </aside>
      </section>

      {/* Segmented progress bar: Studied, R1–R5, PYQs */}
      <div className="mt-3 rounded-2xl border border-line bg-surface px-4 py-3 sm:px-5">
        <SegmentedProgressBar
          label="Completion by stage"
          value={progress.masteryPercent}
          segments={segments}
        />
      </div>

      {/* Unit table */}
      <section className="mt-4" aria-label={`${subject.name} unit checklist`}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <span>
            Memory figures are forgetting-curve estimates. Tap any curve for details.
          </span>
          <span className="shrink-0 sm:hidden">Scroll →</span>
        </div>

        {lockNotice && (
          <div
            role="status"
            aria-live="polite"
            className="mb-2.5 flex items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink sm:text-sm"
          >
            <Lock className="size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
            <span>{lockNotice}</span>
          </div>
        )}

        <div className="scroll-table-container relative overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[1280px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-subtle text-xs font-semibold text-ink">
                <th
                  scope="col"
                  className="sticky-unit-header w-[118px] min-w-[112px] max-w-[164px] px-2.5 py-3 text-left sm:w-[190px] sm:px-4"
                >
                  Unit
                </th>
                {TICK_COLUMNS.map((col) => (
                  <th
                    key={col}
                    scope="col"
                    className="w-[54px] px-0.5 py-2.5 text-center"
                  >
                    <span className="inline-flex flex-col items-center gap-1">
                      <span>{TICK_COLUMN_LABELS[col]}</span>
                      <span
                        className="h-1 w-7 rounded-full"
                        style={{
                          backgroundColor:
                            col === 'studied' || col === 'pyqs'
                              ? 'var(--ink-disc)'
                              : RING_COLORS[col],
                        }}
                        aria-hidden="true"
                      />
                    </span>
                  </th>
                ))}
                <th scope="col" className="min-w-[190px] px-3 py-3 text-left">
                  Confidence
                </th>
                <th scope="col" className="min-w-[360px] px-3 py-3 text-left">
                  Memory
                </th>
                <th scope="col" className="min-w-[144px] px-2 py-3 text-left">
                  Revise
                </th>
                <th scope="col" className="relative w-[48px] px-1 py-3 text-center">
                  <span className="sr-only">Unit actions</span>
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-line">
              {subject.units.length === 0 ? (
                <tr>
                  <td
                    colSpan={12}
                    className="px-4 py-10 text-center text-sm text-ink-muted"
                  >
                    No units yet. Add a unit below to start tracking.
                  </td>
                </tr>
              ) : (
                subject.units.map((unit) => {
                  const isHighlighted = activeHighlightUnitId === unit.id
                  const isExpanded = expandedUnitId === unit.id
                  const estimate = getUnitMemoryEstimate(
                    unit,
                    today,
                    effectiveExamDate,
                  )
                  const touched = formatLastTouched(unit.lastTouched, today)

                  return (
                    <Fragment key={unit.id}>
                      <motion.tr
                        ref={(el) => {
                          if (el) rowRefs.current.set(unit.id, el)
                          else rowRefs.current.delete(unit.id)
                        }}
                        initial={false}
                        animate={
                          !prefersReducedMotion && estimate?.isOverdue
                            ? { opacity: [1, 0.78, 1] }
                            : { opacity: 1 }
                        }
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { duration: 0.65, ease: [0.22, 1, 0.36, 1] }
                        }
                        onMouseEnter={() => setHoveredUnitId(unit.id)}
                        onMouseLeave={() => setHoveredUnitId(null)}
                        className={cn(
                          'transition-colors',
                          isHighlighted && 'bg-surface-subtle/80',
                        )}
                      >
                        <td
                          className={cn(
                            'sticky-unit-cell w-[118px] min-w-[112px] max-w-[164px] px-1.5 py-1.5 sm:w-[190px] sm:px-3',
                            isHighlighted && '!bg-surface-subtle',
                          )}
                        >
                          <EditableUnitName
                            name={unit.name}
                            editing={editingUnitId === unit.id}
                            onStartEdit={() => setEditingUnitId(unit.id)}
                            onStopEdit={() => {
                              setEditingUnitId((prev) =>
                                prev === unit.id ? null : prev,
                              )
                            }}
                            onSave={(next) => renameUnit(subject.id, unit.id, next)}
                          />
                        </td>

                        {TICK_COLUMNS.map((col) => (
                          <td
                            key={col}
                            className="px-0.5 py-1.5 text-center align-middle"
                          >
                            <TickCell
                              unit={unit}
                              column={col}
                              onToggle={() => {
                                setLockNotice(null)
                                toggleTick(subject.id, unit.id, col)
                              }}
                              onLockedAttempt={(msg) => setLockNotice(msg)}
                            />
                          </td>
                        ))}

                        <td className="px-3 py-1.5 align-middle">
                          <div
                            role="radiogroup"
                            aria-label={`Confidence for ${unit.name}`}
                            className="inline-flex gap-1 rounded-lg bg-paper p-0.5"
                          >
                            {CONFIDENCE_OPTIONS.map((level) => {
                              const selected = unit.confidence === level
                              return (
                                <button
                                  key={level}
                                  type="button"
                                  role="radio"
                                  aria-checked={selected}
                                  onClick={() =>
                                    setUnitConfidence(subject.id, unit.id, level)
                                  }
                                  className={cn(
                                    'inline-flex min-h-[44px] min-w-[54px] items-center justify-center gap-1 rounded-md px-2 text-xs font-medium transition-transform transition-colors active:scale-[0.96]',
                                    getConfidenceStyle(level, selected),
                                  )}
                                >
                                  {selected && (
                                    <span
                                      className="size-1.5 shrink-0 rounded-full bg-current"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>{CONFIDENCE_LABELS[level]}</span>
                                </button>
                              )
                            })}
                          </div>
                        </td>

                        {/* Forgetting-curve memory readout + bigger labeled mini curve */}
                        <td className="px-3 py-1.5 align-middle">
                          {estimate && unit.lastTouched ? (
                            <div className="flex items-center justify-between gap-3">
                              <div className="min-w-0 text-xs tabular-nums">
                                <div className="flex flex-wrap items-baseline gap-x-1.5">
                                  <RollingNumber
                                    value={Math.round(estimate.rememberedPercent)}
                                    suffix="%"
                                    className="font-numeric text-sm font-bold text-ink"
                                  />
                                  <span className="text-ink-muted">
                                    remembered
                                  </span>
                                  <span className="text-[11px] text-ink-muted">
                                    · {Math.round(estimate.forgottenPercent)}% forgotten
                                  </span>
                                </div>

                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                                  <span
                                    className={cn(
                                      'font-semibold',
                                      estimate.isOverdue
                                        ? 'text-[var(--status-overdue-fg)]'
                                        : estimate.isDueToday
                                          ? 'text-[var(--status-overdue-fg)]'
                                          : 'text-[var(--status-ontrack-fg)]',
                                    )}
                                  >
                                    {estimate.dueLabel}
                                  </span>
                                  {estimate.predictedExamPercent !== null && (
                                    <span className="text-ink-muted">
                                      {estimate.examPassed
                                        ? '· Exam passed'
                                        : `· Recall on exam day: ${Math.round(estimate.predictedExamPercent)}%`}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedUnitId(isExpanded ? null : unit.id)
                                }
                                aria-expanded={isExpanded}
                                aria-label={`${isExpanded ? 'Hide' : 'Show'} forgetting curve for ${unit.name}`}
                                className="inline-flex min-h-[64px] shrink-0 items-center rounded-lg border border-line bg-paper px-1.5 py-0.5 transition-all hover:border-line-strong hover:bg-surface-subtle active:scale-[0.97]"
                              >
                                <ForgettingCurveChart
                                  estimate={estimate}
                                  lastTouched={unit.lastTouched}
                                  compact
                                />
                              </button>
                            </div>
                          ) : (
                            <div className="text-xs font-medium text-ink-muted">
                              Not studied
                            </div>
                          )}
                        </td>

                        {/* Revised today button (works even after R5!) */}
                        <td className="px-2 py-1.5 align-middle">
                          {unit.studied ? (
                            <button
                              type="button"
                              onClick={() => reviseUnitToday(subject.id, unit.id)}
                              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-surface px-2.5 text-xs font-semibold text-ink transition-all hover:border-[var(--status-ontrack-border)] hover:bg-[var(--status-ontrack-bg)] hover:text-[var(--status-ontrack-fg)] active:scale-[0.95]"
                            >
                              <RotateCw className="size-3.5" aria-hidden="true" />
                              Revised today
                            </button>
                          ) : (
                            <span className="px-2 text-xs text-ink-muted">
                              —
                            </span>
                          )}
                        </td>

                        <td className="px-1 py-1.5 text-center align-middle">
                          <UnitRowMenu
                            unitName={unit.name}
                            onRename={() => setEditingUnitId(unit.id)}
                            onDelete={() => removeUnit(subject.id, unit.id)}
                          />
                        </td>
                      </motion.tr>

                      {/* Expanded forgetting curve panel */}
                      <AnimatePresence initial={false}>
                        {isExpanded && estimate && unit.lastTouched && (
                          <tr className="bg-paper/70">
                            <td colSpan={12} className="px-4 py-3 sm:px-6">
                              <motion.div
                                initial={
                                  prefersReducedMotion
                                    ? { opacity: 0 }
                                    : { opacity: 0, y: -6 }
                                }
                                animate={{ opacity: 1, y: 0 }}
                                exit={
                                  prefersReducedMotion
                                    ? { opacity: 0 }
                                    : { opacity: 0, y: -6 }
                                }
                                transition={{ duration: 0.18 }}
                                className="flex flex-wrap items-center gap-6"
                              >
                                <ForgettingCurveChart
                                  estimate={estimate}
                                  lastTouched={unit.lastTouched}
                                  className="h-auto w-[320px] max-w-full rounded-lg border border-line bg-surface p-2"
                                />
                                <div className="space-y-1 text-xs text-ink-muted tabular-nums">
                                  <p className="font-display text-sm font-bold text-ink">
                                    {unit.name} — curve details
                                  </p>
                                  <p>
                                    Last reviewed:{' '}
                                    <strong className="text-ink">
                                      {touched.primary}
                                      {touched.secondary ? ` (${touched.secondary})` : ''}
                                    </strong>
                                  </p>
                                  <p>
                                    Stability S:{' '}
                                    <strong className="text-ink">
                                      {estimate.stabilityDays.toFixed(1)} days
                                    </strong>{' '}
                                    until 90% recall ({estimate.highestRevision.toUpperCase()} ·{' '}
                                    {CONFIDENCE_LABELS[unit.confidence]})
                                  </p>
                                  <p>
                                    85% deadline interval:{' '}
                                    <strong className="text-ink">
                                      {estimate.intervalDays}{' '}
                                      {estimate.intervalDays === 1 ? 'day' : 'days'}
                                    </strong>{' '}
                                    ({estimate.dueLabel})
                                  </p>
                                  {estimate.examDate && estimate.predictedExamPercent !== null && (
                                    <p>
                                      {estimate.examPassed ? (
                                        <>
                                          Exam date ({formatShortDate(estimate.examDate, true)}):{' '}
                                          <strong className="text-ink">Exam passed</strong>
                                        </>
                                      ) : (
                                        <>
                                          Recall on exam day ({formatShortDate(estimate.examDate, true)}):{' '}
                                          <strong className="text-ink">
                                            {Math.round(estimate.predictedExamPercent)}%
                                          </strong>
                                        </>
                                      )}
                                    </p>
                                  )}
                                </div>
                              </motion.div>
                            </td>
                          </tr>
                        )}
                      </AnimatePresence>
                    </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              const id = addUnit(subject.id)
              if (id) setEditingUnitId(id)
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-ink transition-all hover:bg-surface-subtle active:scale-[0.97]"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add unit
          </button>

          <p className="text-xs text-ink-muted">
            Unticking a column clears later revisions with an Undo option.
          </p>
        </div>
      </section>
    </div>
  )
}
