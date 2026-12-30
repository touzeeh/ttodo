import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react'
import { cn } from '../lib/cn'

export type ActiveNavRoute = 'home' | 'data' | 'subject'

interface HeaderProps {
  activeRoute: ActiveNavRoute
  onNavigate: (path: string) => void
}

function BrandMark() {
  const prefersReducedMotion = useReducedMotion()
  return (
    <motion.span
      whileHover={prefersReducedMotion ? undefined : { rotate: -7, scale: 1.08 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 460, damping: 24 }}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-ink font-display text-sm font-bold text-[var(--ink-inverse)]"
      style={{
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28), 0 4px 10px -3px rgba(18,30,56,0.35)',
      }}
      aria-hidden="true"
    >
      T
    </motion.span>
  )
}

export function Header({ activeRoute, onNavigate }: HeaderProps) {
  const prefersReducedMotion = useReducedMotion()
  const { scrollYProgress } = useScroll()
  const scrollScale = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  })

  const navItems: ReadonlyArray<{
    id: ActiveNavRoute
    label: string
    path: string
  }> = [
    { id: 'home', label: 'Home', path: '/' },
    { id: 'data', label: 'Data', path: '/data' },
  ]

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-4 py-1.5 sm:px-6 lg:px-8">
        <motion.button
          type="button"
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
          onClick={() => onNavigate('/')}
          aria-label="T TO DO — Home"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl pr-1.5 text-left focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-transparent"
        >
          <BrandMark />
          <span className="font-display text-base font-bold tracking-tight text-ink">
            T TO DO
          </span>
        </motion.button>

        <nav
          aria-label="Main navigation"
          className="flex items-center rounded-2xl border border-line bg-surface-subtle/75 p-0.5"
        >
          {navItems.map((item) => {
            const isActive =
              activeRoute === item.id ||
              (item.id === 'home' && activeRoute === 'subject')
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                onClick={() => onNavigate(item.path)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative inline-flex min-h-[44px] items-center justify-center rounded-xl px-3.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-transparent',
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
              </motion.button>
            )
          })}
        </nav>
      </div>
      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          style={{ scaleX: scrollScale, transformOrigin: 'left center' }}
          className="header-scroll-line pointer-events-none h-[2px] w-full opacity-75"
        />
      )}
    </header>
  )
}
