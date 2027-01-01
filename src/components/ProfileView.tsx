import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  Check,
  Cloud,
  CloudOff,
  Flame,
  GraduationCap,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  Target,
  Timer,
  Trophy,
} from 'lucide-react'
import { useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import { cn } from '../lib/cn'
import { listStudySessions, type StudySessionRow } from '../lib/cloud-sync'
import { getOverallProgress } from '../lib/metrics'
import {
  AVATAR_ACCENTS,
  getProfileInitials,
  readLocalProfile,
  upsertRemoteProfile,
  writeLocalProfile,
  type UserProfile,
} from '../lib/profile'
import {
  DAILY_GOAL_OPTIONS,
  getDailyStudySummary,
  PREFS_UPDATED_EVENT,
  readDailyGoal,
  writeDailyGoal,
} from '../lib/study-stats'
import { supabase } from '../lib/supabase'
import { useTrackerStore } from '../store/useTrackerStore'
import type { CloudSyncStatus } from './DataView'
import { OdometerNumber } from './OdometerNumber'

interface ProfileViewProps {
  today: string
  userId: string | null
  userEmail: string | null
  cloudStatus: CloudSyncStatus
  lastSyncedAt: string | null
  onNavigate: (path: string) => void
  onSyncNow?: () => void
  onSignOut?: () => void
}

export function ProfileView({
  today,
  userId,
  userEmail,
  cloudStatus,
  lastSyncedAt,
  onNavigate,
  onSyncNow,
  onSignOut,
}: ProfileViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const subjects = useTrackerStore((s) => s.subjects)

  const nameId = useId()
  const collegeId = useId()
  const branchId = useId()
  const semId = useId()
  const goalNoteId = useId()
  const newPassId = useId()

  const [profile, setProfile] = useState<UserProfile>(() => readLocalProfile())
  const [dailyGoal, setDailyGoal] = useState<number>(() => readDailyGoal())
  const [sessions, setSessions] = useState<StudySessionRow[]>([])
  const [saving, setSaving] = useState(false)
  const [saveNotice, setSaveNotice] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [newPassword, setNewPassword] = useState('')
  const [passBusy, setPassBusy] = useState(false)
  const [passNotice, setPassNotice] = useState<string | null>(null)
  const [passError, setPassError] = useState<string | null>(null)

  useEffect(() => {
    const syncGoal = () => setDailyGoal(readDailyGoal())
    window.addEventListener(PREFS_UPDATED_EVENT, syncGoal)
    window.addEventListener('storage', syncGoal)
    return () => {
      window.removeEventListener(PREFS_UPDATED_EVENT, syncGoal)
      window.removeEventListener('storage', syncGoal)
    }
  }, [])

  useEffect(() => {
    if (!userId) return
    let alive = true
    void listStudySessions(userId, 50).then((res) => {
      if (alive && res.ok) setSessions(res.value)
    })
    return () => {
      alive = false
    }
  }, [userId, lastSyncedAt])

  const overall = useMemo(() => getOverallProgress(subjects), [subjects])
  const dailySummary = useMemo(
    () => getDailyStudySummary(subjects, today, dailyGoal),
    [subjects, today, dailyGoal],
  )
  const totalFocusMinutes = useMemo(
    () => Math.round(sessions.reduce((acc, s) => acc + s.duration_seconds, 0) / 60),
    [sessions],
  )

  const initials = getProfileInitials(profile.displayName, userEmail)

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setSaveNotice(null)
    setSaveError(null)

    const next: UserProfile = {
      ...profile,
      updatedAt: new Date().toISOString(),
    }
    writeLocalProfile(next)

    if (userId) {
      const res = await upsertRemoteProfile(userId, next)
      if (res.ok) {
        setProfile(res.value)
        setSaveNotice('Profile saved and synced to your account.')
      } else {
        setSaveError(`Saved locally, but cloud sync failed: ${res.error}`)
      }
    } else {
      setProfile(next)
      setSaveNotice('Profile saved locally. Sign in to sync across devices.')
    }
    setSaving(false)
  }

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault()
    setPassNotice(null)
    setPassError(null)
    if (!supabase || !userId) return
    if (newPassword.length < 6) {
      setPassError('New password must be at least 6 characters.')
      return
    }
    setPassBusy(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) {
        setPassError(error.message)
      } else {
        setNewPassword('')
        setPassNotice('Password updated successfully.')
      }
    } catch {
      setPassError('Network error while updating password.')
    } finally {
      setPassBusy(false)
    }
  }

  const isDarkTextOnBadge =
    profile.avatarAccent.toLowerCase() === '#3dfc8a' ||
    profile.avatarAccent.toLowerCase() === '#fd9432' ||
    profile.avatarAccent.toLowerCase() === '#65b8e8' ||
    profile.avatarAccent.toLowerCase() === '#b59ae9' ||
    profile.avatarAccent.toLowerCase() === '#6bd0af' ||
    profile.avatarAccent.toLowerCase() === '#f08098' ||
    profile.avatarAccent.toLowerCase() === '#96a9f2'

  return (
    <div className="mx-auto max-w-[1040px] space-y-6 px-4 pb-24 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      {/* Hero Profile Banner */}
      <section className="hud hud-neon p-6 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <motion.div
              whileHover={prefersReducedMotion ? undefined : { scale: 1.04 }}
              transition={{ type: 'spring', stiffness: 400, damping: 24 }}
              style={{
                backgroundColor: profile.avatarAccent,
                color: isDarkTextOnBadge ? '#060907' : '#e6f0ea',
              }}
              className="hud hud-xs flex size-16 shrink-0 items-center justify-center font-mono text-2xl font-bold sm:size-[72px]"
              aria-hidden="true"
            >
              <span
                className="flex size-full items-center justify-center"
                style={{ backgroundColor: profile.avatarAccent }}
              >
                {initials}
              </span>
            </motion.div>

            <div className="min-w-0">
              <p className="label">Operator Profile</p>
              <h1 className="mt-1 truncate font-display text-2xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea] sm:text-3xl">
                {profile.displayName.trim() || (userEmail ? userEmail.split('@')[0] : 'Student profile')}
              </h1>
              <p className="mt-0.5 truncate font-mono text-xs text-[#90a299]">
                {profile.branch || 'B.Tech CSE'} · {profile.semesterLabel || 'Sem 3 · End-Sem'}
                {profile.college ? ` · ${profile.college}` : ''}
              </p>
              {profile.targetGoal && (
                <p className="mt-2 inline-flex items-center gap-1.5 border border-[#fd9432]/50 bg-[#15110b] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#fd9432]">
                  <Target className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{profile.targetGoal}</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {userEmail ? (
              <span className="inline-flex items-center gap-1.5 border border-[#223029] bg-[#080c0a] px-3 py-1.5 font-mono text-xs font-semibold text-[#e6f0ea]">
                {cloudStatus === 'syncing' ? (
                  <Loader2 className="size-3.5 animate-spin text-[#fd9432]" aria-hidden="true" />
                ) : cloudStatus === 'error' ? (
                  <CloudOff className="size-3.5 text-[#ff4d5a]" aria-hidden="true" />
                ) : (
                  <Cloud className="size-3.5 text-[#3dfc8a]" aria-hidden="true" />
                )}
                <span className="uppercase tracking-wider">
                  {cloudStatus === 'syncing'
                    ? 'Syncing...'
                    : cloudStatus === 'error'
                      ? 'Sync error'
                      : 'Cloud synced'}
                </span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="btn-primary min-h-[42px]"
              >
                <Cloud className="size-4" aria-hidden="true" />
                Sign in to sync
              </button>
            )}
          </div>
        </div>

        {/* Live Study KPI Row */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="border border-[#223029] bg-[#080c0a] p-3.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299]">
              <span><span className="mr-1 text-[#fd9432]">01</span>Ready</span>
              <Trophy className="size-3.5 text-[#3dfc8a]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold leading-none text-[#3dfc8a]">
              <OdometerNumber value={overall.examReadyPercent} suffix="%" />
            </p>
            <span className="mt-1 block font-mono text-[11px] text-[#90a299] tabular-nums">
              {overall.examReadyDone}/{overall.examReadyTotal} done
            </span>
          </div>

          <div className="border border-[#223029] bg-[#080c0a] p-3.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299]">
              <span><span className="mr-1 text-[#fd9432]">02</span>Studied</span>
              <GraduationCap className="size-3.5 text-[#90a299]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold leading-none text-[#e6f0ea]">
              <OdometerNumber value={overall.studiedUnits} />
              <span className="text-sm font-normal text-[#90a299]">/{overall.unitCount}</span>
            </p>
            <span className="mt-1 block font-mono text-[11px] text-[#90a299] tabular-nums">
              Across {subjects.length} subjects
            </span>
          </div>

          <div className="border border-[#223029] bg-[#080c0a] p-3.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299]">
              <span><span className="mr-1 text-[#fd9432]">03</span>Streak</span>
              <Flame className="size-3.5 text-[#fd9432]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold leading-none text-[#fd9432]">
              <OdometerNumber value={dailySummary.currentStreak} />
              <span className="text-sm font-normal text-[#90a299]">d</span>
            </p>
            <span className="mt-1 block font-mono text-[11px] text-[#90a299] tabular-nums">
              Best: {dailySummary.longestStreak}d
            </span>
          </div>

          <div className="border border-[#223029] bg-[#080c0a] p-3.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#90a299]">
              <span><span className="mr-1 text-[#fd9432]">04</span>Focus</span>
              <Timer className="size-3.5 text-[#90a299]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold leading-none text-[#e6f0ea]">
              <OdometerNumber value={totalFocusMinutes} />
              <span className="text-sm font-normal text-[#90a299]">m</span>
            </p>
            <span className="mt-1 block font-mono text-[11px] text-[#90a299] tabular-nums">
              {userId ? `${sessions.length} sessions` : 'Sign in to track'}
            </span>
          </div>
        </div>
      </section>

      {/* Main 2-column Bento */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Editable Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="hud space-y-5 p-5 sm:p-6 lg:col-span-7"
        >
          <div className="border-b border-[#223029] pb-3.5">
            <p className="label">Identity</p>
            <h2 className="mt-1 font-display text-xl font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
              Profile Details
            </h2>
            <p className="mt-0.5 font-mono text-xs text-[#90a299]">
              Personalize your tracker header, exam context, and avatar badge.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={nameId} className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#90a299]">
                Display name
              </label>
              <input
                id={nameId}
                type="text"
                maxLength={80}
                value={profile.displayName}
                onChange={(e) => setProfile((p) => ({ ...p, displayName: e.target.value }))}
                placeholder="Your name"
                className="field min-h-[44px] w-full px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor={collegeId} className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#90a299]">
                College / University
              </label>
              <input
                id={collegeId}
                type="text"
                maxLength={120}
                value={profile.college}
                onChange={(e) => setProfile((p) => ({ ...p, college: e.target.value }))}
                placeholder="e.g. RGPV Bhopal"
                className="field min-h-[44px] w-full px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor={branchId} className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#90a299]">
                Degree / Branch
              </label>
              <input
                id={branchId}
                type="text"
                maxLength={80}
                value={profile.branch}
                onChange={(e) => setProfile((p) => ({ ...p, branch: e.target.value }))}
                placeholder="B.Tech CSE"
                className="field min-h-[44px] w-full px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor={semId} className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#90a299]">
                Current semester
              </label>
              <input
                id={semId}
                type="text"
                maxLength={60}
                value={profile.semesterLabel}
                onChange={(e) => setProfile((p) => ({ ...p, semesterLabel: e.target.value }))}
                placeholder="Sem 3 · End-Sem"
                className="field min-h-[44px] w-full px-3.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor={goalNoteId} className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#90a299]">
              Exam target / note
            </label>
            <input
              id={goalNoteId}
              type="text"
              maxLength={160}
              value={profile.targetGoal}
              onChange={(e) => setProfile((p) => ({ ...p, targetGoal: e.target.value }))}
              placeholder="e.g. 9+ SGPA · Clear all backlogs & Sem 3 cleanly"
              className="field min-h-[44px] w-full px-3.5 text-sm"
            />
          </div>

          <div>
            <span className="mb-2 block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#90a299]">
              Avatar badge color
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {AVATAR_ACCENTS.map((hex) => {
                const selected = profile.avatarAccent.toLowerCase() === hex.toLowerCase()
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select badge color ${hex}`}
                    aria-pressed={selected}
                    onClick={() => setProfile((p) => ({ ...p, avatarAccent: hex }))}
                    style={{ backgroundColor: hex }}
                    className={cn(
                      'btn-press flex size-8 items-center justify-center text-[#060907] transition-transform sm:size-9',
                      selected && 'ring-2 ring-[#e6f0ea] ring-offset-2 ring-offset-[#0d1412]',
                    )}
                  >
                    {selected && <Check className="size-4" strokeWidth={2.5} aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          </div>

          <AnimatePresence>
            {saveNotice && (
              <motion.p
                key="prof-saved"
                role="status"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="border border-[#3dfc8a]/60 bg-[#0b1f15] px-3.5 py-2 font-mono text-xs text-[#3dfc8a]"
              >
                {saveNotice}
              </motion.p>
            )}
            {saveError && (
              <motion.p
                key="prof-err"
                role="alert"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="border border-[#ff4d5a]/60 bg-[#150d0e] px-3.5 py-2 font-mono text-xs text-[#ff8e96]"
              >
                {saveError}
              </motion.p>
            )}
          </AnimatePresence>

          <div className="flex items-center justify-end border-t border-[#223029] pt-4">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary min-h-[44px] disabled:opacity-55"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="size-4" aria-hidden="true" />
              )}
              Save profile
            </button>
          </div>
        </form>

        {/* Right column: Daily goal + Account & Security */}
        <div className="space-y-6 lg:col-span-5">
          <section className="hud p-5 sm:p-6">
            <p className="label-flag">Quota</p>
            <h2 className="mt-1 font-display text-lg font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
              Daily Target
            </h2>
            <p className="mt-1 font-mono text-xs text-[#90a299]">
              Choose how many unit revisions you aim to finish each day.
            </p>
            <div
              className="mt-3.5 inline-flex border border-[#223029] bg-[#080c0a] p-1"
              role="group"
              aria-label="Daily revision goal"
            >
              {DAILY_GOAL_OPTIONS.map((opt) => {
                const active = dailyGoal === opt
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setDailyGoal(opt)
                      writeDailyGoal(opt)
                      onSyncNow?.()
                    }}
                    aria-pressed={active}
                    className={cn(
                      'btn-press min-h-[38px] min-w-[42px] px-2.5 font-mono text-xs font-bold tabular-nums transition-colors',
                      active ? 'bg-[#fd9432] text-[#1a0f05]' : 'text-[#90a299] hover:text-[#e6f0ea]',
                    )}
                  >
                    {opt}
                  </button>
                )
              })}
            </div>
            <p className="mt-2.5 font-mono text-xs text-[#90a299] tabular-nums">
              Today: <strong className="font-bold text-[#3dfc8a]">{dailySummary.revisedToday}/{dailyGoal}</strong> revisions completed
            </p>
          </section>

          <section className="hud p-5 sm:p-6">
            <p className="label">Security</p>
            <h2 className="mt-1 font-display text-lg font-bold uppercase tracking-[0.06em] text-[#e6f0ea]">
              Account &amp; Access
            </h2>

            {userEmail ? (
              <div className="mt-3 space-y-4">
                <div className="border border-[#223029] bg-[#080c0a] px-3.5 py-2.5">
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-[#90a299]">
                    Signed in as
                  </span>
                  <span className="block truncate font-mono text-xs font-semibold text-[#e6f0ea]">
                    {userEmail}
                  </span>
                </div>

                <form onSubmit={handleChangePassword} className="space-y-2.5 border-t border-[#223029] pt-4">
                  <label htmlFor={newPassId} className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#90a299]">
                    <KeyRound className="size-3.5 text-[#3dfc8a]" aria-hidden="true" />
                    Change password
                  </label>
                  <input
                    id={newPassId}
                    type="password"
                    autoComplete="new-password"
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (6+ chars)"
                    className="field min-h-[42px] w-full px-3 text-sm"
                  />
                  {passError && (
                    <p role="alert" className="font-mono text-xs text-[#ff6b76]">
                      {passError}
                    </p>
                  )}
                  {passNotice && (
                    <p role="status" className="font-mono text-xs text-[#3dfc8a]">
                      {passNotice}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={passBusy || newPassword.length === 0}
                    className="btn-ghost min-h-[40px] text-[11px] disabled:opacity-55"
                  >
                    {passBusy && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                    Update password
                  </button>
                </form>

                <div className="flex flex-wrap gap-2 border-t border-[#223029] pt-4">
                  {onSyncNow && (
                    <button
                      type="button"
                      onClick={onSyncNow}
                      disabled={cloudStatus === 'syncing'}
                      className="btn-ghost min-h-[40px] flex-1 text-[11px] disabled:opacity-60"
                    >
                      <RefreshCw className={`size-3.5 ${cloudStatus === 'syncing' ? 'animate-spin' : ''}`} aria-hidden="true" />
                      Sync now
                    </button>
                  )}
                  {onSignOut && (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="btn-danger-hud min-h-[40px] flex-1 text-[11px]"
                    >
                      <LogOut className="size-3.5" aria-hidden="true" />
                      Sign out
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-2.5 space-y-3">
                <p className="font-mono text-xs leading-relaxed text-[#90a299]">
                  You&apos;re using local browser storage right now. Sign in or create a free account
                  to sync your profile, subjects, forgetting curves, and focus sessions across devices.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('/login')}
                    className="btn-primary min-h-[42px] flex-1 whitespace-nowrap px-3 text-[11px]"
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/signup')}
                    className="btn-ghost min-h-[42px] flex-1 whitespace-nowrap px-3 text-[11px]"
                  >
                    Create account
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
