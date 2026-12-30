import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { PickleDB, type MatchRow } from '../../src/db/schema'

function makeMatch(id: string, overrides: Partial<MatchRow> = {}): MatchRow {
  return {
    id,
    group_id: 'g1',
    number: null,
    created_by: 'p1',
    scorer_id: 'p1',
    format: 'doubles',
    status: 'completed',
    target_points: 11,
    win_by: 2,
    score_a: 11,
    score_b: 7,
    winner: 'A',
    location: null,
    notes: null,
    created_at: '2026-12-01T10:00:00.000Z',
    started_at: '2026-12-01T10:00:00.000Z',
    finished_at: '2026-12-01T10:20:00.000Z',
    sync_status: 'synced',
    ...overrides,
  }
}

describe('Dexie v5 compound indexes', () => {
  const dbs: PickleDB[] = []

  afterEach(async () => {
    for (const d of dbs.splice(0)) {
      d.close()
      await Dexie.delete(d.name)
    }
  })

  it('indexes matches by [group_id+status] and [status+finished_at]', async () => {
    const testDb = new PickleDB(`pickle-idx-${crypto.randomUUID()}`)
    dbs.push(testDb)
    await testDb.open()

    await testDb.matches.bulkPut([
      makeMatch('m1', { group_id: 'g1', status: 'completed', finished_at: '2026-12-01T10:20:00.000Z' }),
      makeMatch('m2', { group_id: 'g1', status: 'active', finished_at: null, winner: null }),
      makeMatch('m3', { group_id: 'g2', status: 'completed', finished_at: '2026-12-02T12:00:00.000Z' }),
      makeMatch('m4', { group_id: 'g1', status: 'completed', finished_at: '2026-12-03T15:30:00.000Z' }),
    ])

    const g1Completed = await testDb.matches.where('[group_id+status]').equals(['g1', 'completed']).toArray()
    expect(g1Completed.map((m) => m.id).sort()).toEqual(['m1', 'm4'])

    const completedRange = () =>
      testDb.matches
        .where('[status+finished_at]')
        .between(['completed', Dexie.minKey], ['completed', Dexie.maxKey])
    const [count, latest] = await Promise.all([completedRange().count(), completedRange().last()])
    expect(count).toBe(3)
    expect(latest?.id).toBe('m4')
    expect(latest?.finished_at).toBe('2026-12-03T15:30:00.000Z')
  })
})
