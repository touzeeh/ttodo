import { motion, useReducedMotion } from 'motion/react'
import { cn } from '../lib/cn'
import type { AutomaticUnitStatus } from '../lib/revision-schedule'
import { useTrackerStore } from '../store/useTrackerStore'

interface StatusBadgeProps {
  status: AutomaticUnitStatus
  label: string
  className?: string
}

const LIGHT_STYLES: Record<AutomaticUnitStatus, string> = {
  'not-started': 'border-[#CBD5E1] bg-[#EDF1F7] text-[#3B4B66]',
  weak: 'border-[#E4A5B5] bg-[#FBECEF] text-[#8A223D]',
  ok: 'border-[#A8C6EE] bg-[#E7F0FC] text-[#1D4B8F]',
  strong: 'border-[#96D5B4] bg-[#E2F5EB] text-[#126038]',
}

const DARK_STYLES: Record<AutomaticUnitStatus, string> = {
  'not-started': 'border-slate-600/70 bg-slate-800/75 text-slate-300',
  weak: 'border-rose-500/45 bg-rose-950/60 text-rose-200',
  ok: 'border-sky-400/45 bg-sky-950/60 text-sky-200',
  strong: 'border-emerald-400/45 bg-emerald-950/60 text-emerald-200',
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const prefersReducedMotion = useReducedMotion()
  const theme = useTrackerStore((s) => s.theme)
  const styles = theme === 'dark' ? DARK_STYLES : LIGHT_STYLES

  return (
    <motion.span
      key={status}
      initial={prefersReducedMotion ? false : { scale: 0.9, opacity: 0.7 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { type: 'spring', stiffness: 420, damping: 26 }
      }
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors duration-200',
        styles[status],
        className,
      )}
    >
      {label}
    </motion.span>
  )
}
