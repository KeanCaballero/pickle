import { describe, expect, it } from 'vitest'
import {
  autoPair, bracketSeeds, callGame, champion, fixtures, moveTeam, newTournament, nextToCall, seedByRating, setResult,
  standings, startTournament, teamId, withdraw, type Finished, type TournamentState,
} from '../../src/domain/tournament'

const singles = (n: number, extra: Partial<TournamentState> = {}): TournamentState => ({
  ...newTournament({ name: 'Cup', startsAt: '2026-12-12T09:00:00.000Z', format: 'round_robin', matchFormat: 'singles', target: 11, courts: 2 }),
  teams: Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, players: [`t${i + 1}`] })),
  ...extra,
})

/** Plays a game: called on court 1 with a fresh match id, finished with this score. */
function play(s: TournamentState, fid: string, a: number, b: number, done: Finished) {
  const f = fixtures(s, done).find((x) => x.id === fid)!
  const matchId = `m-${fid}`
  const next = callGame(s, fid, matchId, 1, f.a!, f.b!)
  done.set(matchId, { A: a, B: b })
  return next
}

describe('round robin', () => {
  it('4 teams: 6 games in 3 rounds, each team once per round', () => {
    const s = startTournament(singles(4))
    const fx = fixtures(s, new Map())
    expect(fx).toHaveLength(6)
    for (const r of [0, 1, 2]) {
      const teams = fx.filter((f) => f.round === r).flatMap((f) => [f.a, f.b])
      expect(new Set(teams).size).toBe(4)
    }
  })

  it('5 teams: 10 games, one team rests each round', () => {
    const fx = fixtures(startTournament(singles(5)), new Map())
    expect(fx).toHaveLength(10)
    expect(new Set(fx.map((f) => f.round)).size).toBe(5)
  })

  it('a three-way tie on wins that head-to-head cannot split goes to point difference', () => {
    let s = startTournament(singles(4))
    const done: Finished = new Map()
    const fx = fixtures(s, done)
    // t1 beats t2, t2 beats t3, t3 beats t1, everyone beats t4: t1–t3 are 2–1.
    const plan: [string, string, number, number][] = [
      ['t1', 't2', 11, 9], ['t2', 't3', 11, 2], ['t3', 't1', 11, 8],
      ['t1', 't4', 11, 0], ['t2', 't4', 11, 0], ['t3', 't4', 11, 0],
    ]
    for (const [x, y, wx, wy] of plan) {
      const f = fx.find((g) => (g.a === x && g.b === y) || (g.a === y && g.b === x))!
      s = f.a === x ? play(s, f.id, wx, wy, done) : play(s, f.id, wy, wx, done)
    }
    const table = standings(s, done)[0]!
    // point difference: t2 +18, t1 +10, t3 +5
    expect(table.map((r) => r.team)).toEqual(['t2', 't1', 't3', 't4'])
    expect(table.some((r) => r.coin)).toBe(false)
    expect(champion(s, done)).toBe('t2')
  })

  it('identical records go to a coin flip, and it is shown', () => {
    // t3 and t4 withdraw: t1 and t2 are both 2–0 on forfeits, 22–0, and haven't met yet.
    const s = withdraw(withdraw(startTournament(singles(4)), 't3'), 't4')
    const table = standings(s, new Map())[0]!
    expect(table.slice(0, 2).map((r) => r.team).sort()).toEqual(['t1', 't2'])
    expect(table[0]!.coin).toBe(true)
    // The same flip every time it's worked out.
    expect(standings(s, new Map())[0]![0]!.team).toBe(table[0]!.team)
  })

  it('before anyone plays, the table is in seed order with no coin flip', () => {
    const table = standings(startTournament(singles(4)), new Map())[0]!
    expect(table.map((r) => r.team)).toEqual(['t1', 't2', 't3', 't4'])
    expect(table.some((r) => r.coin)).toBe(false)
  })

  it('head-to-head breaks a two-way tie on wins', () => {
    let s = startTournament(singles(4))
    const done: Finished = new Map()
    const fx = fixtures(s, done)
    const winner: Record<string, string> = {}
    // t1 and t2 both 2–1; t2 beat t1. t1 has the better point difference.
    const plan: [string, string, number, number][] = [
      ['t1', 't2', 9, 11], ['t1', 't3', 11, 0], ['t1', 't4', 11, 0],
      ['t2', 't3', 9, 11], ['t2', 't4', 11, 9], ['t3', 't4', 5, 11],
    ]
    for (const [x, y, wx, wy] of plan) {
      const f = fx.find((g) => (g.a === x && g.b === y) || (g.a === y && g.b === x))!
      s = f.a === x ? play(s, f.id, wx, wy, done) : play(s, f.id, wy, wx, done)
      winner[f.id] = wx > wy ? x : y
    }
    const table = standings(s, done)[0]!
    expect(table.slice(0, 2).map((r) => r.team)).toEqual(['t2', 't1'])
  })

  it('a withdrawn team loses its remaining games target–0 (no game is created)', () => {
    let s = startTournament(singles(4))
    s = withdraw(s, 't4')
    const done: Finished = new Map()
    const table = standings(s, done)[0]!
    const t4 = table.find((r) => r.team === 't4')!
    expect(t4).toMatchObject({ wins: 0, losses: 3, pointsFor: 0, pointsAgainst: 33 })
    expect(nextToCall(s, done, new Set()).every((f) => f.a !== 't4' && f.b !== 't4')).toBe(true)
  })
})

