'use client'

import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = {
  children: ReactNode
  fallback?: ReactNode
}

type State = {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary] Uncaught error:', error, info.componentStack)
  }

  handleReload() {
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback
      return (
        <div className="flex h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
          <p className="text-lg font-semibold text-stone-700">Something went wrong</p>
          {this.state.error && (
            <p className="text-sm text-stone-400">{this.state.error.message}</p>
          )}
          <button
            type="button"
            className="rounded-md bg-stone-800 px-4 py-2 text-sm text-white hover:bg-stone-700"
            onClick={this.handleReload}
          >
            Reload
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
