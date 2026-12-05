/**
 * Who you play well with and who you keep meeting: partners, rivals,
 * head-to-head, and a group's best doubles pairs. Pure functions over
 * finished matches.
 */
import type { TeamId } from './types'

export interface ProfileMatch {
  id: string
  finished_at: string
  winner: TeamId
  teams: Record<TeamId, string[]>
}

export interface WinLoss {
  wins: number
  losses: number
}

const other = (t: TeamId): TeamId => (t === 'A' ? 'B' : 'A')
const sideOf = (pid: string, m: ProfileMatch): TeamId | null =>
  m.teams.A.includes(pid) ? 'A' : m.teams.B.includes(pid) ? 'B' : null

type Tally = WinLoss & { played: number }
function tally(map: Map<string, Tally>, key: string, won: boolean) {
  const t = map.get(key) ?? { wins: 0, losses: 0, played: 0 }
  if (won) t.wins++
  else t.losses++
  t.played++
  map.set(key, t)
}

const rate = (t: Tally) => t.wins / t.played
const byRate = <T extends Tally>(key: (x: T) => string) => (a: T, b: T) =>
  rate(b) - rate(a) || b.played - a.played || key(a).localeCompare(key(b))

/** Doubles partners with at least `min` games together, best win rate first. */
export function bestPartners(pid: string, ms: ProfileMatch[], min = 3) {
  const map = new Map<string, Tally>()
  for (const m of ms) {
    const side = sideOf(pid, m)
    if (!side) continue
    for (const p of m.teams[side]) if (p !== pid) tally(map, p, m.winner === side)
  }
  return [...map]
    .map(([partnerId, t]) => ({ partnerId, ...t }))
    .filter((p) => p.played >= min)
    .sort(byRate((p) => p.partnerId))
}

/** Everyone you've played against, most games first. */
export function rivals(pid: string, ms: ProfileMatch[]) {
  const map = new Map<string, Tally>()
  for (const m of ms) {
    const side = sideOf(pid, m)
    if (!side) continue
    for (const p of m.teams[other(side)]) tally(map, p, m.winner === side)
  }
  return [...map]
    .map(([opponentId, t]) => ({ opponentId, ...t }))
    .sort((a, b) => b.played - a.played || a.opponentId.localeCompare(b.opponentId))
}

/**
 * Your rivalry: the opponent you've met most (2+ games); among equals, the
 * closest record wins the title.
 */
export function topRival(pid: string, ms: ProfileMatch[]) {
  const ranked = rivals(pid, ms)
    .filter((r) => r.played >= 2)
    .sort((a, b) => b.played - a.played || Math.abs(a.wins - a.losses) - Math.abs(b.wins - b.losses) || a.opponentId.localeCompare(b.opponentId))
  return ranked[0] ?? null
}

/** My record with `them` as partner and against them as opponent. */
export function headToHead(me: string, them: string, ms: ProfileMatch[]) {
  const out = { with: { wins: 0, losses: 0 }, against: { wins: 0, losses: 0 } }
  for (const m of ms) {
    const mine = sideOf(me, m)
    const theirs = sideOf(them, m)
    if (!mine || !theirs) continue
    const rec = mine === theirs ? out.with : out.against
    if (m.winner === mine) rec.wins++
    else rec.losses++
  }
  return out
}

/** A group's doubles pairs with at least `min` games together, best first. */
export function bestDuos(ms: ProfileMatch[], min = 3) {
  const map = new Map<string, Tally>()
  for (const m of ms) {
    for (const side of ['A', 'B'] as const) {
      const team = m.teams[side]
      if (team.length !== 2) continue
      tally(map, [...team].sort().join('|'), m.winner === side)
    }
  }
  return [...map]
    .map(([key, t]) => ({ players: key.split('|') as [string, string], ...t }))
    .filter((d) => d.played >= min)
    .sort(byRate((d) => d.players.join('|')))
}
