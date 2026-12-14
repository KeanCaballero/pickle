import { describe, expect, it } from 'vitest'
import { filterHistory, isFiltered, NO_FILTERS, type HistoryFilters } from '../../src/domain/historyFilter'
import type { HistoryItem } from '../../src/sync/overall'

const N: Record<string, string> = { k: 'Kean', m: 'Mariel', x: 'Mark', j: 'Jay', s: 'Sam' }
let n = 0
function game(day: string, group: string, opp: string[], won: boolean, partner?: string): HistoryItem {
  const id = `g${++n}`
  const a = partner ? ['k', partner] : ['k']
  const roster = [...a.map((p, i) => ({ p, t: 'A' as const, i })), ...opp.map((p, i) => ({ p, t: 'B' as const, i }))]
    .map(({ p, t, i }) => ({ match_id: id, player_id: p, team: t, position: i, display_name: N[p]!, avatar: '🥒' })) as HistoryItem['roster']
  // Local noon, so the day doesn't move with the test machine's time zone.
  const [y, mo, d] = day.split('-').map(Number)
  return {
    match: { id, number: n, group_id: group, format: partner ? 'doubles' : 'singles', status: 'completed', score_a: won ? 11 : 5, score_b: won ? 5 : 11, winner: won ? 'A' : 'B', finished_at: new Date(y!, mo! - 1, d!, 12).toISOString(), location: null },
    roster, groupName: group, delta: null,
  }
}

const items = [
  game('2026-12-14', 'crew', ['x', 'j'], true, 'm'),
  game('2026-12-08', 'crew', ['s'], false),
  game('2026-12-01', 'tue', ['x'], true),
  game('2026-11-20', 'tue', ['s', 'j'], false, 'm'),
  game('2026-12-08', 'tue', ['j', 's'], true, 'x'),
  game('2026-11-20', 'crew', ['j'], true),
]
const now = new Date(2026, 11, 14, 12) // Monday
const f = (p: Partial<HistoryFilters>) => filterHistory(items, 'k', { ...NO_FILTERS, ...p }, now)
const days = (xs: HistoryItem[]) => xs.map((x) => new Date(x.match.finished_at!).getDate()).sort((a, b) => a - b)

describe('filterHistory', () => {
  it('searches other players by name, ignoring case and spaces', () => {
    const got = f({ query: '  MARK ' })
    expect(got.map((x) => x.match.id)).toEqual([items[0]!.match.id, items[2]!.match.id, items[4]!.match.id])
  })
  it('keeps only losses from my side', () => {
    expect(f({ result: 'lost' })).toEqual([items[1], items[3]])
  })
  it('this week starts Monday 00:00 local', () => {
    expect(f({ range: 'week' })).toEqual([items[0]])
  })
  it('this month starts on the 1st', () => {
    expect(days(f({ range: 'month' }))).toEqual([1, 8, 8, 14])
  })
  it('custom dates are inclusive at both ends', () => {
    expect(days(f({ range: 'custom', from: '2026-12-01', to: '2026-12-08' }))).toEqual([1, 8, 8])
  })
  it('group, format and result combine', () => {
    expect(f({ groupId: 'tue', format: 'doubles', result: 'won' })).toEqual([items[4]])
  })
  it('knows when nothing is filtered', () => {
    expect(isFiltered(NO_FILTERS)).toBe(false)
    expect(isFiltered({ ...NO_FILTERS, query: 'a' })).toBe(true)
  })
})
