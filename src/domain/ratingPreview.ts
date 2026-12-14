import { computeRatings, START_RATING, type RatedMatch } from './rating'

/** One player's PickleRank before and after a game that isn't saved yet. */
export interface PreviewRow { playerId: string; before: number; after: number; delta: number }

export interface RatingPreview {
  /** Side A then side B, in roster order. */
  rows: PreviewRow[]
  /** Per player in the game: who they overtake (only players who already had a rating). */
  passed: Record<string, string[]>
  /** Per player in the game: 1-based rank after the game. */
  rankAfter: Record<string, number>
}

/**
 * What saving `next` would do to PickleRank, by replaying `done` with and without it.
 * Kept apart from rating.ts, which must stay byte-identical to the Edge Function copy.
 */
export function previewRatings(done: readonly RatedMatch[], next: RatedMatch): RatingPreview {
  const before = computeRatings(done).ratings
  const after = computeRatings([...done, next]).ratings
  const ids = [...next.teams.A, ...next.teams.B]
  const b = (p: string) => before.get(p) ?? START_RATING
  const a = (p: string) => after.get(p) ?? START_RATING

  const rows = ids.map((p) => ({ playerId: p, before: b(p), after: a(p), delta: a(p) - b(p) }))
  const passed: Record<string, string[]> = {}
  const rankAfter: Record<string, number> = {}
  for (const p of ids) {
    passed[p] = [...before.keys()].filter((q) => q !== p && b(q) > b(p) && a(p) > a(q))
    rankAfter[p] = 1 + [...after.keys()].filter((q) => q !== p && a(q) > a(p)).length
  }
  return { rows, passed, rankAfter }
}

const joinNames = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

/** "you pass Mark for #1" / "you pass Mark and Sam, now #3"; null when nobody is passed. */
export function passLine(rank: number, names: string[]): string | null {
  if (!names.length) return null
  return rank === 1 ? `you pass ${joinNames(names)} for #1` : `you pass ${joinNames(names)}, now #${rank}`
}
