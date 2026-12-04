import { beforeEach, describe, expect, it } from 'vitest'
import { PickleDB } from '../../src/db/schema'
import {
  appendEvent,
  createLocalPlayer,
  getMatchEvents,
  listMatches,
  startMatch,
  verifyLocalPin,
} from '../../src/db/repo'
import { replay } from '../../src/domain/scoring'

let db: PickleDB
let n = 0
beforeEach(async () => {
  db = new PickleDB(`test-${++n}`)
  await db.open()
})

async function fourPlayers() {
  const names = ['Kean', 'Alex', 'Mark', 'Jay']
  const ps = []
  for (const name of names) ps.push(await createLocalPlayer(db, { display_name: name, avatar: '🥒', pin: '123456' }))
  return ps
}

describe('local players', () => {
  it('stores a hashed PIN and verifies it', async () => {
    const p = await createLocalPlayer(db, { display_name: 'Kean', avatar: '🔥', pin: '654321' })
    const row = await db.players.get(p.id)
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
