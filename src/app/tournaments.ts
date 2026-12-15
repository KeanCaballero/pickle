/**
 * React access to tournaments (M8): lists and one tournament, kept fresh by
 * realtime + polling, cached for offline; the finished games and live scores
 * from this phone's matches; and the organizer's save-with-retry.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { db, type MatchRow } from '../db/schema'
import type { Finished, TournamentState } from '../domain/tournament'
import { LIVE_POLL_MS } from '../sync/liveMatch'
import { requestSync } from '../sync/requestSync'
import { useMyGroups } from './groups'
import { tournamentStore, type Tournament, type TournamentStatus, type TournamentStore } from './tournamentStore'

const CACHE_KEY = 'pickle.tournaments.cache'
function readCache(): Record<string, Tournament> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Record<string, Tournament>
  } catch {
    return {}
  }
}
function writeCache(ts: Tournament[]) {
  const all = readCache()
  for (const t of ts) all[t.id] = t
  localStorage.setItem(CACHE_KEY, JSON.stringify(all))
}

function useFresh(load: () => Promise<void>, deps: unknown[], store: TournamentStore) {
  useEffect(() => {
    void load()
    const kick = () => {
      void load()
      void requestSync() // bring down live scores from the other phones
    }
    const stop = store.watch(kick)
    const poll = setInterval(kick, LIVE_POLL_MS)
    return () => {
      stop()
      clearInterval(poll)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

/** Tournaments of these groups (last known when offline); undefined while loading. */
export function useTournaments(groupIds: readonly string[] | undefined, store: TournamentStore = tournamentStore): Tournament[] | undefined {
  const key = groupIds ? groupIds.join() : null
  const [value, setValue] = useState<{ key: string; list: Tournament[] }>()
  useFresh(async () => {
    if (!groupIds || key === null) return
    const r = await store.list(groupIds)
    if (r === 'offline') {
      const cached = Object.values(readCache()).filter((t) => groupIds.includes(t.groupId))
      setValue({ key, list: cached.sort((a, b) => b.state.startsAt.localeCompare(a.state.startsAt)) })
    } else {
      writeCache(r)
      setValue({ key, list: r })
    }
  }, [key, store], store)
  return key !== null && value?.key === key ? value.list : undefined
}

/** Tournaments of every group I'm in. */
export function useMyTournaments(): Tournament[] | undefined {
  const groups = useMyGroups()
  return useTournaments(groups?.map((g) => g.id))
}

export function useTournament(id: string, store: TournamentStore = tournamentStore): Tournament | null | undefined {
  const [value, setValue] = useState<{ id: string; t: Tournament | null }>()
  useFresh(async () => {
    const r = await store.load(id)
    if (r === 'offline') setValue({ id, t: readCache()[id] ?? null })
    else {
      if (r) writeCache([r])
      setValue({ id, t: r })
    }
  }, [id, store], store)
  return value?.id === id ? value.t : undefined
}

/** Match ids of games played in a tournament (for the 🏆 tag). */
export function useTournamentMatchIds(): Set<string> {
  const list = useMyTournaments()
  return useMemo(() => new Set((list ?? []).flatMap((t) => Object.values(t.state.called).map((c) => c.matchId))), [list])
}

/** The tournament's matches on this phone: finished results, and every match for live scores. */
export function useTournamentMatches(t: Tournament | null | undefined): { finished: Finished; matches: Map<string, MatchRow> } {
  const ids = t ? Object.values(t.state.called).map((c) => c.matchId) : []
  const rows = useLiveQuery(async () => (await db.matches.bulkGet(ids)).filter((m): m is MatchRow => !!m), [ids.join()], [])
  return useMemo(() => {
    const matches = new Map(rows.map((m) => [m.id, m]))
    const finished: Finished = new Map(rows.filter((m) => m.status === 'completed').map((m) => [m.id, { A: m.score_a, B: m.score_b }]))
    return { finished, matches }
  }, [rows])
}

/**
 * The organizer's change: applies `change` to the latest state and saves,
 * retrying when someone joined or left in between. Returns an error message or null.
 */
export async function organizerSave(
  t: Tournament,
  change: (s: TournamentState) => { state: TournamentState; status?: TournamentStatus; champions?: string[] },
  store: TournamentStore = tournamentStore,
): Promise<string | null> {
  let cur = t
  for (let i = 0; i < 5; i++) {
    const next = change(cur.state)
    const r = await store.save(cur, next.state, next.status ?? cur.status, next.champions)
    if (r === 'ok') return null
    if (r === 'offline') return "You're offline. Running the tournament needs a connection."
    if (r === 'denied') return 'Only the organizer can change this tournament.'
    const latest = await store.load(t.id)
    if (!latest || latest === 'offline') return "Couldn't save. Try again."
    cur = latest
  }
  return 'The tournament keeps changing. Try again.'
}
