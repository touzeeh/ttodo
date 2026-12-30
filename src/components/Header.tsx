import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from 'motion/react'
import { Database, Home } from 'lucide-react'
import { useMemo } from 'react'
import { getDailyQuote } from '../data/dailyQuotes'
import { cn } from '../lib/cn'

export type ActiveNavRoute = 'home' | 'data' | 'subject'

interface HeaderProps {
  activeRoute: ActiveNavRoute
  today: string
  onNavigate: (path: string) => void
}

function BrandMark() {
  const prefersReducedMotion = useReducedMotion()
  return (
    <motion.span
      whileHover={prefersReducedMotion ? undefined : { rotate: -6, scale: 1.07 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 460, damping: 24 }}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-ink font-display text-sm font-bold text-[var(--ink-inverse)]"
      style={{
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28), 0 4px 10px -3px rgba(18,30,56,0.35)',
      }}
      aria-hidden="true"
    >
      T
    </motion.span>
  )
}

export function Header({ activeRoute, today, onNavigate }: HeaderProps) {
  const prefersReducedMotion = useReducedMotion()
  const quote = useMemo(() => getDailyQuote(today), [today])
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
    icon: 'home' | 'data'
  }> = [
    { id: 'home', label: 'Home', path: '/', icon: 'home' },
    { id: 'data', label: 'Data', path: '/data', icon: 'data' },
  ]

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-1.5 sm:px-6 lg:px-8">
        <motion.button
          type="button"
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
          onClick={() => onNavigate('/')}
          aria-label="T TO DO — Home"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-md pr-1.5 text-left focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-transparent"
        >
          <BrandMark />
          <span className="font-display text-base font-bold tracking-tight text-ink">
            T TO DO
          </span>
        </motion.button>

        {/* Daily auto-refreshing motivational quote (desktop centered) */}
        <AnimatePresence mode="wait">
          <motion.figure
            key={`${today}-${quote.author}`}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Daily quote"
            className="hidden min-w-0 max-w-2xl flex-1 items-center justify-center gap-2.5 px-3 lg:flex"
          >
            <span
              aria-hidden="true"
              className="h-4 w-[2px] shrink-0 bg-line-strong"
            />
            <blockquote className="truncate text-[13px] italic leading-snug text-ink">
              &ldquo;{quote.text}&rdquo;
            </blockquote>
            <figcaption className="shrink-0 whitespace-nowrap rounded-sm border border-line bg-surface-subtle/80 px-2 py-0.5 text-[11px] font-semibold tracking-tight text-ink-muted">
              — {quote.author}
            </figcaption>
          </motion.figure>
        </AnimatePresence>

        {/* Redesigned crisp rectangular tab switcher */}
        <nav
          aria-label="Main navigation"
          className="flex shrink-0 items-center gap-1 rounded-md border border-line-strong/60 bg-surface-solid/80 p-0.5 shadow-xs"
        >
          {navItems.map((item) => {
            const isActive =
              activeRoute === item.id ||
              (item.id === 'home' && activeRoute === 'subject')
            const Icon = item.icon === 'home' ? Home : Database
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                onClick={() => onNavigate(item.path)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[4px] px-3.5 text-sm font-semibold tracking-tight transition-colors focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-transparent',
                  isActive ? 'text-ink' : 'text-ink-muted hover:bg-surface-subtle/60 hover:text-ink',
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="header-nav-bg"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 480, damping: 36, mass: 0.7 }
                    }
                    className="absolute inset-0 rounded-[4px] bg-surface-subtle"
                    aria-hidden="true"
                  />
                )}
                <Icon className="relative z-10 size-3.5" aria-hidden="true" />
                <span className="relative z-10">{item.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="header-nav-underline"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 520, damping: 34 }
                    }
                    className="absolute inset-x-2 bottom-0 h-[2.5px] bg-ink"
                    aria-hidden="true"
                  />
                )}
              </motion.button>
            )
          })}
        </nav>
      </div>

      {/* Compact mobile/tablet daily quote strip (< lg) */}
      <div className="border-t border-line/60 bg-surface-subtle/35 px-4 py-1 lg:hidden">
        <p className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
          <span className="min-w-0 truncate italic text-ink">&ldquo;{quote.text}&rdquo;</span>
          <span className="shrink-0 whitespace-nowrap font-semibold text-ink-muted">
            — {quote.author}
          </span>
        </p>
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
