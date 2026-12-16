import { describe, expect, it } from 'vitest'
import { buildGroupLeague } from '../../src/app/league'
import { computeMonthlyChallenges } from '../../src/domain/challenges'
import { buildGroupHallOfFame } from '../../src/domain/hallOfFame'
import type { GroupMemberRow, MatchPlayerRow, MatchRow, PlayerRow } from '../../src/db/schema'

const p = (id: string, name: string): PlayerRow => ({
  id,
  display_name: name,
  avatar: '🥒',
  created_at: '2026-01-01T00:00:00Z',
})

const member = (pid: string): GroupMemberRow => ({
  group_id: 'g1',
  player_id: pid,
  role: 'member',
  joined_at: '2026-01-01T00:00:00Z',
})

describe('M30 Group Hall of Fame', () => {
  it('computes All-Time #1, Most Wins, Longest Streak, Best Duo, and Most Improved', () => {
    const players = [p('a', 'Kean'), p('b', 'Mariel'), p('c', 'Jay'), p('d', 'Mark')]
    const members = players.map((x) => member(x.id))
    const matches: MatchRow[] = []
    const roster: MatchPlayerRow[] = []

    for (let i = 1; i <= 4; i++) {
      const id = `m${i}`
      matches.push({
        id,
        number: i,
        group_id: 'g1',
        scorer_id: 'a',
        created_by: 'a',
        format: 'doubles',
        target_points: 11,
        win_by: 2,
        status: 'completed',
        score_a: 11,
        score_b: 7,
        winner: 'A',
        location: null,
        notes: null,
        started_at: `2026-12-0${i}T10:00:00Z`,
        finished_at: `2026-12-0${i}T10:20:00Z`,
        created_at: `2026-12-0${i}T10:00:00Z`,
        sync_status: 'synced',
      })
      roster.push(
        { match_id: id, player_id: 'a', team: 'A', position: 1 },
        { match_id: id, player_id: 'b', team: 'A', position: 2 },
        { match_id: id, player_id: 'c', team: 'B', position: 1 },
        { match_id: id, player_id: 'd', team: 'B', position: 2 },
      )
    }

    const { league } = buildGroupLeague(players, matches, roster, members)
    const hof = buildGroupHallOfFame(league)
    expect(hof.find((x) => x.id === 'king')).toBeDefined()
    expect(hof.find((x) => x.id === 'most-wins')?.stat).toContain('4 wins')
    expect(hof.find((x) => x.id === 'streak')?.stat).toBe('4 in a row')
    expect(hof.find((x) => x.id === 'duo')?.holder).toContain('Kean')
    expect(hof.find((x) => x.id === 'most-improved')).toBeDefined()
  })
})

describe('M30 Monthly Challenges', () => {
  it('tracks current-month progress across all 5 challenges and ignores previous months', () => {
    const now = new Date('2026-12-16T12:00:00Z')
    const out = computeMonthlyChallenges({
      playerId: 'kean',
      kudosReceived: 6,
      now,
      matches: [
        { finished_at: '2026-12-02T10:00:00Z', winner: 'A', teamA: ['kean', 'p1'], teamB: ['x', 'y'], scoreA: 11, scoreB: 9 },
        { finished_at: '2026-12-04T10:00:00Z', winner: 'A', teamA: ['kean', 'p2'], teamB: ['x', 'y'], scoreA: 11, scoreB: 9 },
        { finished_at: '2026-12-06T10:00:00Z', winner: 'A', teamA: ['kean', 'p3'], teamB: ['x', 'y'], scoreA: 11, scoreB: 5 },
        // Previous month -> ignored
        { finished_at: '2026-11-28T10:00:00Z', winner: 'A', teamA: ['kean', 'p4'], teamB: ['x', 'y'], scoreA: 11, scoreB: 9 },
      ],
    })

    expect(out.monthLabel).toBe('December 2026')
    expect(out.groupMonthlyMatches).toBe(3)
    expect(out.challenges.find((c) => c.id === 'play-10')?.current).toBe(3)
    expect(out.challenges.find((c) => c.id === 'streak-3')?.completed).toBe(true)
    expect(out.challenges.find((c) => c.id === 'partners-5')?.current).toBe(3)
    expect(out.challenges.find((c) => c.id === 'kudos-5')?.completed).toBe(true)
    expect(out.challenges.find((c) => c.id === 'clutch-2')?.completed).toBe(true)
    expect(out.completedCount).toBe(3)
  })
})
