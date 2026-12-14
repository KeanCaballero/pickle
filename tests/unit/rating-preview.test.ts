import { describe, expect, it } from 'vitest'
import { passLine, previewRatings } from '../../src/domain/ratingPreview'

const m = (id: string, at: string, A: string[], B: string[], winner: 'A' | 'B') => ({ id, finished_at: at, teams: { A, B }, winner })

describe('PickleRank preview (M9 Part 2)', () => {
  it('fresh doubles: each winner +16, each loser −16', () => {
    const p = previewRatings([], m('n', '2026-12-14T10:00:00Z', ['a1', 'a2'], ['b1', 'b2'], 'A'))
    expect(p.rows).toEqual([
      { playerId: 'a1', before: 1000, after: 1016, delta: 16 },
      { playerId: 'a2', before: 1000, after: 1016, delta: 16 },
      { playerId: 'b1', before: 1000, after: 984, delta: -16 },
      { playerId: 'b2', before: 1000, after: 984, delta: -16 },
    ])
  })

  it('an upset passes the player beaten, not one tied above', () => {
    const done = [m('1', '2026-12-01T00:00:00Z', ['X'], ['Y'], 'A'), m('2', '2026-12-02T00:00:00Z', ['Z'], ['W'], 'A')]
    const p = previewRatings(done, m('n', '2026-12-14T10:00:00Z', ['Y'], ['X'], 'A'))
    expect(p.rows[0]).toEqual({ playerId: 'Y', before: 984, after: 1001, delta: 17 })
    expect(p.passed.Y).toEqual(['X'])
    expect(p.rankAfter.Y).toBe(2)
    expect(p.passed.X).toEqual([])
  })

  it('a player with no earlier games is never "passed"', () => {
    const done = [m('1', '2026-12-01T00:00:00Z', ['X'], ['Y'], 'A')]
    const p = previewRatings(done, m('n', '2026-12-14T10:00:00Z', ['Y'], ['N'], 'A'))
    expect(p.passed.Y).toEqual([])
  })

  it('pass line copy', () => {
    expect(passLine(1, ['Mark'])).toBe('you pass Mark for #1')
    expect(passLine(3, ['Mark', 'Sam'])).toBe('you pass Mark and Sam, now #3')
    expect(passLine(2, ['A', 'B', 'C'])).toBe('you pass A, B and C, now #2')
    expect(passLine(4, [])).toBeNull()
  })
})
