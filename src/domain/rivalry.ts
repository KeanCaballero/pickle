/**
 * Rivalries & head-to-head (M15): pure functions over completed matches.
 * Preserves src/domain/profile.ts definitions while adding detailed H2H
 * splits (against vs together, singles vs doubles), recent results, and
 * rival highlights (most played, closest rivalry, most wins).
 */
import type { MatchFormat, TeamId } from './types'

export interface RivalryMatch {
  id: string
  finished_at: string
  format: MatchFormat
  groupId: string
  groupName?: string
  score_a: number
  score_b: number
  winner: TeamId
  teams: Record<TeamId, string[]>
}

export interface RivalryFilter {
  groupId?: string
  format?: MatchFormat
}

export interface RecordStats {
  games: number
  wins: number
  losses: number
  winRate: number | null
}

export interface RivalryGame {
  id: string
  finished_at: string
  format: MatchFormat
  groupId: string
  groupName?: string
  won: boolean
  myPoints: number
  theirPoints: number
  partners: string[]
  opponents: string[]
}

export type RivalryLabel = 'Close rivalry' | 'Leading' | 'Trailing' | null

export interface RivalrySummary {
  against: RecordStats
  together: RecordStats
  singles: RecordStats
  doubles: RecordStats
  latest: RivalryGame | null
  recent: RivalryGame[]
  label: RivalryLabel
}

export interface RivalOverview {
  opponentId: string
  games: number
  wins: number
  losses: number
  winRate: number
  latestAt: string
}

export interface RivalHighlights {
  mostPlayed: RivalOverview | null
  closest: RivalOverview | null
  mostWins: RivalOverview | null
}

const other = (t: TeamId): TeamId => (t === 'A' ? 'B' : 'A')
const sideOf = (pid: string, m: RivalryMatch): TeamId | null =>
  m.teams.A.includes(pid) ? 'A' : m.teams.B.includes(pid) ? 'B' : null

function toRecord(wins: number, losses: number): RecordStats {
  const games = wins + losses
  return { games, wins, losses, winRate: games ? wins / games : null }
}

function rivalryLabel(r: RecordStats): RivalryLabel {
  if (r.games < 3 || r.winRate === null) return null
  if (Math.abs(r.wins - r.losses) <= 1 || (r.winRate > 0.35 && r.winRate < 0.65)) return 'Close rivalry'
  return r.winRate >= 0.65 ? 'Leading' : 'Trailing'
}

export function rivalrySummary(
  me: string,
  them: string,
  matches: readonly RivalryMatch[],
  filter: RivalryFilter = {},
): RivalrySummary {
  const filtered = matches
    .filter((m) => (!filter.groupId || m.groupId === filter.groupId) && (!filter.format || m.format === filter.format))
    .sort((a, b) => b.finished_at.localeCompare(a.finished_at) || b.id.localeCompare(a.id))

  let aWins = 0
  let aLosses = 0
  let tWins = 0
  let tLosses = 0
  let sWins = 0
  let sLosses = 0
  let dWins = 0
  let dLosses = 0
  const recent: RivalryGame[] = []

  for (const m of filtered) {
    const mine = sideOf(me, m)
    const theirs = sideOf(them, m)
    if (!mine || !theirs) continue
    const won = m.winner === mine
    if (mine === theirs) {
      if (won) tWins++
      else tLosses++
      continue
    }
    if (won) aWins++
    else aLosses++
    if (m.format === 'singles') {
      if (won) sWins++
      else sLosses++
    } else {
      if (won) dWins++
      else dLosses++
    }
    recent.push({
      id: m.id,
      finished_at: m.finished_at,
      format: m.format,
      groupId: m.groupId,
      groupName: m.groupName,
      won,
      myPoints: mine === 'A' ? m.score_a : m.score_b,
      theirPoints: mine === 'A' ? m.score_b : m.score_a,
      partners: m.teams[mine].filter((p) => p !== me),
      opponents: m.teams[other(mine)],
    })
  }

  const against = toRecord(aWins, aLosses)
  return {
    against,
    together: toRecord(tWins, tLosses),
    singles: toRecord(sWins, sLosses),
    doubles: toRecord(dWins, dLosses),
    latest: recent[0] ?? null,
    recent,
    label: rivalryLabel(against),
  }
}

export function rivalOverviewList(me: string, matches: readonly RivalryMatch[]): RivalOverview[] {
  const map = new Map<string, { wins: number; losses: number; latestAt: string }>()
  for (const m of matches) {
    const mine = sideOf(me, m)
    if (!mine) continue
    const won = m.winner === mine
    for (const opp of m.teams[other(mine)]) {
      const cur = map.get(opp) ?? { wins: 0, losses: 0, latestAt: m.finished_at }
      if (won) cur.wins++
      else cur.losses++
      if (m.finished_at > cur.latestAt) cur.latestAt = m.finished_at
      map.set(opp, cur)
    }
  }
  return [...map]
    .map(([opponentId, r]) => {
      const games = r.wins + r.losses
      return { opponentId, games, wins: r.wins, losses: r.losses, winRate: r.wins / games, latestAt: r.latestAt }
    })
    .sort((a, b) => b.games - a.games || b.wins - a.wins || a.opponentId.localeCompare(b.opponentId))
}

export function rivalHighlights(me: string, matches: readonly RivalryMatch[]): RivalHighlights {
  const list = rivalOverviewList(me, matches)
  const mostPlayed =
    list
      .filter((r) => r.games >= 2)
      .sort((a, b) => b.games - a.games || Math.abs(a.wins - a.losses) - Math.abs(b.wins - b.losses) || a.opponentId.localeCompare(b.opponentId))[0] ??
    null
  const closest =
    list
      .filter((r) => r.games >= 3)
      .sort((a, b) => Math.abs(a.wins - a.losses) - Math.abs(b.wins - b.losses) || b.games - a.games || a.opponentId.localeCompare(b.opponentId))[0] ??
    null
  const mostWins =
    list
      .filter((r) => r.wins >= 1)
      .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || a.opponentId.localeCompare(b.opponentId))[0] ?? null
  return { mostPlayed, closest, mostWins }
}
