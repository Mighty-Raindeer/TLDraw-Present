import { Component, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}
interface State {
  error: Error | null
}

/** Catches render/runtime errors (e.g. a corrupt loaded presentation) with a reset path. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="error-boundary">
          <h2>Something went wrong</h2>
          <pre>{this.state.error.message}</pre>
          <button onClick={() => this.setState({ error: null })}>Try again</button>
          <button
            onClick={() => {
              localStorage.removeItem('tldraw-present:presentation')
              location.reload()
            }}
          >
            Reset presentation data and reload
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
