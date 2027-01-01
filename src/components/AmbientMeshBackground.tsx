import { useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { useEffect, useRef } from 'react'

/**
 * Subtle neon-green (#3dfc8a) and tactical-amber (#fd9432) ambient glow field
 * drifting smoothly with pointer & scroll depth over the 44px tactical grid.
 */
export function AmbientMeshBackground() {
  const prefersReducedMotion = useReducedMotion()
  const trackRef = useRef<HTMLDivElement>(null)
  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const rawScroll = useMotionValue(0)

  const x = useSpring(rawX, { stiffness: 32, damping: 24, mass: 1.5 })
  const y = useSpring(rawY, { stiffness: 32, damping: 24, mass: 1.5 })
  const sy = useSpring(rawScroll, { stiffness: 40, damping: 28, mass: 1.3 })

  useEffect(() => {
    if (prefersReducedMotion || typeof window === 'undefined') return
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      rawX.set((e.clientX / Math.max(1, window.innerWidth) - 0.5) * 48)
      rawY.set((e.clientY / Math.max(1, window.innerHeight) - 0.5) * 36)
    }
    const onScroll = () => {
      rawScroll.set(Math.min(120, window.scrollY * 0.08))
    }
    const update = () => {
      if (!trackRef.current) return
      trackRef.current.style.transform = `translate3d(${x.get().toFixed(1)}px, ${(y.get() + sy.get()).toFixed(1)}px, 0)`
    }
    const u1 = x.on('change', update)
    const u2 = y.on('change', update)
    const u3 = sy.on('change', update)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      u1()
      u2()
      u3()
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('scroll', onScroll)
    }
  }, [prefersReducedMotion, rawScroll, rawX, rawY, sy, x, y])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div
        className="mesh-orb-b absolute -right-[10%] -top-[16%] h-[58vh] w-[54vw] rounded-full blur-[120px] will-change-transform"
        style={{ background: 'rgba(61, 252, 138, 0.085)' }}
      />
      <div
        className="mesh-orb-a absolute -left-[12%] top-[28%] h-[46vh] w-[42vw] rounded-full blur-[120px] will-change-transform"
        style={{ background: 'rgba(253, 148, 50, 0.065)' }}
      />
      <div
        className="mesh-orb-c absolute -bottom-[16%] right-[12%] h-[42vh] w-[46vw] rounded-full blur-[130px] will-change-transform"
        style={{ background: 'rgba(61, 252, 138, 0.045)' }}
      />
      {!prefersReducedMotion && (
        <div
          ref={trackRef}
          className="absolute left-1/2 top-1/3 h-[38vh] w-[40vw] -translate-x-1/2 rounded-full opacity-80 blur-[130px] will-change-transform"
          style={{ background: 'rgba(61, 252, 138, 0.065)' }}
        />
      )}
    </div>
  )
}
