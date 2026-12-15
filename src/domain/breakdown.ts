/**
 * Deeper analytics (M14): close games, margin, singles vs doubles, partners
 * and rivals, from one player's finished games. Pure.
 */
import type { MatchFormat } from './types'

/** A game decided by this many points or fewer is close. */
export const CLOSE_MARGIN = 2
/** Partners and rivals need this many games together to be listed. */
export const MIN_TOGETHER = 3

export interface DetailGame {
  id: string
  finished_at: string
  won: boolean
  format: MatchFormat
  myPoints: number
  theirPoints: number
  /** Doubles: my partner. Singles: empty. */
  partners: string[]
  opponents: string[]
}

export interface WL {
  games: number
  wins: number
  losses: number
  winRate: number | null
}

export type PersonRecord = WL & { id: string }

function record(games: readonly { won: boolean }[]): WL {
  const wins = games.filter((x) => x.won).length
  return { games: games.length, wins, losses: games.length - wins, winRate: games.length ? wins / games.length : null }
}

export const closeRecord = (games: readonly DetailGame[]) =>
  record(games.filter((x) => Math.abs(x.myPoints - x.theirPoints) <= CLOSE_MARGIN))

export function averageMargin(games: readonly DetailGame[]): number | null {
  if (!games.length) return null
  const sum = games.reduce((s, x) => s + x.myPoints - x.theirPoints, 0)
  return Math.round((sum / games.length) * 10) / 10
}

export const byFormat = (games: readonly DetailGame[]): Record<MatchFormat, WL> => ({
  singles: record(games.filter((x) => x.format === 'singles')),
  doubles: record(games.filter((x) => x.format === 'doubles')),
})

function perPerson(games: readonly DetailGame[], who: (g: DetailGame) => string[], min: number): PersonRecord[] {
  const by = new Map<string, DetailGame[]>()
  for (const x of games) for (const p of who(x)) by.set(p, [...(by.get(p) ?? []), x])
  return [...by].filter(([, gs]) => gs.length >= min).map(([id, gs]) => ({ id, ...record(gs) }))
}

/** Partners with MIN_TOGETHER+ games, best win rate first, then most games. */
export const partnerRecords = (games: readonly DetailGame[], min = MIN_TOGETHER) =>
  perPerson(games, (x) => x.partners, min).sort((a, b) => b.winRate! - a.winRate! || b.games - a.games)

/**
 * Toughest: the opponent who has beaten you most (and more often than you beat
 * them). Favourite: the one you've beaten most (more often than they beat you).
 */
export function rivals(games: readonly DetailGame[], min = MIN_TOGETHER): { toughest: PersonRecord | null; favorite: PersonRecord | null } {
  const all = perPerson(games, (x) => x.opponents, min)
  const toughest = all.filter((r) => r.losses > r.wins).sort((a, b) => b.losses - a.losses || a.winRate! - b.winRate!)[0] ?? null
  const favorite = all.filter((r) => r.wins > r.losses).sort((a, b) => b.wins - a.wins || b.winRate! - a.winRate!)[0] ?? null
  return { toughest, favorite }
}
