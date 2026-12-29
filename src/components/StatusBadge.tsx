import { cn } from '../lib/cn'
import type { AutomaticUnitStatus } from '../lib/revision-schedule'

interface StatusBadgeProps {
  status: AutomaticUnitStatus
  label: string
  className?: string
}

const STYLES: Record<AutomaticUnitStatus, string> = {
  'not-started': 'border-[#CBD5E1] bg-[#EDF1F7] text-[#3B4B66]',
  weak: 'border-[#E4A5B5] bg-[#FBECEF] text-[#8A223D]',
  ok: 'border-[#A8C6EE] bg-[#E7F0FC] text-[#1D4B8F]',
  strong: 'border-[#96D5B4] bg-[#E2F5EB] text-[#126038]',
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        STYLES[status],
        className,
      )}
    >
      {label}
    </span>
  )
}
