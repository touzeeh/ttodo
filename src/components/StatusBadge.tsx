import { cn } from '../lib/cn'
import type { AutomaticUnitStatus } from '../lib/revision-schedule'

interface StatusBadgeProps {
  status: AutomaticUnitStatus
  label: string
  className?: string
}

const DOT_COLORS: Record<AutomaticUnitStatus, string> = {
  'not-started': '#385046',
  weak: '#ff4d5a',
  ok: '#fd9432',
  strong: '#3dfc8a',
}

const TEXT_COLORS: Record<AutomaticUnitStatus, string> = {
  'not-started': 'text-[#90a299]',
  weak: 'text-[#ff8e96]',
  ok: 'text-[#fd9432]',
  strong: 'text-[#3dfc8a]',
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-mono text-[11px] font-semibold uppercase tracking-wider',
        TEXT_COLORS[status],
        className,
      )}
    >
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: DOT_COLORS[status] }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  )
}
