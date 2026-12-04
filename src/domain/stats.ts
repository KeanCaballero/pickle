/**
 * Player stats derived from completed matches only (spec §13).
 * Matches are ordered by finished_at, then match id — the same order the
 * PickleRank replay will use, so a late-synced match lands in the right place.
 */
import type { TeamId } from './types'

export interface RecordMatch {
  id: string
  finished_at: string
  myTeam: TeamId
  winner: TeamId
}

export type Result = 'W' | 'L'

export interface PlayerRecord {
  games: number
  wins: number
  losses: number
  /** 0–1, or null with no games. */
  winRate: number | null
  /** Current run of identical results, newest first. */
  streak: { result: Result; count: number } | null
  /** Up to 5 most recent results, newest first. */
  form: Result[]
}

export const byFinishOrder = <T extends { finished_at: string; id: string }>(a: T, b: T) =>
  a.finished_at.localeCompare(b.finished_at) || a.id.localeCompare(b.id)

export function playerRecord(matches: readonly RecordMatch[]): PlayerRecord {
  const results: Result[] = [...matches]
    .sort(byFinishOrder)
    .map((m) => (m.winner === m.myTeam ? 'W' : 'L'))
    .reverse() // newest first
  const wins = results.filter((r) => r === 'W').length
  const first = results[0]
  let streak: PlayerRecord['streak'] = null
  if (first) {
    let count = 0
    while (results[count] === first) count++
    streak = { result: first, count }
  }
  return {
    games: results.length,
    wins,
    losses: results.length - wins,
    winRate: results.length ? wins / results.length : null,
    streak,
    form: results.slice(0, 5),
  }
}
