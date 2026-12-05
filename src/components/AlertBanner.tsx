import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

interface InAppAlert { title: string; body: string; url: string }
const SHOW_MS = 10_000

/**
 * A turn alert that arrived while PICKLE is open on screen (M7): the service
 * worker (public/push-sw.js) posts it here instead of showing a phone notification.
 */
export function AlertBanner() {
  const [alert, setAlert] = useState<InAppAlert | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : null
    if (!sw) return
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { type?: string } & Partial<InAppAlert>
      if (d?.type === 'pickle-alert') setAlert({ title: d.title ?? 'PICKLE', body: d.body ?? '', url: d.url ?? '/home' })
    }
    sw.addEventListener('message', onMessage)
    return () => sw.removeEventListener('message', onMessage)
  }, [])

  useEffect(() => {
    if (!alert) return
    const t = setTimeout(() => setAlert(null), SHOW_MS)
    return () => clearTimeout(t)
  }, [alert])

  if (!alert) return null
  return (
    <div role="status" className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-ball py-2 pr-2 pl-4 text-court shadow-lg">
      <button className="min-h-11 min-w-0 flex-1 text-left" onClick={() => { setAlert(null); navigate(alert.url) }}>
        <span className="block text-sm font-extrabold">{alert.title}</span>
        {alert.body && <span className="block truncate text-sm">{alert.body}</span>}
      </button>
      <button aria-label="Dismiss" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-ball-deep" onClick={() => setAlert(null)}>
        <X className="size-5" aria-hidden />
      </button>
    </div>
  )
}
