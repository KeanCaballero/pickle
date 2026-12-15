import { describe, expect, it } from 'vitest'
import { buildActivity, WINDOW_DAYS, type ActivityInput } from '../../src/domain/activity'

const ME = 'me'
const NOW = new Date('2026-12-20T12:00:00Z')
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString()
const empty: ActivityInput = { matches: [], games: [], members: [], tournaments: [], badges: [] }
const build = (over: Partial<ActivityInput>) => buildActivity({ ...empty, ...over }, ME, NOW)

describe('buildActivity', () => {
  it('turns a finished match into a result, winners first, for you only if you played', () => {
    const m = { id: 'm1', groupId: 'g', finishedAt: ago(2), winner: 'B' as const, scoreA: 5, scoreB: 11, teams: { A: [ME, 'p2'], B: ['p3', 'p4'] } }
    const [item] = build({ matches: [m, { ...m, id: 'm2', finishedAt: ago(3), teams: { A: ['x', 'y'], B: ['p3', 'p4'] } }] })
    expect(item).toMatchObject({ id: 'result:m1', kind: 'result', winners: ['p3', 'p4'], losers: [ME, 'p2'], score: [11, 5], forYou: true })
    expect(build({ matches: [{ ...m, teams: { A: ['x', 'y'], B: ['p3', 'p4'] } }] })[0]!.forYou).toBe(false)
  })

  it('skips matches without a winner', () => {
    expect(build({ matches: [{ id: 'm', groupId: 'g', finishedAt: ago(1), winner: null, scoreA: 3, scoreB: 2, teams: { A: ['a'], B: ['b'] } }] })).toEqual([])
  })

  it('a new game is for you while it is upcoming and you have not answered (and you are not the host)', () => {
    const g = { id: 'G', groupId: 'g', hostId: 'h', startsAt: ago(-48), place: 'Rizal', status: 'upcoming' as const, createdAt: ago(5), updatedAt: ago(5), myAnswer: null }
    expect(build({ games: [g] })[0]).toMatchObject({ id: 'game:G', kind: 'game', at: ago(5), forYou: true })
    expect(build({ games: [{ ...g, myAnswer: 'going' as const }] })[0]!.forYou).toBe(false)
    expect(build({ games: [{ ...g, hostId: ME }] })[0]!.forYou).toBe(false)
    expect(build({ games: [{ ...g, startsAt: ago(1) }] })[0]!.forYou).toBe(false)
  })

  it('a cancelled game shows the post and the cancellation; the cancellation is for you if you said going or maybe', () => {
    const g = { id: 'G', groupId: 'g', hostId: 'h', startsAt: ago(-48), place: 'Rizal', status: 'cancelled' as const, createdAt: ago(10), updatedAt: ago(1), myAnswer: 'maybe' as const }
    const items = build({ games: [g] })
    expect(items.map((i) => i.id)).toEqual(['cancelled:G', 'game:G'])
    expect(items[0]).toMatchObject({ at: ago(1), forYou: true })
    expect(items[1]!.forYou).toBe(false)
    expect(build({ games: [{ ...g, myAnswer: 'no' as const }] })[0]!.forYou).toBe(false)
  })

  it('members joining show (not you), never for you', () => {
    const items = build({ members: [{ groupId: 'g', playerId: 'lea', joinedAt: ago(3) }, { groupId: 'g', playerId: ME, joinedAt: ago(4) }] })
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ id: 'joined:g:lea', kind: 'joined', playerId: 'lea', forYou: false })
  })

  it('a finished tournament shows its winners, for you if you won', () => {
    const t = { id: 'T', groupId: 'g', name: 'Saturday Cup', status: 'done' as const, updatedAt: ago(6), champions: [ME, 'p2'] }
    expect(build({ tournaments: [t] })[0]).toMatchObject({ id: 'champion:T', kind: 'champion', name: 'Saturday Cup', champions: [ME, 'p2'], forYou: true })
    expect(build({ tournaments: [{ ...t, status: 'live' as const }] })).toEqual([])
    expect(build({ tournaments: [{ ...t, champions: [] }] })).toEqual([])
  })

  it('your badges are always for you', () => {
    expect(build({ badges: [{ id: 'nail-biter', title: 'Nail-biter', earnedAt: ago(1) }] })[0]).toMatchObject({ id: 'badge:nail-biter', kind: 'badge', title: 'Nail-biter', forYou: true })
  })

  it(`keeps the last ${WINDOW_DAYS} days, newest first`, () => {
    const items = build({
      badges: [{ id: 'old', title: 'Old', earnedAt: ago(24 * (WINDOW_DAYS + 1)) }, { id: 'a', title: 'A', earnedAt: ago(5) }],
      members: [{ groupId: 'g', playerId: 'x', joinedAt: ago(1) }],
    })
    expect(items.map((i) => i.id)).toEqual(['joined:g:x', 'badge:a'])
  })
})
