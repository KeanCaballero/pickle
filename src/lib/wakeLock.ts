import { useEffect } from 'react'

interface Sentinel { release(): Promise<void> }
type WakeLockApi = { request(type: 'screen'): Promise<Sentinel> }

/**
 * Keep the screen on while `active` (the score screen). Browsers drop the lock
 * when the app goes to the background, so ask again when it's visible. A missing
 * API or a refusal (low battery) is ignored: scoring works without it.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    const api = (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock
    if (!active || !api) return
    let sentinel: Sentinel | null = null
    let stopped = false
    const acquire = () => {
      if (document.visibilityState !== 'visible') return
      api.request('screen').then(
        (s) => {
          if (stopped) void s.release().catch(() => {})
          else sentinel = s
        },
        () => {},
      )
    }
    acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', acquire)
      void sentinel?.release().catch(() => {})
    }
  }, [active])
}
