import { useState } from 'react'
import { matchPath, useLocation } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** "New version — Reload". Never reloads by itself: the player taps Reload. */
export function UpdateBar({ needRefresh, onReload, onDismiss }: {
  needRefresh: boolean
  onReload: () => void
  onDismiss: () => void
}) {
  if (!needRefresh) return null
  return (
    <div role="status" className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-chalk px-4 py-3 text-court shadow-lg">
      <p className="min-w-0 flex-1 text-sm font-bold">New version of PICKLE is ready.</p>
      <button className="btn btn-ghost min-h-9 px-3 text-xs text-court" onClick={onDismiss}>Later</button>
      <button className="btn btn-primary min-h-9 px-3 text-xs" onClick={onReload}>Reload</button>
    </div>
  )
}

/** Registers the service worker; shows the bar except while scoring a match. */
export function PwaUpdate() {
  const { pathname } = useLocation()
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW()
  const [dismissed, setDismissed] = useState(false)
  const scoring = !!matchPath('/matches/:id/score', pathname)
  return (
    <UpdateBar
      needRefresh={needRefresh && !dismissed && !scoring}
      onReload={() => void updateServiceWorker(true)}
      onDismiss={() => { setDismissed(true); setNeedRefresh(false) }}
    />
  )
}
