import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  Activity,
  BarChart3,
  BookOpen,
  Cloud,
  Database,
  Download,
  FileSpreadsheet,
  Home,
  Search,
  Timer,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createBackupPayload } from '../lib/schema'
import { buildStudyChecklistCsv, downloadTextFile } from '../lib/study-stats'
import { getSubjectAccent } from '../lib/subject-colors'
import { useTrackerStore } from '../store/useTrackerStore'
import { getUnitRetentionMetrics } from '../utils/forgettingCurve'

interface CommandPaletteProps {
  open: boolean
  nowMs: number
  today: string
  userEmail?: string | null
  onClose: () => void
  onNavigate: (path: string) => void
  onOpenUnitCurve: (subjectId: string, unitId: string) => void
  onOpenTimer: () => void
}

interface PaletteItem {
  id: string
  group: string
  label: string
  hint?: string
  color?: string
  icon: 'subject' | 'unit' | 'export' | 'csv' | 'timer' | 'data' | 'sound' | 'home' | 'progress' | 'auth' | 'profile'
  action: () => void
}

export function CommandPalette({
  open,
  nowMs,
  today,
  userEmail = null,
  onClose,
  onNavigate,
  onOpenUnitCurve,
  onOpenTimer,
}: CommandPaletteProps) {
  const prefersReducedMotion = useReducedMotion()
  const subjects = useTrackerStore((s) => s.subjects)
  const firstExamDate = useTrackerStore((s) => s.firstExamDate)
  const lastSavedAt = useTrackerStore((s) => s.lastSavedAt)
  const soundMuted = useTrackerStore((s) => s.soundMuted)
  const toggleSoundMuted = useTrackerStore((s) => s.toggleSoundMuted)
  const recordBackup = useTrackerStore((s) => s.recordBackup)

  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 20)
      return () => window.clearTimeout(id)
    }
  }, [open])

  const closeAndReset = () => {
    setQuery('')
    setActiveIdx(0)
    onClose()
  }

  const allItems = useMemo<PaletteItem[]>(() => {
    const quick: PaletteItem[] = [
      {
        id: 'nav-home',
        group: 'Quick actions',
        label: 'Go to Home',
        icon: 'home',
        action: () => onNavigate('/'),
      },
      {
        id: 'nav-progress',
        group: 'Quick actions',
        label: 'Go to Progress',
        hint: 'Radar & heatmap',
        icon: 'progress',
        action: () => onNavigate('/progress'),
      },
      {
        id: 'nav-data',
        group: 'Quick actions',
        label: 'Data & Exam Timetable',
        icon: 'data',
        action: () => onNavigate('/data'),
      },
      {
        id: 'nav-profile',
        group: 'Quick actions',
        label: 'Go to Profile',
        hint: userEmail ? userEmail.split('@')[0] : 'Local',
        icon: 'profile',
        action: () => onNavigate('/profile'),
      },
      {
        id: 'nav-auth',
        group: 'Quick actions',
        label: userEmail ? 'Manage Account & Sync' : 'Sign in / Create Account',
        hint: userEmail ? userEmail.split('@')[0] : 'Supabase',
        icon: 'auth',
        action: () => onNavigate(userEmail ? '/data' : '/login'),
      },
      {
        id: 'action-timer',
        group: 'Quick actions',
        label: 'Open Focus Timer',
        hint: '25m / 50m',
        icon: 'timer',
        action: onOpenTimer,
      },
      {
        id: 'action-sound',
        group: 'Quick actions',
        label: soundMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects',
        icon: 'sound',
        action: toggleSoundMuted,
      },
      {
        id: 'action-csv',
        group: 'Quick actions',
        label: 'Export Study Checklist (CSV)',
        hint: 'Spreadsheet',
        icon: 'csv',
        action: () => {
          const csv = buildStudyChecklistCsv(subjects, nowMs)
          downloadTextFile(csv, `t-to-do-checklist-${today}.csv`, 'text/csv;charset=utf-8')
        },
      },
      {
        id: 'action-export',
        group: 'Quick actions',
        label: 'Export JSON Backup',
        hint: 'Backup',
        icon: 'export',
        action: () => {
          const payload = createBackupPayload({
            firstExamDate,
            subjects,
            theme: 'light',
            lastSavedAt,
            lastBackupAt: new Date().toISOString(),
          })
          downloadTextFile(
            JSON.stringify(payload, null, 2),
            `revision-tracker-backup-${today}.json`,
            'application/json',
          )
          recordBackup()
        },
      },
    ]

    const subjectItems: PaletteItem[] = subjects.map((s) => ({
      id: `subj-${s.id}`,
      group: 'Subjects',
      label: s.name,
      hint: `Semester ${s.semester}`,
      color: getSubjectAccent(s.id, 'dark'),
      icon: 'subject',
      action: () => onNavigate(`/subject/${encodeURIComponent(s.id)}`),
    }))

    const unitItems: PaletteItem[] = []
    for (const s of subjects) {
      const color = getSubjectAccent(s.id, 'dark')
      for (const u of s.units) {
        const m = getUnitRetentionMetrics(u, nowMs)
        const statusHint =
          m.tier === 'not-started'
            ? 'Not started'
            : m.tier === 'critical'
              ? `${Math.round(m.retentionPercent)}% · critical`
              : `${Math.round(m.retentionPercent)}%`
        unitItems.push({
          id: `unit-${s.id}-${u.id}`,
          group: 'Units & curves',
          label: `${s.name} · ${u.name}`,
          hint: statusHint,
          color,
          icon: 'unit',
          action: () => onOpenUnitCurve(s.id, u.id),
        })
      }
    }

    return [...quick, ...subjectItems, ...unitItems]
  }, [
    firstExamDate,
    lastSavedAt,
    nowMs,
    onNavigate,
    onOpenTimer,
    onOpenUnitCurve,
    recordBackup,
    soundMuted,
    subjects,
    today,
    toggleSoundMuted,
    userEmail,
  ])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return allItems.slice(0, 15)
    return allItems
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.hint ?? '').toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q),
      )
      .slice(0, 16)
  }, [allItems, query])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeAndReset()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIdx((i) => Math.min(Math.max(0, filtered.length - 1), i + 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIdx((i) => Math.max(0, i - 1))
      } else if (e.key === 'Enter' && filtered[activeIdx]) {
        e.preventDefault()
        filtered[activeIdx].action()
        closeAndReset()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeIdx, filtered, open]) // eslint-disable-line react-hooks/exhaustive-deps

  const renderIcon = (item: PaletteItem) => {
    switch (item.icon) {
      case 'home': return <Home className="size-4 text-[#3dfc8a]" aria-hidden="true" />
      case 'progress': return <BarChart3 className="size-4 text-[#3dfc8a]" aria-hidden="true" />
      case 'profile': return <User className="size-4 text-[#fd9432]" aria-hidden="true" />
      case 'auth': return <Cloud className="size-4 text-[#fd9432]" aria-hidden="true" />
      case 'data': return <Database className="size-4 text-[#3dfc8a]" aria-hidden="true" />
      case 'timer': return <Timer className="size-4 text-[#fd9432]" aria-hidden="true" />
      case 'csv': return <FileSpreadsheet className="size-4 text-[#3dfc8a]" aria-hidden="true" />
      case 'export': return <Download className="size-4 text-[#3dfc8a]" aria-hidden="true" />
      case 'sound': return soundMuted ? <Volume2 className="size-4 text-[#90a299]" aria-hidden="true" /> : <VolumeX className="size-4 text-[#90a299]" aria-hidden="true" />
      case 'subject': return <BookOpen className="size-4" style={{ color: item.color }} aria-hidden="true" />
      default: return <Activity className="size-4" style={{ color: item.color }} aria-hidden="true" />
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeAndReset}
            className="absolute inset-0 bg-black/75"
          />

          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="hud hud-neon scan relative z-10 w-full max-w-lg overflow-hidden"
          >
            <div className="relative z-10 flex items-center gap-3 border-b border-[#223029] bg-[#080c0a] px-4">
              <span className="font-mono text-sm font-bold text-[#fd9432]" aria-hidden="true">
                &gt;_
              </span>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setActiveIdx(0)
                }}
                placeholder="jump to subject, unit, timer, or export..."
                aria-label="Search commands, subjects, and units"
                className="min-h-[52px] w-full bg-transparent font-mono text-sm text-[#e6f0ea] placeholder:text-[#6b7d74] focus:outline-none"
              />
              <Search className="hidden size-4 shrink-0 text-[#3dfc8a] sm:block" aria-hidden="true" />
              <kbd className="hidden border border-[#223029] bg-[#0d1412] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#90a299] sm:inline">
                Esc
              </kbd>
            </div>

            <ul className="subtle-scroll relative z-10 max-h-[340px] overflow-y-auto p-2" role="listbox">
              {filtered.length === 0 ? (
                <li className="px-3 py-8 text-center font-mono text-xs text-[#90a299]">
                  &gt; no matching subjects, units, or actions.
                </li>
              ) : (
                filtered.map((item, idx) => (
                  <li key={item.id} role="option" aria-selected={idx === activeIdx} className="relative">
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => {
                        item.action()
                        closeAndReset()
                      }}
                      className={`relative flex min-h-[44px] w-full items-center justify-between gap-3 px-3 text-left font-mono text-xs transition-colors ${
                        idx === activeIdx ? 'font-semibold text-[#e6f0ea]' : 'text-[#90a299] hover:text-[#e6f0ea]'
                      }`}
                    >
                      {idx === activeIdx && (
                        <motion.span
                          layoutId="palette-active-row"
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : { type: 'spring', stiffness: 480, damping: 36 }
                          }
                          className="absolute inset-0 border-l-2 border-[#3dfc8a] bg-[#141d1a]"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10 flex min-w-0 items-center gap-2.5">
                        {renderIcon(item)}
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.hint && (
                        <span className="relative z-10 shrink-0 font-mono text-[10px] uppercase tracking-wider text-[#90a299] tabular-nums">
                          {item.hint}
                        </span>
                      )}
                    </button>
                  </li>
                ))
              )}
            </ul>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
