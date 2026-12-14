import { CloudOff, RefreshCw, TriangleAlert } from 'lucide-react'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '../ui/Button'

type Props = { resetKey: string; onRetry?: () => void; children: ReactNode }

/**
 * Catches a screen that fails to load (offline, or old files after an update)
 * and offers a reload instead of a blank page. Clears when you move to another path.
 */
export class LoadError extends Component<Props, { failed: boolean; key: string }> {
  state = { failed: false, key: this.props.resetKey }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  static getDerivedStateFromProps(props: Props, state: { failed: boolean; key: string }) {
    return props.resetKey !== state.key ? { failed: false, key: props.resetKey } : null
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Screen failed to load', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false
    const Icon = offline ? CloudOff : TriangleAlert
    return (
      <div role="alert" className="mx-auto flex max-w-md flex-col items-center px-5 py-16 text-center">
        <Icon className="size-10 text-muted" aria-hidden />
        <h1 className="display mt-4 text-2xl">{offline ? "You're offline" : "Couldn't load this screen"}</h1>
        <p className="mt-2 text-muted">{offline ? 'Your games are saved and will sync.' : 'PICKLE may have just updated.'}</p>
        <Button className="mt-6" icon={RefreshCw} onClick={this.props.onRetry ?? (() => location.reload())}>Reload</Button>
      </div>
    )
  }
}
