import { describe, expect, it } from 'vitest'
import { attachMatch, sessionPlayers, startSession, type Session } from '../../src/domain/roulette'
import { allowed, applyAction, seededRng, type ActionContext, type RouletteAction } from '../../src/domain/rouletteActions'

const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`)
const base = { rating: () => 1000, recentPartners: new Set<string>() }
const fresh = (n = 6, courts = 1): Session => startSession(people(n), courts, 'doubles', 'random', { ...base, rng: seededRng(1) })
const onCourt = (s: Session, i: number) => (s.courts[i]!.teams ? [...s.courts[i]!.teams!.A, ...s.courts[i]!.teams!.B] : [])

describe('seededRng', () => {
  it('repeats for the same seed and differs for another', () => {
    const a = seededRng(42), b = seededRng(42), c = seededRng(43)
    const xs = [a(), a(), a()]
    expect([b(), b(), b()]).toEqual(xs)
    expect([c(), c(), c()]).not.toEqual(xs)
    for (const x of xs) expect(x >= 0 && x < 1).toBe(true)
  })
})

describe('applyAction', () => {
  it('attach fills an unstarted court, and is a no-op on a started one', () => {
    const s = applyAction(fresh(), { type: 'attach', court: 0, matchId: 'm1' }, base)!
    expect(s.courts[0]!.matchId).toBe('m1')
    expect(applyAction(s, { type: 'attach', court: 0, matchId: 'm2' }, base)).toBeNull()
  })

  it('next advances the court once: a second tap for the same match is a no-op', () => {
    const s = attachMatch(fresh(), 0, 'm1')
    const a: RouletteAction = { type: 'next', court: 0, matchId: 'm1', seed: 7 }
    const once = applyAction(s, a, base)!
    expect(once.courts[0]!.matchId).toBeNull()
    expect(applyAction(once, a, base)).toBeNull()
  })

  it('the same seed gives the same result (what you saw is what gets saved)', () => {
    const s = attachMatch(fresh(10, 2), 0, 'm1')
    const a: RouletteAction = { type: 'next', court: 0, matchId: 'm1', seed: 99 }
    expect(applyAction(s, a, base)).toEqual(applyAction(s, a, base))
  })

  it('reshuffle is a no-op when every court with teams has started', () => {
    const s = attachMatch(fresh(), 0, 'm1')
    expect(applyAction(s, { type: 'reshuffle', seed: 1 }, base)).toBeNull()
    expect(applyAction(fresh(), { type: 'reshuffle', seed: 1 }, base)).not.toBeNull()
  })

  it('add is a no-op for someone already here; remove for someone not here', () => {
    const s = fresh()
    expect(applyAction(s, { type: 'add', playerId: 'p1', seed: 1 }, base)).toBeNull()
    expect(applyAction(s, { type: 'remove', playerId: 'zz', seed: 1 }, base)).toBeNull()
    const added = applyAction(s, { type: 'add', playerId: 'p7', seed: 1 }, base)!
    expect(sessionPlayers(added)).toContain('p7')
  })

  it('add takes back someone who said they were leaving', () => {
    const s = attachMatch(fresh(), 0, 'm1')
    const leaver = onCourt(s, 0)[0]!
    const leaving = applyAction(s, { type: 'remove', playerId: leaver, seed: 1 }, base)!
    expect(leaving.leaving).toContain(leaver)
    expect(applyAction(leaving, { type: 'add', playerId: leaver, seed: 1 }, base)!.leaving).not.toContain(leaver)
  })
})

describe('allowed', () => {
  const s = fresh(6, 1)
  const player = onCourt(s, 0)[0]!
  const waiting = s.queue[0]!
  const ctx = (me: string): ActionContext => ({ me, organizerId: 'org', session: s })

  it('the organizer can do everything', () => {
    for (const a of [
      { type: 'reshuffle', seed: 1 },
      { type: 'add', playerId: 'x', seed: 1 },
      { type: 'remove', playerId: waiting, seed: 1 },
      { type: 'attach', court: 0, matchId: 'm' },
    ] as RouletteAction[]) expect(allowed(a, ctx('org'))).toBe(true)
  })

  it('a player can add or remove only themselves', () => {
    expect(allowed({ type: 'add', playerId: 'newbie', seed: 1 }, ctx('newbie'))).toBe(true)
    expect(allowed({ type: 'remove', playerId: waiting, seed: 1 }, ctx(waiting))).toBe(true)
    expect(allowed({ type: 'remove', playerId: waiting, seed: 1 }, ctx(player))).toBe(false)
  })

  it('a player can start or advance only a court they play on', () => {
    expect(allowed({ type: 'attach', court: 0, matchId: 'm' }, ctx(player))).toBe(true)
    expect(allowed({ type: 'attach', court: 0, matchId: 'm' }, ctx(waiting))).toBe(false)
    expect(allowed({ type: 'next', court: 0, matchId: 'm', seed: 1 }, ctx(player))).toBe(true)
  })

  it('a player cannot reshuffle', () => {
    expect(allowed({ type: 'reshuffle', seed: 1 }, ctx(player))).toBe(false)
  })
})
