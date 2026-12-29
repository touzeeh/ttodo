import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { RollingNumber } from './RollingNumber'

interface ElectricFireTotalBarProps {
  /** Overall exam-ready percentage 0..100. */
  value: number
  doneTicks: number
  totalTicks: number
  averageRecallToday: number | null
}

interface SparkParticle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

function pseudoNoise(x: number, t: number): number {
  return (
    Math.sin(x * 0.095 + t * 11.4) * 0.5 +
    Math.sin(x * 0.23 - t * 19.7) * 0.32 +
    Math.sin(x * 0.51 + t * 31.1) * 0.18
  )
}

function drawElectricFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progressFraction: number,
  timeSec: number,
  surge: number,
  sparks: SparkParticle[],
  staticMode: boolean,
) {
  ctx.clearRect(0, 0, width, height)

  const cy = height / 2
  const insetX = 6
  const usableW = Math.max(1, width - insetX * 2)
  const tipX = insetX + usableW * Math.max(0, Math.min(1, progressFraction))
  const hasFill = progressFraction > 0.002

  // Deep dark recessed bed
  ctx.fillStyle = '#060403'
  ctx.fillRect(0, 0, width, height)

  if (!hasFill) {
    // Small pilot ember at left origin when 0%
    const pilotGrad = ctx.createRadialGradient(insetX + 2, cy, 0, insetX + 2, cy, 14)
    pilotGrad.addColorStop(0, 'rgba(255, 224, 150, 0.72)')
    pilotGrad.addColorStop(0.45, 'rgba(255, 118, 18, 0.32)')
    pilotGrad.addColorStop(1, 'rgba(255, 90, 0, 0)')
    ctx.fillStyle = pilotGrad
    ctx.beginPath()
    ctx.arc(insetX + 2, cy, 14, 0, Math.PI * 2)
    ctx.fill()
    return
  }

  // Soft warm ambient halo behind the live filament
  const tailFadeEnd = Math.min(width, tipX + 34)
  const bedGrad = ctx.createLinearGradient(0, cy, tailFadeEnd, cy)
  const boost = 1 + surge * 0.55
  bedGrad.addColorStop(0, `rgba(255, 108, 12, ${Math.min(0.42, 0.24 * boost)})`)
  bedGrad.addColorStop(
    Math.min(0.95, Math.max(0.05, tipX / Math.max(1, tailFadeEnd))),
    `rgba(255, 148, 36, ${Math.min(0.5, 0.28 * boost)})`,
  )
  bedGrad.addColorStop(1, 'rgba(255, 90, 0, 0)')
  ctx.fillStyle = bedGrad
  ctx.fillRect(0, 0, tailFadeEnd, height)

  // Quantize time slightly for authentic electric crackle feel (smooth under reduced motion)
  const crackleT = staticMode ? 1.4 : timeSec * 1.45
  const segCount = Math.max(14, Math.min(84, Math.floor((tipX - insetX) / 5)))
  const baseAmp = (height * 0.14 + surge * height * 0.12) * (staticMode ? 0.85 : 1)

  // Helper to construct a jagged polyline from insetX -> tipX
  const traceArc = (
    offsetSeed: number,
    ampScale: number,
    driftY = 0,
    endTrim = 0,
  ) => {
    const endX = Math.max(insetX + 2, tipX - endTrim)
    ctx.beginPath()
    for (let i = 0; i <= segCount; i += 1) {
      const f = i / segCount
      const x = insetX + (endX - insetX) * f
      const edgeTaper = Math.sin(Math.min(1, f * 4.5) * (Math.PI / 2)) * (1 - Math.pow(f, 3) * 0.35)
      const jitter = pseudoNoise(x + offsetSeed * 37, crackleT + offsetSeed * 2.13)
      const micro = staticMode
        ? 0
        : Math.sin(f * 31 + crackleT * 27 + offsetSeed * 9) * 0.22
      const y = cy + driftY + (jitter + micro) * baseAmp * ampScale * edgeTaper
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
  }

  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // 1) Wide fiery outer wisps
  ctx.shadowColor = 'rgba(255, 102, 0, 0.9)'
  ctx.shadowBlur = 16 + surge * 10
  ctx.strokeStyle = `rgba(255, 98, 10, ${0.42 + surge * 0.22})`
  ctx.lineWidth = 4.6 + surge * 1.8
  traceArc(1.1, 1.35, 1.5, 4)
  ctx.stroke()

  // 2) Secondary crackling orange tendril
  ctx.shadowBlur = 10 + surge * 6
  ctx.strokeStyle = `rgba(255, 162, 48, ${0.65 + surge * 0.2})`
  ctx.lineWidth = 2.4 + surge * 1.0
  traceArc(3.7, 1.55, -1.2, 2)
  ctx.stroke()

  // 3) Third thin arc for organic complexity
  ctx.shadowBlur = 6
  ctx.strokeStyle = 'rgba(255, 130, 28, 0.55)'
  ctx.lineWidth = 1.35
  traceArc(7.3, 1.9, 0.5, 6)
  ctx.stroke()

  // 4) Primary bright plasma core (gold-orange)
  ctx.shadowColor = 'rgba(255, 175, 55, 0.95)'
  ctx.shadowBlur = 12 + surge * 10
  ctx.strokeStyle = '#FFAE38'
  ctx.lineWidth = 3.1 + surge * 1.4
  traceArc(0.2, 0.95, 0, 0)
  ctx.stroke()

  // 5) White-hot inner filament core
  ctx.shadowColor = 'rgba(255, 240, 200, 0.95)'
  ctx.shadowBlur = 5 + surge * 5
  ctx.strokeStyle = '#FFF7E2'
  ctx.lineWidth = 1.45 + surge * 0.85
  traceArc(0.2, 0.95, 0, 1)
  ctx.stroke()

  // 6) Surge pulse wave traveling to tip on tick
  if (surge > 0.05 && !staticMode) {
    const waveX = insetX + (tipX - insetX) * (1 - surge)
    const waveGrad = ctx.createRadialGradient(waveX, cy, 0, waveX, cy, 34)
    waveGrad.addColorStop(0, `rgba(255, 252, 235, ${surge * 0.85})`)
    waveGrad.addColorStop(0.5, `rgba(255, 148, 36, ${surge * 0.4})`)
    waveGrad.addColorStop(1, 'rgba(255, 110, 0, 0)')
    ctx.fillStyle = waveGrad
    ctx.beginPath()
    ctx.arc(waveX, cy, 34, 0, Math.PI * 2)
    ctx.fill()
  }

  // 7) Bright feathered plasma head at tipX
  const tipGlowR = 16 + surge * 11
  const tipGrad = ctx.createRadialGradient(tipX, cy, 0, tipX, cy, tipGlowR)
  tipGrad.addColorStop(0, 'rgba(255, 250, 232, 0.9)')
  tipGrad.addColorStop(0.32, 'rgba(255, 168, 52, 0.55)')
  tipGrad.addColorStop(0.7, 'rgba(255, 92, 0, 0.2)')
  tipGrad.addColorStop(1, 'rgba(255, 70, 0, 0)')
  ctx.shadowBlur = 0
  ctx.fillStyle = tipGrad
  ctx.beginPath()
  ctx.arc(tipX, cy, tipGlowR, 0, Math.PI * 2)
  ctx.fill()

  // 8) Small sparks near tip (skipped in reduced-motion loop; a few static embers shown)
  if (staticMode) {
    const fixedSparks: ReadonlyArray<[number, number, number]> = [
      [tipX + 6, cy - 6, 1.4],
      [tipX + 12, cy + 4, 1.1],
      [tipX - 5, cy - 8, 1.2],
      [tipX + 18, cy - 2, 0.9],
      [tipX - 14, cy + 7, 1.1],
    ]
    for (const [sx, sy, sr] of fixedSparks) {
      if (sx > width - 3 || sx < 3) continue
      ctx.fillStyle = 'rgba(255, 212, 128, 0.85)'
      ctx.beginPath()
      ctx.arc(sx, sy, sr, 0, Math.PI * 2)
      ctx.fill()
    }
  } else {
    for (const s of sparks) {
      const alpha = Math.max(0, 1 - s.life / s.maxLife)
      ctx.fillStyle =
        alpha > 0.6
          ? `rgba(255, 246, 212, ${alpha})`
          : `rgba(255, 148, 38, ${alpha * 0.95})`
      ctx.beginPath()
      ctx.arc(s.x, s.y, s.size * (0.45 + alpha * 0.55), 0, Math.PI * 2)
      ctx.fill()
    }
  }

  ctx.restore()
}

export function ElectricFireTotalBar({
  value,
  doneTicks,
  totalTicks,
  averageRecallToday,
}: ElectricFireTotalBarProps) {
  const prefersReducedMotion = useReducedMotion()
  const safeTarget = clampPercent(value)

  const panelRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const targetRef = useRef(safeTarget)
  const displayFracRef = useRef(prefersReducedMotion ? safeTarget / 100 : 0)
  const surgeRef = useRef(0)
  const sparksRef = useRef<SparkParticle[]>([])
  const sizeRef = useRef({ width: 0, height: 36 })
  const prevValueRef = useRef(safeTarget)
  const visibleRef = useRef(true)
  const tabActiveRef = useRef(
    typeof document !== 'undefined' ? !document.hidden : true,
  )

  const [deltaEvent, setDeltaEvent] = useState<{
    amount: number
    nonce: number
  } | null>(null)
  const deltaNonceRef = useRef(0)

  useEffect(() => {
    targetRef.current = safeTarget
    if (prefersReducedMotion) {
      displayFracRef.current = safeTarget / 100
    }
  }, [safeTarget, prefersReducedMotion])

  // Detect tick increases (including synced updates from another tab!)
  useEffect(() => {
    const prev = prevValueRef.current
    if (safeTarget > prev) {
      const diff = Math.round(safeTarget - prev)
      if (!prefersReducedMotion) {
        surgeRef.current = 1
        // Emit burst of crisp sparks right at the tip
        const { width, height } = sizeRef.current
        const tipX = 6 + Math.max(1, width - 12) * displayFracRef.current
        const cy = height / 2
        for (let i = 0; i < 14; i += 1) {
          sparksRef.current.push({
            x: tipX + (Math.random() - 0.5) * 8,
            y: cy + (Math.random() - 0.5) * 8,
            vx: 16 + Math.random() * 58,
            vy: (Math.random() - 0.5) * 44,
            life: 0,
            maxLife: 0.35 + Math.random() * 0.45,
            size: 1 + Math.random() * 1.4,
          })
        }
      }
      if (diff > 0) {
        deltaNonceRef.current += 1
        setDeltaEvent({ amount: diff, nonce: deltaNonceRef.current })
      }
    }
    prevValueRef.current = safeTarget
  }, [safeTarget, prefersReducedMotion])

  useEffect(() => {
    if (!deltaEvent) return
    const t = window.setTimeout(() => setDeltaEvent(null), 1350)
    return () => window.clearTimeout(t)
  }, [deltaEvent])

  useEffect(() => {
    const canvas = canvasRef.current
    const track = trackRef.current
    if (!canvas || !track) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const syncCanvasSize = () => {
      const rect = track.getBoundingClientRect()
      const w = Math.max(1, Math.floor(rect.width))
      const h = Math.max(1, Math.floor(rect.height))
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      sizeRef.current = { width: w, height: h }
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (prefersReducedMotion) {
        drawElectricFrame(ctx, w, h, targetRef.current / 100, 0, 0, [], true)
      }
    }

    syncCanvasSize()
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(syncCanvasSize)
        : null
    ro?.observe(track)

    if (prefersReducedMotion) {
      drawElectricFrame(
        ctx,
        sizeRef.current.width,
        sizeRef.current.height,
        targetRef.current / 100,
        0,
        0,
        [],
        true,
      )
      return () => ro?.disconnect()
    }

    let rafId = 0
    let lastTs = performance.now()
    let elapsed = 0
    let spawnAcc = 0

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000))
      lastTs = now

      if (!visibleRef.current || !tabActiveRef.current) {
        rafId = 0
        return
      }

      elapsed += dt
      const { width, height } = sizeRef.current

      // Smooth damped catch-up toward target %
      const targetFrac = targetRef.current / 100
      const easeSpeed = 1 - Math.exp(-dt * 8.5)
      displayFracRef.current += (targetFrac - displayFracRef.current) * easeSpeed
      if (Math.abs(targetFrac - displayFracRef.current) < 0.0004) {
        displayFracRef.current = targetFrac
      }

      // Decay tick surge cleanly
      if (surgeRef.current > 0) {
        surgeRef.current = Math.max(0, surgeRef.current - dt * 1.75)
      }

      // Emit gentle ambient sparks at tip
      const sparks = sparksRef.current
      if (displayFracRef.current > 0.005) {
        spawnAcc += dt * (11 + surgeRef.current * 24)
        const tipX = 6 + Math.max(1, width - 12) * displayFracRef.current
        const cy = height / 2
        while (spawnAcc >= 1 && sparks.length < 34) {
          spawnAcc -= 1
          sparks.push({
            x: tipX + (Math.random() - 0.5) * 6,
            y: cy + (Math.random() - 0.5) * 6,
            vx: -10 + Math.random() * 44,
            vy: (Math.random() - 0.5) * 32,
            life: 0,
            maxLife: 0.35 + Math.random() * 0.55,
            size: 0.8 + Math.random() * 1.15,
          })
        }
      }

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i]
        s.life += dt
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1)
          continue
        }
        s.x += s.vx * dt
        s.y += s.vy * dt
        s.vx *= 1 - dt * 2.2
        s.vy *= 1 - dt * 2.2
      }

      drawElectricFrame(
        ctx,
        width,
        height,
        displayFracRef.current,
        elapsed,
        surgeRef.current,
        sparks,
        false,
      )
      rafId = requestAnimationFrame(loop)
    }

    const startIfReady = () => {
      if (!rafId && visibleRef.current && tabActiveRef.current) {
        lastTs = performance.now()
        rafId = requestAnimationFrame(loop)
      }
    }

    const io =
      typeof IntersectionObserver !== 'undefined' && panelRef.current
        ? new IntersectionObserver(
            (entries) => {
              visibleRef.current = entries[0]?.isIntersecting ?? true
              startIfReady()
            },
            { threshold: 0.05 },
          )
        : null
    if (io && panelRef.current) io.observe(panelRef.current)

    const onVis = () => {
      tabActiveRef.current = !document.hidden
      startIfReady()
    }
    document.addEventListener('visibilitychange', onVis)

    startIfReady()

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      ro?.disconnect()
      io?.disconnect()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [prefersReducedMotion])

  const wholeValue = Math.round(safeTarget)
  const wholeRecall =
    averageRecallToday !== null ? Math.round(averageRecallToday) : null

  return (
    <div ref={panelRef} className="w-full">
      {/* Dark electric-fire panel in BOTH light and dark themes (glow & loop allowed here only) */}
      <div
        className="relative overflow-hidden rounded-2xl border px-4 py-3 sm:px-6 sm:py-3.5"
        style={{
          backgroundColor: 'var(--fire-panel-bg)',
          borderColor: 'var(--fire-panel-border)',
          backgroundImage:
            'radial-gradient(ellipse 68% 90% at 32% 60%, rgba(255, 110, 12, 0.14), transparent 72%)',
        }}
      >
        <div className="flex flex-col items-center">
          <div className="flex items-center justify-center gap-2">
            <span className="text-xs font-medium text-[var(--fire-text-muted)]">
              Total exam ready
            </span>
          </div>

          <div className="relative mt-0.5 flex items-baseline justify-center">
            <RollingNumber
              value={wholeValue}
              suffix="%"
              className="font-numeric text-[36px] font-bold leading-none tracking-tight sm:text-[42px]"
              style={{
                color: 'var(--fire-text)',
                textShadow:
                  '0 0 12px rgba(255, 146, 28, 0.72), 0 0 28px rgba(255, 92, 0, 0.36)',
              }}
            />

            <AnimatePresence>
              {deltaEvent && (
                <motion.span
                  key={deltaEvent.nonce}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 0, y: 6, scale: 0.9 }
                  }
                  animate={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: [0, 1, 1, 0], y: -12, scale: 1 }
                  }
                  exit={{ opacity: 0 }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 1.25, ease: [0.22, 1, 0.36, 1] }
                  }
                  className="pointer-events-none absolute left-full ml-2 whitespace-nowrap font-numeric text-sm font-bold tabular-nums sm:text-base"
                  style={{
                    color: 'var(--fire-core)',
                    textShadow: '0 0 10px rgba(255, 148, 36, 0.9)',
                  }}
                >
                  +{deltaEvent.amount}%
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          {/* Thin orange-framed track with live canvas filament */}
          <div
            ref={trackRef}
            role="progressbar"
            aria-label="Total exam ready"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={wholeValue}
            aria-valuetext={`${wholeValue}%`}
            className="relative mt-2 h-[30px] w-full overflow-hidden rounded-[3px] sm:h-[34px]"
            style={{
              backgroundColor: 'var(--fire-track-bg)',
              border: '1.5px solid var(--fire-frame)',
              boxShadow:
                '0 0 12px rgba(232, 122, 31, 0.28), inset 0 0 12px rgba(0, 0, 0, 0.9)',
            }}
          >
            <canvas
              ref={canvasRef}
              className="block h-full w-full"
              aria-hidden="true"
            />
          </div>

          <p className="mt-1.5 text-xs font-medium text-[var(--fire-text-muted)] tabular-nums">
            {doneTicks} of {totalTicks} ticks
          </p>
        </div>
      </div>

      {/* Daily average recall line directly beneath panel */}
      <p className="mt-1.5 text-center text-xs font-medium text-ink-muted tabular-nums">
        {wholeRecall !== null
          ? `Average recall today: ${wholeRecall}% (estimate)`
          : 'Average recall today: — (no units studied yet)'}
      </p>
    </div>
  )
}
