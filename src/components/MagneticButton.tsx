import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cn } from '../lib/cn'

interface MagneticButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode
  pull?: number
}

/**
 * Tactile spring-press button with gentle magnetic hover pull on mouse pointers.
 * Exposes the underlying button DOM node via ref callbacks cleanly.
 */
export function MagneticButton({
  children,
  className,
  style,
  pull = 5,
  onClick,
  type = 'button',
  ...rest
}: MagneticButtonProps) {
  const prefersReducedMotion = useReducedMotion()
  const btnRef = useRef<HTMLButtonElement>(null)
  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const x = useSpring(rawX, { stiffness: 320, damping: 22, mass: 0.45 })
  const y = useSpring(rawY, { stiffness: 320, damping: 22, mass: 0.45 })

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (prefersReducedMotion || e.pointerType !== 'mouse' || rest.disabled) return
    const el = btnRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)
    const dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)
    rawX.set(Math.max(-1, Math.min(1, dx)) * pull)
    rawY.set(Math.max(-1, Math.min(1, dy)) * pull)
  }

  const handleLeave = () => {
    rawX.set(0)
    rawY.set(0)
  }

  return (
    <motion.button
      ref={btnRef}
      type={type}
      style={{ x: prefersReducedMotion ? 0 : x, y: prefersReducedMotion ? 0 : y, ...style }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      onClick={onClick}
      className={cn(className)}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </motion.button>
  )
}
