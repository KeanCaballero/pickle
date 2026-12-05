import { describe, expect, it } from 'vitest'
import { summarize, validRoster, type OverallMatch } from '../../supabase/functions/_shared/overall'
import { computeRatings } from '../../src/domain/rating'

const m = (id: string, day: number, a: string[], b: string[], winner: 'A' | 'B'): OverallMatch => ({
  id,
  finished_at: `2026-01-${String(day).padStart(2, '0')}T10:00:00Z`,
  format: a.length === 2 ? 'doubles' : 'singles',
  teams: { A: a, B: b },
  winner,
})

describe('summarize (recompute-ratings)', () => {
  it('uses the same ratings as the app', () => {
    const ms = [m('m1', 1, ['x'], ['y'], 'A'), m('m2', 2, ['x', 'y'], ['z', 'w'], 'B')]
    const { rows } = summarize(ms)
    const { ratings } = computeRatings(ms)
    for (const r of rows) expect(r.rating).toBe(ratings.get(r.player_id))
  })
  it('counts wins, losses, a signed streak and the last results', () => {
    const ms = [m('m1', 1, ['x'], ['y'], 'A'), m('m2', 2, ['x'], ['y'], 'A'), m('m3', 3, ['x'], ['y'], 'B')]
    const x = summarize(ms).rows.find((r) => r.player_id === 'x')!
    expect(x).toMatchObject({ wins: 2, losses: 1, streak: -1, form: 'WWL' })
    const y = summarize(ms).rows.find((r) => r.player_id === 'y')!
    expect(y).toMatchObject({ wins: 1, losses: 2, streak: 1, form: 'LLW' })
  })
  it('keeps only the last 5 results in form', () => {
    const ms = [1, 2, 3, 4, 5, 6, 7].map((d) => m(`m${d}`, d, ['x'], ['y'], d <= 2 ? 'B' : 'A'))
    const x = summarize(ms).rows.find((r) => r.player_id === 'x')!
    expect(x.form).toBe('WWWWW')
    expect(x.streak).toBe(5)
  })
  it('lists one change per rostered player per match', () => {
    const { changes } = summarize([m('m1', 1, ['x', 'y'], ['z', 'w'], 'A')])
    expect(changes).toHaveLength(4)
    expect(changes.find((c) => c.player_id === 'z')).toEqual({ match_id: 'm1', player_id: 'z', delta: -16 })
  })
  it('skips a match whose roster is incomplete, so no rating is NaN', () => {
    const broken: OverallMatch = { ...m('bad', 1, ['x', 'y'], [], 'A'), format: 'doubles' }
    expect(validRoster(broken)).toBe(false)
    const { rows, changes } = summarize([broken, m('ok', 2, ['x'], ['y'], 'A')])
    expect(changes.every((c) => c.match_id === 'ok')).toBe(true)
    expect(rows.every((r) => Number.isFinite(r.rating))).toBe(true)
  })
})
