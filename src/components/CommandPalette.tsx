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
  Moon,
  Search,
  Sun,
  Timer,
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
  icon: 'subject' | 'unit' | 'export' | 'csv' | 'timer' | 'data' | 'sound' | 'home' | 'progress' | 'theme' | 'auth'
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
  const theme = useTrackerStore((s) => s.theme)
  const toggleTheme = useTrackerStore((s) => s.toggleTheme)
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
        id: 'nav-auth',
        group: 'Quick actions',
        label: userEmail ? 'Manage Account & Sync' : 'Sign in / Create Account',
        hint: userEmail ? userEmail.split('@')[0] : 'Supabase',
        icon: 'auth',
        action: () => onNavigate(userEmail ? '/data' : '/login'),
      },
      {
        id: 'action-theme',
        group: 'Quick actions',
        label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        icon: 'theme',
        action: toggleTheme,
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
            theme,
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
      color: getSubjectAccent(s.id, theme),
      icon: 'subject',
      action: () => onNavigate(`/subject/${encodeURIComponent(s.id)}`),
    }))

    const unitItems: PaletteItem[] = []
    for (const s of subjects) {
      const color = getSubjectAccent(s.id, theme)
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
    theme,
    today,
    toggleSoundMuted,
    toggleTheme,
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
      case 'home': return <Home className="size-4 text-ink-muted" aria-hidden="true" />
      case 'progress': return <BarChart3 className="size-4 text-ink-muted" aria-hidden="true" />
      case 'auth': return <Cloud className="size-4 text-ink-muted" aria-hidden="true" />
      case 'theme': return theme === 'dark' ? <Sun className="size-4 text-ink-muted" aria-hidden="true" /> : <Moon className="size-4 text-ink-muted" aria-hidden="true" />
      case 'data': return <Database className="size-4 text-ink-muted" aria-hidden="true" />
      case 'timer': return <Timer className="size-4 text-ink-muted" aria-hidden="true" />
      case 'csv': return <FileSpreadsheet className="size-4 text-ink-muted" aria-hidden="true" />
      case 'export': return <Download className="size-4 text-ink-muted" aria-hidden="true" />
      case 'sound': return soundMuted ? <Volume2 className="size-4 text-ink-muted" aria-hidden="true" /> : <VolumeX className="size-4 text-ink-muted" aria-hidden="true" />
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
            className="absolute inset-0 bg-black/35"
          />

          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-line-strong bg-[var(--surface-solid)] shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setActiveIdx(0)
                }}
                placeholder="Jump to subject, unit, timer, or export..."
                aria-label="Search commands, subjects, and units"
                className="min-h-[52px] w-full bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
              />
              <kbd className="hidden rounded-lg border border-line bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-muted sm:inline">
                Esc
              </kbd>
            </div>

            <ul className="subtle-scroll max-h-[340px] overflow-y-auto p-2" role="listbox">
              {filtered.length === 0 ? (
                <li className="px-3 py-8 text-center text-sm text-ink-muted">
                  No matching subjects, units, or actions.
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
                      className={`relative flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-sm transition-colors ${
                        idx === activeIdx ? 'font-medium text-ink' : 'text-ink-muted hover:text-ink'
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
                          className="absolute inset-0 rounded-xl bg-surface-subtle"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10 flex min-w-0 items-center gap-2.5">
                        {renderIcon(item)}
                        <span className="truncate text-ink">{item.label}</span>
                      </span>
                      {item.hint && (
                        <span className="relative z-10 shrink-0 text-xs text-ink-muted tabular-nums">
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
