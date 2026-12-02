import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ScreenCard } from './ScreenCard'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

// React error boundaries must be class components - there's no hook
// equivalent. Catches render/lifecycle errors anywhere below it in the
// tree that would otherwise unmount the whole app into a blank white
// window with no UI left to recover from. Async errors (a rejected
// promise, a setTimeout callback) don't trigger this at all - those are
// handled separately, case by case, with toasts instead (see App.tsx's
// showToast), since they don't actually take the UI down the way a render
// error does.
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Renderer error boundary caught:', error, info.componentStack)
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <ScreenCard title="Something went wrong">
          <p className="form-error">{this.state.error.message}</p>
          <p className="screen-card-text">
            Your notes are safe - the app saves as you type, and reloading will offer to restore
            anything typed since the last save.
          </p>
          <div className="screen-card-actions">
            <button className="button-primary" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        </ScreenCard>
      )
    }
    return this.props.children
  }
}
