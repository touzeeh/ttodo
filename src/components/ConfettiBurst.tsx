import { motion, useReducedMotion } from 'motion/react'
import { useEffect } from 'react'

interface ConfettiBurstProps {
  nonce: number
  accentColor: string
  onComplete?: () => void
}

const PIECES = [
  { dx: -92, dy: -54, r: -140, c: 0, s: 7 },
  { dx: -70, dy: -78, r: 95, c: 1, s: 6 },
  { dx: -44, dy: -66, r: -210, c: 2, s: 8 },
  { dx: -20, dy: -88, r: 165, c: 3, s: 6 },
  { dx: 12, dy: -84, r: -115, c: 0, s: 7 },
  { dx: 38, dy: -72, r: 195, c: 1, s: 6 },
  { dx: 64, dy: -62, r: -175, c: 2, s: 8 },
  { dx: 88, dy: -46, r: 125, c: 3, s: 6 },
  { dx: -80, dy: -22, r: 220, c: 2, s: 5 },
  { dx: -52, dy: -36, r: -85, c: 3, s: 6 },
  { dx: -28, dy: -48, r: 150, c: 1, s: 5 },
  { dx: 28, dy: -50, r: -160, c: 0, s: 5 },
  { dx: 54, dy: -34, r: 88, c: 3, s: 6 },
  { dx: 80, dy: -18, r: -215, c: 1, s: 5 },
  { dx: -62, dy: -94, r: 130, c: 3, s: 5 },
  { dx: 58, dy: -96, r: -145, c: 0, s: 5 },
] as const

export function ConfettiBurst({ nonce, accentColor, onComplete }: ConfettiBurstProps) {
  const prefersReducedMotion = useReducedMotion()

  useEffect(() => {
    if (!nonce) return
    const timer = window.setTimeout(() => onComplete?.(), prefersReducedMotion ? 10 : 320)
    return () => window.clearTimeout(timer)
  }, [nonce, onComplete, prefersReducedMotion])

  if (!nonce || prefersReducedMotion) return null

  const palette = [accentColor, '#2F6FD6', '#16A34A', '#F59E0B']

  return (
    <div
      key={nonce}
      aria-hidden="true"
      className="pointer-events-none fixed left-1/2 top-24 z-50"
    >
      {PIECES.map((p, i) => (
        <motion.span
          key={i}
          initial={{ x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }}
          animate={{ x: p.dx, y: p.dy + 40, rotate: p.r, scale: 0.55, opacity: 0 }}
          transition={{ duration: 0.29, ease: [0.16, 1, 0.3, 1] }}
          className="absolute rounded-[2px]"
          style={{
            width: p.s,
            height: Math.max(4, p.s * 0.62),
            backgroundColor: palette[p.c],
          }}
        />
      ))}
    </div>
  )
}
