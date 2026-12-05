import { describe, expect, it } from 'vitest'
import {
  addPlayer,
  attachMatch,
  makeTeams,
  nextOnCourt,
  removePlayer,
  reshuffle,
  shuffle,
  startSession,
  type RouletteOptions,
  type Session,
} from '../../src/domain/roulette'
import type { Teams } from '../../src/domain/types'

/** Deterministic RNG (mulberry32) so random tests are repeatable. */
function seeded(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`)
const opts = (over: Partial<RouletteOptions> = {}): RouletteOptions => ({
  rating: () => 1000,
  recentPartners: new Set(),
  rng: seeded(1),
  ...over,
})
const onCourts = (s: Session) => s.courts.flatMap((c) => (c.teams ? [...c.teams.A, ...c.teams.B] : []))
const everyone = (s: Session) => [...onCourts(s), ...s.queue].sort()

describe('shuffle', () => {
  it('is a permutation and leaves the input alone', () => {
    const xs = people(10)
    const out = shuffle(xs, seeded(7))
    expect([...out].sort()).toEqual([...xs].sort())
    expect(xs).toEqual(people(10))
  })

  it('is uniform: every player lands first about equally often', () => {
    const counts = new Map<string, number>()
    const rng = seeded(42)
    for (let i = 0; i < 4000; i++) {
      const first = shuffle(['a', 'b', 'c', 'd'], rng)[0]!
      counts.set(first, (counts.get(first) ?? 0) + 1)
    }
    for (const c of counts.values()) expect(c).toBeGreaterThan(850) // 1000 expected each
  })
})

describe('makeTeams', () => {
  it('singles: one player per side', () => {
    const t = makeTeams(['a', 'b'], 'singles', 'random', opts())
    expect([...t.A, ...t.B].sort()).toEqual(['a', 'b'])
    expect(t.A).toHaveLength(1)
  })

  it('balanced doubles pairs strongest with weakest', () => {
    const r: Record<string, number> = { a: 1200, b: 1100, c: 1000, d: 900 }
    const t = makeTeams(['a', 'b', 'c', 'd'], 'doubles', 'balanced', opts({ rating: (id) => r[id]! }))
    const pairs = [[...t.A].sort().join(''), [...t.B].sort().join('')].sort()
    expect(pairs).toEqual(['ad', 'bc'])
  })

  it('balanced avoids a recent partnership when the split is just as fair', () => {
    // all equal: three splits are equally fair; a+b and a+c played together recently
    const recent = new Set(['a|b', 'c|d', 'a|c', 'b|d'])
    const t = makeTeams(['a', 'b', 'c', 'd'], 'doubles', 'balanced', opts({ recentPartners: recent }))
    const pairs = [[...t.A].sort().join(''), [...t.B].sort().join('')].sort()
    expect(pairs).toEqual(['ad', 'bc'])
  })
})

describe('startSession', () => {
  it('fills as many courts as possible and queues the rest', () => {
    const s = startSession(people(10), 3, 'doubles', 'random', opts())
    expect(s.courts.filter((c) => c.teams)).toHaveLength(2) // 10 players → 2 doubles courts
    expect(s.courts[2]!.teams).toBeNull()
    expect(s.queue).toHaveLength(2)
    expect(everyone(s)).toEqual(people(10).sort())
  })

  it('singles uses 2 per court', () => {
    const s = startSession(people(5), 2, 'singles', 'random', opts())
    expect(onCourts(s)).toHaveLength(4)
    expect(s.queue).toHaveLength(1)
  })

  it('balanced groups similar ratings on the same court', () => {
    const r = (id: string) => 2000 - Number(id.slice(1)) * 10 // p1 strongest … p8 weakest
    const s = startSession(people(8), 2, 'doubles', 'balanced', opts({ rating: r }))
    const courtOf = (id: string) => s.courts.findIndex((c) => c.teams && [...c.teams.A, ...c.teams.B].includes(id))
    expect(new Set(['p1', 'p2', 'p3', 'p4'].map(courtOf)).size).toBe(1)
    expect(new Set(['p5', 'p6', 'p7', 'p8'].map(courtOf)).size).toBe(1)
  })

  it('accounts for every player at 30 people', () => {
    const s = startSession(people(30), 6, 'doubles', 'balanced', opts())
    expect(everyone(s)).toEqual(people(30).sort())
    expect(s.queue).toHaveLength(6)
  })
})

describe('nextOnCourt (rolling queue)', () => {
  it('the people who waited play next; the finished court goes to the back', () => {
    let s = startSession(people(6), 1, 'doubles', 'random', opts())
    const waited = [...s.queue]
    const played = onCourts(s)
    s = attachMatch(s, 0, 'm1')
    s = nextOnCourt(s, 0, opts())
    expect(onCourts(s)).toEqual(expect.arrayContaining(waited))
    expect(s.courts[0]!.matchId).toBeNull()
    // two of the four who just played fill the court, the other two wait
    expect(s.queue).toHaveLength(2)
    expect(played).toEqual(expect.arrayContaining(s.queue))
    expect(everyone(s)).toEqual(people(6).sort())
  })

  it('nobody sits out twice in a row when avoidable (10 players, 2 courts)', () => {
    let s = startSession(people(10), 2, 'doubles', 'random', opts())
    for (let round = 0; round < 12; round++) {
      const waiting = new Set(s.queue)
      const court = round % 2
      s = nextOnCourt(attachMatch(s, court, `m${round}`), court, opts())
      // everyone who was waiting is now on a court
      for (const id of waiting) expect(onCourts(s)).toContain(id)
      expect(everyone(s)).toEqual(people(10).sort())
    }
  })
})

describe('reshuffle', () => {
  it('before anything starts, redraws everyone', () => {
    const s = startSession(people(10), 2, 'doubles', 'random', opts({ rng: seeded(1) }))
    const r = reshuffle(s, opts({ rng: seeded(99) }))
    expect(everyone(r)).toEqual(people(10).sort())
    expect(JSON.stringify(r)).not.toEqual(JSON.stringify(s))
  })

  it('never touches a started court, and keeps the waiting line order', () => {
    let s = startSession(people(10), 2, 'doubles', 'random', opts())
    s = attachMatch(s, 0, 'm1')
    const started = s.courts[0]!.teams as Teams
    const court2 = [...s.courts[1]!.teams!.A, ...s.courts[1]!.teams!.B].sort()
    const r = reshuffle(s, opts({ rng: seeded(5) }))
    expect(r.courts[0]!.teams).toEqual(started)
    expect([...r.courts[1]!.teams!.A, ...r.courts[1]!.teams!.B].sort()).toEqual(court2)
    expect(r.queue).toEqual(s.queue)
  })
})

describe('adding and removing people', () => {
  it('a new arrival joins the back of the line and fills an empty court', () => {
    let s = startSession(people(3), 2, 'doubles', 'random', opts())
    expect(s.courts.every((c) => c.teams === null)).toBe(true)
    s = addPlayer(s, 'p4', opts())
    expect(onCourts(s)).toHaveLength(4)
    expect(s.queue).toEqual([])
  })

  it('removing someone from an unstarted court refills it from the line', () => {
    let s = startSession(people(6), 1, 'doubles', 'random', opts())
    const leaving = s.courts[0]!.teams!.A[0]!
    const next = s.queue[0]!
    s = removePlayer(s, leaving, opts())
    expect(onCourts(s)).toContain(next)
    expect(everyone(s)).toEqual(people(6).filter((p) => p !== leaving).sort())
  })

  it('someone leaving a started court finishes the game, then is not re-queued', () => {
    let s = startSession(people(6), 1, 'doubles', 'random', opts())
    s = attachMatch(s, 0, 'm1')
    const leaving = s.courts[0]!.teams!.A[0]!
    s = removePlayer(s, leaving, opts())
    expect(onCourts(s)).toContain(leaving)
    s = nextOnCourt(s, 0, opts())
    expect(everyone(s)).not.toContain(leaving)
    expect(everyone(s)).toHaveLength(5)
  })
})
