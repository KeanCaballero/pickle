import { describe, expect, it } from 'vitest'
import {
  allDecided, callGame, champion, fixtures, newTournament, nextToCall, startTournament, withdraw, type Finished, type TournamentState,
} from '../../src/domain/tournament'

const double = (n: number): TournamentState => startTournament({
  ...newTournament({ name: 'Cup', startsAt: '2026-12-12T09:00:00.000Z', format: 'double_elim', matchFormat: 'singles', target: 11, courts: 2 }),
  teams: Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, players: [`t${i + 1}`] })),
})

/** Plays one game; `aWins` decides it. */
function play(s: TournamentState, fid: string, aWins: boolean, done: Finished) {
  const f = fixtures(s, done).find((x) => x.id === fid)!
  const next = callGame(s, fid, `m-${fid}`, 1, f.a!, f.b!)
  done.set(`m-${fid}`, aWins ? { A: 11, B: 6 } : { A: 6, B: 11 })
  return next
}

/** Plays every game the caller would offer until none are left; `pick` decides each. */
function playOut(s: TournamentState, done: Finished, pick: (a: string, b: string, fid: string) => boolean) {
  for (let guard = 0; guard < 200; guard++) {
    const f = nextToCall(s, done, new Set())[0]
    if (!f) return s
    s = play(s, f.id, pick(f.a!, f.b!, f.id), done)
  }
  throw new Error('never finished')
}

const seedNo = (t: string) => Number(t.slice(1))
const better = (a: string, b: string) => seedNo(a) < seedNo(b)

function losses(s: TournamentState, done: Finished) {
  const out = new Map(s.teams.map((t) => [t.id, 0]))
  for (const f of fixtures(s, done)) {
    const m = s.called[f.id] && done.get(s.called[f.id]!.matchId)
    if (!m || !f.a || !f.b) continue
    const loser = m.A > m.B ? f.b : f.a
    out.set(loser, out.get(loser)! + 1)
  }
  return out
}

describe('double elimination', () => {
  it('4 teams: winners bracket, losers bracket and a grand final', () => {
    const fx = fixtures(double(4), new Map())
    expect(fx.map((f) => f.id)).toEqual(['b0-0', 'b0-1', 'b1-0', 'l0-0', 'l1-0', 'gf'])
    expect(fx.find((f) => f.id === 'b0-0')).toMatchObject({ stage: 'bracket', a: 't1', b: 't4' })
    expect(fx.find((f) => f.id === 'l0-0')).toMatchObject({ stage: 'losers', a: null, b: null })
    expect(fx.find((f) => f.id === 'gf')).toMatchObject({ stage: 'final' })
  })

  it('a first loss drops you to the losers bracket, not out', () => {
    const done: Finished = new Map()
    let s = double(4)
    s = play(s, 'b0-0', true, done) // t1 beats t4
    s = play(s, 'b0-1', true, done) // t2 beats t3
    expect(fixtures(s, done).find((f) => f.id === 'l0-0')).toMatchObject({ a: 't4', b: 't3' })
    expect(nextToCall(s, done, new Set()).map((f) => f.id).sort()).toEqual(['b1-0', 'l0-0'])
  })

  it('the winners-bracket champion wins the grand final: no second game', () => {
    const done: Finished = new Map()
    const s = playOut(double(4), done, better)
    expect(fixtures(s, done).some((f) => f.id === 'gf2')).toBe(false)
    expect(champion(s, done)).toBe('t1')
    expect(allDecided(s, done)).toBe(true)
  })

  it('if the losers-bracket team wins the grand final, they play again', () => {
    const done: Finished = new Map()
    // seeds win everywhere except the grand final, where t2 (from the losers side) beats t1 once, then t1 wins game 2
    const s = playOut(double(4), done, (a, b, fid) => (fid === 'gf' ? !better(a, b) : better(a, b)))
    const gf2 = fixtures(s, done).find((f) => f.id === 'gf2')
    expect(gf2).toMatchObject({ stage: 'final', a: 't1', b: 't2' })
    expect(champion(s, done)).toBe('t1')
    expect(allDecided(s, done)).toBe(true)
  })

  it('a team is out after its second loss, for every size from 4 to 12, with byes', () => {
    for (let n = 4; n <= 12; n++) {
      for (const pick of [better, (a: string, b: string) => (seedNo(a) * 7 + seedNo(b) * 3) % 5 < 2]) {
        const done: Finished = new Map()
        const s = playOut(double(n), done, pick)
        const champ = champion(s, done)
        expect(champ, `n=${n}`).toBeTruthy()
        expect(allDecided(s, done)).toBe(true)
        for (const [team, l] of losses(s, done)) {
          if (team === champ) expect(l, `champion n=${n}`).toBeLessThanOrEqual(1)
          else expect(l, `${team} n=${n}`).toBe(2)
        }
      }
    }
  })

  it('a withdrawn team forfeits its remaining games', () => {
    const done: Finished = new Map()
    const s = playOut(withdraw(double(4), 't4'), done, better)
    expect(champion(s, done)).toBe('t1')
    expect(allDecided(s, done)).toBe(true)
  })
})
