import { Component, type ErrorInfo, type ReactNode } from 'react'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Brand } from '@/components/Brand'

export class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Render error', error, info.componentStack)
  }

  render() {
    if (!this.state.hasError) return this.props.children

    return (
      <main className="grid min-h-dvh place-items-center bg-paper px-4">
        <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-7 text-center shadow-card">
          <Brand className="justify-center" />
          <div className="mx-auto mt-6 grid size-12 place-items-center rounded-xl bg-danger-soft text-danger">
            <TriangleAlert className="size-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-3xl">Something broke on screen.</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Your money is untouched. Reload the page to try again; if it keeps happening, the API health check
            will tell us whether the backend is reachable.
          </p>
          <Button className="mt-5" onClick={() => window.location.reload()}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Reload
          </Button>
        </div>
      </main>
    )
  }
}
