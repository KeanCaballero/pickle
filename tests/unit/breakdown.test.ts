import { describe, expect, it } from 'vitest'
import { averageMargin, byFormat, closeRecord, partnerRecords, rivals, type DetailGame } from '../../src/domain/breakdown'

let n = 0
const g = (won: boolean, my: number, their: number, partners: string[], opponents: string[]): DetailGame => ({
  id: `g${++n}`, finished_at: `2026-11-${String(n).padStart(2, '0')}T10:00:00Z`, won, myPoints: my, theirPoints: their,
  format: partners.length ? 'doubles' : 'singles', partners, opponents,
})

describe('breakdown', () => {
  it('close games are the ones decided by 2 points', () => {
    const games = [g(true, 11, 9, [], ['x']), g(false, 12, 14, [], ['x']), g(true, 11, 2, [], ['x'])]
    expect(closeRecord(games)).toMatchObject({ games: 2, wins: 1, losses: 1, winRate: 0.5 })
  })

  it('average margin is points for minus against per game, to one decimal', () => {
    expect(averageMargin([g(true, 11, 5, [], ['x']), g(false, 9, 11, [], ['x']), g(true, 11, 10, [], ['x'])])).toBe(1.7)
    expect(averageMargin([])).toBeNull()
  })

  it('splits singles and doubles', () => {
    const r = byFormat([g(true, 11, 5, [], ['x']), g(false, 9, 11, ['p'], ['x', 'y']), g(true, 11, 7, ['p'], ['x', 'y'])])
    expect(r.singles).toMatchObject({ games: 1, wins: 1, winRate: 1 })
    expect(r.doubles).toMatchObject({ games: 2, wins: 1, losses: 1 })
  })

  it('best partners need 3 games together and sort by win rate, then games', () => {
    const games = [
      ...[true, true, false].map((w) => g(w, 11, 5, ['ana'], ['x', 'y'])),
      ...[true, true, true, false].map((w) => g(w, 11, 5, ['ben'], ['x', 'y'])),
      g(true, 11, 5, ['cy'], ['x', 'y']),
    ]
    expect(partnerRecords(games).map((p) => [p.id, p.wins, p.losses])).toEqual([['ben', 3, 1], ['ana', 2, 1]])
  })

  it('toughest opponent beats you most; favourite you beat most; 3 games minimum', () => {
    const games = [
      ...[false, false, false, true].map((w) => g(w, 11, 5, [], ['nem'])),
      ...[true, true, true].map((w) => g(w, 11, 5, [], ['fav'])),
      g(false, 3, 11, [], ['once']),
      g(false, 3, 11, [], ['once']),
    ]
    const r = rivals(games)
    expect(r.toughest).toMatchObject({ id: 'nem', wins: 1, losses: 3 })
    expect(r.favorite).toMatchObject({ id: 'fav', wins: 3, losses: 0 })
  })

  it('no rivals when no one is clearly ahead', () => {
    const games = [true, false, true, false].map((w) => g(w, 11, 9, [], ['even']))
    expect(rivals(games)).toEqual({ toughest: null, favorite: null })
  })
})
