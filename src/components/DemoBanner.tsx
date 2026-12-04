import { isDemoMode } from '../lib/env'

export function DemoBanner() {
  if (!isDemoMode) return null
  return (
    <p role="note" className="flex h-8 items-center justify-center bg-paddle px-4 text-center text-xs font-semibold text-court">
      Demo mode — data stays on this device, login is not secure
    </p>
  )
}
