import { Moon, Sun } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import type { MouseEvent } from 'react'
import { cn } from '../lib/cn'
import { useTrackerStore } from '../store/useTrackerStore'

export type ActiveNavRoute = 'home' | 'progress' | 'data' | 'subject'

interface HeaderProps {
  activeRoute: ActiveNavRoute
  onNavigate: (path: string) => void
}

function BrandMark() {
  return (
    <svg
      viewBox="0 0 32 32"
      className="size-7 shrink-0"
      aria-hidden="true"
    >
      <circle
        cx="16"
        cy="16"
        r="13.5"
        fill="none"
        stroke="#8B2FD0"
        strokeWidth="2.3"
        strokeDasharray="60 25"
        transform="rotate(-90 16 16)"
      />
      <circle
        cx="16"
        cy="16"
        r="9.7"
        fill="none"
        stroke="#2F6FD6"
        strokeWidth="2.3"
        strokeDasharray="46 15"
        transform="rotate(-90 16 16)"
      />
      <circle
        cx="16"
        cy="16"
        r="6.2"
        fill="none"
        stroke="#9CC3F7"
        strokeWidth="2.2"
      />
      <circle cx="16" cy="16" r="3.4" fill="var(--ink-disc)" />
    </svg>
  )
}

export function Header({ activeRoute, onNavigate }: HeaderProps) {
  const theme = useTrackerStore((s) => s.theme)
  const toggleTheme = useTrackerStore((s) => s.toggleTheme)
  const prefersReducedMotion = useReducedMotion()

  const handleThemeToggle = (e: MouseEvent<HTMLButtonElement>) => {
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> }
    }
    if (prefersReducedMotion || typeof doc.startViewTransition !== 'function') {
      toggleTheme()
      return
    }

    const rect = e.currentTarget.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    )

    const transition = doc.startViewTransition(() => {
      toggleTheme()
    })

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 380,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        )
      })
      .catch(() => {
        // Fallback already applied theme cleanly
      })
  }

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
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-1 px-3 py-1 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          aria-label="T TO DO — Home"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md pr-1 text-left transition-opacity hover:opacity-80 active:scale-[0.98] sm:gap-2"
        >
          <BrandMark />
          <span className="font-display text-[14px] font-bold tracking-tight text-ink sm:text-base">
            T TO DO
          </span>
        </button>

        <nav
          aria-label="Main navigation"
          className="flex items-center gap-0.5 sm:gap-1"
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
                  'min-h-[44px] rounded-md px-2 text-[13px] font-semibold transition-colors active:scale-[0.98] sm:px-3 sm:text-sm',
                  isActive
                    ? 'bg-surface-subtle text-ink'
                    : 'text-ink-muted hover:text-ink',
                )}
              >
                {item.label}
              </button>
            )
          })}

          <button
            type="button"
            onClick={handleThemeToggle}
            aria-label={
              theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            className="ml-0.5 inline-flex size-[44px] shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink active:scale-[0.97] sm:ml-1"
          >
            {theme === 'dark' ? (
              <Sun className="size-[18px]" aria-hidden="true" />
            ) : (
              <Moon className="size-[18px]" aria-hidden="true" />
            )}
          </button>
        </nav>
      </div>
    </header>
  )
}
