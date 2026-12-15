/**
 * Live spectating: while a match is live, Supabase Realtime tells us when its
 * events or row change, and we run the normal sync (pull) — so spectators get
 * exactly the same data path as everyone else. A slow poll backs Realtime up
 * (e.g. a socket that silently dropped). Demo mode has no server: no-op.
 */
import { useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { requestSync } from './requestSync'

export const LIVE_POLL_MS = 10_000

export function useLiveMatch(matchId: string, live: boolean) {
  useEffect(() => {
    const sb = supabase
    if (!live || !sb) return
    const kick = () => void requestSync()
    const channel = sb
      .channel(`match:${matchId}:${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'match_events', filter: `match_id=eq.${matchId}` }, kick)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'matches', filter: `id=eq.${matchId}` }, kick)
      .subscribe()
    const poll = setInterval(kick, LIVE_POLL_MS)
    kick()
    return () => {
      clearInterval(poll)
      void sb.removeChannel(channel)
    }
  }, [matchId, live])
}
