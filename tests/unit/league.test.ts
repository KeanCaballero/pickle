import { describe, expect, it } from 'vitest'
import { buildLeague } from '../../src/app/league'
import type { MatchPlayerRow, MatchRow, PlayerRow } from '../../src/db/schema'

const p = (id: string): PlayerRow => ({ id, display_name: id.toUpperCase(), avatar: '🥒', created_at: '2026-01-01' })
const match = (id: string, finished: string | null, winner: 'A' | 'B' | null, status: MatchRow['status'] = 'completed'): MatchRow => ({
  id, group_id: 'g', number: 1, created_by: 'a', scorer_id: 'a', format: 'singles', status, target_points: 11, win_by: 2,
  score_a: 11, score_b: 5, winner, location: null, notes: null, created_at: '2026-01-01', started_at: '2026-01-01', finished_at: finished, sync_status: 'synced',
})
const r = (match_id: string, player_id: string, team: 'A' | 'B'): MatchPlayerRow => ({ match_id, player_id, team, position: 0 })

describe('buildLeague', () => {
  const players = [p('a'), p('b'), p('c')]
  const matches = [match('m1', '2026-01-02', 'A'), match('live', null, null, 'active')]
  const roster = [r('m1', 'a', 'A'), r('m1', 'b', 'B'), r('live', 'a', 'A'), r('live', 'c', 'B')]
  const league = buildLeague(players, matches, roster)

  it('ranks only players with completed matches, best first', () => {
    expect(league.ranked.map((x) => [x.player.id, x.rating])).toEqual([['a', 1016], ['b', 984]])
    expect(league.unranked.map((x) => x.id)).toEqual(['c'])
  })
  it('ignores live matches', () => {
    expect(league.completed.map((c) => c.match.id)).toEqual(['m1'])
  })
  it('exposes per-match changes and records', () => {
    expect(league.changeFor('m1', 'b')).toBe(-16)
    expect(league.recordOf('a')).toMatchObject({ games: 1, wins: 1 })
    expect(league.ratingOf('c')).toBe(1000)
  })
})

describe('buildLeague with a broken roster', () => {
  it('skips a completed match missing a side (no NaN ratings)', () => {
    const players = [p('a'), p('b')]
    const matches = [match('bad', '2026-01-01', 'A'), match('ok', '2026-01-02', 'A')]
    const roster = [r('bad', 'a', 'A'), r('ok', 'a', 'A'), r('ok', 'b', 'B')]
    const league = buildLeague(players, matches, roster)
    expect(league.completed.map((c) => c.match.id)).toEqual(['ok'])
    expect(league.ratingOf('a')).toBe(1016)
  })
})