describe('single elimination', () => {
  it('6 teams: bracket of 8, byes for seeds 1 and 2, 1 plays the lowest seed', () => {
    const s = startTournament(singles(6, { format: 'single_elim' }))
    const first = fixtures(s, new Map()).filter((f) => f.stage === 'bracket' && f.round === 0)
    expect(first.map((f) => [f.a, f.b])).toEqual([['t4', 't5'], ['t3', 't6']])
    const second = fixtures(s, new Map()).filter((f) => f.stage === 'bracket' && f.round === 1)
    expect(second.map((f) => [f.a, f.b])).toEqual([['t1', null], ['t2', null]])
  })

  it('winners move on to the final; the champion is the final winner; optional 3rd place', () => {
    let s = startTournament(singles(4, { format: 'single_elim', thirdPlace: true }))
    const done: Finished = new Map()
    s = play(s, 'b0-0', 11, 5, done) // t1 beats t4
    s = play(s, 'b0-1', 7, 11, done) // t3 beats t2
    const fx = fixtures(s, done)
    expect(fx.find((f) => f.id === 'b1-0')).toMatchObject({ a: 't1', b: 't3' })
    expect(fx.find((f) => f.id === 'third')).toMatchObject({ a: 't4', b: 't2' })
    expect(champion(s, done)).toBeNull()
    s = play(s, 'b1-0', 9, 11, done)
    expect(champion(s, done)).toBe('t3')
  })

  it('a withdrawn team: its opponent advances', () => {
    let s = startTournament(singles(4, { format: 'single_elim' }))
    s = withdraw(s, 't4')
    const fx = fixtures(s, new Map())
    expect(fx.find((f) => f.id === 'b1-0')!.a).toBe('t1')
  })

  it('fixing a result that changes who advanced clears the later game that depended on it', () => {
    let s = startTournament(singles(4, { format: 'single_elim' }))
    const done: Finished = new Map()
    s = play(s, 'b0-0', 11, 5, done)
    s = play(s, 'b0-1', 11, 7, done)
    s = callGame(s, 'b1-0', 'm-final', 1, 't1', 't2')
    expect(setResult(s, 'b0-0', { a: 5, b: 11 }, done).cleared).toEqual(['b1-0'])
    const fixed = setResult(s, 'b0-0', { a: 5, b: 11 }, done).state
    expect(fixed.called['b1-0']).toBeUndefined()
    expect(fixtures(fixed, done).find((f) => f.id === 'b1-0')).toMatchObject({ a: 't4', b: 't2' })
  })
})

describe('pools then bracket', () => {
  it('8 teams in 2 snake pools; top 2 advance; pool winners meet the other pool’s runner-up', () => {
    let s = startTournament(singles(8, { format: 'pools', advance: 2, pools: [] }), { poolCount: 2 })
    expect(s.pools).toEqual([['t1', 't4', 't5', 't8'], ['t2', 't3', 't6', 't7']])
    const done: Finished = new Map()
    // Higher seed (lower number) always wins its pool games.
    for (const f of fixtures(s, done).filter((x) => x.stage === 'pool')) {
      const aWins = Number(f.a!.slice(1)) < Number(f.b!.slice(1))
      s = play(s, f.id, aWins ? 11 : 3, aWins ? 3 : 11, done)
    }
    expect(nextToCall(s, done, new Set()).every((f) => f.stage === 'bracket')).toBe(true)
    expect(bracketSeeds(s, done)).toEqual(['t1', 't2', 't4', 't3'])
    const first = fixtures(s, done).filter((f) => f.stage === 'bracket' && f.round === 0)
    expect(first.map((f) => [f.a, f.b])).toEqual([['t1', 't3'], ['t2', 't4']])
  })

  it('the bracket waits until every pool game is done', () => {
    const s = startTournament(singles(8, { format: 'pools', advance: 2 }), { poolCount: 2 })
    expect(nextToCall(s, new Map(), new Set()).every((f) => f.stage === 'pool')).toBe(true)
    expect(fixtures(s, new Map()).filter((f) => f.stage === 'bracket').every((f) => f.a === null && f.b === null)).toBe(true)
  })
})

describe('calling games and setting up', () => {
  it('never calls a team that is on court; lowest round first', () => {
    const s = startTournament(singles(4))
    const first = nextToCall(s, new Map(), new Set())
    expect(first[0]!.round).toBe(0)
    const busy = new Set([first[0]!.a!, first[0]!.b!])
    expect(nextToCall(s, new Map(), busy).every((f) => !busy.has(f.a!) && !busy.has(f.b!))).toBe(true)
  })

  it('auto-pair balanced: strongest with weakest; seeding by pair average', () => {
    const rating: Record<string, number> = { a: 1200, b: 1100, c: 1000, d: 900, e: 950 }
    const s = autoPair({ ...singles(0, { matchFormat: 'doubles' }), solo: ['a', 'b', 'c', 'd', 'e'] }, 'balanced', (p) => rating[p]!, () => 0.5)
    expect(s.teams.map((t) => t.players.slice().sort())).toEqual([['a', 'd'], ['b', 'e']])
    expect(s.solo).toEqual(['c'])
    const seeded = seedByRating({ ...s, teams: [{ id: teamId(['c', 'e']), players: ['c', 'e'] }, ...s.teams] }, (p) => rating[p]!)
    expect(seeded.teams[0]!.players.slice().sort()).toEqual(['a', 'd']) // 1050
  })

  it('the organizer can move a seed up or down', () => {
    const s = moveTeam(singles(3), 2, -1)
    expect(s.teams.map((t) => t.id)).toEqual(['t1', 't3', 't2'])
  })

  it('needs 4 teams to start', () => {
    expect(() => startTournament(singles(3, { format: 'single_elim' }))).toThrow('NEED_4_TEAMS')
  })
})
