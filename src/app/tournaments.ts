/**
 * React access to tournaments (M8): lists and one tournament, kept fresh by
 * realtime + polling, cached for offline; the finished games and live scores
 * from this phone's matches; and the organizer's save-with-retry.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db, type MatchRow } from '../db/schema'
import type { Finished, TournamentState } from '../domain/tournament'
import {
  currentPlayerId,
  forEachSharedResource,
  objectKey,
  scopedStorageKey,
  useSharedResource,
} from '../lib/resourceCache'
import { LIVE_POLL_MS } from '../sync/liveMatch'
import { requestSync } from '../sync/requestSync'
import { useMyGroups } from './groups'
import { tournamentStore, type Tournament, type TournamentStatus, type TournamentStore } from './tournamentStore'

const CACHE_BASE = 'pickle.tournaments.cache'
function readCache(): Record<string, Tournament> {
  try {
    return JSON.parse(localStorage.getItem(scopedStorageKey(CACHE_BASE)) ?? '{}') as Record<string, Tournament>
  } catch {
    return {}
  }
}
function writeCache(ts: Tournament[]) {
  const all = readCache()
  for (const t of ts) all[t.id] = t
  localStorage.setItem(scopedStorageKey(CACHE_BASE), JSON.stringify(all))
}

const listResourceKey = (groupKey: string, store: TournamentStore) =>
  `${currentPlayerId()}:tournaments:list:${objectKey(store)}:${groupKey}`
const itemResourceKey = (id: string, store: TournamentStore) =>
  `${currentPlayerId()}:tournaments:item:${objectKey(store)}:${id}`

/** Tournaments of these groups (SWR cached + deduplicated); undefined while loading. */
export function useTournaments(groupIds: readonly string[] | undefined, store: TournamentStore = tournamentStore): Tournament[] | undefined {
  const normalized = groupIds ? [...groupIds].sort().join(',') : null
  const key = normalized !== null ? listResourceKey(normalized, store) : null
  return useSharedResource<Tournament[]>(key, {
    readInitial: () => {
      if (!groupIds) return undefined
      const cached = Object.values(readCache()).filter((t) => groupIds.includes(t.groupId))
      return cached.length ? cached.sort((a, b) => b.state.startsAt.localeCompare(a.state.startsAt)) : undefined
    },
    onOffline: () => {
      if (!groupIds) return []
      return Object.values(readCache())
        .filter((t) => groupIds.includes(t.groupId))
        .sort((a, b) => b.state.startsAt.localeCompare(a.state.startsAt))
    },
    load: () => (groupIds ? store.list(groupIds) : Promise.resolve([])),
    onLoaded: (list) => writeCache(list),
    watch: (kick) => store.watch(kick),
    pollMs: LIVE_POLL_MS,
    onKick: () => void requestSync(),
  })
}

/** Tournaments of every group I'm in. */
export function useMyTournaments(): Tournament[] | undefined {
  const groups = useMyGroups()
  return useTournaments(groups?.map((g) => g.id))
}

export function useTournament(id: string, store: TournamentStore = tournamentStore): Tournament | null | undefined {
  const key = itemResourceKey(id, store)
  return useSharedResource<Tournament | null>(key, {
    readInitial: () => readCache()[id],
    onOffline: () => readCache()[id] ?? null,
    load: () => store.load(id),
    onLoaded: (t) => {
      if (t) writeCache([t])
    },
    watch: (kick) => store.watch(kick),
    pollMs: LIVE_POLL_MS,
    onKick: () => void requestSync(),
  })
}

export function patchTournamentCaches(next: Tournament, store: TournamentStore = tournamentStore) {
  writeCache([next])
  const sid = objectKey(store)
  const itemPrefix = `${currentPlayerId()}:tournaments:item:${sid}:${next.id}`
  const listPrefix = `${currentPlayerId()}:tournaments:list:${sid}:`
  forEachSharedResource(itemPrefix, (res) => res.patch(next))
  forEachSharedResource(listPrefix, (res) =>
    res.patch((prev: unknown) => {
      const list = prev as Tournament[] | undefined
      if (!list) return list
      const idx = list.findIndex((t) => t.id === next.id)
      if (idx < 0) return list
      const copy = [...list]
      copy[idx] = next
      return copy
    }),
  )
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
  const rollbackSnapshot = t
  for (let i = 0; i < 5; i++) {
    const next = change(cur.state)
    const optimistic: Tournament = {
      ...cur,
      state: next.state,
      status: next.status ?? cur.status,
      championPlayers: next.champions ?? cur.championPlayers,
    }
    patchTournamentCaches(optimistic, store)
    const r = await store.save(cur, next.state, next.status ?? cur.status, next.champions)
    if (r === 'ok') return null
    if (r === 'offline') {
      patchTournamentCaches(rollbackSnapshot, store)
      return "You're offline. Running the tournament needs a connection."
    }
    if (r === 'denied') {
      patchTournamentCaches(rollbackSnapshot, store)
      return 'Only the organizer can change this tournament.'
    }
    const latest = await store.load(t.id)
    if (!latest || latest === 'offline') {
      patchTournamentCaches(rollbackSnapshot, store)
      return "Couldn't save. Try again."
    }
    cur = latest
  }
  patchTournamentCaches(cur, store)
  return 'The tournament keeps changing. Try again.'
}
