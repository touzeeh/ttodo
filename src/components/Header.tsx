import { motion, useReducedMotion } from 'motion/react'
import { User } from 'lucide-react'
import { cn } from '../lib/cn'

export type ActiveNavRoute = 'home' | 'progress' | 'data' | 'subject' | 'auth'

interface HeaderProps {
  activeRoute: ActiveNavRoute
  userEmail?: string | null
  onNavigate: (path: string) => void
}

export function Header({ activeRoute, userEmail, onNavigate }: HeaderProps) {
  const prefersReducedMotion = useReducedMotion()

  const navItems: ReadonlyArray<{
    id: ActiveNavRoute
    label: string
    path: string
  }> = [
    { id: 'home', label: 'Home', path: '/' },
    { id: 'progress', label: 'Progress', path: '/progress' },
    { id: 'data', label: 'Data', path: '/data' },
  ]

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/84 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          aria-label="T TO DO — Home"
          className="btn-press inline-flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-xl text-left focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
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
        </button>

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

        <button
          type="button"
          onClick={() => onNavigate(userEmail ? '/data' : '/login')}
          aria-label={userEmail ? `Account: ${userEmail}` : 'Sign in'}
          title={userEmail ?? 'Sign in to sync across devices'}
          className="btn-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-xs font-medium text-ink shadow-[0_1px_2px_rgba(17,19,24,0.04)] hover:border-line-strong hover:bg-surface-subtle"
        >
          <User className="size-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">
            {userEmail ? userEmail.split('@')[0] : 'Sign in'}
          </span>
        </button>
      </div>
    </header>
  )
}
