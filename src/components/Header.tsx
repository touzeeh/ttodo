import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react'
import { User } from 'lucide-react'
import { cn } from '../lib/cn'
import { getProfileInitials } from '../lib/profile'

export type ActiveNavRoute = 'home' | 'progress' | 'data' | 'subject' | 'profile' | 'auth'

interface HeaderProps {
  activeRoute: ActiveNavRoute
  userEmail?: string | null
  displayName?: string
  avatarAccent?: string
  cloudStatus?: 'idle' | 'syncing' | 'synced' | 'error'
  onNavigate: (path: string) => void
}

export function Header({
  activeRoute,
  userEmail,
  displayName = '',
  avatarAccent = '#111318',
  cloudStatus = 'idle',
  onNavigate,
}: HeaderProps) {
  const prefersReducedMotion = useReducedMotion()
  const { scrollYProgress } = useScroll()
  const smoothScroll = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  })

  const navItems: ReadonlyArray<{
    id: ActiveNavRoute
    label: string
    path: string
  }> = [
    { id: 'home', label: 'Home', path: '/' },
    { id: 'progress', label: 'Progress', path: '/progress' },
    { id: 'data', label: 'Data', path: '/data' },
  ]

  const syncDotClass =
    cloudStatus === 'syncing'
      ? 'bg-amber-500 animate-pulse'
      : cloudStatus === 'error'
        ? 'bg-red-500'
        : cloudStatus === 'synced'
          ? 'bg-emerald-500'
          : ''

  const shortName = displayName.trim() || userEmail?.split('@')[0] || 'Profile'
  const initials = getProfileInitials(displayName, userEmail ?? null)
  const isProfileActive = activeRoute === 'profile'

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/86 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
        <motion.button
          type="button"
          whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
          onClick={() => onNavigate('/')}
          aria-label="T TO DO — Home"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-xl text-left focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <span
            className="inline-flex size-7 items-center justify-center rounded-lg bg-ink font-display text-xs font-semibold text-white shadow-[0_1px_2px_rgba(17,19,24,0.2)]"
            aria-hidden="true"
          >
            T
          </span>
          <span className="hidden font-display text-[15px] font-semibold tracking-tight text-ink sm:inline">
            T TO DO
          </span>
        </motion.button>

        <nav
          aria-label="Main navigation"
          className="flex items-center rounded-xl border border-line bg-surface-subtle p-0.5 shadow-[inset_0_1px_2px_rgba(17,19,24,0.03)]"
        >
          {navItems.map((item) => {
            const isActive =
              activeRoute === item.id ||
              (item.id === 'home' && activeRoute === 'subject')
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.path)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative inline-flex min-h-[38px] items-center justify-center rounded-lg px-3 text-xs font-medium transition-colors sm:px-4 sm:text-sm focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                  isActive ? 'text-white' : 'text-ink-muted hover:text-ink',
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="header-nav-pill"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 34, mass: 0.7 }
                    }
                    className="absolute inset-0 rounded-lg bg-ink shadow-[0_1px_3px_rgba(17,19,24,0.22)]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            )
          })}
        </nav>

        <motion.button
          type="button"
          whileHover={prefersReducedMotion ? undefined : { y: -1 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
          onClick={() => onNavigate(userEmail ? '/profile' : '/login')}
          aria-label={userEmail ? `Profile: ${shortName}` : 'Sign in'}
          title={
            userEmail
              ? `${shortName} (${cloudStatus === 'synced' ? 'Synced' : cloudStatus === 'syncing' ? 'Syncing...' : cloudStatus === 'error' ? 'Sync error' : 'Connected'})`
              : 'Sign in to sync across devices'
          }
          className={cn(
            'inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-2 text-xs font-medium shadow-[0_1px_2px_rgba(17,19,24,0.04)] transition-colors sm:px-2.5',
            isProfileActive
              ? 'border-ink bg-ink text-white'
              : 'border-line bg-white text-ink hover:border-line-strong hover:bg-surface-subtle',
          )}
        >
          {userEmail ? (
            <>
              <span
                style={{ backgroundColor: isProfileActive ? '#FFFFFF' : avatarAccent, color: isProfileActive ? '#111318' : '#FFFFFF' }}
                className="relative flex size-6 items-center justify-center rounded-lg font-display text-[10px] font-semibold"
                aria-hidden="true"
              >
                {initials}
                {syncDotClass && (
                  <span
                    className={cn(
                      'absolute -bottom-0.5 -right-0.5 size-2 rounded-full ring-2',
                      isProfileActive ? 'ring-ink' : 'ring-white',
                      syncDotClass,
                    )}
                  />
                )}
              </span>
              <span className="hidden max-w-[96px] truncate sm:inline">
                {shortName}
              </span>
            </>
          ) : (
            <>
              <User className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign in</span>
            </>
          )}
        </motion.button>
      </div>

      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          style={{ scaleX: smoothScroll, transformOrigin: '0% 50%' }}
          className="pointer-events-none h-[2px] w-full bg-ink/80"
        />
      )}
    </header>
  )
}
