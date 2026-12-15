import { describe, expect, it } from 'vitest'
import { CHAMPION_MIN_MATCHES, seasonChampion, seasonEnd, seasonLabel, seasonOf, seasonRange, seasonStart } from '../../src/domain/seasons'

const local = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m, d, h, min).toISOString()

describe('seasons', () => {
  it('puts each date in its calendar quarter', () => {
    expect(seasonOf(local(2026, 1, 14))).toBe('2026-Q1')
    expect(seasonOf(local(2026, 4, 2))).toBe('2026-Q2')
    expect(seasonOf(local(2026, 8, 30))).toBe('2026-Q3')
    expect(seasonOf(local(2026, 11, 31, 23, 59))).toBe('2026-Q4')
  })

  it('uses local time at the season edge: 00:30 on New Year’s Day is the new season', () => {
    expect(seasonOf(local(2027, 0, 1, 0, 30))).toBe('2027-Q1')
  })

  it('names seasons by their months and dates', () => {
    expect(seasonLabel('2026-Q4')).toBe('Oct – Dec 2026')
    expect(seasonLabel('2027-Q1')).toBe('Jan – Mar 2027')
    expect(seasonRange('2026-Q4')).toBe('Oct 1 – Dec 31')
    expect(seasonRange('2026-Q2')).toBe('Apr 1 – Jun 30')
  })

  it('starts on the first day and ends where the next season starts', () => {
    expect(seasonStart('2026-Q4')).toEqual(new Date(2026, 9, 1))
    expect(seasonEnd('2026-Q4')).toEqual(new Date(2027, 0, 1))
  })

  it('crowns the best-ranked player with enough matches', () => {
    const ranked = [
      { name: 'lucky', record: { games: 1 } },
      { name: 'regular', record: { games: CHAMPION_MIN_MATCHES } },
      { name: 'third', record: { games: 9 } },
    ]
    expect(seasonChampion(ranked)?.name).toBe('regular')
  })

  it('has no champion when no one played enough', () => {
    expect(seasonChampion([{ record: { games: 4 } }, { record: { games: 2 } }])).toBeNull()
  })
})
