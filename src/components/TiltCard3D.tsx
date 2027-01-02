import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

interface TiltCard3DProps {
  children: ReactNode
  accentColor?: string
  className?: string
  maxTilt?: number
}

/**
 * Simplified wrapper kept for API compatibility across cards — clean flat
 * hover transitions without disorienting 3D skew or specular glare.
 */
export function TiltCard3D({ children, className }: TiltCard3DProps) {
  return <div className={cn('relative h-full', className)}>{children}</div>
}
