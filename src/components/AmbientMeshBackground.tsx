import { useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { useEffect, useRef } from 'react'

/**
 * Ultra-slow, low-opacity ambient mesh gradient drift that reacts subtly to
 * pointer position and scroll depth. Disabled under prefers-reduced-motion.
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
      rawX.set((e.clientX / Math.max(1, window.innerWidth) - 0.5) * 44)
      rawY.set((e.clientY / Math.max(1, window.innerHeight) - 0.5) * 34)
    }
    const onScroll = () => {
      rawScroll.set(Math.min(110, window.scrollY * 0.08))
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
        className="mesh-orb-a absolute -left-[12%] -top-[18%] h-[58vh] w-[58vw] rounded-full blur-[96px] will-change-transform"
        style={{ background: 'var(--mesh-a)' }}
      />
      <div
        className="mesh-orb-b absolute -right-[10%] top-[6%] h-[52vh] w-[48vw] rounded-full blur-[104px] will-change-transform"
        style={{ background: 'var(--mesh-b)' }}
      />
      <div
        className="mesh-orb-c absolute -bottom-[14%] left-[18%] h-[48vh] w-[52vw] rounded-full blur-[100px] will-change-transform"
        style={{ background: 'var(--mesh-c)' }}
      />
      <div
        className="mesh-orb-a absolute bottom-[18%] right-[12%] h-[36vh] w-[36vw] rounded-full blur-[96px] will-change-transform"
        style={{ background: 'var(--mesh-d)', animationDelay: '-10s' }}
      />
      {!prefersReducedMotion && (
        <div
          ref={trackRef}
          className="absolute left-1/2 top-1/3 h-[42vh] w-[44vw] -translate-x-1/2 rounded-full opacity-70 blur-[110px] will-change-transform"
          style={{ background: 'var(--mesh-a)' }}
        />
      )}
    </div>
  )
}
