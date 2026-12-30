import { motion, useReducedMotion } from 'motion/react'
import { useId } from 'react'
import type { ThemeMode } from '../types/tracker'

interface ThemeMorphToggleProps {
  theme: ThemeMode
  onToggle: () => void
}

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const

/**
 * Animated Sun <-> Moon morph toggle: sun rays collapse and rotate smoothly
 * while an SVG mask carves out the crescent moon.
 */
export function ThemeMorphToggle({ theme, onToggle }: ThemeMorphToggleProps) {
  const prefersReducedMotion = useReducedMotion()
  const maskId = useId()
  const isDark = theme === 'dark'
  const dur = prefersReducedMotion ? 0 : 0.36

  return (
    <motion.button
      type="button"
      onClick={onToggle}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Light mode' : 'Dark mode'}
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-subtle/60 text-ink transition-colors hover:border-line-strong hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
    >
      <motion.svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        animate={{ rotate: isDark ? 40 : 90 }}
        transition={{ duration: dur, ease: [0.22, 1, 0.36, 1] }}
        aria-hidden="true"
      >
        <mask id={maskId}>
          <rect x="0" y="0" width="24" height="24" fill="white" />
          <motion.circle
            cx="17"
            cy="6"
            r="8.5"
            fill="black"
            initial={false}
            animate={{
              cx: isDark ? 16.5 : 28,
              cy: isDark ? 7.5 : -2,
            }}
            transition={{ duration: dur, ease: [0.22, 1, 0.36, 1] }}
          />
        </mask>

        <motion.circle
          cx="12"
          cy="12"
          fill="currentColor"
          mask={`url(#${maskId})`}
          initial={false}
          animate={{ r: isDark ? 8.2 : 5 }}
          transition={{ duration: dur, ease: [0.22, 1, 0.36, 1] }}
        />

        <motion.g
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          initial={false}
          animate={{
            opacity: isDark ? 0 : 1,
            scale: isDark ? 0.2 : 1,
          }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: '12px 12px' }}
        >
          {RAY_ANGLES.map((deg) => {
            const rad = (deg * Math.PI) / 180
            const x1 = 12 + Math.cos(rad) * 7.8
            const y1 = 12 + Math.sin(rad) * 7.8
            const x2 = 12 + Math.cos(rad) * 10.2
            const y2 = 12 + Math.sin(rad) * 10.2
            return (
              <line
                key={deg}
                x1={x1.toFixed(2)}
                y1={y1.toFixed(2)}
                x2={x2.toFixed(2)}
                y2={y2.toFixed(2)}
              />
            )
          })}
        </motion.g>
      </motion.svg>
    </motion.button>
  )
}
