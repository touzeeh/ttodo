import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Moon, Search, Sun, Volume2, VolumeX } from 'lucide-react'
import { cn } from '../lib/cn'
import { useTrackerStore } from '../store/useTrackerStore'

export type ActiveNavRoute = 'home' | 'progress' | 'data' | 'subject'

interface HeaderProps {
  activeRoute: ActiveNavRoute
  onNavigate: (path: string) => void
  onOpenSearch?: () => void
}

function BrandMark() {
  return (
    <span
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-ink font-display text-sm font-bold text-[var(--ink-inverse)]"
      style={{
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28), 0 4px 10px -3px rgba(18,30,56,0.35)',
      }}
      aria-hidden="true"
    >
      T
    </span>
  )
}

export function Header({ activeRoute, onNavigate, onOpenSearch }: HeaderProps) {
  const prefersReducedMotion = useReducedMotion()
  const theme = useTrackerStore((s) => s.theme)
  const toggleTheme = useTrackerStore((s) => s.toggleTheme)
  const soundMuted = useTrackerStore((s) => s.soundMuted)
  const toggleSoundMuted = useTrackerStore((s) => s.toggleSoundMuted)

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
    <header className="sticky top-0 z-30 border-b border-line bg-surface/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-1 px-2 py-1.5 sm:gap-2 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          aria-label="T TO DO — Home"
          className="btn-press inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl pr-0.5 text-left focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-transparent sm:pr-1.5"
        >
          <BrandMark />
          <span className="hidden font-display text-sm font-bold tracking-tight text-ink sm:inline sm:text-base">
            T TO DO
          </span>
        </button>

        <div className="flex items-center gap-1 sm:gap-2">
          <nav
            aria-label="Main navigation"
            className="flex items-center rounded-2xl border border-line bg-surface-subtle/75 p-0.5"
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
                    'relative inline-flex min-h-[44px] items-center justify-center rounded-xl px-2 text-[11px] font-semibold transition-colors focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-transparent sm:px-3.5 sm:text-sm',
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
                      className="absolute inset-0 -z-0 rounded-xl bg-ink shadow-sm"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              )
            })}
          </nav>

          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Open command palette (Ctrl+K)"
              title="Search (Ctrl+K)"
              className="btn-press inline-flex size-[44px] shrink-0 items-center justify-center rounded-xl border border-line bg-surface-subtle/75 text-ink hover:border-line-strong focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-transparent"
            >
              <Search className="size-[17px]" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleSoundMuted}
            aria-label={soundMuted ? 'Unmute sound effects' : 'Mute sound effects'}
            title={soundMuted ? 'Unmute sounds' : 'Mute sounds'}
            className="btn-press inline-flex size-[44px] shrink-0 items-center justify-center rounded-xl border border-line bg-surface-subtle/75 text-ink hover:border-line-strong"
          >
            {soundMuted ? (
              <VolumeX className="size-[17px] text-ink-muted" aria-hidden="true" />
            ) : (
              <Volume2 className="size-[17px]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="btn-press relative inline-flex size-[44px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface-subtle/75 text-ink hover:border-line-strong focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-transparent"
          >
            <AnimatePresence mode="wait" initial={false}>
              {theme === 'dark' ? (
                <motion.span
                  key="sun"
                  initial={prefersReducedMotion ? { opacity: 0 } : { rotate: -60, scale: 0.5, opacity: 0 }}
                  animate={{ rotate: 0, scale: 1, opacity: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { rotate: 60, scale: 0.5, opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-center justify-center text-amber-300"
                >
                  <Sun className="size-[18px]" aria-hidden="true" />
                </motion.span>
              ) : (
                <motion.span
                  key="moon"
                  initial={prefersReducedMotion ? { opacity: 0 } : { rotate: 60, scale: 0.5, opacity: 0 }}
                  animate={{ rotate: 0, scale: 1, opacity: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { rotate: -60, scale: 0.5, opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-center justify-center text-ink"
                >
                  <Moon className="size-[18px]" aria-hidden="true" />
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </div>
      </div>
    </header>
  )
}
