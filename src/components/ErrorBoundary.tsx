import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Home, RefreshCw } from 'lucide-react'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  message: string
}

async function clearStaleCachesAndReload(): Promise<void> {
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys()
      await Promise.all(keys.map((k) => window.caches.delete(k)))
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations()
      await Promise.all(regs.map((r) => r.update()))
    }
  } catch {
    // ignore cleanup errors
  }
  window.location.reload()
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error interrupted loading.',
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('T TO DO render error:', error, info.componentStack)
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children

    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-12">
        <div className="glass-surface relative overflow-hidden rounded-2xl p-6 sm:p-8">
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-ink" />
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
            Something interrupted loading
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Your saved study progress is completely safe in browser storage and cloud sync.
            Reloading clears any stale cached files.
          </p>
          <p className="mt-3 rounded-xl border border-line bg-surface-subtle px-3 py-2 font-mono text-xs text-ink-muted break-words">
            {this.state.message}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void clearStaleCachesAndReload()}
              className="btn-press inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-white hover:opacity-92"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Reload fresh copy
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = '/'
              }}
              className="btn-press inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line-strong bg-white px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
            >
              <Home className="size-4" aria-hidden="true" />
              Go home
            </button>
          </div>
        </div>
      </main>
    )
  }
}
