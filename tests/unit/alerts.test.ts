import { describe, expect, it } from 'vitest'
import { computeAlerts, computeGameAlerts, computeKudosAlerts, computeTournamentAlerts, gameWhen, type BoardEvent, type BoardState, type GameAlertState } from '../../supabase/functions/_shared/alerts'

const NAMES: Record<string, string> = { k: 'Kean', m: 'Mariel', j: 'Jay', a: 'Alex', b: 'Bea', c: 'Cy', d: 'Dee', e: 'Eli', o: 'Org' }
type CourtIn = [string[], string[], string | null] | null

const board = (courts: CourtIn[], queue: string[], format: 'singles' | 'doubles' = 'doubles'): BoardState => ({
  session: { format, courts: courts.map((c) => (c ? { teams: { A: c[0], B: c[1] }, matchId: c[2] } : { teams: null, matchId: null })), queue },
})

const ctx = (nextSent: string[] = [], members = Object.keys(NAMES)) => ({
  groupName: 'Crew',
  nameOf: (id: string) => NAMES[id] ?? 'Player',
  members,
  nextSent: new Set(nextSent),
})

const changed = (oldState: BoardState, newState: BoardState, actor = 'o', organizer = 'o'): BoardEvent => ({
  kind: 'changed', sessionId: 's1', groupId: 'g1', oldState, newState, oldOrganizer: organizer, newOrganizer: organizer, actor,
})

const pick = (r: ReturnType<typeof computeAlerts>, kind: string) => r.alerts.filter((a) => a.kind === kind)

describe('turn alerts', () => {
  it('session started: members not on the board, except whoever opened it', () => {
    const s = board([[['k', 'm'], ['j', 'a'], null]], ['b'])
    const r = computeAlerts({ kind: 'opened', sessionId: 's1', groupId: 'g1', oldState: null, newState: s, oldOrganizer: null, newOrganizer: 'o', actor: 'o' }, ctx())
    expect(pick(r, 'session').map((a) => a.playerId).sort()).toEqual(['c', 'd', 'e'])
    expect(pick(r, 'session')[0]).toMatchObject({ title: 'Session started', body: 'Org opened a board for Crew.', url: '/matches/new?group=g1' })
  })

  it('head to court: names partners and opponents, only for a court not started yet', () => {
    const before = board([null, [['c', 'd'], ['e', 'b'], 'match1']], ['k', 'm', 'j', 'a'])
    const after = board([[['k', 'm'], ['j', 'a'], null], [['c', 'd'], ['e', 'b'], 'match1']], [])
    const r = computeAlerts(changed(before, after), ctx())
    const court = pick(r, 'court')
    expect(court.map((a) => a.playerId).sort()).toEqual(['a', 'j', 'k', 'm'])
    expect(court.find((a) => a.playerId === 'k')).toMatchObject({ title: 'Head to Court 1', body: 'Court 1: you and Mariel vs Jay and Alex' })
    expect(court.find((a) => a.playerId === 'j')!.body).toBe('Court 1: you and Alex vs Kean and Mariel')
  })

  it('the player whose tap made the change gets no alert for it', () => {
    const before = board([null], ['k', 'm', 'j', 'a'])
    const after = board([[['k', 'm'], ['j', 'a'], null]], [])
    const r = computeAlerts(changed(before, after, 'k'), ctx())
    expect(pick(r, 'court').map((a) => a.playerId).sort()).toEqual(['a', 'j', 'm'])
  })

  it('up next: the next court worth of the line, once until they have played', () => {
    const full = [[['c', 'd'], ['e', 'b'], 'x']] as CourtIn[]
    const r1 = computeAlerts(changed(board(full, ['a']), board(full, ['a', 'k', 'm', 'j', 'o'])), ctx())
    expect(pick(r1, 'next').map((a) => a.playerId).sort()).toEqual(['a', 'j', 'k', 'm'])
    expect(pick(r1, 'next')[0]).toMatchObject({ title: "You're up next", body: "Crew: you're up next on the board." })
    expect([...r1.nextSent].sort()).toEqual(['a', 'j', 'k', 'm'])

    // Reordered: k drops back and comes forward again without playing: no repeat.
    const r2 = computeAlerts(changed(board(full, ['a', 'k', 'm', 'j', 'o']), board(full, ['a', 'm', 'k', 'j', 'o'])), ctx([...r1.nextSent]))
    expect(pick(r2, 'next')).toEqual([])

    // k plays, then is back at the front: alerted again.
    const r3 = computeAlerts(changed(board(full, ['k', 'o']), board([[['k', 'o'], ['c', 'd'], null]], [])), ctx([...r2.nextSent]))
    expect(r3.nextSent.has('k')).toBe(false)
    const r4 = computeAlerts(changed(board(full, ['e']), board(full, ['k', 'e'])), ctx([...r3.nextSent]))
    expect(pick(r4, 'next').map((a) => a.playerId)).toContain('k')
  })

  it('singles: up next is the first 2, and the court alert reads "you vs"', () => {
    const r = computeAlerts(changed(board([null], ['k', 'm', 'j'], 'singles'), board([[['k'], ['m'], null]], ['j', 'a'], 'singles')), ctx())
    expect(pick(r, 'court').find((a) => a.playerId === 'k')!.body).toBe('Court 1: you vs Mariel')
    expect(pick(r, 'next').map((a) => a.playerId).sort()).toEqual(['a', 'j'])
  })

  it('organizer change: only the new organizer, and not when they took it themselves', () => {
    const s = board([null], [])
    const handed = computeAlerts({ ...changed(s, s, 'o'), newOrganizer: 'k' }, ctx())
    expect(handed.alerts).toEqual([expect.objectContaining({ playerId: 'k', kind: 'organizer', title: "You're the organizer now", body: 'Crew: you run the board now.' })])
    const claimed = computeAlerts({ ...changed(s, s, 'k'), newOrganizer: 'k' }, ctx())
    expect(claimed.alerts).toEqual([])
  })
})

