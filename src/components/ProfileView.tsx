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

  return (
    <div className="mx-auto max-w-[1000px] space-y-6 px-4 pb-20 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      {/* Hero Profile Banner */}
      <section className="glass-surface relative overflow-hidden rounded-2xl p-6 sm:p-7">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ backgroundColor: profile.avatarAccent }}
        />

        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <motion.div
              whileHover={prefersReducedMotion ? undefined : { scale: 1.04 }}
              transition={{ type: 'spring', stiffness: 400, damping: 24 }}
              style={{ backgroundColor: profile.avatarAccent }}
              className="flex size-16 shrink-0 items-center justify-center rounded-2xl font-display text-2xl font-semibold text-white shadow-[0_6px_18px_-6px_rgba(17,19,24,0.35)] sm:size-[72px]"
              aria-hidden="true"
            >
              {initials}
            </motion.div>

            <div className="min-w-0">
              <h1 className="truncate font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                {profile.displayName.trim() || (userEmail ? userEmail.split('@')[0] : 'Student profile')}
              </h1>
              <p className="mt-0.5 truncate text-sm text-ink-muted">
                {profile.branch || 'B.Tech CSE'} · {profile.semesterLabel || 'Sem 3 · End-Sem'}
                {profile.college ? ` · ${profile.college}` : ''}
              </p>
              {profile.targetGoal && (
                <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-ink">
                  <Target className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{profile.targetGoal}</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {userEmail ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3 py-1.5 text-xs font-medium text-ink">
                {cloudStatus === 'syncing' ? (
                  <Loader2 className="size-3.5 animate-spin text-ink-muted" aria-hidden="true" />
                ) : cloudStatus === 'error' ? (
                  <CloudOff className="size-3.5 text-[var(--exam-urgent)]" aria-hidden="true" />
                ) : (
                  <Cloud className="size-3.5 text-[var(--status-done-fg)]" aria-hidden="true" />
                )}
                <span>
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
                className="btn-press inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-white shadow-[0_2px_6px_rgba(17,19,24,0.18)] hover:opacity-92"
              >
                <Cloud className="size-4" aria-hidden="true" />
                Sign in to sync
              </button>
            )}
          </div>
        </div>

        {/* Live Study KPI Row */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-line bg-white p-3.5">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Exam ready</span>
              <Trophy className="size-3.5 text-ink-muted/70" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-numeric text-2xl font-semibold leading-none text-ink">
              <OdometerNumber value={overall.examReadyPercent} suffix="%" />
            </p>
            <span className="mt-1 block text-[11px] text-ink-muted tabular-nums">
              {overall.examReadyDone}/{overall.examReadyTotal} done
            </span>
          </div>

          <div className="rounded-xl border border-line bg-white p-3.5">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Units studied</span>
              <GraduationCap className="size-3.5 text-ink-muted/70" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-numeric text-2xl font-semibold leading-none text-ink">
              <OdometerNumber value={overall.studiedUnits} />
              <span className="text-sm font-normal text-ink-muted">/{overall.unitCount}</span>
            </p>
            <span className="mt-1 block text-[11px] text-ink-muted tabular-nums">
              Across {subjects.length} subjects
            </span>
          </div>

          <div className="rounded-xl border border-line bg-white p-3.5">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Streak</span>
              <Flame className="size-3.5 text-ink" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-numeric text-2xl font-semibold leading-none text-ink">
              <OdometerNumber value={dailySummary.currentStreak} />
              <span className="text-sm font-normal text-ink-muted">d</span>
            </p>
            <span className="mt-1 block text-[11px] text-ink-muted tabular-nums">
              Best: {dailySummary.longestStreak}d
            </span>
          </div>

          <div className="rounded-xl border border-line bg-white p-3.5">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Focus time</span>
              <Timer className="size-3.5 text-ink-muted/70" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-numeric text-2xl font-semibold leading-none text-ink">
              <OdometerNumber value={totalFocusMinutes} />
              <span className="text-sm font-normal text-ink-muted">m</span>
            </p>
            <span className="mt-1 block text-[11px] text-ink-muted tabular-nums">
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
          className="glass-surface space-y-5 rounded-2xl p-5 sm:p-6 lg:col-span-7"
        >
          <div className="border-b border-line pb-3.5">
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink">
              Profile details
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Personalize your tracker header, exam context, and avatar badge.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={nameId} className="mb-1.5 block text-xs font-medium text-ink">
                Display name
              </label>
              <input
                id={nameId}
                type="text"
                maxLength={80}
                value={profile.displayName}
                onChange={(e) => setProfile((p) => ({ ...p, displayName: e.target.value }))}
                placeholder="Your name"
                className="min-h-[44px] w-full rounded-xl border border-line-strong bg-white px-3.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor={collegeId} className="mb-1.5 block text-xs font-medium text-ink">
                College / University
              </label>
              <input
                id={collegeId}
                type="text"
                maxLength={120}
                value={profile.college}
                onChange={(e) => setProfile((p) => ({ ...p, college: e.target.value }))}
                placeholder="e.g. RGPV Bhopal"
                className="min-h-[44px] w-full rounded-xl border border-line-strong bg-white px-3.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor={branchId} className="mb-1.5 block text-xs font-medium text-ink">
                Degree / Branch
              </label>
              <input
                id={branchId}
                type="text"
                maxLength={80}
                value={profile.branch}
                onChange={(e) => setProfile((p) => ({ ...p, branch: e.target.value }))}
                placeholder="B.Tech CSE"
                className="min-h-[44px] w-full rounded-xl border border-line-strong bg-white px-3.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor={semId} className="mb-1.5 block text-xs font-medium text-ink">
                Current semester
              </label>
              <input
                id={semId}
                type="text"
                maxLength={60}
                value={profile.semesterLabel}
                onChange={(e) => setProfile((p) => ({ ...p, semesterLabel: e.target.value }))}
                placeholder="Sem 3 · End-Sem"
                className="min-h-[44px] w-full rounded-xl border border-line-strong bg-white px-3.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor={goalNoteId} className="mb-1.5 block text-xs font-medium text-ink">
              Exam target / note
            </label>
            <input
              id={goalNoteId}
              type="text"
              maxLength={160}
              value={profile.targetGoal}
              onChange={(e) => setProfile((p) => ({ ...p, targetGoal: e.target.value }))}
              placeholder="e.g. 9+ SGPA · Clear all backlogs & Sem 3 cleanly"
              className="min-h-[44px] w-full rounded-xl border border-line-strong bg-white px-3.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:outline-none"
            />
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-ink">Avatar badge color</span>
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
                      'btn-press flex size-8 items-center justify-center rounded-lg text-white transition-transform sm:size-9 sm:rounded-xl',
                      selected && 'ring-2 ring-ink ring-offset-2 ring-offset-white',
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
                className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-[var(--status-done-fg)]"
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
                className="rounded-xl border border-red-500/30 bg-[var(--urgent-bg)] px-3.5 py-2 text-xs font-medium text-[var(--exam-urgent)]"
              >
                {saveError}
              </motion.p>
            )}
          </AnimatePresence>

          <div className="flex items-center justify-end border-t border-line pt-4">
            <button
              type="submit"
              disabled={saving}
              className="btn-press inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-ink px-5 text-sm font-medium text-white shadow-[0_2px_6px_rgba(17,19,24,0.16)] hover:opacity-92 disabled:opacity-55"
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
          <section className="glass-surface rounded-2xl p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold text-ink">
              Daily target
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Choose how many unit revisions you aim to finish each day.
            </p>
            <div
              className="mt-3.5 inline-flex rounded-xl border border-line bg-surface-subtle p-0.5"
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
                      'btn-press min-h-[38px] min-w-[42px] rounded-lg px-2.5 text-xs font-medium tabular-nums transition-colors',
                      active ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink',
                    )}
                  >
                    {opt}
                  </button>
                )
              })}
            </div>
            <p className="mt-2.5 text-xs text-ink-muted tabular-nums">
              Today: <strong className="font-semibold text-ink">{dailySummary.revisedToday}/{dailyGoal}</strong> revisions completed
            </p>
          </section>

          <section className="glass-surface rounded-2xl p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold text-ink">
              Account &amp; security
            </h2>

            {userEmail ? (
              <div className="mt-3 space-y-4">
                <div className="rounded-xl border border-line bg-white px-3.5 py-2.5">
                  <span className="block text-[11px] text-ink-muted">Signed in as</span>
                  <span className="block truncate text-sm font-medium text-ink">
                    {userEmail}
                  </span>
                </div>

                <form onSubmit={handleChangePassword} className="space-y-2.5 border-t border-line pt-4">
                  <label htmlFor={newPassId} className="flex items-center gap-1.5 text-xs font-medium text-ink">
                    <KeyRound className="size-3.5 text-ink-muted" aria-hidden="true" />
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
                    className="min-h-[42px] w-full rounded-xl border border-line-strong bg-white px-3 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:outline-none"
                  />
                  {passError && (
                    <p role="alert" className="text-xs font-medium text-[var(--exam-urgent)]">
                      {passError}
                    </p>
                  )}
                  {passNotice && (
                    <p role="status" className="text-xs font-medium text-[var(--status-done-fg)]">
                      {passNotice}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={passBusy || newPassword.length === 0}
                    className="btn-press inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line-strong bg-surface-subtle px-3.5 text-xs font-medium text-ink hover:bg-track disabled:opacity-55"
                  >
                    {passBusy && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                    Update password
                  </button>
                </form>

                <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                  {onSyncNow && (
                    <button
                      type="button"
                      onClick={onSyncNow}
                      disabled={cloudStatus === 'syncing'}
                      className="btn-press inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-white px-3 text-xs font-medium text-ink hover:bg-surface-subtle disabled:opacity-60"
                    >
                      <RefreshCw className={`size-3.5 ${cloudStatus === 'syncing' ? 'animate-spin' : ''}`} aria-hidden="true" />
                      Sync now
                    </button>
                  )}
                  {onSignOut && (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="btn-press inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-white px-3 text-xs font-medium text-ink hover:bg-red-50 hover:text-[var(--exam-urgent)]"
                    >
                      <LogOut className="size-3.5" aria-hidden="true" />
                      Sign out
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-2.5 space-y-3">
                <p className="text-xs leading-relaxed text-ink-muted">
                  You&apos;re using local browser storage right now. Sign in or create a free account
                  to sync your profile, subjects, forgetting curves, and focus sessions across devices.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('/login')}
                    className="btn-press min-h-[42px] flex-1 rounded-xl bg-ink px-4 text-sm font-medium text-white hover:opacity-92"
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/signup')}
                    className="btn-press min-h-[42px] flex-1 rounded-xl border border-line-strong bg-white px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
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
