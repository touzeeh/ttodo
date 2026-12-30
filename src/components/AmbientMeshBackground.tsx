import { useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { useEffect } from 'react'

/**
 * Faint GPU-composited dynamic mesh gradient background that subtly tracks
 * pointer position and scroll depth. Static under prefers-reduced-motion.
 */
export function AmbientMeshBackground() {
  const prefersReducedMotion = useReducedMotion()
  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const rawScroll = useMotionValue(0)

  const x = useSpring(rawX, { stiffness: 36, damping: 24, mass: 1.4 })
  const y = useSpring(rawY, { stiffness: 36, damping: 24, mass: 1.4 })
  const sy = useSpring(rawScroll, { stiffness: 45, damping: 28, mass: 1.2 })

  useEffect(() => {
    if (prefersReducedMotion || typeof window === 'undefined') return
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 48
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 36
      rawX.set(nx)
      rawY.set(ny)
    }
    const onScroll = () => {
      rawScroll.set(Math.min(120, window.scrollY * 0.08))
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('scroll', onScroll)
    }
  }, [prefersReducedMotion, rawScroll, rawX, rawY])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div
        className="mesh-orb-a absolute -left-[12%] -top-[18%] h-[58vh] w-[58vw] rounded-full blur-[90px] will-change-transform"
        style={{ background: 'var(--mesh-a)' }}
      />
      <div
        className="mesh-orb-b absolute -right-[10%] top-[6%] h-[52vh] w-[48vw] rounded-full blur-[100px] will-change-transform"
        style={{ background: 'var(--mesh-b)' }}
      />
      <div
        className="mesh-orb-c absolute -bottom-[14%] left-[18%] h-[48vh] w-[52vw] rounded-full blur-[96px] will-change-transform"
        style={{ background: 'var(--mesh-c)' }}
      />
      <div
        className="mesh-orb-a absolute bottom-[18%] right-[12%] h-[36vh] w-[36vw] rounded-full blur-[92px] will-change-transform"
        style={{ background: 'var(--mesh-d)', animationDelay: '-9s' }}
      />
      {!prefersReducedMotion && (
        <MeshTracker x={x} y={y} sy={sy} />
      )}
    </div>
  )
}

function MeshTracker({
  x,
  y,
  sy,
}: {
  x: ReturnType<typeof useSpring>
  y: ReturnType<typeof useSpring>
  sy: ReturnType<typeof useSpring>
}) {
  useEffect(() => {
    const el = document.getElementById('mesh-orb-track')
    if (!el) return
    const update = () => {
      el.style.transform = `translate3d(${x.get().toFixed(1)}px, ${(y.get() + sy.get()).toFixed(1)}px, 0)`
    }
    const u1 = x.on('change', update)
    const u2 = y.on('change', update)
    const u3 = sy.on('change', update)
    return () => {
      u1()
      u2()
      u3()
    }
  }, [sy, x, y])

  return (
    <div
      id="mesh-orb-track"
      className="absolute left-1/2 top-1/3 h-[42vh] w-[44vw] -translate-x-1/2 rounded-full opacity-75 blur-[110px] will-change-transform"
      style={{ background: 'var(--mesh-a)' }}
    />
  )
}
