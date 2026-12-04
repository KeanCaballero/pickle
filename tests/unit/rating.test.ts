import { describe, expect, it } from 'vitest'
import { computeRatings, expectedScore, type RatedMatch } from '../../src/domain/rating'

const m = (id: string, finished_at: string, A: string[], B: string[], winner: 'A' | 'B'): RatedMatch => ({
  id, finished_at, teams: { A, B }, winner,
})

// Worked example used in docs/RATING.md
const M1 = m('m1', '2026-01-01T10:00:00Z', ['kean', 'alex'], ['mark', 'jay'], 'A')
const M2 = m('m2', '2026-01-01T11:00:00Z', ['kean', 'mark'], ['alex', 'jay'], 'A')
const M3 = m('m3', '2026-01-01T12:00:00Z', ['kean'], ['jay'], 'A')

describe('expectedScore', () => {
  it('is 0.5 for equal ratings', () => expect(expectedScore(1000, 1000)).toBe(0.5))
  it('favours the stronger side', () => expect(expectedScore(1032, 968)).toBeCloseTo(0.5911, 4))
})

describe('computeRatings', () => {
  it('everyone starts at 1000; an even doubles match moves ±16', () => {
    const r = computeRatings([M1])
    expect(Object.fromEntries(r.ratings)).toEqual({ kean: 1016, alex: 1016, mark: 984, jay: 984 })
    expect(r.changes.m1).toEqual({ kean: 16, alex: 16, mark: -16, jay: -16 })
  })

  it('uses the average of each team (worked example)', () => {
    const r = computeRatings([M1, M2, M3])
    expect(r.changes.m2).toEqual({ kean: 16, mark: 16, alex: -16, jay: -16 })
    expect(r.changes.m3).toEqual({ kean: 13, jay: -13 })
    expect(Object.fromEntries(r.ratings)).toEqual({ kean: 1045, alex: 1000, mark: 1000, jay: 955 })
  })

  it('replays in finished_at then id order, whatever the input order', () => {
    const a = computeRatings([M1, M2, M3])
    const b = computeRatings([M3, M1, M2])
    expect(b.ratings).toEqual(a.ratings)
    expect(b.changes).toEqual(a.changes)
  })

  it('a late-synced match lands in its played order and changes later deltas', () => {
    const late = m('m0', '2026-01-01T09:00:00Z', ['jay'], ['kean'], 'A') // played first, synced last
    const r = computeRatings([M1, M2, M3, late])
    expect(r.changes.m0).toEqual({ jay: 16, kean: -16 })
    expect(r.changes.m3).not.toEqual({ kean: 13, jay: -13 })
  })

  it('breaks finished_at ties by match id', () => {
    const x = m('b', '2026-01-01T10:00:00Z', ['p'], ['q'], 'A')
    const y = m('a', '2026-01-01T10:00:00Z', ['q'], ['p'], 'A')
    const r = computeRatings([x, y])
    expect(r.changes.a).toEqual({ q: 16, p: -16 }) // 'a' replays first at even ratings
  })

  it('rounds symmetrically so a match never mints points', () => {
    // 1000 vs 1100 → expected 0.3599; 32 × 0.6401 = 20.48 → ±20
    const r = computeRatings([
      m('x1', '2026-01-01', ['a'], ['b'], 'B'), m('x2', '2026-01-02', ['a'], ['b'], 'B'),
      m('x3', '2026-01-03', ['a'], ['b'], 'B'), m('x4', '2026-01-04', ['a'], ['b'], 'A'),
    ])
    for (const c of Object.values(r.changes)) {
      expect(Object.values(c).reduce((s, d) => s + d, 0)).toBe(0)
    }
  })
})
