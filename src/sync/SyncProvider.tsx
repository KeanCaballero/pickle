/**
 * Runs the sync engine in live mode. Never starts in demo mode.
 * Sync only runs when the Supabase session belongs to the player signed in
 * on this device; otherwise it pauses ("Sign in again to sync") rather than
 * sending anyone's rows under the wrong account.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushAnswers } from '../app/games'
import { useSession } from '../app/session'
import { db } from '../db/schema'
import { supabase } from '../lib/supabase'
import { SyncEngine, type SyncState } from './engine'
import { overall } from './overall'
import { setSyncRunner } from './requestSync'
import { SupabaseTransport } from './supabaseTransport'

const PERIODIC_MS = 30_000
const AFTER_WRITE_MS = 1500

const SyncContext = createContext<SyncState | null>(null)

/** Engine state in live mode; null in demo mode. */
export const useSyncState = () => useContext(SyncContext)

export function SyncProvider({ children }: { children: ReactNode }) {
  const { playerId } = useSession()
  const [state, setState] = useState<SyncState | null>(null)
  const [authUid, setAuthUid] = useState<string | null>(null)
  const uid = useRef<string | null>(null)
  uid.current = playerId && authUid === playerId ? playerId : null

  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => setAuthUid(data.session?.user.id ?? null))
    // Only set state here: calling Supabase inside this callback can deadlock.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setAuthUid(session?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  const engine = useMemo(() => {
    const sb = supabase
    if (!sb) return null
    return new SyncEngine({
      db,
      transport: new SupabaseTransport(sb),
      userId: () => uid.current,
      onAuthError: async () => {
        const { data, error } = await sb.auth.refreshSession()
        return !error && !!uid.current && data.session?.user.id === uid.current
      },
      onPushed: (r) => {
        if (r.completedUploaded > 0) void overall.requestRecompute()
      },
    })
  }, [])

  useEffect(() => {
    if (!engine) return
    const unsubscribe = engine.subscribe(setState)
    setSyncRunner(() => engine.trigger())
    const stop = engine.start()
    const timer = setInterval(() => document.visibilityState === 'visible' && void engine.trigger(), PERIODIC_MS)
    return () => {
      unsubscribe()
      setSyncRunner(null)
      stop()
      clearInterval(timer)
    }
  }, [engine])

  // Sync as soon as the right player is signed in.
  useEffect(() => {
    if (engine && playerId && authUid === playerId) void engine.trigger()
  }, [engine, playerId, authUid])

  // Upload shortly after local writes (debounced while someone is tapping).
  const pending = useLiveQuery(() => db.match_events.where('sync_status').equals('pending').count(), [], 0)
  useEffect(() => {
    if (!engine || !pending) return
    const t = setTimeout(() => void engine.trigger(), AFTER_WRITE_MS)
    return () => clearTimeout(t)
  }, [engine, pending])

  // Send game answers tapped offline (M10), now and whenever the phone is back online.
  useEffect(() => {
    if (!playerId || (supabase && authUid !== playerId)) return
    void flushAnswers()
    const on = () => void flushAnswers()
    window.addEventListener('online', on)
    return () => window.removeEventListener('online', on)
  }, [playerId, authUid])

  return <SyncContext.Provider value={engine ? (state ?? 'idle') : null}>{children}</SyncContext.Provider>
}
