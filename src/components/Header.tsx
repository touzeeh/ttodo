import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from 'motion/react'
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
      ? 'bg-[#fd9432] animate-pulse'
      : cloudStatus === 'error'
        ? 'bg-[#ff4d5a]'
        : cloudStatus === 'synced'
          ? 'bg-[#3dfc8a]'
          : ''

  const shortName = displayName.trim() || userEmail?.split('@')[0] || 'profile'
  const initials = getProfileInitials(displayName, userEmail ?? null)
  const isProfileActive = activeRoute === 'profile'

  return (
    <header className="sticky top-0 z-30 border-b border-[#223029] bg-[#060907]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left brand mark */}
        <motion.button
          type="button"
          whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
          onClick={() => onNavigate('/')}
          aria-label="T TO DO — Home"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-[#fd9432]"
        >
          <span
            className="hud hud-xs hud-neon inline-flex size-8 items-center justify-center font-mono text-sm font-bold text-[#3dfc8a]"
            aria-hidden="true"
          >
            T
          </span>
          <span className="font-display text-base font-bold uppercase tracking-[0.22em] text-[#e6f0ea]">
            T TO DO
          </span>
        </motion.button>

        {/* Desktop navigation */}
        <div className="hidden items-center gap-6 md:flex">
          <nav aria-label="Main navigation" className="flex items-center gap-5">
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
                    'relative inline-flex min-h-[40px] items-center px-1 text-sm font-semibold uppercase tracking-[0.16em] transition-colors',
                    isActive
                      ? 'text-[#3dfc8a]'
                      : 'text-[#90a299] hover:text-[#e6f0ea]',
                  )}
                >
                  <span className="relative z-10">{item.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="header-nav-underline"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 460, damping: 34, mass: 0.7 }
                      }
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-[#3dfc8a] shadow-[0_0_8px_#3dfc8a99]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              )
            })}
          </nav>

          {/* Tactical >_ account / profile trigger */}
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
              'inline-flex min-h-[40px] shrink-0 items-center gap-2 font-mono text-xs font-semibold tracking-wider transition-colors',
              isProfileActive
                ? 'text-[#3dfc8a]'
                : 'text-[#fd9432] hover:brightness-125',
            )}
          >
            <span aria-hidden="true" className="text-[#fd9432]">&gt;_</span>
            {userEmail ? (
              <>
                <span className="relative flex items-center gap-1.5">
                  <span
                    className="inline-flex size-5 items-center justify-center border border-[#385046] bg-[#0d1412] text-[10px] font-bold text-[#e6f0ea]"
                    style={{ borderColor: isProfileActive ? '#3dfc8a' : avatarAccent }}
                    aria-hidden="true"
                  >
                    {initials}
                  </span>
                  <span className="max-w-[110px] truncate lowercase">{shortName}</span>
                  {syncDotClass && (
                    <span
                      className={cn('size-1.5 rounded-full', syncDotClass)}
                      aria-hidden="true"
                    />
                  )}
                </span>
              </>
            ) : (
              <span className="lowercase">sign_in</span>
            )}
          </motion.button>
        </div>

        {/* Mobile actions */}
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={() => onNavigate(userEmail ? '/profile' : '/login')}
            aria-label={userEmail ? `Profile: ${shortName}` : 'Sign in'}
            className={cn(
              'inline-flex min-h-[44px] items-center gap-1.5 px-2 font-mono text-xs font-semibold',
              isProfileActive ? 'text-[#3dfc8a]' : 'text-[#fd9432]',
            )}
          >
            <span aria-hidden="true">&gt;_</span>
            {userEmail ? (
              <span className="relative inline-flex items-center">
                <span>{initials}</span>
                {syncDotClass && (
                  <span className={cn('ml-1 size-1.5 rounded-full', syncDotClass)} />
                )}
              </span>
            ) : (
              <span>login</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMenuRoute((prev) => (prev === activeRoute ? null : activeRoute))}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex size-[44px] items-center justify-center border border-[#223029] bg-[#0d1412] text-[#e6f0ea] hover:border-[#3dfc8a] hover:text-[#3dfc8a]"
          >
            {mobileMenuOpen ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Menu className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile collapsible nav menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.nav
            aria-label="Mobile navigation"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-t border-[#223029] bg-[#0d1412] md:hidden"
          >
            <div className="flex flex-col divide-y divide-[#223029] px-4">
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
                      'flex min-h-[48px] items-center justify-between text-left text-sm font-semibold uppercase tracking-[0.18em]',
                      isActive ? 'text-[#3dfc8a]' : 'text-[#90a299]',
                    )}
                  >
                    <span>{item.label}</span>
                    {isActive && (
                      <span className="font-mono text-[10px] text-[#3dfc8a]">[ACTIVE]</span>
                    )}
                  </button>
                )
              })}
              <button
                type="button"
                onClick={() => {
                  setMenuRoute(null)
                  onNavigate(userEmail ? '/profile' : '/login')
                }}
                className="flex min-h-[48px] items-center justify-between text-left font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#fd9432]"
              >
                <span>&gt;_ {userEmail ? shortName : 'sign_in'}</span>
                {syncDotClass && <span className={cn('size-2 rounded-full', syncDotClass)} />}
              </button>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>

      {/* Scroll-linked neon progress hairline */}
      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          style={{ scaleX: smoothScroll, transformOrigin: '0% 50%' }}
          className="pointer-events-none h-[2px] w-full bg-[#3dfc8a]"
        />
      )}
    </header>
  )
}
