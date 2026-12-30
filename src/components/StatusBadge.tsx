import { cn } from '../lib/cn'
import type { AutomaticUnitStatus } from '../lib/revision-schedule'

interface StatusBadgeProps {
  status: AutomaticUnitStatus
  label: string
  className?: string
}

const DOT_COLORS: Record<AutomaticUnitStatus, string> = {
  'not-started': 'var(--line-strong)',
  weak: '#DC2626',
  ok: '#2563EB',
  strong: '#16A34A',
}

const TEXT_COLORS: Record<AutomaticUnitStatus, string> = {
  'not-started': 'text-ink-muted',
  weak: 'text-ink',
  ok: 'text-ink',
  strong: 'text-ink',
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium',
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
