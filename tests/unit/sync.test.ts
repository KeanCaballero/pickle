import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appendEvent, createLocalGroup, createLocalPlayer, getMatchEvents, joinLocalGroup, startMatch } from '../../src/db/repo'
import { PickleDB, type MatchRow, type PlayerRow } from '../../src/db/schema'
import { OVERLAP_MS, pull, push, SyncEngine } from '../../src/sync/engine'
import { SyncError } from '../../src/sync/transport'
import { FakeServer } from './fakeServer'

let db: PickleDB
let me: PlayerRow
let others: PlayerRow[]
let server: FakeServer
let gid = ''

beforeEach(async () => {
  db = new PickleDB(`sync-test-${Math.random()}`)
  me = await createLocalPlayer(db, { display_name: 'Kean', avatar: '🦊', pin: '111111' })
  others = []
  for (const name of ['Alex', 'Mark', 'Jay']) others.push(await createLocalPlayer(db, { display_name: name, avatar: '🌊', pin: '222222' }))
  gid = (await createLocalGroup(db, { name: 'Crew', created_by: me.id })).id
  for (const o of others) await joinLocalGroup(db, gid, o.id)
  server = new FakeServer(me.id)
  server.addGroup({ id: gid, name: 'Crew', created_by: me.id, created_at: '2026-01-01T00:00:00.000Z' })
  server.join(me.id, gid, 'host')
  for (const o of others) server.join(o.id, gid)
})
afterEach(async () => {
  db.close()
  await db.delete()
})

const net = () => new SyncError('network', 'fetch failed')

/** Kean + Alex vs Mark + Jay, scored by Kean on this device; `rallies` A wins. */
async function localMatch(rallies = 2) {
  const m = await startMatch(db, {
    group_id: gid, scorer_id: me.id, format: 'doubles', target_points: 11, win_by: 2, numbering: 'server',
    teams: { A: [me.id, others[0]!.id], B: [others[1]!.id, others[2]!.id] },
  })
  for (let i = 0; i < rallies; i++) await appendEvent(db, m.id, me.id, { type: 'RALLY_WON', data: { team: 'A' } })
  return m
}

const statuses = async (matchId: string) => (await getMatchEvents(db, matchId)).map((e) => e.sync_status)

