import { useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../lib/cn'

interface TiltCard3DProps {
  children: ReactNode
  accentColor?: string
  className?: string
  maxTilt?: number
}

/**
 * Interactive 3D perspective tilt wrapper with dynamic cursor-following specular
 * glare/sheen. Disabled automatically on touch devices & reduced motion.
 */
export function TiltCard3D({
  children,
  accentColor = '#5B9BEF',
  className,
  maxTilt = 7.5,
}: TiltCard3DProps) {
  const prefersReducedMotion = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const glareRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(false)

  const rxRaw = useMotionValue(0)
  const ryRaw = useMotionValue(0)
  const rx = useSpring(rxRaw, { stiffness: 280, damping: 26, mass: 0.5 })
  const ry = useSpring(ryRaw, { stiffness: 280, damping: 26, mass: 0.5 })

  useEffect(() => {
    if (prefersReducedMotion) return
    const update = () => {
      const el = ref.current
      if (!el) return
      const rotX = rx.get()
      const rotY = ry.get()
      if (Math.abs(rotX) < 0.01 && Math.abs(rotY) < 0.01) {
        el.style.transform = 'perspective(950px) rotateX(0deg) rotateY(0deg)'
      } else {
        el.style.transform = `perspective(950px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`
      }
    }
    const u1 = rx.on('change', update)
    const u2 = ry.on('change', update)
    return () => {
      u1()
      u2()
    }
  }, [prefersReducedMotion, rx, ry])

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || e.pointerType !== 'mouse') return
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const px = (e.clientX - rect.left) / Math.max(1, rect.width)
    const py = (e.clientY - rect.top) / Math.max(1, rect.height)
    ryRaw.set((px - 0.5) * 2 * maxTilt)
    rxRaw.set((0.5 - py) * 2 * maxTilt)
    if (glareRef.current) {
      glareRef.current.style.opacity = '1'
      glareRef.current.style.background = `radial-gradient(280px circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, color-mix(in srgb, ${accentColor} 22%, rgba(255,255,255,0.48)) 0%, transparent 68%)`
    }
    if (!active) setActive(true)
  }

  const handleLeave = () => {
    rxRaw.set(0)
    ryRaw.set(0)
    setActive(false)
    if (glareRef.current) {
      glareRef.current.style.opacity = '0'
    }
  }

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={{ transformStyle: 'preserve-3d' }}
      className={cn(
        'relative h-full will-change-transform',
        active && 'tilt-active',
        className,
      )}
    >
      {children}
      {!prefersReducedMotion && (
        <div
          ref={glareRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-200"
          style={{ mixBlendMode: 'soft-light' }}
        />
      )}
    </div>
  )
}
