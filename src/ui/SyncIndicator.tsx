import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '../app/session'
import { db } from '../db/schema'
import { isDemoMode } from '../lib/env'
import { useOnline } from '../lib/useOnline'
import type { SyncState } from '../sync/engine'
import { useSyncState } from '../sync/SyncProvider'

const changes = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`

interface ViewProps {
  demo: boolean
  online: boolean
  sync: SyncState | null
  pending: number
  justSynced: boolean
  playerId: string | null
}

/** Quiet when all is well; plain words when it isn't. First matching case wins. */
export function SyncIndicatorView({ demo, online, sync, pending, justSynced, playerId }: ViewProps) {
  if (demo) return null
  const pill = (text: string, tone: string) => (
    <span role="status" className={`inline-flex min-h-8 items-center rounded-full px-3 text-[0.8125rem] font-semibold ${tone}`}>{text}</span>
  )
  if (!online || sync === 'offline') return pill(`Offline · ${pending ? `${changes(pending)} waiting` : 'all saved'}`, 'bg-raised text-live')
  if (sync === 'auth')
    return (
      <Link to={playerId ? `/login/${playerId}` : '/profiles'} className="inline-flex min-h-11 items-center rounded-full bg-paddle px-3 text-[0.8125rem] font-bold text-ink">
        Sign in again to sync
      </Link>
    )
  if (sync === 'error') return pill('Sync paused · saved on this device', 'bg-raised text-live')
  if (pending > 0) return pill(`Syncing ${changes(pending)}…`, 'bg-raised text-muted')
  if (justSynced) return pill('Synced just now', 'bg-raised text-win')
  return null
}

/** True for 3 seconds after pending changes drop to zero while online. */
export function useJustSynced(pending: number, online: boolean) {
  const [on, setOn] = useState(false)
  const prev = useRef(pending)
  useEffect(() => {
    const was = prev.current
    prev.current = pending
    if (was > 0 && pending === 0 && online) setOn(true)
  }, [pending, online])
  // Its own effect, so a change in pending or online can't cancel the turn-off.
  useEffect(() => {
    if (!on) return
    const t = setTimeout(() => setOn(false), 3000)
    return () => clearTimeout(t)
  }, [on])
  return on
}

export function SyncIndicator() {
  const online = useOnline()
  const sync = useSyncState()
  const { playerId } = useSession()
  const pending = useLiveQuery(() => db.match_events.where('sync_status').equals('pending').count(), [], 0)
  const justSynced = useJustSynced(pending, online)
  return <SyncIndicatorView demo={isDemoMode} online={online} sync={sync} pending={pending} justSynced={justSynced} playerId={playerId} />
}
