/**
 * Group Hall of Fame domain engine (M30).
 * Derives all-time group legends from completed match history:
 * - All-Time #1 (highest PickleRank)
 * - Most Wins
 * - Longest Winning Streak
 * - Best Doubles Partnership (reuses bestDuos 3+ game rule)
 * - Most Improved (largest positive rating gain above 1000)
 */
import type { League } from '../app/league'
import { bestDuos } from './profile'

export interface HallOfFameAward {
  id: 'king' | 'most-wins' | 'streak' | 'duo' | 'most-improved'
  title: string
  holder: string
  stat: string
  playerId?: string
}

export function buildGroupHallOfFame(league: League): HallOfFameAward[] {
  if (league.ranked.length === 0 || league.completed.length === 0) return []

  const awards: HallOfFameAward[] = []
  const nameOf = (id: string) => league.players.find((p) => p.id === id)?.display_name ?? 'Player'

  // 1. All-Time #1
  const king = league.ranked[0]
  if (king) {
    awards.push({
      id: 'king',
      title: 'All-time #1',
      holder: king.player.display_name,
      stat: `PickleRank ${king.rating}`,
      playerId: king.player.id,
    })
  }

  // 2. Most Wins
  const byWins = [...league.ranked].sort(
    (a, b) => b.record.wins - a.record.wins || b.rating - a.rating,
  )[0]
  if (byWins && byWins.record.wins > 0) {
    awards.push({
      id: 'most-wins',
      title: 'Most wins',
      holder: byWins.player.display_name,
      stat: `${byWins.record.wins} wins (${byWins.record.wins}–${byWins.record.losses})`,
      playerId: byWins.player.id,
    })
  }

  // 3. Longest Winning Streak across all completed group matches
  const curStreak = new Map<string, number>()
  const bestStreak = new Map<string, number>()
  const chronological = [...league.completed].sort((a, b) =>
    (a.rated.finished_at ?? '').localeCompare(b.rated.finished_at ?? ''),
  )
  for (const { rated } of chronological) {
    for (const pid of rated.teams.A) {
      const next = rated.winner === 'A' ? (curStreak.get(pid) ?? 0) + 1 : 0
      curStreak.set(pid, next)
      if (next > (bestStreak.get(pid) ?? 0)) bestStreak.set(pid, next)
    }
    for (const pid of rated.teams.B) {
      const next = rated.winner === 'B' ? (curStreak.get(pid) ?? 0) + 1 : 0
      curStreak.set(pid, next)
      if (next > (bestStreak.get(pid) ?? 0)) bestStreak.set(pid, next)
    }
  }
  const topStreak = [...bestStreak.entries()].sort((a, b) => b[1] - a[1])[0]
  if (topStreak && topStreak[1] >= 2) {
    awards.push({
      id: 'streak',
      title: 'Longest win streak',
      holder: nameOf(topStreak[0]),
      stat: `${topStreak[1]} in a row`,
      playerId: topStreak[0],
    })
  }

  // 4. Best Doubles Partnership (respects 3+ games together)
  const duos = bestDuos(league.completed.map((c) => c.rated))
  const topDuo = duos[0]
  if (topDuo) {
    awards.push({
      id: 'duo',
      title: 'Best doubles duo',
      holder: `${nameOf(topDuo.players[0])} & ${nameOf(topDuo.players[1])}`,
      stat: `${Math.round((topDuo.wins / Math.max(1, topDuo.played)) * 100)}% (${topDuo.wins}–${topDuo.losses})`,
    })
  }

  // 5. Most Improved (largest net PickleRank gain above 1000 starting rating)
  const improved = [...league.ranked]
    .filter((r) => r.rating > 1000)
    .sort((a, b) => b.rating - a.rating)[0]
  if (improved) {
    awards.push({
      id: 'most-improved',
      title: 'Most improved',
      holder: improved.player.display_name,
      stat: `+${improved.rating - 1000} PR`,
      playerId: improved.player.id,
    })
  }

  return awards
}
