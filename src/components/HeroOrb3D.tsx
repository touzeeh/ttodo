import { motion, useReducedMotion } from 'motion/react'
import { OdometerNumber } from './OdometerNumber'

interface HeroOrb3DProps {
  percent: number
  isUrgent?: boolean
}

/**
 * Tactile 3D frosted glass orbital progress ring centerpiece built with
 * GPU-composited CSS 3D rings + SVG specular arc (zero WebGL overhead).
 */
export function HeroOrb3D({ percent, isUrgent = false }: HeroOrb3DProps) {
  const prefersReducedMotion = useReducedMotion()
  const clamped = Math.max(0, Math.min(100, percent))
  const size = 128
  const stroke = 9
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r
  const dashOffset = circumference * (1 - clamped / 100)

  const gradStart = isUrgent ? '#F43F5E' : '#3B82F6'
  const gradEnd = isUrgent ? '#C81E35' : '#8B2FD0'

  return (
    <motion.div
      whileHover={prefersReducedMotion ? undefined : { scale: 1.05 }}
      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
      className="hero-orb-float relative flex size-[128px] shrink-0 items-center justify-center sm:size-[144px]"
      style={{ perspective: '600px' }}
      aria-label={`Overall exam readiness ${clamped} percent`}
    >
      {/* Subtle 3D tilted orbital frosted rings */}
      <div
        aria-hidden="true"
        className="orb-ring-a pointer-events-none absolute inset-[-10px] rounded-full border border-sky-400/35"
        style={{
          boxShadow: isUrgent
            ? '0 0 18px rgba(244,63,94,0.22)'
            : '0 0 18px rgba(91,155,239,0.25)',
        }}
      />
      <div
        aria-hidden="true"
        className="orb-ring-b pointer-events-none absolute inset-[-4px] rounded-full border border-violet-400/25"
      />

      {/* Frosted glass disc backing */}
      <div
        aria-hidden="true"
        className="absolute inset-2 rounded-full border border-white/25"
        style={{
          background:
            'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.42), var(--surface) 64%)',
          boxShadow:
            'inset 0 2px 6px var(--inner-highlight), 0 14px 32px -12px rgba(20,33,61,0.25)',
          backdropFilter: 'blur(12px)',
        }}
      />

      {/* Progress arc SVG */}
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="relative z-10 size-full -rotate-90"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="hero-orb-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={gradStart} />
            <stop offset="100%" stopColor={gradEnd} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--track)"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#hero-orb-grad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={prefersReducedMotion ? { strokeDashoffset: dashOffset } : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: dashOffset }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.72, ease: [0.22, 1, 0.36, 1] }
          }
          style={{
            filter: isUrgent
              ? 'drop-shadow(0 0 8px rgba(244,63,94,0.45))'
              : 'drop-shadow(0 0 8px rgba(91,155,239,0.45))',
          }}
        />
      </svg>

      {/* Center odometer readout */}
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center leading-none">
        <OdometerNumber
          value={clamped}
          suffix="%"
          className="font-numeric text-3xl font-bold tracking-tight text-ink sm:text-[34px]"
        />
        <span className="mt-1 text-[11px] font-semibold text-ink-muted">
          ready
        </span>
      </div>
    </motion.div>
  )
}
