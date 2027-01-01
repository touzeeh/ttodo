import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, CheckCircle2, Cloud, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { cn } from '../lib/cn'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

type AuthMode = 'login' | 'signup' | 'forgot' | 'recovery'

interface AuthViewProps {
  initialMode: 'login' | 'signup'
  isPasswordRecovery?: boolean
  userEmail: string | null
  onNavigate: (path: string) => void
  onRecoveryComplete?: () => void
  onAuthSuccess?: () => void
}

export function AuthView({
  initialMode,
  isPasswordRecovery = false,
  userEmail,
  onNavigate,
  onRecoveryComplete,
  onAuthSuccess,
}: AuthViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const emailId = useId()
  const passwordId = useId()

  const [mode, setMode] = useState<AuthMode>(isPasswordRecovery ? 'recovery' : initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)
  const [canResendEmail, setCanResendEmail] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setErrorMsg(null)
    setSuccessMsg(null)
    setCanResendEmail(null)
    if (next === 'login' || next === 'signup') {
      if (typeof window !== 'undefined') {
        const targetPath = next === 'login' ? '/login' : '/signup'
        if (window.location.pathname !== targetPath) {
          window.history.replaceState(null, '', targetPath)
        }
      }
    }
  }

  const handleResendConfirmation = async () => {
    const targetEmail = (canResendEmail ?? email).trim()
    if (!targetEmail || !supabase) return
    setResending(true)
    setErrorMsg(null)
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: targetEmail,
        options: {
          emailRedirectTo:
            typeof window !== 'undefined' ? `${window.location.origin}/` : undefined,
        },
      })
      if (error) {
        setErrorMsg(error.message)
      } else {
        setSuccessMsg(`Confirmation email resent to ${targetEmail}. Check your inbox and spam folder.`)
      }
    } catch {
      setErrorMsg('Network error while resending confirmation email.')
    } finally {
      setResending(false)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)
    setCanResendEmail(null)

    if (!supabase) {
      setErrorMsg('Cloud sync is not configured for this build.')
      return
    }

    if (mode === 'recovery') {
      if (password.length < 6) {
        setErrorMsg('New password must be at least 6 characters.')
        return
      }
      setBusy(true)
      try {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) {
          setErrorMsg(error.message)
        } else {
          setSuccessMsg('Password updated! Redirecting you home...')
          onRecoveryComplete?.()
          window.setTimeout(() => onNavigate('/'), 600)
        }
      } catch {
        setErrorMsg('Network error while updating password.')
      } finally {
        setBusy(false)
      }
      return
    }

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Enter a valid email address.')
      return
    }
    if (mode !== 'forgot' && password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.')
      return
    }

    setBusy(true)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        })
        if (error) {
          if (/email not confirmed/i.test(error.message)) {
            setCanResendEmail(trimmedEmail)
            setErrorMsg('Please confirm your email address before signing in. You can resend the link below.')
          } else {
            setErrorMsg(error.message)
          }
        } else {
          setSuccessMsg('Signed in. Restoring your synced progress...')
          onAuthSuccess?.()
          window.setTimeout(() => onNavigate('/'), 350)
        }
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo:
              typeof window !== 'undefined' ? `${window.location.origin}/` : undefined,
          },
        })
        if (error) {
          setErrorMsg(error.message)
        } else if (data.session) {
          setSuccessMsg('Account created. Syncing your progress to the cloud...')
          onAuthSuccess?.()
          window.setTimeout(() => onNavigate('/'), 350)
        } else {
          setCanResendEmail(trimmedEmail)
          setSuccessMsg(
            'Account created! Check your email (and spam folder) to confirm your address, then sign in here.',
          )
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
          redirectTo:
            typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined,
        })
        if (error) {
          setErrorMsg(error.message)
        } else {
          setSuccessMsg('Password reset link sent. Check your inbox and spam folder.')
        }
      }
    } catch {
      setErrorMsg('Network error while contacting authentication server.')
    } finally {
      setBusy(false)
    }
  }

  if (userEmail && mode !== 'recovery') {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-56px)] max-w-md flex-col justify-center px-4 py-12">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="glass-surface rounded-2xl p-6 text-center sm:p-8"
        >
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-surface-subtle text-ink">
            <CheckCircle2 className="size-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-ink">
            Signed in
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Your progress syncs automatically under <strong className="font-medium text-ink">{userEmail}</strong>.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="btn-press min-h-[44px] w-full rounded-xl bg-ink px-4 text-sm font-medium text-[var(--ink-inverse)] hover:opacity-92"
            >
              Go to Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/data')}
              className="btn-press min-h-[44px] w-full rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
            >
              Manage Account &amp; Data
            </button>
          </div>
        </motion.div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-56px)] max-w-md flex-col justify-center px-4 py-10 sm:py-14">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="btn-press mb-4 inline-flex min-h-[40px] w-fit items-center gap-1.5 rounded-xl pr-3 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Home
      </button>

      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="glass-surface relative overflow-hidden rounded-2xl p-6 sm:p-7"
      >
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-ink" />
        <div className="flex items-center gap-2.5">
          <span className="inline-flex size-9 items-center justify-center rounded-xl bg-ink text-[var(--ink-inverse)]">
            <Cloud className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-display text-xl font-semibold tracking-tight text-ink">
              {mode === 'login'
                ? 'Sign in to T TO DO'
                : mode === 'signup'
                  ? 'Create your account'
                  : mode === 'recovery'
                    ? 'Set a new password'
                    : 'Reset password'}
            </h1>
            <p className="text-xs text-ink-muted">
              {mode === 'recovery'
                ? 'Enter a new password for your synced account.'
                : 'Sign in once on any browser to sync all your progress.'}
            </p>
          </div>
        </div>

        {/* Mode switcher */}
        {(mode === 'login' || mode === 'signup') && (
          <div className="mt-5 grid grid-cols-2 rounded-xl border border-line bg-surface-subtle/75 p-0.5">
            {(['login', 'signup'] as const).map((tab) => {
              const active = mode === tab
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => switchMode(tab)}
                  className={cn(
                    'relative min-h-[38px] rounded-lg text-xs font-medium transition-colors',
                    active ? 'text-[var(--ink-inverse)]' : 'text-ink-muted hover:text-ink',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-mode-pill"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 460, damping: 34 }
                      }
                      className="absolute inset-0 rounded-lg bg-ink shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">
                    {tab === 'login' ? 'Sign in' : 'Create account'}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {!isSupabaseConfigured && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-line-strong bg-surface-subtle px-3.5 py-2.5 text-xs text-ink"
          >
            Cloud sync is unavailable right now. You can continue using T TO DO
            offline with local browser storage.
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          {mode !== 'recovery' && (
            <div>
              <label htmlFor={emailId} className="mb-1.5 block text-xs font-medium text-ink">
                Email address
              </label>
              <input
                id={emailId}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-h-[44px] w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-[var(--focus-ring)] focus:outline-none"
              />
            </div>
          )}

          {mode !== 'forgot' && (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor={passwordId} className="block text-xs font-medium text-ink">
                  {mode === 'recovery' ? 'New password' : 'Password'}
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs text-ink-muted hover:text-ink hover:underline hover:underline-offset-2"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id={passwordId}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="min-h-[44px] w-full rounded-xl border border-line-strong bg-surface pl-3.5 pr-11 text-sm text-ink placeholder:text-ink-muted/70 focus:border-[var(--focus-ring)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}

          <AnimatePresence mode="wait">
            {errorMsg && (
              <motion.p
                key="auth-error"
                role="alert"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="rounded-xl border border-red-500/35 bg-[var(--urgent-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--exam-urgent)]"
              >
                {errorMsg}
              </motion.p>
            )}
            {successMsg && (
              <motion.p
                key="auth-success"
                role="status"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-[var(--status-done-fg)]"
              >
                {successMsg}
              </motion.p>
            )}
          </AnimatePresence>

          {canResendEmail && (
            <button
              type="button"
              onClick={() => void handleResendConfirmation()}
              disabled={resending}
              className="btn-press inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface-subtle px-3 text-xs font-medium text-ink hover:bg-track disabled:opacity-55"
            >
              {resending ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Mail className="size-3.5" aria-hidden="true" />
              )}
              Resend confirmation email
            </button>
          )}

          <button
            type="submit"
            disabled={busy || !isSupabaseConfigured}
            className="btn-press inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-[var(--ink-inverse)] hover:opacity-92 disabled:opacity-55"
          >
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            <span>
              {mode === 'login'
                ? 'Sign in'
                : mode === 'signup'
                  ? 'Create account'
                  : mode === 'recovery'
                    ? 'Update password'
                    : 'Send reset link'}
            </span>
          </button>

          {mode === 'forgot' && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="btn-press min-h-[40px] w-full rounded-xl text-xs font-medium text-ink-muted hover:text-ink"
            >
              Back to sign in
            </button>
          )}
        </form>

        <div className="mt-5 border-t border-line pt-4">
          <div className="flex items-start gap-2 text-xs text-ink-muted">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>
              Protected by Supabase Row-Level Security. Only your account can read or
              update your revision history.
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="btn-press mt-4 min-h-[42px] w-full rounded-xl border border-line bg-surface-subtle/60 px-4 text-xs font-medium text-ink hover:border-line-strong hover:bg-surface-subtle"
          >
            Continue without account (local only)
          </button>

          <p className="mt-3 text-center text-[11px] text-ink-muted">
            Cloud sync · Forgetting curves · Student profile
          </p>
        </div>
      </motion.div>
    </div>
  )
}
