import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appendEvent, createLocalGroup, createLocalPlayer, joinLocalGroup, startMatch } from '../../src/db/repo'
import { PickleDB, type PlayerRow } from '../../src/db/schema'
import { makeOverall, type OverallEntry, type Remote } from '../../src/sync/overall'

let db: PickleDB
let ps: PlayerRow[]
let gid: string
beforeEach(async () => {
  db = new PickleDB(`overall-${Math.random()}`)
  await db.open()
  ps = []
  for (const n of ['Kean', 'Alex']) ps.push(await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' }))
  gid = (await createLocalGroup(db, { name: 'Crew', created_by: ps[0]!.id })).id
  await joinLocalGroup(db, gid, ps[1]!.id)
})
afterEach(async () => {
  db.close()
  await db.delete()
})

const entry: OverallEntry = { player: { id: 'x', display_name: 'X', avatar: 'x' }, rating: 1016, wins: 1, losses: 0, streak: 1, form: 'W' }
const remote = (over: Partial<Remote> = {}): Remote => ({
  overall: vi.fn(async () => [entry]),
  history: vi.fn(async () => []),
  playerGroups: vi.fn(async () => []),
  recompute: vi.fn(async () => {}),
  ...over,
})

describe('overall rankings client', () => {
  it('returns the server list and keeps a copy', async () => {
    const o = makeOverall(db, remote())
    const r = await o.fetchOverall()
    expect(r).toMatchObject({ data: [entry], stale: false })
    expect(r.updatedAt).toBeTruthy()
    expect(await db.meta.get('overall')).toBeTruthy()
  })

  it('offline: shows the last copy, marked stale', async () => {
    await makeOverall(db, remote()).fetchOverall()
    const offline = makeOverall(db, remote({ overall: vi.fn(async () => Promise.reject(new Error('fetch failed'))) }))
    const r = await offline.fetchOverall()
    expect(r.data).toEqual([entry])
    expect(r.stale).toBe(true)
  })

  it('offline with nothing saved: no data', async () => {
    const offline = makeOverall(db, remote({ overall: vi.fn(async () => Promise.reject(new Error('fetch failed'))) }))
    expect(await offline.fetchOverall()).toEqual({ data: null, updatedAt: null, stale: true })
  })

  it('demo mode works it out from this device', async () => {
    const m = await startMatch(db, { group_id: gid, scorer_id: ps[0]!.id, format: 'singles', target_points: 2, win_by: 2, teams: { A: [ps[0]!.id], B: [ps[1]!.id] } })
    for (let i = 0; i < 2; i++) await appendEvent(db, m.id, ps[0]!.id, { type: 'RALLY_WON', data: { team: 'A' } })
    await appendEvent(db, m.id, ps[0]!.id, { type: 'MATCH_FINISHED', data: {} })
    const r = await makeOverall(db, null).fetchOverall()
    expect(r.stale).toBe(false)
    expect(r.data!.map((e) => [e.player.display_name, e.rating, e.form])).toEqual([['Kean', 1016, 'W'], ['Alex', 984, 'L']])
    const h = await makeOverall(db, null).fetchPlayerHistory(ps[1]!.id)
    expect(h.data!.map((x) => [x.groupName, x.delta])).toEqual([['Crew', -16]])
  })

  it('history and groups are cached per player', async () => {
    const o = makeOverall(db, remote({ playerGroups: vi.fn(async () => [{ groupId: 'g', name: 'G', rating: 1000, rank: 1 }]) }))
    await o.fetchPlayerGroups('p1')
    expect(await db.meta.get('groups:p1')).toBeTruthy()
  })
})
