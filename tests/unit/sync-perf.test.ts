import Dexie from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PickleDB, type MatchRow } from '../../src/db/schema'
import { pull } from '../../src/sync/engine'
import { SupabaseTransport } from '../../src/sync/supabaseTransport'
import type { PullResult, RemoteMatch, Transport } from '../../src/sync/transport'

function remoteMatch(id: string, overrides: Partial<RemoteMatch> = {}): RemoteMatch {
  return {
    id,
    group_id: 'g1',
    number: 1,
    created_by: 'p1',
    scorer_id: 'p1',
    format: 'singles',
    status: 'active',
    target_points: 11,
    win_by: 2,
    score_a: 4,
    score_b: 2,
    winner: null,
    location: null,
    notes: null,
    created_at: '2026-12-01T10:00:00.000Z',
    started_at: '2026-12-01T10:00:00.000Z',
    finished_at: null,
    ...overrides,
  }
}

describe('Task 3: Sync pull batching & parallel RPCs', () => {
  const dbs: PickleDB[] = []

  afterEach(async () => {
    for (const d of dbs.splice(0)) {
      d.close()
      await Dexie.delete(d.name)
    }
  })

  it('batches pull() match and event lookups with bulkGet while protecting pending local summaries', async () => {
    const testDb = new PickleDB(`pickle-sync-perf-${crypto.randomUUID()}`)
    dbs.push(testDb)
    await testDb.open()

    const localPending: MatchRow = {
      ...remoteMatch('m-pending', { scorer_id: 'p1', score_a: 9, score_b: 6 }),
      number: null,
      sync_status: 'pending',
    }
    await testDb.matches.put(localPending)

    const pullResult: PullResult = {
      players: [],
      groups: [],
      members: [],
      roster: [],
      matches: [
        remoteMatch('m-pending', { number: 42, scorer_id: 'p2', score_a: 4, score_b: 2 }),
        remoteMatch('m-1', { number: 43 }),
        remoteMatch('m-2', { number: 44 }),
        remoteMatch('m-3', { number: 45 }),
        remoteMatch('m-4', { number: 46 }),
      ],
      events: [],
      cursor: '2026-12-01T10:05:00.000Z',
    }

    const transport: Transport = {
      upsertMatch: vi.fn(),
      insertRoster: vi.fn(),
      insertEvents: vi.fn(),
      pull: vi.fn(async () => pullResult),
    }

    const getSpy = vi.spyOn(testDb.matches, 'get')
    const bulkGetSpy = vi.spyOn(testDb.matches, 'bulkGet')

    await pull(testDb, transport)

    expect(bulkGetSpy).toHaveBeenCalled()
    expect(getSpy).not.toHaveBeenCalled()

    const updatedPending = await testDb.matches.get('m-pending')
    expect(updatedPending?.sync_status).toBe('pending')
    expect(updatedPending?.score_a).toBe(9)
    expect(updatedPending?.score_b).toBe(6)
    expect(updatedPending?.scorer_id).toBe('p2')
    expect(updatedPending?.number).toBe(42)
  })

  it('launches independent pull RPCs concurrently in SupabaseTransport.pull()', async () => {
    const started: string[] = []
    const resolvers: Record<string, () => void> = {}

    const deferred = (name: string) =>
      new Promise<{ data: unknown[]; error: null; status: number }>((resolve) => {
        started.push(name)
        resolvers[name] = () => resolve({ data: [], error: null, status: 200 })
      })

    const fakeSb = {
      rpc: vi.fn((fn: string) => deferred(fn)),
      auth: {
        getSession: vi.fn(async () => ({ data: { session: { user: { id: 'p1' } } } })),
      },
      from: vi.fn(() => ({
        select: () => ({
          eq: async () => ({ data: [], error: null, status: 200 }),
          in: async () => ({ data: [], error: null, status: 200 }),
        }),
      })),
    } as unknown as SupabaseClient

    const transport = new SupabaseTransport(fakeSb)
    const p = transport.pull(null)

    await Promise.resolve()
    await Promise.resolve()

    expect(started).toContain('pull_players')
    expect(started).toContain('pull_matches')
    expect(started).toContain('pull_events')

    for (const r of Object.values(resolvers)) r()
    await p
  })
})
