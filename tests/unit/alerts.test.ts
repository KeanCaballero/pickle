import { describe, expect, it } from 'vitest'
import { computeAlerts, type BoardEvent, type BoardState } from '../../supabase/functions/_shared/alerts'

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
