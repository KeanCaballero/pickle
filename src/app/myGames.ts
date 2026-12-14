/**
 * My finished games, newest first, read from this device (so they work
 * offline and include games not synced yet). Each game's PickleRank change
 * is the overall one, taken from my history when it's known.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { listMatches } from '../db/repo'
import { db } from '../db/schema'
import type { HistoryItem } from '../sync/overall'
import { usePlayerGames } from './analyticsHooks'
import { useSession } from './session'

export function useMyGames(): HistoryItem[] | undefined {
  const { playerId } = useSession()
  const history = usePlayerGames(playerId ?? undefined)
  const local = useLiveQuery(async () => {
    const me = playerId ?? ''
    const [all, roster, players, groups] = await Promise.all([
      listMatches(db), db.match_players.toArray(), db.players.toArray(), db.groups.toArray(),
    ])
    const mine = new Set(roster.filter((r) => r.player_id === me).map((r) => r.match_id))
    const who = new Map(players.map((p) => [p.id, p]))
    const groupName = new Map(groups.map((g) => [g.id, g.name]))
    return all
      .filter((m) => mine.has(m.id) && m.status === 'completed' && m.winner)
      .sort((a, b) => (b.finished_at ?? '').localeCompare(a.finished_at ?? ''))
      .map((m): HistoryItem => ({
        match: m,
        roster: roster.filter((r) => r.match_id === m.id).map((r) => ({
          ...r, display_name: who.get(r.player_id)?.display_name ?? '?', avatar: who.get(r.player_id)?.avatar ?? '?',
        })),
        groupName: groupName.get(m.group_id) ?? '',
        delta: null,
      }))
  }, [playerId])
  return useMemo(() => {
    if (!local) return undefined
    const deltas = new Map((history?.items ?? []).map((it) => [it.match.id, it.delta]))
    return local.map((it) => ({ ...it, delta: deltas.get(it.match.id) ?? null }))
  }, [local, history])
}
