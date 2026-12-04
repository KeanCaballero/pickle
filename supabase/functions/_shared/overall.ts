// Overall ratings for recompute-ratings: the app's own rating code (rating.ts
// is a byte-identical copy of src/domain/rating.ts) plus record, streak, form.
import { byFinishOrder, computeRatings, validRoster, type RatedMatch } from './rating.ts'

export { validRoster }

export type OverallMatch = RatedMatch & { format: 'singles' | 'doubles' }

export interface OverallRow {
  player_id: string
  rating: number
  wins: number
  losses: number
  /** +3 = three wins in a row, -2 = two losses in a row. */
  streak: number
  /** Last 5 results, oldest → newest, e.g. 'WWLWW'. */
  form: string
}

export interface RatingChange {
  match_id: string
  player_id: string
  delta: number
}

export function summarize(matches: readonly OverallMatch[]): { rows: OverallRow[]; changes: RatingChange[] } {
  const valid = matches.filter(validRoster).sort(byFinishOrder)
  const { ratings, changes } = computeRatings(valid)

  const results = new Map<string, ('W' | 'L')[]>()
  for (const m of valid) {
    for (const team of ['A', 'B'] as const) {
      for (const p of m.teams[team]) results.set(p, [...(results.get(p) ?? []), m.winner === team ? 'W' : 'L'])
    }
  }

  const rows: OverallRow[] = [...ratings].map(([player_id, rating]) => {
    const rs = results.get(player_id) ?? []
    const last = rs.at(-1)
    let run = 0
    for (let i = rs.length - 1; i >= 0 && rs[i] === last; i--) run++
    return {
      player_id,
      rating,
      wins: rs.filter((r) => r === 'W').length,
      losses: rs.filter((r) => r === 'L').length,
      streak: last === 'W' ? run : -run,
      form: rs.slice(-5).join(''),
    }
  })

  return {
    rows,
    changes: Object.entries(changes).flatMap(([match_id, byPlayer]) =>
      Object.entries(byPlayer).map(([player_id, delta]) => ({ match_id, player_id, delta })),
    ),
  }
}
