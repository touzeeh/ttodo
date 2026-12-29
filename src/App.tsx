import { LayoutGroup, MotionConfig } from 'motion/react'
import { X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { DataView } from './components/DataView'
import { Header, type ActiveNavRoute } from './components/Header'
import { HomeView } from './components/HomeView'
import { ProgressView } from './components/ProgressView'
import { RecoveryView } from './components/RecoveryView'
import { SubjectView } from './components/SubjectView'
import { UndoToast } from './components/UndoToast'
import { UpdatePrompt } from './components/UpdatePrompt'
import { getTodayLocal } from './lib/dates'
import { useTrackerStore } from './store/useTrackerStore'

type ParsedRoute =
  | { page: 'home' }
  | { page: 'progress' }
  | { page: 'data' }
  | { page: 'subject'; subjectId: string }

function parsePathname(pathname: string): ParsedRoute {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/progress') return { page: 'progress' }
  if (clean === '/data') return { page: 'data' }
  const subjectMatch = /^\/subject\/([^/]+)$/.exec(clean)
  if (subjectMatch) {
    return { page: 'subject', subjectId: decodeURIComponent(subjectMatch[1]) }
  }
  return { page: 'home' }
}

function useTodayLocal(): string {
  const [today, setToday] = useState(() => getTodayLocal())

  useEffect(() => {
    const sync = () => {
      const next = getTodayLocal()
      setToday((prev) => (prev === next ? prev : next))
    }

    // Schedule an exact flip right after local midnight so IST rollover updates promptly.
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
    return () => {
      window.clearTimeout(midnightTimer)
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  return today
}

export default function App() {
  const loadError = useTrackerStore((s) => s.loadError)
  const saveError = useTrackerStore((s) => s.saveError)
  const dismissSaveError = useTrackerStore((s) => s.dismissSaveError)
  const setHighlightedUnit = useTrackerStore((s) => s.setHighlightedUnit)

  const today = useTodayLocal()
  const [route, setRoute] = useState<ParsedRoute>(() =>
    typeof window !== 'undefined'
      ? parsePathname(window.location.pathname)
      : { page: 'home' },
  )

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parsePathname(window.location.pathname))
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const navigate = useCallback((path: string, preserveScroll = false) => {
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState(null, '', path)
    }
    setRoute(parsePathname(path))
    if (!preserveScroll && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
  }, [])

  const openSubject = useCallback(
    (subjectId: string, highlightUnitId?: string) => {
      if (highlightUnitId) {
        setHighlightedUnit(subjectId, highlightUnitId)
        navigate(`/subject/${encodeURIComponent(subjectId)}`, true)
      } else {
        setHighlightedUnit(subjectId, null)
        navigate(`/subject/${encodeURIComponent(subjectId)}`)
      }
    },
    [navigate, setHighlightedUnit],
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
        <div className="flex min-h-dvh flex-col bg-paper text-ink">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[var(--ink-inverse)]"
          >
            Skip to main content
          </a>

          <Header activeRoute={activeNav} onNavigate={(path) => navigate(path)} />

          {saveError && (
            <div
              role="alert"
              className="border-b border-line-strong bg-surface-subtle px-4 py-2 text-sm text-ink"
            >
              <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
                <span>{saveError}</span>
                <button
                  type="button"
                  onClick={dismissSaveError}
                  aria-label="Dismiss save warning"
                  className="inline-flex size-[44px] shrink-0 items-center justify-center rounded-md hover:bg-surface"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          <main id="main-content" className="min-w-0 flex-1">
            {route.page === 'home' && (
              <HomeView
                today={today}
                onOpenSubject={openSubject}
                onOpenData={() => navigate('/data')}
              />
            )}
            {route.page === 'subject' && (
              <SubjectView
                subjectId={route.subjectId}
                today={today}
                onBack={() => navigate('/')}
              />
            )}
            {route.page === 'progress' && (
              <ProgressView today={today} onOpenSubject={openSubject} />
            )}
            {route.page === 'data' && <DataView today={today} />}
          </main>
        </div>
      </LayoutGroup>
      <UndoToast />
      <UpdatePrompt />
    </MotionConfig>
  )
}
