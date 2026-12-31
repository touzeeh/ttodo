import { AnimatePresence, LayoutGroup, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { AmbientMeshBackground } from './components/AmbientMeshBackground'
import { AuthView } from './components/AuthView'
import { CommandPalette } from './components/CommandPalette'
import { DataView, type CloudSyncStatus } from './components/DataView'
import { FocusTimerModal } from './components/FocusTimerModal'
import { Header, type ActiveNavRoute } from './components/Header'
import { HomeView } from './components/HomeView'
import { ProgressView } from './components/ProgressView'
import { RecoveryView } from './components/RecoveryView'
import { SubjectView } from './components/SubjectView'
import { UndoToast } from './components/UndoToast'
import { UpdatePrompt } from './components/UpdatePrompt'
import {
  applyRemotePrefsLocally,
  fetchRemoteTrackerState,
  pushRemoteTrackerState,
} from './lib/cloud-sync'
import { getTodayLocal } from './lib/dates'
import { supabase } from './lib/supabase'
import { useTrackerStore } from './store/useTrackerStore'
import type { PersistedData } from './types/tracker'

type ParsedRoute =
  | { page: 'home' }
  | { page: 'progress' }
  | { page: 'data' }
  | { page: 'login' }
  | { page: 'signup' }
  | { page: 'subject'; subjectId: string }

function parsePathname(pathname: string): ParsedRoute {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/progress') return { page: 'progress' }
  if (clean === '/data') return { page: 'data' }
  if (clean === '/login') return { page: 'login' }
  if (clean === '/signup') return { page: 'signup' }
  const subjectMatch = /^\/subject\/([^/]+)$/.exec(clean)
  if (subjectMatch) {
    return { page: 'subject', subjectId: decodeURIComponent(subjectMatch[1]) }
  }
  return { page: 'home' }
}

function getPersistedSnapshot(): PersistedData {
  const state = useTrackerStore.getState()
  return {
    firstExamDate: state.firstExamDate,
    subjects: state.subjects,
    theme: state.theme,
    lastSavedAt: state.lastSavedAt,
    lastBackupAt: state.lastBackupAt,
  }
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

    const interval = window.setInterval(sync, 15_000)
    const unsubStore = useTrackerStore.subscribe((next, prev) => {
      if (next.lastSavedAt !== prev.lastSavedAt) {
        sync()
      }
    })
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('focus', sync)
    return () => {
      window.clearTimeout(midnightTimer)
      window.clearInterval(interval)
      unsubStore()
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

  // Supabase Auth & cloud sync state
  const [authUser, setAuthUser] = useState<User | null>(null)
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false)
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('idle')
  const [cloudError, setCloudError] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)

  const pullCompleteRef = useRef(false)
  const lastPushedSavedAtRef = useRef<string | null>(null)
  const activeSyncedUserIdRef = useRef<string | null>(null)
  const pushTimerRef = useRef<number>(0)

  const pushNow = useCallback(async (userId: string) => {
    setCloudStatus('syncing')
    setCloudError(null)
    const snapshot = getPersistedSnapshot()
    const res = await pushRemoteTrackerState(userId, snapshot)
    if (res.ok) {
      lastPushedSavedAtRef.current = snapshot.lastSavedAt
      setLastSyncedAt(res.value)
      setCloudStatus('synced')
    } else {
      setCloudError(res.error)
      setCloudStatus('error')
    }
  }, [])

  const syncUserOnAuth = useCallback(
    async (user: User, preferRemoteAlways: boolean) => {
      pullCompleteRef.current = false
      activeSyncedUserIdRef.current = user.id
      setCloudStatus('syncing')
      setCloudError(null)

      const remoteRes = await fetchRemoteTrackerState(user.id)
      if (!remoteRes.ok) {
        setCloudError(remoteRes.error)
        setCloudStatus('error')
        pullCompleteRef.current = true
        return
      }

      const remote = remoteRes.value
      const store = useTrackerStore.getState()

      if (remote) {
        const localSavedMs = store.lastSavedAt
          ? new Date(store.lastSavedAt).getTime()
          : 0
        const remoteUpdatedMs = new Date(remote.updated_at).getTime()
        const shouldPullRemote =
          preferRemoteAlways ||
          store.hydratedFromSeed ||
          remoteUpdatedMs >= localSavedMs

        if (shouldPullRemote) {
          applyRemotePrefsLocally(remote.daily_goal, remote.sound_muted)
          useTrackerStore.setState({ soundMuted: remote.sound_muted })
          store.replaceAllData(remote.data)
          lastPushedSavedAtRef.current = useTrackerStore.getState().lastSavedAt
          setLastSyncedAt(remote.updated_at)
          setCloudStatus('synced')
        } else {
          await pushNow(user.id)
        }
      } else {
        await pushNow(user.id)
      }

      pullCompleteRef.current = true
    },
    [pushNow],
  )

  useEffect(() => {
    if (!supabase) return
    let alive = true

    void supabase.auth.getSession().then(({ data }) => {
      if (!alive) return
      const user = data.session?.user ?? null
      setAuthUser(user)
      if (user && activeSyncedUserIdRef.current !== user.id) {
        void syncUserOnAuth(user, false)
      }
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!alive) return
      const user = session?.user ?? null
      setAuthUser(user)

      if (!user) {
        window.clearTimeout(pushTimerRef.current)
        pullCompleteRef.current = false
        activeSyncedUserIdRef.current = null
        lastPushedSavedAtRef.current = null
        setCloudStatus('idle')
        setCloudError(null)
        setLastSyncedAt(null)
        setIsPasswordRecovery(false)
        return
      }

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true)
        if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
          window.history.replaceState(null, '', '/login')
        }
        setRoute({ page: 'login' })
        return
      }

      if (event === 'SIGNED_IN' && activeSyncedUserIdRef.current !== user.id) {
        void syncUserOnAuth(user, true)
      }
    })

    return () => {
      alive = false
      window.clearTimeout(pushTimerRef.current)
      sub.subscription.unsubscribe()
    }
  }, [syncUserOnAuth])

  // Debounced auto-push whenever local persisted state changes while signed in
  useEffect(() => {
    if (!authUser || !supabase) return
    const unsub = useTrackerStore.subscribe((state) => {
      if (!pullCompleteRef.current) return
      if (!state.lastSavedAt || state.lastSavedAt === lastPushedSavedAtRef.current) {
        return
      }
      window.clearTimeout(pushTimerRef.current)
      pushTimerRef.current = window.setTimeout(() => {
        void pushNow(authUser.id)
      }, 650)
    })
    return () => {
      window.clearTimeout(pushTimerRef.current)
      unsub()
    }
  }, [authUser, pushNow])

  const handleSignOut = useCallback(async () => {
    if (!supabase) return
    await supabase.auth.signOut()
  }, [])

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
        <AmbientMeshBackground />
        <RecoveryView error={loadError} />
      </MotionConfig>
    )
  }

  const activeNav: ActiveNavRoute =
    route.page === 'login' || route.page === 'signup' ? 'auth' : route.page

  return (
    <MotionConfig reducedMotion="user">
      <AmbientMeshBackground />
      <LayoutGroup>
        <div className="relative flex min-h-dvh flex-col text-ink">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[var(--ink-inverse)]"
          >
            Skip to main content
          </a>

          <Header
            activeRoute={activeNav}
            userEmail={authUser?.email ?? null}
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
            {route.page === 'progress' && (
              <motion.div
                key="route-progress"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                <ProgressView
                  today={today}
                  nowMs={nowMs}
                  onOpenSubject={(id) => openSubject(id)}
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
                <DataView
                  today={today}
                  nowMs={nowMs}
                  userEmail={authUser?.email ?? null}
                  cloudStatus={cloudStatus}
                  cloudError={cloudError}
                  lastSyncedAt={lastSyncedAt}
                  onNavigate={(path) => navigate(path)}
                  onSyncNow={authUser ? () => void pushNow(authUser.id) : undefined}
                  onSignOut={authUser ? () => void handleSignOut() : undefined}
                />
              </motion.div>
            )}
            {(route.page === 'login' || route.page === 'signup') && (
              <motion.div
                key={`route-auth-${route.page}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                <AuthView
                  key={`${route.page}-${isPasswordRecovery ? 'recovery' : 'std'}`}
                  initialMode={route.page}
                  isPasswordRecovery={isPasswordRecovery}
                  userEmail={authUser?.email ?? null}
                  onRecoveryComplete={() => setIsPasswordRecovery(false)}
                  onNavigate={(path) => navigate(path)}
                />
              </motion.div>
            )}
          </main>
        </div>
      </LayoutGroup>
      <CommandPalette
        open={paletteOpen}
        nowMs={nowMs}
        today={today}
        userEmail={authUser?.email ?? null}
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
