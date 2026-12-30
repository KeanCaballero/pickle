import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { db, type PlayerRow } from '../db/schema'
import { clearResourceCaches } from '../lib/resourceCache'

const KEY = 'pickle.session.player_id'

interface Session {
  playerId: string | null
  /** undefined while loading from IndexedDB, null if signed out. */
  player: PlayerRow | null | undefined
  signIn: (playerId: string) => void
  signOut: () => void
}

const SessionContext = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [playerId, setPlayerId] = useState<string | null>(() => localStorage.getItem(KEY))
  // Tag each result with the id it was loaded for: useLiveQuery keeps the
  // previous result while a new query runs, which would briefly look like
  // "signed out" right after signIn().
  const loaded = useLiveQuery(
    async () => ({ id: playerId, row: playerId ? ((await db.players.get(playerId)) ?? null) : null }),
    [playerId],
  )
  const player = !playerId ? null : loaded?.id === playerId ? loaded.row : undefined

  const signIn = useCallback((id: string) => {
    clearResourceCaches()
    localStorage.setItem(KEY, id)
    setPlayerId(id)
  }, [])
  const signOut = useCallback(() => {
    clearResourceCaches()
    localStorage.removeItem(KEY)
    setPlayerId(null)
  }, [])

  const value = useMemo(() => ({ playerId, player, signIn, signOut }), [playerId, player, signIn, signOut])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): Session {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession outside SessionProvider')
  return ctx
}
