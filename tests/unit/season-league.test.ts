import { describe, expect, it } from 'vitest'
import { buildGroupSeasons } from '../../src/app/league'
import type { GroupMemberRow, MatchPlayerRow, MatchRow, PlayerRow } from '../../src/db/schema'

const p = (id: string): PlayerRow => ({ id, display_name: id.toUpperCase(), avatar: '🥒', created_at: '2026-01-01' })
const at = (y: number, m: number, d: number) => new Date(y, m, d, 18).toISOString()
const match = (id: string, finished: string, winner: 'A' | 'B'): MatchRow => ({
  id, group_id: 'g', number: 1, created_by: 'a', scorer_id: 'a', format: 'singles', status: 'completed', target_points: 11, win_by: 2,
  score_a: 11, score_b: 5, winner, location: null, notes: null, created_at: finished, started_at: finished, finished_at: finished, sync_status: 'synced',
})
const r = (match_id: string, player_id: string, team: 'A' | 'B'): MatchPlayerRow => ({ match_id, player_id, team, position: 0 })
const member = (player_id: string): GroupMemberRow => ({ group_id: 'g', player_id, role: 'member', joined_at: '2026-01-01' })

// a beats b five times in Jul–Sep; b beats a once in Oct–Dec. "Now" is mid-November.
const players = [p('a'), p('b'), p('c')]
const summer = [1, 2, 3, 4, 5].map((d) => match(`s${d}`, at(2026, 7, d), 'A'))
const spring = match('apr', at(2026, 3, 10), 'B')
const fall = match('f1', at(2026, 10, 3), 'B')
const matches = [...summer, spring, fall]
const roster = matches.flatMap((m) => [r(m.id, 'a', 'A'), r(m.id, 'b', 'B')])
const now = new Date(2026, 10, 15)
const seasons = buildGroupSeasons(players, matches, roster, [member('a'), member('b'), member('c')], now)

describe('buildGroupSeasons', () => {
  it('starts everyone at 1000 again in the new season', () => {
    expect(seasons.current.id).toBe('2026-Q4')
    expect(seasons.current.league.completed.map((c) => c.match.id)).toEqual(['f1'])
    expect(seasons.current.league.ranked.map((x) => [x.player.id, x.rating])).toEqual([['b', 1016], ['a', 984]])
    expect(seasons.current.unranked.map((x) => x.id)).toEqual(['c'])
  })

  it('lists past seasons that had matches, newest first, never the current one', () => {
    expect(seasons.past.map((s) => s.id)).toEqual(['2026-Q3', '2026-Q2'])
  })

  it('names the champion of a past season', () => {
    expect(seasons.past[0]!.champion?.player.id).toBe('a')
    expect(seasons.past[1]!.champion).toBeNull() // one match each: no one reached 5
  })
})
