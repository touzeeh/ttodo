import confetti from 'canvas-confetti'

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Fires a localized burst of confetti from an element's viewport coordinates
 * in the subject's accent colour. No-op when prefers-reduced-motion is active.
 */
export function burstConfettiFromElement(
  el: HTMLElement | null,
  accentColor: string,
): void {
  if (prefersReducedMotion() || typeof window === 'undefined') return

  let origin = { x: 0.5, y: 0.35 }
  if (el) {
    const rect = el.getBoundingClientRect()
    origin = {
      x: Math.max(0.05, Math.min(0.95, (rect.left + rect.width / 2) / Math.max(1, window.innerWidth))),
      y: Math.max(0.05, Math.min(0.95, (rect.top + rect.height / 2) / Math.max(1, window.innerHeight))),
    }
  }

  void confetti({
    particleCount: 28,
    spread: 62,
    startVelocity: 26,
    decay: 0.91,
    scalar: 0.85,
    ticks: 90,
    origin,
    colors: [accentColor, '#3dfc8a', '#fd9432', '#e6f0ea', '#1f8a4c'],
    disableForReducedMotion: true,
    zIndex: 60,
  })
}

export function burstCelebration(accentColor: string): void {
  if (prefersReducedMotion() || typeof window === 'undefined') return
  void confetti({
    particleCount: 54,
    spread: 78,
    startVelocity: 32,
    decay: 0.9,
    scalar: 0.95,
    origin: { x: 0.5, y: 0.28 },
    colors: [accentColor, '#3dfc8a', '#fd9432', '#e6f0ea', '#1f8a4c'],
    disableForReducedMotion: true,
    zIndex: 60,
  })
}
