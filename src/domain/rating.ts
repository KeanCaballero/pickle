/**
 * PickleRank — an Elo rating derived by replaying every completed match.
 *
 * - Everyone starts at 1000. K = 32.
 * - Team rating = average of its players' current ratings.
 * - Expected = 1 / (1 + 10^((opponent − team) / 400)).
 * - Each player on a team gets K × (result − expected), where result is 1 for
 *   a win and 0 for a loss, rounded to the nearest integer at every match.
 *   Rounding is symmetric (half away from zero) so the winners' gain always
 *   equals the losers' loss — a match never creates or destroys points.
 * - Singles and doubles feed the same rating.
 * - Ratings are never stored. They are recomputed by replaying all completed
 *   matches ordered by finished_at, then match id, so a match that syncs late
 *   still lands in the order it was played.
 *
 * See docs/RATING.md for a worked example.
 */
// Self-contained on purpose: supabase/functions/_shared/rating.ts is a
// byte-identical copy run by the recompute-ratings Edge Function (Deno).
// No imports, so the same file works in both places.

type TeamId = 'A' | 'B'

/** Replay order: finished_at, then match id. */
export const byFinishOrder = <T extends { finished_at: string; id: string }>(a: T, b: T) =>
  a.finished_at.localeCompare(b.finished_at) || a.id.localeCompare(b.id)

export const START_RATING = 1000
export const K = 32

export interface RatedMatch {
  id: string
  finished_at: string
  teams: Record<TeamId, string[]>
  winner: TeamId
}

export interface RatingResult {
  /** Current rating per player who has played at least one match. */
  ratings: Map<string, number>
  /** Rating change per player, per match id. */
  changes: Record<string, Record<string, number>>
}

/**
 * A completed match counts only with a full roster: 1 player per side for
 * singles, 2 for doubles. (The server can hold a match whose roster upload was
 * refused; it must never feed a rating.)
 */
export const validRoster = (m: { format: 'singles' | 'doubles'; teams: Record<TeamId, string[]> }) => {
  const n = m.format === 'doubles' ? 2 : 1
  return m.teams.A.length === n && m.teams.B.length === n
}

export const expectedScore = (team: number, opponent: number) => 1 / (1 + 10 ** ((opponent - team) / 400))

const roundHalfAway = (x: number) => Math.sign(x) * Math.round(Math.abs(x))

export function computeRatings(matches: readonly RatedMatch[]): RatingResult {
  const ratings = new Map<string, number>()
  const changes: RatingResult['changes'] = {}
  const get = (p: string) => ratings.get(p) ?? START_RATING
  const avg = (ps: string[]) => ps.reduce((s, p) => s + get(p), 0) / ps.length

  for (const match of [...matches].sort(byFinishOrder)) {
    if (!match.teams.A.length || !match.teams.B.length) continue // never average an empty team
    const ra = avg(match.teams.A)
    const rb = avg(match.teams.B)
    const delta: Record<TeamId, number> = {
      A: roundHalfAway(K * ((match.winner === 'A' ? 1 : 0) - expectedScore(ra, rb))),
      B: roundHalfAway(K * ((match.winner === 'B' ? 1 : 0) - expectedScore(rb, ra))),
    }
    const c: Record<string, number> = {}
    for (const team of ['A', 'B'] as const) {
      for (const p of match.teams[team]) c[p] = delta[team]
    }
    // apply after computing both sides so team order never matters
    for (const [p, d] of Object.entries(c)) ratings.set(p, get(p) + d)
    changes[match.id] = c
  }
  return { ratings, changes }
}
