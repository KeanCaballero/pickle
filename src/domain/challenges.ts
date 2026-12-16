/**
 * Monthly Challenges domain engine (M30).
 * Tracks 5 non-ranking participation & community objectives for the current calendar month.
 */
import type { TeamId } from './types'

export interface MonthlyMatchInput {
  finished_at: string | null
  winner: TeamId | null
  teamA: readonly string[]
  teamB: readonly string[]
  scoreA: number
  scoreB: number
}

export interface MonthlyChallenge {
  id: 'play-10' | 'streak-3' | 'partners-5' | 'kudos-5' | 'clutch-2'
  title: string
  description: string
  current: number
  goal: number
  pct: number
  completed: boolean
}

export interface MonthlyChallengesSummary {
  monthLabel: string
  challenges: MonthlyChallenge[]
  completedCount: number
  total: number
  groupMonthlyMatches: number
}

export function computeMonthlyChallenges(input: {
  playerId: string
  matches: readonly MonthlyMatchInput[]
  kudosReceived?: number
  now?: Date
}): MonthlyChallengesSummary {
  const now = input.now ?? new Date()
  const year = now.getFullYear()
  const month = now.getMonth()
  const monthLabel = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  const inMonth = input.matches
    .filter((m) => {
      if (!m.finished_at || !m.winner) return false
      const d = new Date(m.finished_at)
      return d.getFullYear() === year && d.getMonth() === month
    })
    .sort((a, b) => (a.finished_at ?? '').localeCompare(b.finished_at ?? ''))

  let played = 0
  let curStreak = 0
  let bestStreak = 0
  let clutchWins = 0
  const partners = new Set<string>()

  for (const m of inMonth) {
    const onA = m.teamA.includes(input.playerId)
    const onB = m.teamB.includes(input.playerId)
    if (!onA && !onB) continue
    played += 1
    const myTeam: TeamId = onA ? 'A' : 'B'
    const won = m.winner === myTeam
    if (won) {
      curStreak += 1
      if (curStreak > bestStreak) bestStreak = curStreak
      if (Math.abs(m.scoreA - m.scoreB) === 2) clutchWins += 1
    } else {
      curStreak = 0
    }
    const side = onA ? m.teamA : m.teamB
    for (const pid of side) {
      if (pid !== input.playerId) partners.add(pid)
    }
  }

  const kudos = Math.max(0, input.kudosReceived ?? 0)

  const make = (
    id: MonthlyChallenge['id'],
    title: string,
    description: string,
    current: number,
    goal: number,
  ): MonthlyChallenge => {
    const clamped = Math.min(current, goal)
    return {
      id,
      title,
      description,
      current: clamped,
      goal,
      pct: Math.round((clamped / goal) * 100),
      completed: current >= goal,
    }
  }

  const challenges: MonthlyChallenge[] = [
    make('play-10', 'Court regular', 'Play 10 matches this month', played, 10),
    make('streak-3', 'Hot hand', 'Win 3 consecutive games this month', bestStreak, 3),
    make('partners-5', 'Social mixer', 'Play with 5 different partners', partners.size, 5),
    make('kudos-5', 'Community MVP', 'Earn 5 kudos from your crew', kudos, 5),
    make('clutch-2', 'Clutch finisher', 'Win 2 close games by 2 points', clutchWins, 2),
  ]

  return {
    monthLabel,
    challenges,
    completedCount: challenges.filter((c) => c.completed).length,
    total: challenges.length,
    groupMonthlyMatches: inMonth.length,
  }
}
