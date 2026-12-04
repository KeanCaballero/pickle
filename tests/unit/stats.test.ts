import { describe, expect, it } from 'vitest'
import { playerRecord, type RecordMatch } from '../../src/domain/stats'

const m = (id: string, finished: string, myTeam: 'A' | 'B', winner: 'A' | 'B'): RecordMatch => ({
  id, finished_at: finished, myTeam, winner,
})

describe('playerRecord', () => {
  it('is empty with no matches', () => {
    expect(playerRecord([])).toEqual({ games: 0, wins: 0, losses: 0, winRate: null, streak: null, form: [] })
  })

  it('counts wins, losses and win rate', () => {
    const r = playerRecord([m('1', '2026-01-01', 'A', 'A'), m('2', '2026-01-02', 'B', 'A'), m('3', '2026-01-03', 'A', 'A')])
    expect(r).toMatchObject({ games: 3, wins: 2, losses: 1, winRate: 2 / 3 })
  })

  it('reports the current streak from the most recent match', () => {
    const r = playerRecord([m('1', '2026-01-01', 'A', 'B'), m('2', '2026-01-02', 'A', 'A'), m('3', '2026-01-03', 'A', 'A')])
    expect(r.streak).toEqual({ result: 'W', count: 2 })
  })

  it('gives recent form newest first, max 5, independent of input order', () => {
    const ms = ['W', 'L', 'W', 'W', 'L', 'W'].map((res, i) => m(String(i), `2026-01-0${i + 1}`, 'A', res === 'W' ? 'A' : 'B'))
    expect(playerRecord([...ms].reverse()).form).toEqual(['W', 'L', 'W', 'W', 'L'])
  })

  it('breaks finished_at ties by match id', () => {
    const r = playerRecord([m('b', '2026-01-01', 'A', 'A'), m('a', '2026-01-01', 'A', 'B')])
    expect(r.form).toEqual(['W', 'L'])
  })
})
