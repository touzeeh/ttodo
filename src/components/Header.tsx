import { cn } from '../lib/cn'

export type ActiveNavRoute = 'home' | 'progress' | 'data' | 'subject'

interface HeaderProps {
  activeRoute: ActiveNavRoute
  onNavigate: (path: string) => void
}

function BrandMark() {
  return (
    <span
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#14213D] font-display text-sm font-bold text-white shadow-sm"
      aria-hidden="true"
    >
      T
    </span>
  )
}

export function Header({ activeRoute, onNavigate }: HeaderProps) {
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
    <header className="border-b border-line bg-surface/95">
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-2 px-4 py-1.5 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          aria-label="T TO DO — Home"
          className="btn-press inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl pr-2 text-left"
        >
          <BrandMark />
          <span className="font-display text-base font-bold tracking-tight text-ink">
            T TO DO
          </span>
        </button>

        <nav
          aria-label="Main navigation"
          className="flex items-center gap-1"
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
                  'btn-press min-h-[44px] rounded-xl px-3 text-sm font-semibold sm:px-3.5',
                  isActive
                    ? 'bg-ink text-white shadow-sm'
                    : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                )}
              >
                {item.label}
              </button>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
