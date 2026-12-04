import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '../app/session'
import { db } from '../db/schema'
import { isDemoMode } from '../lib/env'
import { useSyncState } from '../sync/SyncProvider'

export function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

/**
 * Connection + sync status, in text as well as color.
 * Demo mode has no backend, so everything is "saved on this device".
 */
export function StatusPill() {
  const online = useOnline()
  const sync = useSyncState()
  const { playerId } = useSession()
  const pending = useLiveQuery(() => db.match_events.where('sync_status').equals('pending').count(), [], 0)

  let text: string
  let tone: string
  if (isDemoMode) {
    text = 'Saved on this device'
    tone = 'bg-raised text-chalk'
  } else if (!online || sync === 'offline') {
    text = 'Offline — saved on this device'
    tone = 'bg-paddle text-court'
  } else if (sync === 'auth') {
    return (
      <Link to={playerId ? `/login/${playerId}` : '/profiles'} role="status" className="rounded-full bg-paddle px-3 py-1 text-xs font-bold text-court">
        Sign in again to sync
      </Link>
    )
  } else if (sync === 'error') {
    text = 'Sync paused — saved on this device'
    tone = 'bg-raised text-paddle'
  } else if (pending > 0) {
    text = sync === 'retrying' ? `Retrying — ${pending} waiting` : `Syncing — ${pending} pending`
    tone = 'bg-raised text-ball'
  } else {
    text = 'All synced'
    tone = 'bg-ball text-court'
  }

  return (
    <span role="status" className={`rounded-full px-3 py-1 text-xs font-bold ${tone}`}>
      {text}
    </span>
  )
}
