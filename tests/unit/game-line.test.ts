import { describe, expect, it } from 'vitest'
import { formatDelta, gameLine } from '../../src/domain/gameLine'
import type { HistoryItem } from '../../src/sync/overall'

const names: Record<string, string> = { k: 'Kean', m: 'Mariel', s: 'Sam', j: 'Jay', a: 'Ana', x: 'Mark' }
const nameOf = (id: string) => names[id] ?? '?'
const r = (player_id: string, team: 'A' | 'B', position: number) =>
  ({ match_id: 'g', player_id, team, position, display_name: names[player_id]!, avatar: '🥒' }) as HistoryItem['roster'][number]

function item(a: string[], b: string[], score: [number, number], delta: number | null): HistoryItem {
  return {
    match: { id: 'g', number: 1, group_id: 'grp', format: a.length === 1 ? 'singles' : 'doubles', status: 'completed', score_a: score[0], score_b: score[1], winner: score[0] > score[1] ? 'A' : 'B', finished_at: '2026-12-14T01:00:00Z', location: null },
    roster: [...a.map((p, i) => r(p, 'A', i)), ...b.map((p, i) => r(p, 'B', i))],
    groupName: 'Crew',
    delta,
  }
}

describe('gameLine', () => {
  it('doubles win from my side', () => {
    expect(gameLine(item(['k', 'm'], ['s', 'j'], [11, 9], 15), 'k', nameOf)).toEqual({ won: true, title: 'Beat Sam & Jay', partner: 'with Mariel', score: '11–9', delta: 15 })
  })
  it('doubles loss on side B puts my score first', () => {
    const g = gameLine(item(['x', 'a'], ['k', 'm'], [11, 9], -12), 'k', nameOf)
    expect(g.score).toBe('9–11')
    expect(g.title).toBe('Lost to Mark & Ana')
    expect(g.won).toBe(false)
  })
  it('singles has no partner', () => {
    expect(gameLine(item(['k'], ['s'], [11, 4], 8), 'k', nameOf).partner).toBeNull()
  })
  it('keeps an unknown delta as null', () => {
    expect(gameLine(item(['k', 'm'], ['s', 'j'], [11, 9], null), 'k', nameOf).delta).toBeNull()
  })
  it('formatDelta signs with a real minus', () => {
    expect(formatDelta(15)).toBe('+15')
    expect(formatDelta(-12)).toBe('−12')
    expect(formatDelta(0)).toBe('+0')
  })
})
