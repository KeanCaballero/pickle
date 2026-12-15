import { describe, expect, it } from 'vitest'
import { answerAfter, isPast, lineup, myStatus, nextWeek, type Rsvp } from '../../src/domain/games'

const going = (playerId: string, goingSince: string): Rsvp => ({ playerId, answer: 'going', goingSince })

describe('game lineup', () => {
  it('lineup orders going by goingSince then playerId and splits at cap', () => {
    const l = lineup([going('b', '2026-12-20T10:00:00Z'), going('a', '2026-12-20T10:00:00Z'), going('c', '2026-12-20T09:00:00Z')], 2)
    expect(l.in).toEqual(['c', 'a'])
    expect(l.waitlist).toEqual(['b'])
  })

  it('no cap means everyone going is in', () => {
    const l = lineup([going('b', '2026-12-20T10:00:00Z'), going('a', '2026-12-20T11:00:00Z')], null)
    expect(l.in).toEqual(['b', 'a'])
    expect(l.waitlist).toEqual([])
  })

  it('maybe and no keep answer order by playerId', () => {
    const l = lineup([
      { playerId: 'z', answer: 'maybe', goingSince: null },
      { playerId: 'm', answer: 'maybe', goingSince: null },
      { playerId: 'q', answer: 'no', goingSince: null },
      { playerId: 'd', answer: 'no', goingSince: null },
    ], 4)
    expect(l.maybe).toEqual(['m', 'z'])
    expect(l.no).toEqual(['d', 'q'])
  })

  it('answerAfter keeps goingSince while staying going and resets on return', () => {
    const T1 = '2026-12-20T09:00:00.000Z'
    const T2 = '2026-12-20T10:00:00.000Z'
    expect(answerAfter(going('a', T1), 'a', 'going', T2).goingSince).toBe(T1)
    expect(answerAfter({ playerId: 'a', answer: 'maybe', goingSince: null }, 'a', 'going', T2).goingSince).toBe(T2)
    expect(answerAfter(going('a', T1), 'a', 'maybe', T2)).toEqual({ playerId: 'a', answer: 'maybe', goingSince: null })
    expect(answerAfter(undefined, 'a', 'going', T2).goingSince).toBe(T2)
  })

  it('isPast is true 6 hours after start and false at 5h59m', () => {
    const start = '2026-12-20T11:00:00.000Z'
    expect(isPast(start, new Date('2026-12-20T17:00:00.000Z'))).toBe(true)
    expect(isPast(start, new Date('2026-12-20T16:59:00.000Z'))).toBe(false)
  })

  it('nextWeek adds exactly 7 days', () => {
    expect(nextWeek('2026-12-20T11:00:00.000Z')).toBe('2026-12-27T11:00:00.000Z')
  })

  it('myStatus reports waitlist position', () => {
    const l = { in: ['a'], waitlist: ['b', 'c'], maybe: ['d'], no: ['e'] }
    expect(myStatus(l, 'c')).toEqual({ kind: 'waitlist', position: 2 })
    expect(myStatus(l, 'a')).toEqual({ kind: 'in' })
    expect(myStatus(l, 'd')).toEqual({ kind: 'maybe' })
    expect(myStatus(l, 'e')).toEqual({ kind: 'no' })
    expect(myStatus(l, 'x')).toEqual({ kind: 'none' })
  })
})
