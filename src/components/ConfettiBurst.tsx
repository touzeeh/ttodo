import { useEffect } from 'react'
import { burstCelebration } from '../lib/confetti'

interface ConfettiBurstProps {
  nonce: number
  accentColor: string
  onComplete?: () => void
}

export function ConfettiBurst({ nonce, accentColor, onComplete }: ConfettiBurstProps) {
  useEffect(() => {
    if (!nonce) return
    burstCelebration(accentColor)
    const timer = window.setTimeout(() => onComplete?.(), 350)
    return () => window.clearTimeout(timer)
  }, [nonce, accentColor, onComplete])

  return null
}
