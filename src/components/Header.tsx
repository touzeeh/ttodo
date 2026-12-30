import { motion, useReducedMotion } from 'motion/react'
import { cn } from '../lib/cn'

export type ActiveNavRoute = 'home' | 'data' | 'subject'

interface HeaderProps {
  activeRoute: ActiveNavRoute
  onNavigate: (path: string) => void
}

export function Header({ activeRoute, onNavigate }: HeaderProps) {
  const prefersReducedMotion = useReducedMotion()

  const navItems: ReadonlyArray<{
    id: ActiveNavRoute
    label: string
    path: string
  }> = [
    { id: 'home', label: 'Home', path: '/' },
    { id: 'data', label: 'Data', path: '/data' },
  ]

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface">
      <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          aria-label="T TO DO — Home"
          className="btn-press inline-flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <span
            className="inline-flex size-7 items-center justify-center rounded-lg bg-ink font-display text-xs font-semibold text-[var(--ink-inverse)]"
            aria-hidden="true"
          >
            T
          </span>
          <span className="font-display text-[15px] font-semibold tracking-tight text-ink">
            T TO DO
          </span>
        </button>

        <nav aria-label="Main navigation" className="flex items-center gap-1">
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
                  'relative inline-flex min-h-[44px] items-center px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-lg',
                  isActive ? 'text-ink' : 'text-ink-muted hover:text-ink',
                )}
              >
                <span>{item.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="header-nav-underline"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 440, damping: 34 }
                    }
                    className="absolute inset-x-3 bottom-1.5 h-[2px] rounded-full bg-ink"
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
