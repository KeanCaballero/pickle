import { describe, expect, it } from 'vitest'
import { rivalHighlights, rivalOverviewList, rivalrySummary, type RivalryMatch } from '../../src/domain/rivalry'
import type { MatchFormat, TeamId } from '../../src/domain/types'

let n = 0
const m = (
  a: string[],
  b: string[],
  score_a: number,
  score_b: number,
  opts: { format?: MatchFormat; groupId?: string; groupName?: string; day?: number } = {},
): RivalryMatch => {
  n++
  const winner: TeamId = score_a > score_b ? 'A' : 'B'
  const format = opts.format ?? (a.length === 2 || b.length === 2 ? 'doubles' : 'singles')
  return {
    id: `m${n}`,
    finished_at: `2026-12-${String(opts.day ?? n).padStart(2, '0')}T10:00:00Z`,
    format,
    groupId: opts.groupId ?? 'g1',
    groupName: opts.groupName ?? 'Sunday Crew',
    score_a,
    score_b,
    winner,
    teams: { A: a, B: b },
  }
}

describe('rivalry domain (M15)', () => {
  it('separates together vs against and singles vs doubles', () => {
    const matches = [
      m(['me'], ['sam'], 11, 7, { day: 1 }),
      m(['me'], ['sam'], 9, 11, { day: 2 }),
      m(['me', 'ana'], ['sam', 'jay'], 11, 4, { day: 3 }),
      m(['me', 'sam'], ['ana', 'jay'], 11, 6, { day: 4 }), // together, NOT against
    ]
    const s = rivalrySummary('me', 'sam', matches)
    expect(s.against).toEqual({ games: 3, wins: 2, losses: 1, winRate: 2 / 3 })
    expect(s.together).toEqual({ games: 1, wins: 1, losses: 0, winRate: 1 })
    expect(s.singles).toEqual({ games: 2, wins: 1, losses: 1, winRate: 0.5 })
    expect(s.doubles).toEqual({ games: 1, wins: 1, losses: 0, winRate: 1 })
    expect(s.label).toBe('Close rivalry')
    expect(s.latest?.id).toBe(matches[2]!.id)
    expect(s.recent.map((r) => r.id)).toEqual([matches[2]!.id, matches[1]!.id, matches[0]!.id])
  })

  it('handles empty match history without division by zero', () => {
    const s = rivalrySummary('me', 'sam', [])
    expect(s.against).toEqual({ games: 0, wins: 0, losses: 0, winRate: null })
    expect(s.together).toEqual({ games: 0, wins: 0, losses: 0, winRate: null })
    expect(s.latest).toBeNull()
    expect(s.recent).toEqual([])
    expect(s.label).toBeNull()
    expect(rivalOverviewList('me', [])).toEqual([])
    expect(rivalHighlights('me', [])).toEqual({ mostPlayed: null, closest: null, mostWins: null })
  })

  it('applies group and format filters consistently', () => {
    const matches = [
      m(['me'], ['sam'], 11, 5, { groupId: 'g1', format: 'singles', day: 1 }),
      m(['me', 'ana'], ['sam', 'jay'], 6, 11, { groupId: 'g1', format: 'doubles', day: 2 }),
      m(['me'], ['sam'], 11, 8, { groupId: 'g2', format: 'singles', day: 3 }),
    ]
    const g1 = rivalrySummary('me', 'sam', matches, { groupId: 'g1' })
    expect(g1.against).toEqual({ games: 2, wins: 1, losses: 1, winRate: 0.5 })
    expect(g1.recent).toHaveLength(2)

    const singles = rivalrySummary('me', 'sam', matches, { format: 'singles' })
    expect(singles.against).toEqual({ games: 2, wins: 2, losses: 0, winRate: 1 })
    expect(singles.doubles).toEqual({ games: 0, wins: 0, losses: 0, winRate: null })
  })

  it('distinguishes mostPlayed, closest, and mostWins highlights', () => {
    const matches = [
      // Sam: 4 games, 1-3 (most played, not closest, not most wins)
      m(['me'], ['sam'], 11, 9, { day: 1 }),
      m(['me'], ['sam'], 5, 11, { day: 2 }),
      m(['me'], ['sam'], 4, 11, { day: 3 }),
      m(['me'], ['sam'], 6, 11, { day: 4 }),
      // Jay: 3 games, 2-1 (closest: |2-1| = 1 with 3+ games)
      m(['me'], ['jay'], 11, 8, { day: 5 }),
      m(['me'], ['jay'], 11, 9, { day: 6 }),
      m(['me'], ['jay'], 8, 11, { day: 7 }),
      // Ana: 3 games, 3-0 (most wins: 3 wins)
      m(['me'], ['ana'], 11, 3, { day: 8 }),
      m(['me'], ['ana'], 11, 4, { day: 9 }),
      m(['me'], ['ana'], 11, 2, { day: 10 }),
    ]
    const h = rivalHighlights('me', matches)
    expect(h.mostPlayed?.opponentId).toBe('sam')
    expect(h.closest?.opponentId).toBe('jay')
    expect(h.mostWins?.opponentId).toBe('ana')
  })

  it('orders rivalOverviewList by most played, then wins, then id, and assigns rivalry labels', () => {
    const matches = [
      m(['me'], ['sam'], 11, 2, { day: 1 }),
      m(['me'], ['sam'], 11, 3, { day: 2 }),
      m(['me'], ['sam'], 11, 4, { day: 3 }),
      m(['me'], ['ana'], 2, 11, { day: 4 }),
      m(['me'], ['ana'], 3, 11, { day: 5 }),
      m(['me'], ['ana'], 4, 11, { day: 6 }),
    ]
    expect(rivalrySummary('me', 'sam', matches).label).toBe('Leading')
    expect(rivalrySummary('me', 'ana', matches).label).toBe('Trailing')
    const list = rivalOverviewList('me', matches)
    expect(list.map((r) => r.opponentId)).toEqual(['sam', 'ana'])
    expect(list[0]!.winRate).toBe(1)
  })
})
