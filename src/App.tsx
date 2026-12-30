import { AnimatePresence, LayoutGroup, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { CommandPalette } from './components/CommandPalette'
import { DataView } from './components/DataView'
import { FocusTimerModal } from './components/FocusTimerModal'
import { Header, type ActiveNavRoute } from './components/Header'
import { HomeView } from './components/HomeView'
import { RecoveryView } from './components/RecoveryView'
import { SubjectView } from './components/SubjectView'
import { UndoToast } from './components/UndoToast'
import { UpdatePrompt } from './components/UpdatePrompt'
import { getTodayLocal } from './lib/dates'
import { useTrackerStore } from './store/useTrackerStore'

type ParsedRoute =
  | { page: 'home' }
  | { page: 'data' }
  | { page: 'subject'; subjectId: string }

function parsePathname(pathname: string): ParsedRoute {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/data') return { page: 'data' }
  const subjectMatch = /^\/subject\/([^/]+)$/.exec(clean)
  if (subjectMatch) {
    return { page: 'subject', subjectId: decodeURIComponent(subjectMatch[1]) }
  }
  return { page: 'home' }
}

function useLiveClock(): { today: string; nowMs: number } {
  const [state, setState] = useState(() => ({
    today: getTodayLocal(),
    nowMs: Date.now(),
  }))

  useEffect(() => {
    const sync = () => {
      setState({ today: getTodayLocal(), nowMs: Date.now() })
    }

    let midnightTimer = 0
    const scheduleMidnight = () => {
      const now = new Date()
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
      )
      const ms = Math.max(1000, nextMidnight.getTime() - now.getTime())
      midnightTimer = window.setTimeout(() => {
        sync()
        scheduleMidnight()
      }, ms)
    }
    scheduleMidnight()

    const interval = window.setInterval(sync, 60_000)
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('focus', sync)
    return () => {
      window.clearTimeout(midnightTimer)
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('focus', sync)
    }
  }, [])

  return state
}

export default function App() {
  const loadError = useTrackerStore((s) => s.loadError)
  const saveError = useTrackerStore((s) => s.saveError)
  const dismissSaveError = useTrackerStore((s) => s.dismissSaveError)
  const setHighlightedUnit = useTrackerStore((s) => s.setHighlightedUnit)
  const setPendingCurveUnit = useTrackerStore((s) => s.setPendingCurveUnit)

  const prefersReducedMotion = useReducedMotion()
  const { today, nowMs } = useLiveClock()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [timerOpen, setTimerOpen] = useState(false)
  const [timerTarget, setTimerTarget] = useState<{ subjectId?: string; unitId?: string }>({})
  const [route, setRoute] = useState<ParsedRoute>(() =>
    typeof window !== 'undefined'
      ? parsePathname(window.location.pathname)
      : { page: 'home' },
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const handlePopState = () => {
      setPendingCurveUnit('', null)
      setRoute(parsePathname(window.location.pathname))
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [setPendingCurveUnit])

  const navigate = useCallback(
    (path: string, preserveScroll = false, preserveCurve = false) => {
      if (!preserveCurve) {
        setPendingCurveUnit('', null)
      }
      if (typeof window !== 'undefined' && window.location.pathname !== path) {
        window.history.pushState(null, '', path)
      }
      setRoute(parsePathname(path))
      if (!preserveScroll && typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' })
      }
    },
    [setPendingCurveUnit],
  )

  const openSubject = useCallback(
    (subjectId: string, highlightUnitId?: string) => {
      setPendingCurveUnit(subjectId, null)
      if (highlightUnitId) {
        setHighlightedUnit(subjectId, highlightUnitId)
        navigate(`/subject/${encodeURIComponent(subjectId)}`, true)
      } else {
        setHighlightedUnit(subjectId, null)
        navigate(`/subject/${encodeURIComponent(subjectId)}`)
      }
    },
    [navigate, setHighlightedUnit, setPendingCurveUnit],
  )

  const openUnitCurve = useCallback(
    (subjectId: string, unitId: string) => {
      setHighlightedUnit(subjectId, unitId)
      setPendingCurveUnit(subjectId, unitId)
      navigate(`/subject/${encodeURIComponent(subjectId)}`, true, true)
    },
    [navigate, setHighlightedUnit, setPendingCurveUnit],
  )

  if (loadError) {
    return (
      <MotionConfig reducedMotion="user">
        <RecoveryView error={loadError} />
      </MotionConfig>
    )
  }

  const activeNav: ActiveNavRoute = route.page

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup>
        <div className="relative flex min-h-dvh flex-col bg-paper text-ink">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[var(--ink-inverse)]"
          >
            Skip to main content
          </a>

          <Header
            activeRoute={activeNav}
            onNavigate={(path) => navigate(path)}
          />

          <AnimatePresence>
            {saveError && (
              <motion.div
                key="save-error-banner"
                role="alert"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="border-b border-line-strong bg-surface-subtle px-4 py-2 text-sm text-ink"
              >
                <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-3">
                  <span>{saveError}</span>
                  <button
                    type="button"
                    onClick={dismissSaveError}
                    aria-label="Dismiss save warning"
                    className="btn-press inline-flex size-[40px] shrink-0 items-center justify-center rounded-lg hover:bg-surface"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <main id="main-content" className="min-w-0 flex-1">
            {route.page === 'home' && (
              <motion.div
                key="route-home"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                <HomeView
                  today={today}
                  nowMs={nowMs}
                  onOpenSubject={openSubject}
                  onOpenUnitCurve={openUnitCurve}
                  onOpenData={() => navigate('/data')}
                  onOpenTimer={(subjectId, unitId) => {
                    setTimerTarget({ subjectId, unitId })
                    setTimerOpen(true)
                  }}
                />
              </motion.div>
            )}
            {route.page === 'subject' && (
              <motion.div
                key={`route-subject-${route.subjectId}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                <SubjectView
                  subjectId={route.subjectId}
                  today={today}
                  nowMs={nowMs}
                  onBack={() => navigate('/')}
                />
              </motion.div>
            )}
            {route.page === 'data' && (
              <motion.div
                key="route-data"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                <DataView today={today} nowMs={nowMs} />
              </motion.div>
            )}
          </main>
        </div>
      </LayoutGroup>
      <CommandPalette
        open={paletteOpen}
        nowMs={nowMs}
        today={today}
        onClose={() => setPaletteOpen(false)}
        onNavigate={(path) => navigate(path)}
        onOpenUnitCurve={openUnitCurve}
        onOpenTimer={() => {
          setTimerTarget({})
          setTimerOpen(true)
        }}
      />
      <FocusTimerModal
        open={timerOpen}
        initialSubjectId={timerTarget.subjectId}
        initialUnitId={timerTarget.unitId}
        onClose={() => setTimerOpen(false)}
      />
      <UndoToast />
      <UpdatePrompt />
    </MotionConfig>
  )
}
