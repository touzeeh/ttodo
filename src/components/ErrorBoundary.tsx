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
        <div className="hud hud-flag p-6 sm:p-8">
          <p className="label-flag">System Fault</p>
          <h1 className="mt-1 font-display text-2xl font-bold uppercase tracking-[0.04em] text-[#e6f0ea]">
            Something interrupted loading
          </h1>
          <p className="mt-2 font-mono text-xs leading-relaxed text-[#90a299]">
            Your saved study progress is safe in browser storage and cloud sync.
            Reloading clears any stale cached files.
          </p>
          <p className="mt-3 border border-[#223029] bg-[#080c0a] px-3 py-2 font-mono text-xs text-[#fd9432] break-words">
            {this.state.message}
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => void clearStaleCachesAndReload()}
              className="btn-primary min-h-[44px]"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Reload fresh copy
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = '/'
              }}
              className="btn-ghost min-h-[44px]"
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
