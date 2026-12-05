import { beforeEach, describe, expect, it } from 'vitest'
import Dexie from 'dexie'
import { PickleDB, dbNameFor } from '../../src/db/schema'
import {
  appendEvent,
  createLocalGroup,
  createLocalPlayer,
  joinLocalGroup,
  getMatchEvents,
  listMatches,
  startMatch,
  verifyLocalPin,
  enterFinalScore,
  isFinalScore,
} from '../../src/db/repo'
import { replay } from '../../src/domain/scoring'

let db: PickleDB
let n = 0
/** Group holding everyone made by fourPlayers(). */
let gid = ''
beforeEach(async () => {
  db = new PickleDB(`test-${++n}`)
  await db.open()
})

async function fourPlayers() {
  const names = ['Kean', 'Alex', 'Mark', 'Jay']
  const ps = []
  for (const name of names) ps.push(await createLocalPlayer(db, { display_name: name, avatar: '🥒', pin: '123456' }))
  gid = (await createLocalGroup(db, { name: 'Crew', created_by: ps[0]!.id })).id
  for (const p of ps.slice(1)) await joinLocalGroup(db, gid, p.id)
  return ps
}

describe('local players', () => {
  it('stores a hashed PIN and verifies it', async () => {
    const p = await createLocalPlayer(db, { display_name: 'Kean', avatar: '🔥', pin: '654321' })
    const row = await db.local_pins.get(p.id)
    expect(row?.pin_hash).toBeTruthy()
    expect(row?.pin_hash).not.toContain('654321')
    expect(await verifyLocalPin(db, p.id, '654321')).toBe(true)
    expect(await verifyLocalPin(db, p.id, '000000')).toBe(false)
  })

  it('allows duplicate names with distinct ids', async () => {
    const a = await createLocalPlayer(db, { display_name: 'Alex', avatar: '🔥', pin: '111111' })
    const b = await createLocalPlayer(db, { display_name: 'Alex', avatar: '🌊', pin: '222222' })
    expect(a.id).not.toBe(b.id)
  })
})

describe('matches and events', () => {
  it('starts a match with a MATCH_STARTED event and roster rows', async () => {
    const [k, a, m, j] = await fourPlayers()
    const match = await startMatch(db, {
      group_id: gid,
      scorer_id: k!.id,
      format: 'doubles',
      target_points: 11,
      win_by: 2,
      teams: { A: [k!.id, a!.id], B: [m!.id, j!.id] },
    })
    const events = await getMatchEvents(db, match.id)
    expect(events).toHaveLength(1)
    expect(events[0]!.type).toBe('MATCH_STARTED')
    expect(events[0]!.seq).toBe(1)
    expect(await db.match_players.where('match_id').equals(match.id).count()).toBe(4)
    expect(match.number).toBe(1)
  })

  it('appends events with increasing seq and keeps the match summary current', async () => {
    const [k, a, m, j] = await fourPlayers()
    const match = await startMatch(db, {
      group_id: gid,
      scorer_id: k!.id, format: 'doubles', target_points: 11, win_by: 2,
      teams: { A: [k!.id, a!.id], B: [m!.id, j!.id] },
    })
    await appendEvent(db, match.id, k!.id, { type: 'RALLY_WON', data: { team: 'A' } })
    await appendEvent(db, match.id, k!.id, { type: 'RALLY_WON', data: { team: 'A' } })
    const events = await getMatchEvents(db, match.id)
    expect(events.map((e) => e.seq)).toEqual([1, 2, 3])
    expect(events.every((e) => e.sync_status === 'pending')).toBe(true)
    const row = await db.matches.get(match.id)
    expect(row?.score_a).toBe(2)
  })

  it('survives reopening the database (reload)', async () => {
    const [k, a, m, j] = await fourPlayers()
    const match = await startMatch(db, {
      group_id: gid,
      scorer_id: k!.id, format: 'doubles', target_points: 11, win_by: 2,
      teams: { A: [k!.id, a!.id], B: [m!.id, j!.id] },
    })
    for (let i = 0; i < 11; i++) await appendEvent(db, match.id, k!.id, { type: 'RALLY_WON', data: { team: 'A' } })
    await appendEvent(db, match.id, k!.id, { type: 'MATCH_FINISHED', data: {} })
    const name = db.name
    db.close()

    const reopened = new PickleDB(name)
    await reopened.open()
    const state = replay(await getMatchEvents(reopened, match.id))
    expect(state.status).toBe('completed')
    expect(state.winner).toBe('A')
    const row = await reopened.matches.get(match.id)
    expect(row?.status).toBe('completed')
    expect(row?.finished_at).toBeTruthy()
    const list = await listMatches(reopened)
    expect(list[0]?.id).toBe(match.id)
  })
})

