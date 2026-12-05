import { describe, expect, it } from 'vitest'
import { bestDuos, bestPartners, headToHead, rivals, type ProfileMatch } from '../../src/domain/profile'

let t = 0
const m = (A: string[], B: string[], winner: 'A' | 'B'): ProfileMatch => ({
  id: `m${++t}`,
  finished_at: `2026-12-0${t}T10:00:00.000Z`,
  winner,
  teams: { A, B },
})

// k = Kean, a = Alex, m = Mark, j = Jay, s = Sam
const ms: ProfileMatch[] = [
  m(['k', 'a'], ['m', 'j'], 'A'),
  m(['k', 'a'], ['m', 'j'], 'A'),
  m(['k', 'a'], ['m', 'j'], 'B'),
  m(['k', 'm'], ['a', 'j'], 'A'),
  m(['k'], ['m'], 'B'), // singles
  m(['k', 's'], ['a', 'm'], 'A'),
]

describe('bestPartners', () => {
  it('only lists partners with at least 3 games together', () => {
    expect(bestPartners('k', ms)).toEqual([{ partnerId: 'a', wins: 2, losses: 1, played: 3 }])
  })

  it('sorts by win rate, then games played, and singles give no partner', () => {
    expect(bestPartners('k', ms, 1).map((p) => [p.partnerId, p.played])).toEqual([
      ['m', 1],
      ['s', 1],
      ['a', 3],
    ])
  })
})

describe('rivals', () => {
  it('lists opponents by games played, singles included', () => {
    expect(rivals('k', ms)).toEqual([
      { opponentId: 'm', wins: 3, losses: 2, played: 5 },
      { opponentId: 'j', wins: 3, losses: 1, played: 4 },
      { opponentId: 'a', wins: 2, losses: 0, played: 2 },
    ])
  })
})

describe('headToHead', () => {
  it('counts games with and against another player, from my side', () => {
    expect(headToHead('k', 'a', ms)).toEqual({ with: { wins: 2, losses: 1 }, against: { wins: 2, losses: 0 } })
  })

  it('is empty for two players who never met', () => {
    expect(headToHead('s', 'j', ms)).toEqual({ with: { wins: 0, losses: 0 }, against: { wins: 0, losses: 0 } })
  })
})

describe('bestDuos', () => {
  it('lists doubles pairs with 3+ games, best win rate first', () => {
    expect(bestDuos(ms)).toEqual([
      { players: ['a', 'k'], wins: 2, losses: 1, played: 3 },
      { players: ['j', 'm'], wins: 1, losses: 2, played: 3 },
    ])
  })
})
