import { useLiveQuery } from 'dexie-react-hooks'
import { countedEvents, getMatchEvents, getRoster } from '../db/repo'
import { db, type MatchRow, type PlayerRow } from '../db/schema'
import { replay, type ScoreState } from '../domain/scoring'
import type { MatchEvent } from '../domain/types'

export function usePlayersById(): Map<string, PlayerRow> {
  const players = useLiveQuery(() => db.players.toArray(), [], [])
  return new Map(players.map((p) => [p.id, p]))
}

export interface MatchView {
  match: MatchRow
  events: MatchEvent[]
  state: ScoreState
}

/** undefined = loading, null = not found. */
export function useMatch(id: string): MatchView | null | undefined {
  return useLiveQuery(async () => {
    const match = await db.matches.get(id)
    if (!match) return null
    const events = await getMatchEvents(db, id)
    return { match, events, state: replay(countedEvents(events)) }
  }, [id])
}

export function useRoster(id: string) {
  return useLiveQuery(() => getRoster(db, id), [id], [])
}

export function teamName(ids: string[], players: Map<string, PlayerRow>): string {
  return ids.map((p) => players.get(p)?.display_name ?? '?').join(' + ')
}

export function formatDuration(startIso: string, endIso: string | null): string {
  const ms = new Date(endIso ?? Date.now()).getTime() - new Date(startIso).getTime()
  const min = Math.max(0, Math.round(ms / 60000))
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}

/** Server-numbered matches show a dash until their first sync. */
export const matchNo = (n: number | null) => (n === null ? '#—' : `#${String(n).padStart(3, '0')}`)