describe('G-003: engine-rejected events are not stored', () => {
  it('a rally while paused writes nothing and returns null', async () => {
    const [k, a, m, j] = await fourPlayers()
    const match = await startMatch(db, {
      group_id: gid,
      scorer_id: k!.id, format: 'doubles', target_points: 11, win_by: 2,
      teams: { A: [k!.id, a!.id], B: [m!.id, j!.id] },
    })
    await appendEvent(db, match.id, k!.id, { type: 'MATCH_PAUSED', data: {} })
    const res = await appendEvent(db, match.id, k!.id, { type: 'RALLY_WON', data: { team: 'A' } })
    expect(res).toBeNull()
    expect((await getMatchEvents(db, match.id)).map((e) => e.type)).toEqual(['MATCH_STARTED', 'MATCH_PAUSED'])
  })
})

describe('G-001: PIN hashes live in a local-only table', () => {
  it('new players have no pin_hash on the players row', async () => {
    const p = await createLocalPlayer(db, { display_name: 'Kean', avatar: '🦊', pin: '123456' })
    expect(Object.keys((await db.players.get(p.id))!)).not.toContain('pin_hash')
    expect(await verifyLocalPin(db, p.id, '123456')).toBe(true)
  })

  it('upgrading a v1 database moves existing hashes out of players', async () => {
    const name = `upgrade-${++n}`
    const v1 = new Dexie(name)
    v1.version(1).stores({
      players: 'id, display_name',
      matches: 'id, status, created_at, finished_at',
      match_players: '[match_id+player_id], match_id, player_id',
      match_events: 'event_id, match_id, [match_id+seq], sync_status',
    })
    // hash of "p1:111111" created the same way repo.ts does
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('p1:111111'))
    const hash = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
    await v1.table('players').add({ id: 'p1', display_name: 'Old', avatar: '🐢', created_at: '2026-01-01', pin_hash: hash })
    v1.close()

    const v2 = new PickleDB(name)
    await v2.open()
    expect(Object.keys((await v2.players.get('p1'))!)).not.toContain('pin_hash')
    expect(await verifyLocalPin(v2, 'p1', '111111')).toBe(true)
    expect(await verifyLocalPin(v2, 'p1', '000000')).toBe(false)
    v2.close()
  })
})

describe('Dexie v3: per-match sync status', () => {
  it('upgrading a v2 database marks existing matches pending and keeps their numbers', async () => {
    const name = `upgrade-${++n}`
    const v2 = new Dexie(name)
    v2.version(1).stores({
      players: 'id, display_name',
      matches: 'id, status, created_at, finished_at',
      match_players: '[match_id+player_id], match_id, player_id',
      match_events: 'event_id, match_id, [match_id+seq], sync_status',
    })
    v2.version(2).stores({ local_pins: 'player_id' })
    await v2.table('matches').add({ id: 'm1', number: 7, status: 'completed', created_at: '2026-01-01', finished_at: '2026-01-01' })
    v2.close()

    const v3 = new PickleDB(name)
    await v3.open()
    const m = (await v3.matches.get('m1'))!
    expect(m.sync_status).toBe('pending')
    expect(m.number).toBe(7)
    expect(await v3.matches.where('sync_status').equals('pending').count()).toBe(1)
    v3.close()
  })

  it('live-mode matches have no number until the server assigns one', async () => {
    const p = await createLocalPlayer(db, { display_name: 'Kean', avatar: '🦊', pin: '123456' })
    const q = await createLocalPlayer(db, { display_name: 'Alex', avatar: '🌊', pin: '123456' })
    const g = await createLocalGroup(db, { name: 'Crew', created_by: p.id })
    await joinLocalGroup(db, g.id, q.id)
    const m = await startMatch(db, { group_id: g.id, scorer_id: p.id, format: 'singles', target_points: 11, win_by: 2, teams: { A: [p.id], B: [q.id] }, numbering: 'server' })
    expect(m.number).toBeNull()
    expect(m.sync_status).toBe('pending')
  })
})

describe('G-002: demo and live data use separate databases', () => {
  it('keeps the existing name for demo mode and a separate one for live mode', () => {
    expect(dbNameFor(true)).toBe('pickle')
    expect(dbNameFor(false)).toBe('pickle-live')
  })
})