describe('push', () => {
  it('counts completed matches it uploaded, so overall ratings can be refreshed', async () => {
    const live = await localMatch(1)
    const done = await localMatch(1)
    await db.matches.update(done.id, { status: 'completed', winner: 'A', finished_at: '2026-12-05T10:00:00.000Z' })
    const report = await push(db, server, me.id)
    expect(report.completedUploaded).toBe(1)
    expect(server.matches.get(live.id)!.status).not.toBe('completed')
  })

  it('uploads match, roster, then events in order and takes the server number', async () => {
    const m = await localMatch(2)
    expect(m.number).toBeNull()
    const report = await push(db, server, me.id)
    expect(server.calls).toEqual(['upsertMatch', 'insertRoster', 'insertEvents'])
    expect(report).toEqual({ success: 3, duplicate: 0, rejected: 0, completedUploaded: 0 })
    expect(await statuses(m.id)).toEqual(['synced', 'synced', 'synced'])
    const local = (await db.matches.get(m.id))!
    expect(local.number).toBe(1)
    expect(local.sync_status).toBe('synced')
    expect(server.matches.get(m.id)!.score_a).toBe(2)
    expect('sync_status' in server.matches.get(m.id)!).toBe(false)
    expect(server.events.size).toBe(3)
  })

  it('marks events the server already has as synced (DUPLICATE)', async () => {
    const m = await localMatch(2)
    await push(db, server, me.id)
    // e.g. the response was lost after the server committed
    await db.match_events.where('match_id').equals(m.id).modify({ sync_status: 'pending' })
    await db.matches.update(m.id, { sync_status: 'pending' })
    const report = await push(db, server, me.id)
    expect(report).toEqual({ success: 0, duplicate: 3, rejected: 0, completedUploaded: 0 })
    expect(await statuses(m.id)).toEqual(['synced', 'synced', 'synced'])
    expect(server.events.size).toBe(3)
  })

  it('rejects only the row that clashes on (match_id, seq) and still uploads the rest', async () => {
    const m = await localMatch(1)
    await push(db, server, me.id)
    // Someone else's event already took seq 3 on the server.
    server.events.set('foreign', {
      event_id: 'foreign', match_id: m.id, device_id: 'x', user_id: me.id, seq: 3,
      created_at: new Date().toISOString(), type: 'RALLY_WON', data: { team: 'B' }, ts: '2026-01-01T00:00:00.000Z',
    })
    await appendEvent(db, m.id, me.id, { type: 'RALLY_WON', data: { team: 'A' } }) // seq 3 → clash
    await appendEvent(db, m.id, me.id, { type: 'RALLY_WON', data: { team: 'A' } }) // seq 4
    const report = await push(db, server, me.id)
    expect(report).toEqual({ success: 1, duplicate: 0, rejected: 1, completedUploaded: 0 })
    expect(await statuses(m.id)).toEqual(['synced', 'synced', 'rejected', 'synced'])
    // A rejected event no longer counts toward the local score.
    expect((await db.matches.get(m.id))!.score_a).toBe(2)
  })

  it('leaves another player’s unsynced match pending on a shared phone, then uploads it for its owner', async () => {
    const m = await localMatch(1)
    server.authUser = others[0]!.id // Alex signs in on Kean's phone
    const report = await push(db, server, others[0]!.id)
    expect(report).toEqual({ success: 0, duplicate: 0, rejected: 0, completedUploaded: 0 })
    expect(server.calls).toEqual([])
    expect((await db.matches.get(m.id))!.sync_status).toBe('pending')
    expect(await statuses(m.id)).toEqual(['pending', 'pending'])
    server.authUser = me.id // Kean signs back in
    await push(db, server, me.id)
    expect(await statuses(m.id)).toEqual(['synced', 'synced'])
  })

  it('rejects a match the server refuses for its owner, with its events, and never retries it', async () => {
    const m = await localMatch(1)
    server.failures = [new SyncError('rejected', 'new row violates row-level security policy', '42501')]
    const report = await push(db, server, me.id)
    expect(report.rejected).toBe(2)
    expect((await db.matches.get(m.id))!.sync_status).toBe('rejected')
    expect(await statuses(m.id)).toEqual(['rejected', 'rejected'])
    server.calls = []
    await push(db, server, me.id)
    expect(server.calls).toEqual([])
  })

  it('leaves everything pending on a network error', async () => {
    const m = await localMatch(1)
    server.failures = [net()]
    await expect(push(db, server, me.id)).rejects.toMatchObject({ kind: 'network' })
    expect(await statuses(m.id)).toEqual(['pending', 'pending'])
    expect((await db.matches.get(m.id))!.sync_status).toBe('pending')
  })

  it('keeps a match pending if it changed while uploading', async () => {
    const m = await localMatch(1)
    const original = server.insertEvents.bind(server)
    server.insertEvents = async (rows) => {
      const r = await original(rows)
      await appendEvent(db, m.id, me.id, { type: 'RALLY_WON', data: { team: 'A' } }) // tap during upload
      return r
    }
    await push(db, server, me.id)
    expect((await db.matches.get(m.id))!.sync_status).toBe('pending')
    expect(await statuses(m.id)).toEqual(['synced', 'synced', 'pending'])
  })
})

