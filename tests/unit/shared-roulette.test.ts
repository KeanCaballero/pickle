import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { attachMatch, startSession } from '../../src/domain/roulette'
import { seededRng } from '../../src/domain/rouletteActions'
import { flushPending, pendingFor, queueAction, useSharedRoulette } from '../../src/app/sharedRoulette'
import type { RouletteStore, SaveResult, SharedSession, SharedState } from '../../src/app/rouletteStore'

const base = { rating: () => 1000, recentPartners: new Set<string>() }
const people = Array.from({ length: 6 }, (_, i) => `p${i + 1}`)

/** In-memory server: optimistic versions; can go offline or be changed by "another phone". */
function fakeStore(initial: SharedSession | null) {
  let row = initial
  let offline = false
  const saves: SharedState[] = []
  const store: RouletteStore = {
    async load() {
      return offline ? 'offline' : row && { ...row }
    },
    async open() {
      return { ok: false, error: 'taken' }
    },
    async save(s, state): Promise<SaveResult> {
      if (offline) return 'offline'
      if (!row || row.version !== s.version) return 'conflict'
      row = { ...row, ...state, version: row.version + 1 }
      saves.push(state)
      return 'ok'
    },
    async handover() {
      return true
    },
    async end() {
      return true
    },
    watch() {
      return () => {}
    },
  }
  return {
    store,
    saves,
    get row() {
      return row
    },
    setOffline: (v: boolean) => (offline = v),
    /** Another phone changes the session. */
    bump: (state: Partial<SharedState>) => (row = { ...row!, ...state, version: row!.version + 1 }),
  }
}

const session = () => startSession(people, 1, 'doubles', 'random', { ...base, rng: seededRng(3) })
const row = (s = session()): SharedSession => ({ id: 's1', groupId: 'g1', organizerId: 'p1', version: 1, target: 11, session: s })

beforeEach(() => localStorage.clear())

describe('pending actions', () => {
  it('a queued action is saved and leaves the queue', async () => {
    const f = fakeStore(row())
    queueAction('g1', { type: 'attach', court: 0, matchId: 'm1' })
    await flushPending(f.store, 'g1', base)
    expect(f.row!.session.courts[0]!.matchId).toBe('m1')
    expect(pendingFor('g1')).toEqual([])
  })

  it('offline: the action stays queued, then sends when back online', async () => {
    const f = fakeStore(row())
    f.setOffline(true)
    queueAction('g1', { type: 'attach', court: 0, matchId: 'm1' })
    await flushPending(f.store, 'g1', base)
    expect(pendingFor('g1')).toHaveLength(1)
    f.setOffline(false)
    await flushPending(f.store, 'g1', base)
    expect(f.row!.session.courts[0]!.matchId).toBe('m1')
    expect(pendingFor('g1')).toEqual([])
  })

  it('replays on the latest state when another phone changed it first', async () => {
    const f = fakeStore(row())
    queueAction('g1', { type: 'add', playerId: 'p7', seed: 1 })
    // meanwhile another phone started the court (version moves on)
    f.bump({ session: attachMatch(f.row!.session, 0, 'm1') })
    await flushPending(f.store, 'g1', base)
    expect(f.row!.session.courts[0]!.matchId).toBe('m1') // their change kept
    expect(f.row!.session.queue).toContain('p7') // ours applied on top
  })

  it('two phones tapping Next on the same court advance it once', async () => {
    const f = fakeStore(row(attachMatch(session(), 0, 'm1')))
    queueAction('g1', { type: 'next', court: 0, matchId: 'm1', seed: 1 })
    await flushPending(f.store, 'g1', base)
    const after = f.row!.version
    queueAction('g1', { type: 'next', court: 0, matchId: 'm1', seed: 2 }) // the late second tap
    await flushPending(f.store, 'g1', base)
    expect(f.row!.version).toBe(after)
    expect(pendingFor('g1')).toEqual([])
  })

  it('an ended session drops what was waiting', async () => {
    const f = fakeStore(null)
    queueAction('g1', { type: 'attach', court: 0, matchId: 'm1' })
    await flushPending(f.store, 'g1', base)
    expect(pendingFor('g1')).toEqual([])
  })

  it('queues are per group', () => {
    queueAction('g1', { type: 'attach', court: 0, matchId: 'm1' })
    expect(pendingFor('g2')).toEqual([])
  })
})

describe('useSharedRoulette offline', () => {
  it('reopening the app with no signal still shows the last board, and changes queue', async () => {
    const f = fakeStore(row())
    const first = renderHook(() => useSharedRoulette('g1', base, f.store))
    await waitFor(() => expect(first.result.current.shared?.id).toBe('s1'))
    first.unmount()

    f.setOffline(true)
    const again = renderHook(() => useSharedRoulette('g1', base, f.store))
    await waitFor(() => expect(again.result.current.offline).toBe(true))
    expect(again.result.current.view).not.toBeNull()
    act(() => again.result.current.dispatch({ type: 'attach', court: 0, matchId: 'm1' }))
    await waitFor(() => expect(again.result.current.view!.courts[0]!.matchId).toBe('m1'))
    expect(pendingFor('g1')).toHaveLength(1)
  })

  it('forgets the remembered board once the session has ended', async () => {
    const f = fakeStore(row())
    const first = renderHook(() => useSharedRoulette('g1', base, f.store))
    await waitFor(() => expect(first.result.current.shared?.id).toBe('s1'))
    first.unmount()
    const ended = fakeStore(null)
    const again = renderHook(() => useSharedRoulette('g1', base, ended.store))
    await waitFor(() => expect(again.result.current.shared).toBeNull())
  })
})
