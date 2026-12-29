import { RefreshCw, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-safe pointer-events-none"
    >
      <div className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-2 rounded-lg border border-line-strong bg-surface px-4 py-2 text-sm text-ink shadow-lg">
        <span className="min-w-0 flex-1 leading-snug">
          New version ready. Saved data stays untouched.
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => updateServiceWorker(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-ink px-3 text-sm font-medium text-[var(--ink-inverse)] transition-opacity hover:opacity-90 active:scale-[0.97]"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Update
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            aria-label="Dismiss update notification"
            className="inline-flex size-[44px] items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )
}