describe('pull', () => {
  function remoteMatch(id = 'remote-1'): Omit<MatchRow, 'number' | 'sync_status'> {
    const t = '2026-01-01T10:00:00.000Z'
    return {
      id, group_id: gid, created_by: others[0]!.id, scorer_id: others[0]!.id, format: 'singles', status: 'completed',
      target_points: 2, win_by: 2, score_a: 99, score_b: 99, winner: 'A', location: null, notes: null,
      created_at: t, started_at: t, finished_at: t,
    }
  }
  const ev = (match_id: string, seq: number, rest: object) => ({
    event_id: `${match_id}-${seq}`, match_id, device_id: 'd2', user_id: others[0]!.id, seq,
    created_at: '2026-01-01T10:00:00.000Z', ...rest,
  }) as never

  function seedRemote() {
    const m = remoteMatch()
    server.seedMatch(
      m,
      [{ match_id: m.id, player_id: others[0]!.id, team: 'A', position: 0 }, { match_id: m.id, player_id: others[1]!.id, team: 'B', position: 0 }],
      [
        ev(m.id, 1, { type: 'MATCH_STARTED', data: { format: 'singles', target_points: 2, win_by: 2, teams: { A: [others[0]!.id], B: [others[1]!.id] } } }),
        ev(m.id, 2, { type: 'RALLY_WON', data: { team: 'A' } }),
        ev(m.id, 3, { type: 'RALLY_WON', data: { team: 'A' } }),
        ev(m.id, 4, { type: 'MATCH_FINISHED', data: {} }),
      ],
    )
    return m
  }

  it('downloads another device’s match, applies the server number and rebuilds the summary by replay', async () => {
    const m = seedRemote()
    await pull(db, server)
    const local = (await db.matches.get(m.id))!
    expect(local.number).toBe(1)
    expect(local.sync_status).toBe('synced')
    expect([local.score_a, local.score_b, local.winner, local.status]).toEqual([2, 0, 'A', 'completed'])
    expect(await statuses(m.id)).toEqual(['synced', 'synced', 'synced', 'synced'])
    expect(await db.match_players.where('match_id').equals(m.id).count()).toBe(2)
    expect((await db.meta.get('pull_cursor'))?.value).toBeTruthy()
  })

  it('downloads new players but never touches local PIN hashes', async () => {
    server.seedPlayer({ id: 'zoe', display_name: 'Zoe', avatar: '⚡', created_at: '2026-01-01T00:00:00.000Z' })
    server.join('zoe', gid)
    const pinsBefore = await db.local_pins.count()
    await pull(db, server)
    expect((await db.players.get('zoe'))?.display_name).toBe('Zoe')
    expect(await db.local_pins.count()).toBe(pinsBefore)
  })

  it('asks again from the cursor minus an overlap window, without duplicating rows', async () => {
    seedRemote()
    await pull(db, server)
    const cursor = (await db.meta.get('pull_cursor'))!.value
    const spy = vi.spyOn(server, 'pull')
    await pull(db, server)
    expect(spy).toHaveBeenCalledWith(new Date(Date.parse(cursor) - OVERLAP_MS).toISOString())
    expect(await db.match_events.count()).toBe(4)
    expect(await db.matches.count()).toBe(1)
  })

  it('never overwrites pending local events or a pending local summary', async () => {
    const m = await localMatch(1)
    await push(db, server, me.id)
    await appendEvent(db, m.id, me.id, { type: 'RALLY_WON', data: { team: 'A' } }) // seq 3, pending
    await pull(db, server) // server still has only seq 1-2 and score 1
    expect(await statuses(m.id)).toEqual(['synced', 'synced', 'pending'])
    const local = (await db.matches.get(m.id))!
    expect(local.score_a).toBe(2)
    expect(local.sync_status).toBe('pending')
    expect(local.number).toBe(1)
  })
})

describe('take over scoring', () => {
  it('the old scorer learns the new scorer on pull; its later taps are rejected', async () => {
    const m = await localMatch(1)
    await push(db, server, me.id)
    server.takeOver(m.id, others[0]!.id) // Alex takes over on their phone
    await appendEvent(db, m.id, me.id, { type: 'RALLY_WON', data: { team: 'A' } }) // stale tap, pending
    await pull(db, server)
    const local = (await db.matches.get(m.id))!
    expect(local.scorer_id).toBe(others[0]!.id)
    expect(local.score_a).toBe(2) // our pending summary is kept until the push resolves
    const report = await push(db, server, me.id)
    expect(report.rejected).toBe(1)
    expect(await statuses(m.id)).toEqual(['synced', 'synced', 'rejected'])
    expect((await db.matches.get(m.id))!.score_a).toBe(1)
  })
})

