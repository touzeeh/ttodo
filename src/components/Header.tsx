import { motion, useReducedMotion } from 'motion/react'
import { User } from 'lucide-react'
import { cn } from '../lib/cn'
import { useTrackerStore } from '../store/useTrackerStore'
import { ThemeMorphToggle } from './ThemeMorphToggle'

export type ActiveNavRoute = 'home' | 'progress' | 'data' | 'subject' | 'auth'

interface HeaderProps {
  activeRoute: ActiveNavRoute
  userEmail?: string | null
  onNavigate: (path: string) => void
}

export function Header({ activeRoute, userEmail, onNavigate }: HeaderProps) {
  const prefersReducedMotion = useReducedMotion()
  const theme = useTrackerStore((s) => s.theme)
  const toggleTheme = useTrackerStore((s) => s.toggleTheme)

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
    <header className="glass-surface sticky top-0 z-30 border-x-0 border-t-0">
      <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          aria-label="T TO DO — Home"
          className="btn-press inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl text-left focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <span
            className="inline-flex size-7 items-center justify-center rounded-lg bg-ink font-display text-xs font-semibold text-[var(--ink-inverse)]"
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
          className="flex items-center rounded-xl border border-line bg-surface-subtle/75 p-0.5"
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
                  'relative inline-flex min-h-[38px] items-center justify-center rounded-lg px-2.5 text-xs font-medium transition-colors sm:px-3.5 sm:text-sm focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                  isActive ? 'text-[var(--ink-inverse)]' : 'text-ink-muted hover:text-ink',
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
                    className="absolute inset-0 rounded-lg bg-ink shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onNavigate(userEmail ? '/data' : '/login')}
            aria-label={userEmail ? `Account: ${userEmail}` : 'Sign in'}
            title={userEmail ?? 'Sign in to sync across devices'}
            className="btn-press inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface-subtle/60 px-2.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-surface-subtle"
          >
            <User className="size-3.5" aria-hidden="true" />
            <span className="hidden md:inline">
              {userEmail ? userEmail.split('@')[0] : 'Sign in'}
            </span>
          </button>

          <ThemeMorphToggle theme={theme} onToggle={toggleTheme} />
        </div>
      </div>
    </header>
  )
}