describe('Dexie v4: groups on the phone', () => {
  it('a new group makes its creator the host', async () => {
    const k = await createLocalPlayer(db, { display_name: 'Kean', avatar: '🦊', pin: '123456' })
    const g = await createLocalGroup(db, { name: ' Tuesday Crew ', created_by: k.id })
    expect(g.name).toBe('Tuesday Crew')
    expect(await db.group_members.get([g.id, k.id])).toMatchObject({ role: 'host' })
  })

  it('stores the group on a new match', async () => {
    const [k, a] = await fourPlayers()
    const g = await createLocalGroup(db, { name: 'Crew', created_by: k!.id })
    await joinLocalGroup(db, g.id, a!.id)
    const m = await startMatch(db, { group_id: g.id, scorer_id: k!.id, format: 'singles', target_points: 11, win_by: 2, teams: { A: [k!.id], B: [a!.id] } })
    expect((await db.matches.get(m.id))!.group_id).toBe(g.id)
    expect(await db.matches.where('group_id').equals(g.id).count()).toBe(1)
  })

  it('refuses a match with a player from outside the group', async () => {
    const [k, a] = await fourPlayers()
    const g = await createLocalGroup(db, { name: 'Crew', created_by: k!.id })
    await expect(
      startMatch(db, { group_id: g.id, scorer_id: k!.id, format: 'singles', target_points: 11, win_by: 2, teams: { A: [k!.id], B: [a!.id] } }),
    ).rejects.toThrow('NOT_A_MEMBER')
    expect(await db.matches.count()).toBe(0)
  })

  it('upgrading a v3 database puts everyone and every match in a Demo group', async () => {
    const name = `upgrade-${++n}`
    const v3 = new Dexie(name)
    v3.version(1).stores({
      players: 'id, display_name',
      matches: 'id, status, created_at, finished_at',
      match_players: '[match_id+player_id], match_id, player_id',
      match_events: 'event_id, match_id, [match_id+seq], sync_status',
    })
    v3.version(2).stores({ local_pins: 'player_id' })
    v3.version(3).stores({ matches: 'id, status, created_at, finished_at, sync_status', meta: 'key' })
    await v3.table('players').bulkAdd([
      { id: 'p2', display_name: 'Alex', avatar: 'a', created_at: '2026-01-02' },
      { id: 'p1', display_name: 'Kean', avatar: 'k', created_at: '2026-01-01' },
    ])
    await v3.table('matches').add({ id: 'm1', number: 1, status: 'completed', created_at: '2026-01-03', finished_at: '2026-01-03', sync_status: 'synced' })
    v3.close()

    const v4 = new PickleDB(name)
    await v4.open()
    expect(await v4.groups.get('demo-group')).toMatchObject({ name: 'Demo group', created_by: 'p1' })
    expect(await v4.group_members.get(['demo-group', 'p1'])).toMatchObject({ role: 'host' })
    expect(await v4.group_members.get(['demo-group', 'p2'])).toMatchObject({ role: 'member' })
    expect((await v4.matches.get('m1'))!.group_id).toBe('demo-group')
    v4.close()
  })

  it('upgrading an empty database creates no group', async () => {
    const name = `upgrade-${++n}`
    const v3 = new Dexie(name)
    v3.version(3).stores({ players: 'id, display_name', matches: 'id, status, created_at, finished_at, sync_status', meta: 'key' })
    await v3.open()
    v3.close()
    const v4 = new PickleDB(name)
    await v4.open()
    expect(await v4.groups.count()).toBe(0)
    v4.close()
  })
})

describe('M3: enter final score', () => {
  async function doubles() {
    const [k, a, m, j] = await fourPlayers()
    const match = await startMatch(db, { group_id: gid, scorer_id: k!.id, format: 'doubles', target_points: 11, win_by: 2, teams: { A: [k!.id, a!.id], B: [m!.id, j!.id] } })
    return { match, k: k! }
  }

  it('finishes the match with that score and winner', async () => {
    const { match, k } = await doubles()
    expect(await enterFinalScore(db, match.id, k.id, { A: 7, B: 11 })).toBe(true)
    const row = await db.matches.get(match.id)
    expect(row).toMatchObject({ status: 'completed', score_a: 7, score_b: 11, winner: 'B' })
    expect(row!.finished_at).toBeTruthy()
    const types = (await getMatchEvents(db, match.id)).map((e) => e.type)
    expect(types).toEqual(['MATCH_STARTED', 'SCORE_CORRECTED', 'MATCH_FINISHED'])
  })

  it('works after some rallies were scored', async () => {
    const { match, k } = await doubles()
    await appendEvent(db, match.id, k.id, { type: 'RALLY_WON', data: { team: 'A' } })
    expect(await enterFinalScore(db, match.id, k.id, { A: 13, B: 11 })).toBe(true)
    expect(await db.matches.get(match.id)).toMatchObject({ status: 'completed', winner: 'A' })
  })

  it('refuses a score that does not end the game, and writes nothing', async () => {
    const { match, k } = await doubles()
    expect(await enterFinalScore(db, match.id, k.id, { A: 11, B: 10 })).toBe(false) // not win by 2
    expect(await enterFinalScore(db, match.id, k.id, { A: 9, B: 7 })).toBe(false) // nobody at 11
    expect(await enterFinalScore(db, match.id, k.id, { A: 15, B: 3 })).toBe(false) // would have ended at 11
    expect((await getMatchEvents(db, match.id)).map((e) => e.type)).toEqual(['MATCH_STARTED'])
  })
})

describe('M3: isFinalScore', () => {
  it('accepts a decided game and the deuce run-on', () => {
    expect(isFinalScore({ A: 11, B: 0 }, 11, 2)).toBe(true)
    expect(isFinalScore({ A: 12, B: 14 }, 11, 2)).toBe(true)
    expect(isFinalScore({ A: 11, B: 11 }, 11, 2)).toBe(false)
    expect(isFinalScore({ A: 14, B: 11 }, 11, 2)).toBe(false)
  })
})
