import { useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { useEffect, useRef } from 'react'

interface RollingNumberProps {
  value: number
  decimals?: number
  suffix?: string
  prefix?: string
  className?: string
  style?: React.CSSProperties
}

export function RollingNumber({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
  className,
  style,
}: RollingNumberProps) {
  const prefersReducedMotion = useReducedMotion()
  const spanRef = useRef<HTMLSpanElement>(null)
  const motionVal = useMotionValue(value)
  const spring = useSpring(motionVal, {
    stiffness: 260,
    damping: 30,
    mass: 0.7,
  })

  useEffect(() => {
    if (prefersReducedMotion) {
      motionVal.jump(value)
      if (spanRef.current) {
        spanRef.current.textContent = `${prefix}${value.toFixed(decimals)}${suffix}`
      }
      return
    }
    motionVal.set(value)
  }, [value, decimals, prefix, suffix, prefersReducedMotion, motionVal])

  useEffect(() => {
    const unsubscribe = spring.on('change', (latest) => {
      if (spanRef.current) {
        spanRef.current.textContent = `${prefix}${latest.toFixed(decimals)}${suffix}`
      }
    })
    return unsubscribe
  }, [spring, decimals, prefix, suffix])

  return (
    <span ref={spanRef} className={className} style={style}>
      {prefix}
      {value.toFixed(decimals)}
      {suffix}
    </span>
  )
}