describe('take over scoring on the new scorer’s device', () => {
  it('uploads a match it did not create without resending the roster', async () => {
    const m = await localMatch(1)
    await push(db, server, me.id)
    const alex = others[0]!
    server.takeOver(m.id, alex.id)
    server.authUser = alex.id
    const db2 = new PickleDB(`sync-test-alex-${Math.random()}`)
    try {
      await pull(db2, server)
      expect((await db2.matches.get(m.id))!.scorer_id).toBe(alex.id)
      expect(await appendEvent(db2, m.id, alex.id, { type: 'RALLY_WON', data: { team: 'A' } })).not.toBeNull()
      server.calls = []
      const report = await push(db2, server, alex.id)
      expect(report).toEqual({ success: 1, duplicate: 0, rejected: 0, completedUploaded: 0 })
      expect(server.calls).toEqual(['upsertMatch', 'insertEvents'])
      expect(server.matches.get(m.id)!.score_a).toBe(2)
      expect((await db2.matches.get(m.id))!.sync_status).toBe('synced')
    } finally {
      db2.close()
      await db2.delete()
    }
  })
})

describe('SyncEngine', () => {
  const engineWith = (opts: Partial<ConstructorParameters<typeof SyncEngine>[0]> = {}) => {
    const delays: number[] = []
    const engine = new SyncEngine({
      db, transport: server, userId: () => me.id, sleep: async (ms) => { delays.push(ms) }, isOnline: () => true, ...opts,
    })
    return { engine, delays }
  }

  it('tells onPushed what it uploaded, after the push succeeds', async () => {
    const m = await localMatch(1)
    await db.matches.update(m.id, { status: 'completed', winner: 'A', finished_at: '2026-12-05T10:00:00.000Z' })
    const reports: number[] = []
    const { engine } = engineWith({ onPushed: (r) => { reports.push(r.completedUploaded) } })
    await engine.trigger()
    expect(reports).toEqual([1])
  })

  it('retries network errors with growing delays (1s, 2s, 4s) and resets after success', async () => {
    await localMatch(1)
    const { engine, delays } = engineWith()
    server.failures = [net(), net(), net()]
    await engine.trigger()
    expect(delays).toEqual([1000, 2000, 4000])
    expect(engine.state).toBe('idle')
    expect(await db.match_events.where('sync_status').equals('pending').count()).toBe(0)
    server.failures = [net()]
    await engine.trigger()
    expect(delays).toEqual([1000, 2000, 4000, 1000])
  })

  it('caps the delay at 60s', async () => {
    const { engine, delays } = engineWith()
    server.failures = Array.from({ length: 8 }, net)
    await engine.trigger()
    expect(delays).toEqual([1000, 2000, 4000, 8000, 16000, 32000, 60000, 60000])
  })

  it('pauses on an expired session without rejecting anything, and resumes after a refresh', async () => {
    const m = await localMatch(1)
    const onAuthError = vi.fn(async () => true)
    const { engine, delays } = engineWith({ onAuthError })
    server.failures = [new SyncError('auth', 'JWT expired', 'PGRST301')]
    await engine.trigger()
    expect(onAuthError).toHaveBeenCalledTimes(1)
    expect(delays).toEqual([])
    expect(await statuses(m.id)).toEqual(['synced', 'synced'])
  })

  it('stays paused when the session cannot be refreshed', async () => {
    const m = await localMatch(1)
    const { engine } = engineWith({ onAuthError: async () => false })
    server.failures = [new SyncError('auth', 'JWT expired', 'PGRST301')]
    await engine.trigger()
    expect(engine.state).toBe('auth')
    expect(await statuses(m.id)).toEqual(['pending', 'pending'])
  })

  it('pauses without calling the server when no one is signed in', async () => {
    await localMatch(1)
    const { engine } = engineWith({ userId: () => null })
    await engine.trigger()
    expect(server.calls).toEqual([])
    expect(engine.state).toBe('auth')
  })

  it('does nothing while offline', async () => {
    await localMatch(1)
    const { engine } = engineWith({ isOnline: () => false })
    await engine.trigger()
    expect(server.calls).toEqual([])
    expect(engine.state).toBe('offline')
  })

  it('runs one sync at a time; triggers during a run coalesce into one more run', async () => {
    await localMatch(1)
    const { engine } = engineWith()
    await Promise.all([engine.trigger(), engine.trigger(), engine.trigger()])
    expect(server.calls.filter((c) => c === 'pull')).toHaveLength(2)
    expect(server.maxInFlight).toBe(1)
  })
})

