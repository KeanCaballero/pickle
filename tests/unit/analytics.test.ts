import { describe, expect, it } from 'vitest'
import { filterGames, longestWinStreak, monthly, ratingAfter, rollingWinRate, UNLOCK_GAMES, type Game } from '../../src/domain/analytics'

let n = 0
/** A finished game on a local date; `won` and the rating change. */
const g = (date: string, won: boolean, delta: number | null = won ? 10 : -10, extra: Partial<Game> = {}): Game => ({
  id: `m${++n}`,
  finished_at: new Date(`${date}T18:00:00`).toISOString(),
  won,
  delta,
  groupId: 'g1',
  format: 'doubles',
  ...extra,
})

describe('analytics', () => {
  it('unlocks after 5 games', () => {
    expect(UNLOCK_GAMES).toBe(5)
  })

  it('rolling win rate over the last 10 games (fewer at the start)', () => {
    const games = Array.from({ length: 12 }, (_, i) => g(`2026-10-${String(i + 1).padStart(2, '0')}`, i % 2 === 0))
    const r = rollingWinRate(games)
    expect(r).toHaveLength(12)
    expect(r[0]).toBe(1) // W
    expect(r[1]).toBe(0.5) // W L
    expect(r[11]).toBe(0.5) // last 10 alternate
  })

  it('longest win streak, in game order', () => {
    const games = [g('2026-11-01', true), g('2026-11-02', true), g('2026-11-03', false), g('2026-11-04', true), g('2026-11-05', true), g('2026-11-06', true)]
    expect(longestWinStreak(games)).toBe(3)
    expect(longestWinStreak([])).toBe(0)
  })

  it('monthly: last 6 months, newest first, with W–L, win rate and rating change; best month needs 5+ games', () => {
    const games = [
      ...Array.from({ length: 5 }, (_, i) => g(`2026-11-${10 + i}`, i < 4, i < 4 ? 8 : -6)), // Nov: 4–1, +26
      g('2026-12-01', true, 12),
      g('2026-12-02', true, 9), // Dec: 2–0 but only 2 games
      g('2026-04-01', true, 5), // older than 6 months
    ]
    const now = new Date('2026-12-05T12:00:00')
    const rows = monthly(games, now)
    expect(rows.map((r) => r.month)).toEqual(['2026-12', '2026-11', '2026-10', '2026-09', '2026-08', '2026-07'])
    expect(rows[0]).toMatchObject({ games: 2, wins: 2, losses: 0, winRate: 1, ratingChange: 21, best: false })
    expect(rows[1]).toMatchObject({ games: 5, wins: 4, losses: 1, winRate: 0.8, ratingChange: 26, best: true })
    expect(rows[2]).toMatchObject({ games: 0, winRate: null, best: false })
  })

  it('filters by group and format', () => {
    const games = [g('2026-11-01', true, 1, { groupId: 'g1', format: 'singles' }), g('2026-11-02', true, 1, { groupId: 'g2', format: 'doubles' })]
    expect(filterGames(games, { groupId: 'g2' }).map((x) => x.groupId)).toEqual(['g2'])
    expect(filterGames(games, { format: 'singles' }).map((x) => x.format)).toEqual(['singles'])
    expect(filterGames(games, {})).toHaveLength(2)
  })

  it('rating after each game, anchored on the current rating (works on a partial list)', () => {
    const a = g('2026-11-01', true, 15)
    const b = g('2026-11-02', false, -12)
    const c = g('2026-11-03', true, 8)
    // Only the newest two are loaded, and the player is on 911 now.
    const after = ratingAfter([c, b], 911)
    expect(after.get(c.id)).toBe(911)
    expect(after.get(b.id)).toBe(903)
    // No anchor: from 1000, oldest first.
    expect([...ratingAfter([a, b, c]).values()]).toEqual([1015, 1003, 1011])
  })
})
