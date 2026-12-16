/**
 * Weekly Player Recap domain engine (M29).
 * Summarizes the last 7 days of completed matches, PickleRank delta,
 * best partner of the week, closest rivalry, and newly earned achievements.
 */
import type { TeamId } from './types'

export interface WeeklyBadge {
  id: string
  title: string
  earned: boolean
  earnedAt?: string | null
}

export interface WeeklyMatchInput {
  id: string
  finished_at: string | null
  winner: TeamId | null
  teamA: readonly string[]
  teamB: readonly string[]
  delta: number | null
}

export interface WeeklyPartner {
  playerId: string
  wins: number
  games: number
}

export interface WeeklyRival {
  playerId: string
  wins: number
  losses: number
  games: number
}

export interface WeeklyRecap {
  weekLabel: string
  matchesPlayed: number
  wins: number
  losses: number
  winRate: number
  ratingDelta: number
  bestPartner: WeeklyPartner | null
  closestRival: WeeklyRival | null
  newAchievements: WeeklyBadge[]
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

function formatShortDay(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function buildWeeklyRecap(input: {
  playerId: string
  matches: readonly WeeklyMatchInput[]
  achievements?: readonly WeeklyBadge[]
  now?: Date
}): WeeklyRecap {
  const now = input.now ?? new Date()
  const cutoff = now.getTime() - SEVEN_DAYS_MS
  const start = new Date(cutoff)
  const weekLabel = `${formatShortDay(start)} – ${formatShortDay(now)}`

  const weekly = input.matches.filter((m) => {
    if (!m.finished_at || !m.winner) return false
    const ts = new Date(m.finished_at).getTime()
    return Number.isFinite(ts) && ts >= cutoff && ts <= now.getTime() + 60_000
  })

  let wins = 0
  let losses = 0
  let ratingDelta = 0
  const partners = new Map<string, { wins: number; games: number }>()
  const rivals = new Map<string, { wins: number; losses: number; games: number }>()

  for (const m of weekly) {
    const onA = m.teamA.includes(input.playerId)
    const onB = m.teamB.includes(input.playerId)
    if (!onA && !onB) continue
    const myTeam: TeamId = onA ? 'A' : 'B'
    const won = m.winner === myTeam
    if (won) wins += 1
    else losses += 1
    if (typeof m.delta === 'number') ratingDelta += m.delta

    const mySide = onA ? m.teamA : m.teamB
    const oppSide = onA ? m.teamB : m.teamA

    for (const pid of mySide) {
      if (pid === input.playerId) continue
      const cur = partners.get(pid) ?? { wins: 0, games: 0 }
      cur.games += 1
      if (won) cur.wins += 1
      partners.set(pid, cur)
    }

    for (const pid of oppSide) {
      const cur = rivals.get(pid) ?? { wins: 0, losses: 0, games: 0 }
      cur.games += 1
      if (won) cur.wins += 1
      else cur.losses += 1
      rivals.set(pid, cur)
    }
  }

  const bestPartner: WeeklyPartner | null =
    [...partners.entries()]
      .sort((a, b) => b[1].wins - a[1].wins || b[1].games - a[1].games)
      .map(([playerId, v]) => ({ playerId, ...v }))[0] ?? null

  const closestRival: WeeklyRival | null =
    [...rivals.entries()]
      .sort((a, b) => {
        // Prefer most played (2+ games), then smallest |wins - losses|
        if (b[1].games !== a[1].games) return b[1].games - a[1].games
        return Math.abs(a[1].wins - a[1].losses) - Math.abs(b[1].wins - b[1].losses)
      })
      .map(([playerId, v]) => ({ playerId, ...v }))[0] ?? null

  const newAchievements = (input.achievements ?? []).filter((a) => {
    if (!a.earned || !a.earnedAt) return false
    const ts = new Date(a.earnedAt).getTime()
    return Number.isFinite(ts) && ts >= cutoff
  })

  const matchesPlayed = wins + losses
  return {
    weekLabel,
    matchesPlayed,
    wins,
    losses,
    winRate: matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 100) : 0,
    ratingDelta,
    bestPartner,
    closestRival,
    newAchievements,
  }
}
