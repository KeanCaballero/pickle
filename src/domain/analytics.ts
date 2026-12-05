/**
 * Player analytics (M6): rating line, win-rate trend, records and monthly
 * performance, from one player's finished games. Pure functions; games may
 * arrive in any order and are put in finish order (then match id) first.
 */
import type { MatchFormat } from './types'

export const UNLOCK_GAMES = 5
export const TREND_WINDOW = 10
export const MONTHS = 6
export const START_RATING = 1000
/** A month needs this many games to be the best month. */
export const BEST_MONTH_MIN = 5

export interface Game {
  id: string
  finished_at: string
  won: boolean
  /** This player's rating change from the game; null when unknown (counts as 0). */
  delta: number | null
  groupId: string
  format: MatchFormat
}

export interface MonthRow {
  /** "YYYY-MM", local time. */
  month: string
  games: number
  wins: number
  losses: number
  winRate: number | null
  ratingChange: number
  /** Highest win rate among months with 5+ games. */
  best: boolean
}

const inOrder = (games: readonly Game[]) =>
  [...games].sort((a, b) => a.finished_at.localeCompare(b.finished_at) || a.id.localeCompare(b.id))

export function filterGames(games: readonly Game[], f: { groupId?: string; format?: MatchFormat }): Game[] {
  return games.filter((x) => (!f.groupId || x.groupId === f.groupId) && (!f.format || x.format === f.format))
}

/** Rating after each game, oldest first. */
export function ratingLine(games: readonly Game[], start = START_RATING): number[] {
  let r = start
  return inOrder(games).map((x) => (r += x.delta ?? 0))
}

/** Win rate (0–1) over the last `window` games, after each game. */
export function rollingWinRate(games: readonly Game[], window = TREND_WINDOW): number[] {
  const won = inOrder(games).map((x) => x.won)
  return won.map((_, i) => {
    const slice = won.slice(Math.max(0, i - window + 1), i + 1)
    return slice.filter(Boolean).length / slice.length
  })
}

export function longestWinStreak(games: readonly Game[]): number {
  let best = 0
  let run = 0
  for (const x of inOrder(games)) {
    run = x.won ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

/** The last `months` months (this one first), one row each, in local time. */
export function monthly(games: readonly Game[], now = new Date(), months = MONTHS): MonthRow[] {
  const rows: MonthRow[] = Array.from({ length: months }, (_, i) => ({
    month: monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)),
    games: 0, wins: 0, losses: 0, winRate: null, ratingChange: 0, best: false,
  }))
  const byMonth = new Map(rows.map((r) => [r.month, r]))
  for (const x of games) {
    const row = byMonth.get(monthKey(new Date(x.finished_at)))
    if (!row) continue
    row.games++
    if (x.won) row.wins++
    else row.losses++
    row.ratingChange += x.delta ?? 0
  }
  for (const r of rows) r.winRate = r.games ? r.wins / r.games : null
  const best = rows
    .filter((r) => r.games >= BEST_MONTH_MIN)
    .reduce<MonthRow | null>((b, r) => (!b || r.winRate! > b.winRate! ? r : b), null)
  if (best) best.best = true
  return rows
}
