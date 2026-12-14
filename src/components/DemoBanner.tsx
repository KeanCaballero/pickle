import { TriangleAlert } from 'lucide-react'
import { isDemoMode } from '../lib/env'

export function DemoBanner() {
  if (!isDemoMode) return null
  return (
    <p role="note" className="flex min-h-8 items-center justify-center gap-1.5 border-b border-line bg-raised px-4 text-center text-[0.8125rem] font-semibold text-text">
      <TriangleAlert className="size-4 shrink-0 text-live" aria-hidden />
      Demo mode — data stays on this device, login is not secure
    </p>
  )
}