describe('tournament alerts', () => {
  const T = (called: Record<string, { matchId: string; court: number; a: string; b: string }>) => ({
    name: 'Winter Cup',
    teams: [{ id: 'j+k', players: ['k', 'j'] }, { id: 'a+m', players: ['m', 'a'] }, { id: 'c', players: ['c'] }],
    solo: ['d'],
    called,
  })

  it('a game called to a court: both teams, with partners and opponents', () => {
    const r = computeTournamentAlerts(
      { kind: 'tournament', tournamentId: 't1', oldState: T({}), newState: T({ 'b0-0': { matchId: 'x', court: 2, a: 'j+k', b: 'a+m' } }), actor: 'o' },
      { nameOf: (id) => NAMES[id] ?? 'Player' },
    )
    expect(r.map((a) => a.playerId).sort()).toEqual(['a', 'j', 'k', 'm'])
    expect(r.find((a) => a.playerId === 'k')).toMatchObject({
      kind: 'court', title: 'Head to Court 2', body: 'Winter Cup · Court 2: you and Jay vs Mariel and Alex', url: '/tournaments/t1',
    })
  })

  it('games already called send nothing again', () => {
    const called = { 'b0-0': { matchId: 'x', court: 2, a: 'j+k', b: 'a+m' } }
    expect(computeTournamentAlerts({ kind: 'tournament', tournamentId: 't1', oldState: T(called), newState: T(called), actor: 'o' }, { nameOf: () => 'P' })).toEqual([])
  })

  it('the 30-minute reminder goes to everyone signed up, solo sign-ups too', () => {
    const r = computeTournamentAlerts({ kind: 'reminder', tournamentId: 't1', oldState: null, newState: T({}), actor: null }, { nameOf: () => 'P' })
    expect(r.map((a) => a.playerId).sort()).toEqual(['a', 'c', 'd', 'j', 'k', 'm'])
    expect(r[0]).toMatchObject({ kind: 'reminder', title: 'Starts in 30 minutes', body: 'Winter Cup starts soon. Head to the courts.' })
  })
})

describe('game alerts', () => {
  const base: GameAlertState = {
    event: 'posted', players: ['k', 'm'], startsAt: '2026-12-20T11:00:00Z', tz: 'Asia/Manila', place: 'Rizal courts', groupName: 'Sunday Crew',
  }
  const one = (s: Partial<GameAlertState>, actor: string | null = null) => computeGameAlerts('g1', { ...base, ...s }, actor)

  it('gameWhen formats in the game time zone', () => {
    expect(gameWhen('2026-12-20T11:00:00Z', 'Asia/Manila')).toBe('Sun 7:00 pm')
    expect(gameWhen('2026-12-20T11:00:00Z', 'America/New_York')).toBe('Sun 6:00 am')
    expect(gameWhen('2026-12-20T11:00:00Z', 'Not/AZone')).toBe('Sun 11:00 am')
  })

  it('new game goes to every listed player', () => {
    const a = one({})
    expect(a.map((x) => x.playerId)).toEqual(['k', 'm'])
    expect(a[0]).toEqual({
      playerId: 'k', kind: 'games', title: 'New game: Sun 7:00 pm', body: 'Sunday Crew at Rizal courts. Are you in?', url: '/games/g1', tag: 'game-posted-g1',
    })
  })

  it('reminder says starts in 1 hour', () => {
    expect(one({ event: 'reminder' })[0]).toMatchObject({ kind: 'reminder', title: 'Starts in 1 hour', body: 'Rizal courts at 7:00 pm. See you on court.', tag: 'game-reminder-g1' })
  })

  it("you're in", () => {
    expect(one({ event: 'in' })[0]).toMatchObject({ kind: 'in', title: "You're in", body: 'A spot opened for Sun 7:00 pm at Rizal courts.' })
  })

  it('cancelled', () => {
    expect(one({ event: 'cancelled' })[0]).toMatchObject({ kind: 'games', title: 'Game cancelled', body: 'Sunday Crew: Sun 7:00 pm at Rizal courts is off.' })
  })

  it('the actor gets nothing', () => {
    expect(one({ event: 'cancelled' }, 'k').map((x) => x.playerId)).toEqual(['m'])
  })
})

describe('kudos alerts (M21D)', () => {
  it('alerts the recipient with sender name, tag label, /inbox url, and per-match collapse tag', () => {
    const out = computeKudosAlerts(
      { matchId: 'm1', fromId: 'k', toId: 'm', tagId: 'soft-game' },
      { nameOf: (id) => NAMES[id] ?? 'Player', tagLabelOf: (t) => (t === 'soft-game' ? 'Soft Game' : t) },
    )
    expect(out).toEqual([
      {
        playerId: 'm',
        kind: 'kudos',
        title: 'New kudos',
        body: 'Kean gave you Soft Game kudos.',
        url: '/inbox',
        tag: 'kudos-m1-k',
      },
    ])
  })

  it('never alerts when sender and recipient are the same player', () => {
    expect(
      computeKudosAlerts({ matchId: 'm1', fromId: 'k', toId: 'k', tagId: 'atp' }, { nameOf: () => 'Kean' }),
    ).toEqual([])
  })

  it('falls back to a readable tag label when no custom lookup is provided', () => {
    const out = computeKudosAlerts(
      { matchId: 'm2', fromId: 'j', toId: 'k', tagId: 'soft-game' },
      { nameOf: (id) => NAMES[id] ?? 'Player' },
    )
    expect(out[0]?.body).toBe('Jay gave you Soft Game kudos.')
  })
})
