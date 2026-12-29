import { motion, useReducedMotion } from 'motion/react'
import { useMemo } from 'react'

interface OdometerNumberProps {
  value: number
  suffix?: string
  className?: string
  digitClassName?: string
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

/**
 * Smooth odometer / slot-machine vertical digit roll using GPU transform only.
 * Tabular numeral sizing keeps surrounding layout completely jitter-free.
 */
export function OdometerNumber({
  value,
  suffix = '',
  className,
  digitClassName,
}: OdometerNumberProps) {
  const prefersReducedMotion = useReducedMotion()
  const safeVal = Math.max(0, Math.round(value))
  const chars = useMemo(() => String(safeVal).split(''), [safeVal])

  if (prefersReducedMotion) {
    return (
      <span className={className}>
        {safeVal}
        {suffix}
      </span>
    )
  }

  return (
    <span
      className={`inline-flex items-baseline tabular-nums ${className ?? ''}`}
      aria-label={`${safeVal}${suffix}`}
    >
      {chars.map((char, idx) => {
        const digit = Number(char)
        if (Number.isNaN(digit)) return <span key={idx}>{char}</span>
        return (
          <span
            key={`${chars.length - idx}`}
            aria-hidden="true"
            className="relative inline-block h-[1em] overflow-hidden align-baseline leading-none"
          >
            <motion.span
              className="flex flex-col will-change-transform"
              initial={{ y: `${-Math.max(0, digit - 3) * 10}%` }}
              animate={{ y: `${-digit * 10}%` }}
              transition={{
                type: 'spring',
                stiffness: 190,
                damping: 26,
                mass: 0.9,
                delay: idx * 0.05,
              }}
            >
              {DIGITS.map((d) => (
                <span
                  key={d}
                  className={`block h-[1em] leading-none text-center ${digitClassName ?? ''}`}
                >
                  {d}
                </span>
              ))}
            </motion.span>
          </span>
        )
      })}
      {suffix && <span aria-hidden="true">{suffix}</span>}
    </span>
  )
}
