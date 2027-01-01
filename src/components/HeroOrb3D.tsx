import { motion, useReducedMotion } from 'motion/react'
import { OdometerNumber } from './OdometerNumber'

interface HeroOrb3DProps {
  percent: number
  isUrgent?: boolean
}

/**
 * Tactical wireframe orbital readiness gauge inspired by Dexter's cyber HUD.
 * Features twin neon-green & amber rotating orbital rings, geometric reticle
 * ticks, dark obsidian core, and crisp tabular Odometer readout.
 */
export function HeroOrb3D({ percent, isUrgent = false }: HeroOrb3DProps) {
  const prefersReducedMotion = useReducedMotion()
  const clamped = Math.max(0, Math.min(100, percent))
  const size = 188
  const stroke = 8
  const r = 74
  const circumference = 2 * Math.PI * r
  const dashOffset = circumference * (1 - clamped / 100)

  const primaryColor = isUrgent ? '#ff4d5a' : '#3dfc8a'
  const secondaryColor = '#fd9432'

  return (
    <motion.div
      whileHover={prefersReducedMotion ? undefined : { scale: 1.04 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className="relative flex size-[176px] shrink-0 items-center justify-center sm:size-[204px]"
      style={{ perspective: '760px' }}
      aria-label={`Overall exam readiness ${clamped} percent`}
    >
      {/* Ambient tactical glow behind reticle */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 rounded-full blur-[34px]"
        style={{
          background: isUrgent
            ? 'radial-gradient(circle, rgba(255,77,90,0.22) 0%, transparent 70%)'
            : 'radial-gradient(circle, rgba(61,252,138,0.18) 0%, rgba(253,148,50,0.08) 55%, transparent 72%)',
        }}
      />

      {/* Tilted 3D orbital rings */}
      <div
        aria-hidden="true"
        className="orb-ring-a pointer-events-none absolute inset-[-18px] rounded-full border border-[#3dfc8a]/40"
        style={{
          boxShadow: '0 0 18px rgba(61,252,138,0.18)',
        }}
      >
        <span className="absolute -top-1 left-1/2 size-2 -translate-x-1/2 bg-[#3dfc8a]" />
      </div>
      <div
        aria-hidden="true"
        className="orb-ring-b pointer-events-none absolute inset-[-8px] rounded-full border border-dashed border-[#fd9432]/50"
      >
        <span className="absolute -bottom-1 left-1/2 size-2 -translate-x-1/2 bg-[#fd9432]" />
      </div>

      {/* Main SVG wireframe dial */}
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="relative z-10 size-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="dexter-orb-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={primaryColor} />
            <stop offset="100%" stopColor={secondaryColor} />
          </linearGradient>
        </defs>

        {/* Outer octagon wireframe */}
        <polygon
          points="56,10 132,10 178,56 178,132 132,178 56,178 10,132 10,56"
          fill="#0d1412"
          fillOpacity="0.88"
          stroke="#223029"
          strokeWidth="1.5"
        />

        {/* Crosshair ticks */}
        <path
          d="M94 12v14M94 162v14M12 94h14M162 94h14"
          stroke="#385046"
          strokeWidth="1.5"
        />

        {/* Progress track */}
        <circle
          cx="94"
          cy="94"
          r={r}
          fill="none"
          stroke="#141d1a"
          strokeWidth={stroke}
        />

        {/* Subtle inner wireframe ring */}
        <circle
          cx="94"
          cy="94"
          r="56"
          fill="none"
          stroke="#223029"
          strokeWidth="1"
          strokeDasharray="4 6"
        />

        {/* Animated progress arc */}
        <motion.circle
          cx="94"
          cy="94"
          r={r}
          fill="none"
          stroke="url(#dexter-orb-grad)"
          strokeWidth={stroke}
          strokeLinecap="butt"
          strokeDasharray={circumference}
          transform="rotate(-90 94 94)"
          initial={
            prefersReducedMotion
              ? { strokeDashoffset: dashOffset }
              : { strokeDashoffset: circumference }
          }
          animate={{ strokeDashoffset: dashOffset }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.78, ease: [0.22, 1, 0.36, 1] }
          }
          style={{
            filter: isUrgent
              ? 'drop-shadow(0 0 8px rgba(255,77,90,0.55))'
              : 'drop-shadow(0 0 8px rgba(61,252,138,0.45))',
          }}
        />
      </svg>

      {/* Center readout */}
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center leading-none">
        <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.26em] text-[#3dfc8a]">
          SYS // RDY
        </span>
        <OdometerNumber
          value={clamped}
          suffix="%"
          className="mt-1.5 font-mono text-4xl font-bold tracking-tight text-[#e6f0ea]"
        />
        <span className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-[#90a299]">
          exam ready
        </span>
      </div>
    </motion.div>
  )
}