describe('groups', () => {
  const stranger = { id: 'stranger', display_name: 'Sam', avatar: '🐸', created_at: '2026-01-01T00:00:00.000Z' }
  function seedFinished(id: string, group: string, a: string, b: string) {
    const t = '2026-01-02T10:00:00.000Z'
    server.seedMatch(
      { id, group_id: group, created_by: a, scorer_id: a, format: 'singles', status: 'completed', target_points: 2, win_by: 2,
        score_a: 2, score_b: 0, winner: 'A', location: null, notes: null, created_at: t, started_at: t, finished_at: t },
      [{ match_id: id, player_id: a, team: 'A', position: 0 }, { match_id: id, player_id: b, team: 'B', position: 0 }],
      [{ event_id: `${id}-1`, match_id: id, device_id: 'd9', user_id: a, seq: 1, created_at: t, type: 'MATCH_STARTED',
         data: { format: 'singles', target_points: 2, win_by: 2, teams: { A: [a], B: [b] } } } as never],
    )
  }

  it('downloads my groups and their matches, not other groups', async () => {
    server.seedPlayer(stranger)
    server.addGroup({ id: 'g2', name: 'Other', created_by: 'stranger', created_at: '2026-01-01T00:00:00.000Z' })
    server.join('stranger', 'g2', 'host')
    server.join(others[0]!.id, 'g2')
    seedFinished('mine', gid, others[0]!.id, others[1]!.id)
    seedFinished('theirs', 'g2', 'stranger', others[0]!.id)
    await pull(db, server)
    expect(await db.matches.get('mine')).toBeTruthy()
    expect(await db.matches.get('theirs')).toBeUndefined()
    expect((await db.groups.toArray()).map((g) => g.name)).toEqual(['Crew'])
    expect(await db.players.get('stranger')).toBeUndefined()
  })

  it('after leaving a group, its matches I played stay in my history', async () => {
    seedFinished('played', gid, me.id, others[0]!.id)
    seedFinished('watched', gid, others[0]!.id, others[1]!.id)
    await pull(db, server)
    server.leave(me.id, gid)
    await pull(db, server)
    expect(await db.groups.count()).toBe(0)
    expect(await db.group_members.where('player_id').equals(me.id).count()).toBe(0)
    expect(await db.matches.get('played')).toBeTruthy()
    // the server keeps sending matches I'm rostered in
    expect((await server.pull(null)).matches.map((m) => m.id)).toEqual(['played'])
  })

  it('a match whose player left the group before upload is rejected but stays visible', async () => {
    const m = await localMatch()
    server.leave(others[0]!.id, gid)
    await push(db, server, me.id)
    const local = (await db.matches.get(m.id))!
    expect(local.sync_status).toBe('rejected')
    expect(local.group_id).toBe(gid)
  })

  it('member lists follow the server, including removals', async () => {
    await pull(db, server)
    expect(await db.group_members.where('group_id').equals(gid).count()).toBe(4)
    server.leave(others[2]!.id, gid)
    await pull(db, server)
    expect((await db.group_members.where('group_id').equals(gid).toArray()).map((r) => r.player_id)).not.toContain(others[2]!.id)
  })
})
