import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, Pause, Play, RotateCcw, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { burstConfettiFromElement } from '../lib/confetti'
import { playCelebrateChord, playTickSound } from '../lib/sound'
import { useTrackerStore } from '../store/useTrackerStore'

interface FocusTimerModalProps {
  open: boolean
  initialSubjectId?: string | null
  initialUnitId?: string | null
  onClose: () => void
  onSessionComplete?: (session: {
    subjectId: string
    unitId: string | null
    mode: 'focus-25' | 'focus-50' | 'break-5'
    durationSeconds: number
  }) => void
}

type TimerMode = 'focus-25' | 'focus-50' | 'break-5'

const MODES: ReadonlyArray<{ id: TimerMode; label: string; seconds: number }> = [
  { id: 'focus-25', label: '25m focus', seconds: 25 * 60 },
  { id: 'focus-50', label: '50m deep', seconds: 50 * 60 },
  { id: 'break-5', label: '5m break', seconds: 5 * 60 },
]

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function FocusTimerModal({
  open,
  initialSubjectId,
  initialUnitId,
  onClose,
  onSessionComplete,
}: FocusTimerModalProps) {
  const prefersReducedMotion = useReducedMotion()
  const subjects = useTrackerStore((s) => s.subjects)
  const markUnitRevisedNow = useTrackerStore((s) => s.markUnitRevisedNow)

  const [mode, setMode] = useState<TimerMode>('focus-25')
  const totalSeconds = MODES.find((m) => m.id === mode)?.seconds ?? 1500
  const [secondsLeft, setSecondsLeft] = useState(totalSeconds)
  const [running, setRunning] = useState(false)
  const [finished, setFinished] = useState(false)
  const [selectedKey, setSelectedKey] = useState<string>('')
  const doneBtnRef = useRef<HTMLButtonElement>(null)

  const unitOptions = useMemo(() => {
    const out: Array<{ key: string; subjectId: string; unitId: string; label: string }> = []
    for (const s of subjects) {
      for (const u of s.units) {
        out.push({
          key: `${s.id}::${u.id}`,
          subjectId: s.id,
          unitId: u.id,
          label: `${s.name} · ${u.name}`,
        })
      }
    }
    return out
  }, [subjects])

  const activeKey =
    selectedKey && unitOptions.some((o) => o.key === selectedKey)
      ? selectedKey
      : initialSubjectId &&
          initialUnitId &&
          unitOptions.some((o) => o.key === `${initialSubjectId}::${initialUnitId}`)
        ? `${initialSubjectId}::${initialUnitId}`
        : unitOptions[0]?.key ?? ''

  const selectedUnit = unitOptions.find((o) => o.key === activeKey) ?? null

  // Tick timer accurately while running
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false)
          setFinished(true)
          playCelebrateChord()
          if (selectedUnit && mode !== 'break-5') {
            onSessionComplete?.({
              subjectId: selectedUnit.subjectId,
              unitId: selectedUnit.unitId,
              mode,
              durationSeconds: totalSeconds,
            })
          }
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [running, mode, totalSeconds, selectedUnit, onSessionComplete])

  // Sync browser tab title countdown while running
  useEffect(() => {
    if (!running) {
      document.title = 'T TO DO'
      return
    }
    document.title = `${formatClock(secondsLeft)} · T TO DO`
    return () => {
      document.title = 'T TO DO'
    }
  }, [running, secondsLeft])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const switchMode = (nextMode: TimerMode) => {
    const secs = MODES.find((m) => m.id === nextMode)?.seconds ?? 1500
    setMode(nextMode)
    setRunning(false)
    setFinished(false)
    setSecondsLeft(secs)
  }

  const resetTimer = () => {
    setRunning(false)
    setFinished(false)
    setSecondsLeft(totalSeconds)
  }

  const progress = Math.max(0, Math.min(1, 1 - secondsLeft / Math.max(1, totalSeconds)))
  const size = 184
  const stroke = 6
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Focus study timer"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/75"
          />

          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="hud hud-flag scan relative z-10 w-full max-w-[420px] p-6"
          >
            <div className="relative z-10 flex items-start justify-between gap-3">
              <div>
                <p className="label-flag">Execution Sprint</p>
                <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
                  Focus Timer<span className="text-[#fd9432]">.</span>
                </h2>
                <p className="mt-0.5 font-mono text-[11px] text-[#90a299]">
                  log completed focus straight to your curve
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close focus timer"
                className="btn-press inline-flex size-10 shrink-0 items-center justify-center border border-[#223029] bg-[#080c0a] text-[#90a299] hover:border-[#fd9432] hover:text-[#fd9432]"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {/* Mode selector */}
            <div className="relative z-10 mt-4 grid grid-cols-3 gap-1 border border-[#223029] bg-[#080c0a] p-1">
              {MODES.map((item) => {
                const active = mode === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchMode(item.id)}
                    className={`relative min-h-[38px] font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                      active ? 'text-[#060907]' : 'text-[#90a299] hover:text-[#e6f0ea]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="timer-mode-pill"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 460, damping: 34 }
                        }
                        className="absolute inset-0 bg-[#fd9432]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                )
              })}
            </div>

            {/* Tactical circular clock */}
            <div className="relative z-10 mx-auto mt-6 flex size-[184px] items-center justify-center">
              <svg
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                className="-rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="#080c0a"
                  stroke="#223029"
                  strokeWidth={stroke}
                />
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={mode === 'break-5' ? '#3dfc8a' : '#fd9432'}
                  strokeWidth={stroke}
                  strokeLinecap="butt"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - progress)}
                  style={{
                    filter: `drop-shadow(0 0 8px ${mode === 'break-5' ? 'rgba(61,252,138,0.45)' : 'rgba(253,148,50,0.45)'})`,
                  }}
                  className="transition-[stroke-dashoffset] duration-300 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-4xl font-bold tracking-tight text-[#e6f0ea] tabular-nums">
                  {formatClock(secondsLeft)}
                </span>
                <span className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#3dfc8a]">
                  {finished ? 'COMPLETE' : running ? 'ACTIVE' : 'STANDBY'}
                </span>
              </div>
            </div>

            {/* Unit picker */}
            {unitOptions.length > 0 && mode !== 'break-5' && (
              <label className="relative z-10 mt-5 block">
                <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#90a299]">
                  Target unit
                </span>
                <select
                  value={activeKey}
                  onChange={(e) => setSelectedKey(e.target.value)}
                  className="field min-h-[42px] w-full px-3 text-xs"
                >
                  {unitOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Controls */}
            <div className="relative z-10 mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playTickSound(!running)
                  setFinished(false)
                  setRunning((prev) => !prev)
                }}
                className="btn-flag min-h-[44px] flex-1"
              >
                {running ? (
                  <>
                    <Pause className="size-4" aria-hidden="true" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="size-4" aria-hidden="true" />
                    {secondsLeft === totalSeconds ? 'Start' : 'Resume'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={resetTimer}
                aria-label="Reset timer"
                className="btn-press inline-flex size-[44px] shrink-0 items-center justify-center border border-[#385046] bg-[#080c0a] text-[#e6f0ea] hover:border-[#3dfc8a] hover:text-[#3dfc8a]"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
              </button>
            </div>

            {selectedUnit && mode !== 'break-5' && (
              <button
                ref={doneBtnRef}
                type="button"
                onClick={() => {
                  burstConfettiFromElement(doneBtnRef.current, '#3dfc8a')
                  playCelebrateChord()
                  const elapsed = Math.max(60, totalSeconds - secondsLeft)
                  onSessionComplete?.({
                    subjectId: selectedUnit.subjectId,
                    unitId: selectedUnit.unitId,
                    mode,
                    durationSeconds: elapsed,
                  })
                  markUnitRevisedNow(selectedUnit.subjectId, selectedUnit.unitId)
                  setRunning(false)
                  setFinished(false)
                  setSecondsLeft(totalSeconds)
                  onClose()
                }}
                className="btn-ghost relative z-10 mt-2.5 min-h-[42px] w-full text-[11px]"
              >
                <Check className="size-3.5" aria-hidden="true" />
                Complete &amp; mark {selectedUnit.label} revised
              </button>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
