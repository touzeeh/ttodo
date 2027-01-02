import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Menu, X } from 'lucide-react'
import { useState } from 'react'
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
  avatarAccent = '#3dfc8a',
  cloudStatus = 'idle',
  onNavigate,
}: HeaderProps) {
  const prefersReducedMotion = useReducedMotion()
  const [menuRoute, setMenuRoute] = useState<ActiveNavRoute | null>(null)
  const mobileMenuOpen = menuRoute === activeRoute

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
      ? 'bg-[#fd9432]'
      : cloudStatus === 'error'
        ? 'bg-[#ff4d5a]'
        : cloudStatus === 'synced'
          ? 'bg-[#3dfc8a]'
          : ''

  const shortName = displayName.trim() || userEmail?.split('@')[0] || 'profile'
  const initials = getProfileInitials(displayName, userEmail ?? null)
  const isProfileActive = activeRoute === 'profile'

  return (
    <header className="sticky top-0 z-30 border-b border-[#1f2b25] bg-[#070b09]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Signature chamfered logo the user liked */}
        <button
          type="button"
          onClick={() => onNavigate('/')}
          aria-label="T TO DO — Home"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-3 text-left transition-opacity hover:opacity-90"
        >
          <span
            className="brand-mark inline-flex size-8 items-center justify-center font-mono text-sm font-bold"
            aria-hidden="true"
          >
            T
          </span>
          <span className="font-display text-[15px] font-bold uppercase tracking-[0.2em] text-[#e6f0ea]">
            T TO DO
          </span>
        </button>

        {/* Clean desktop navigation */}
        <div className="hidden items-center gap-7 md:flex">
          <nav aria-label="Main navigation" className="flex items-center gap-6">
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
                    'relative inline-flex min-h-[40px] items-center text-sm font-semibold transition-colors',
                    isActive
                      ? 'text-[#3dfc8a]'
                      : 'text-[#90a299] hover:text-[#e6f0ea]',
                  )}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="header-nav-underline"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }
                      }
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-[#3dfc8a]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              )
            })}
          </nav>

          <button
            type="button"
            onClick={() => onNavigate(userEmail ? '/profile' : '/login')}
            aria-label={userEmail ? `Profile: ${shortName}` : 'Sign in'}
            className={cn(
              'inline-flex min-h-[40px] shrink-0 items-center gap-2 font-mono text-xs font-medium transition-colors',
              isProfileActive
                ? 'text-[#3dfc8a]'
                : 'text-[#fd9432] hover:text-[#e6f0ea]',
            )}
          >
            <span aria-hidden="true">&gt;_</span>
            {userEmail ? (
              <span className="flex items-center gap-1.5">
                <span
                  className="inline-flex size-5 items-center justify-center rounded border bg-[#0f1613] text-[10px] font-bold text-[#e6f0ea]"
                  style={{ borderColor: isProfileActive ? '#3dfc8a' : avatarAccent }}
                  aria-hidden="true"
                >
                  {initials}
                </span>
                <span className="max-w-[110px] truncate lowercase">{shortName}</span>
                {syncDotClass && (
                  <span className={cn('size-1.5 rounded-full', syncDotClass)} aria-hidden="true" />
                )}
              </span>
            ) : (
              <span>Sign in</span>
            )}
          </button>
        </div>

        {/* Mobile actions */}
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={() => onNavigate(userEmail ? '/profile' : '/login')}
            aria-label={userEmail ? `Profile: ${shortName}` : 'Sign in'}
            className={cn(
              'inline-flex min-h-[44px] items-center gap-1.5 px-2 font-mono text-xs font-medium',
              isProfileActive ? 'text-[#3dfc8a]' : 'text-[#fd9432]',
            )}
          >
            <span aria-hidden="true">&gt;_</span>
            <span>{userEmail ? initials : 'login'}</span>
            {syncDotClass && <span className={cn('size-1.5 rounded-full', syncDotClass)} />}
          </button>

          <button
            type="button"
            onClick={() => setMenuRoute((prev) => (prev === activeRoute ? null : activeRoute))}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex size-[44px] items-center justify-center rounded-lg border border-[#1f2b25] bg-[#0f1613] text-[#e6f0ea] hover:border-[#385046]"
          >
            {mobileMenuOpen ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Menu className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.nav
            aria-label="Mobile navigation"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-t border-[#1f2b25] bg-[#0f1613] md:hidden"
          >
            <div className="flex flex-col divide-y divide-[#1f2b25] px-4">
              {navItems.map((item) => {
                const isActive =
                  activeRoute === item.id ||
                  (item.id === 'home' && activeRoute === 'subject')
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMenuRoute(null)
                      onNavigate(item.path)
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'flex min-h-[48px] items-center justify-between text-left text-sm font-semibold',
                      isActive ? 'text-[#3dfc8a]' : 'text-[#90a299]',
                    )}
                  >
                    <span>{item.label}</span>
                    {isActive && <span className="size-1.5 rounded-full bg-[#3dfc8a]" aria-hidden="true" />}
                  </button>
                )
              })}
              <button
                type="button"
                onClick={() => {
                  setMenuRoute(null)
                  onNavigate(userEmail ? '/profile' : '/login')
                }}
                className="flex min-h-[48px] items-center justify-between text-left font-mono text-xs font-medium text-[#fd9432]"
              >
                <span>&gt;_ {userEmail ? shortName : 'Sign in'}</span>
                {syncDotClass && <span className={cn('size-2 rounded-full', syncDotClass)} />}
              </button>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  )
}
