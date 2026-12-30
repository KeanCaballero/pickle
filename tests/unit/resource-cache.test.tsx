import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTournaments } from '../../src/app/tournaments'
import type { Tournament, TournamentStore } from '../../src/app/tournamentStore'
import { db } from '../../src/db/schema'
import { clearResourceCaches, scopedStorageKey } from '../../src/lib/resourceCache'
import { makeOverall, type OverallEntry, type Remote } from '../../src/sync/overall'

function makeTournament(id: string, groupId = 'g1', name = 'Friday Cup'): Tournament {
  return {
    id,
    groupId,
    organizerId: 'p1',
    status: 'upcoming',
    state: {
      name,
      format: 'round_robin',
      matchFormat: 'doubles',
      targetPoints: 11,
      winBy: 2,
      courts: 2,
      startsAt: '2026-12-31T10:00:00.000Z',
      teams: [],
      singles: [],
      fixtures: [],
      called: {},
      results: {},
    } as unknown as Tournament['state'],
    version: 1,
    updatedAt: '2026-12-30T10:00:00.000Z',
    championPlayers: [],
  }
}

describe('Task 5: Shared SWR resource cache, deduplication & isolation', () => {
  beforeEach(async () => {
    localStorage.clear()
    clearResourceCaches()
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    clearResourceCaches()
    localStorage.clear()
    await db.delete()
  })

  it('deduplicates concurrent useTournaments mounts to one list() and one watch() call', async () => {
    localStorage.setItem('pickle.session.player_id', 'p1')
    const sample = [makeTournament('t1')]
    const store: TournamentStore = {
      list: vi.fn(async () => sample),
      load: vi.fn(async () => sample[0]!),
      create: vi.fn(),
      save: vi.fn(),
      join: vi.fn(),
      leave: vi.fn(),
      handover: vi.fn(),
      watch: vi.fn(() => () => {}),
    }

    const h1 = renderHook(() => useTournaments(['g1'], store))
    const h2 = renderHook(() => useTournaments(['g1'], store))

    await waitFor(() => expect(h1.result.current).toEqual(sample))
    expect(h2.result.current).toEqual(sample)
    expect(store.list).toHaveBeenCalledTimes(1)
    expect(store.watch).toHaveBeenCalledTimes(1)

    h1.unmount()
    h2.unmount()
  })

  it('hydrates immediately from player-scoped localStorage cache and isolates across player switch', async () => {
    const tA = makeTournament('tA', 'g1', 'Player A Cup')
    localStorage.setItem('pickle.session.player_id', 'playerA')
    localStorage.setItem(scopedStorageKey('pickle.tournaments.cache', 'playerA'), JSON.stringify({ tA }))

    let resolveList!: (v: Tournament[]) => void
    const slowStore: TournamentStore = {
      list: vi.fn(() => new Promise<Tournament[]>((r) => { resolveList = r })),
      load: vi.fn(),
      create: vi.fn(),
      save: vi.fn(),
      join: vi.fn(),
      leave: vi.fn(),
      handover: vi.fn(),
      watch: vi.fn(() => () => {}),
    }

    const hA = renderHook(() => useTournaments(['g1'], slowStore))
    expect(hA.result.current?.map((t) => t.id)).toEqual(['tA'])
    hA.unmount()

    // Switch to playerB on shared phone: must never see playerA's cached tournaments
    localStorage.setItem('pickle.session.player_id', 'playerB')
    clearResourceCaches()

    const hB = renderHook(() => useTournaments(['g1'], slowStore))
    expect(hB.result.current).toBeUndefined()
    resolveList([])
    await waitFor(() => expect(hB.result.current).toEqual([]))
    hB.unmount()
  })

  it('pauses polling when document is hidden and refreshes immediately when visible', async () => {
    vi.useFakeTimers()
    localStorage.setItem('pickle.session.player_id', 'p1')
    const store: TournamentStore = {
      list: vi.fn(async () => []),
      load: vi.fn(),
      create: vi.fn(),
      save: vi.fn(),
      join: vi.fn(),
      leave: vi.fn(),
      handover: vi.fn(),
      watch: vi.fn(() => () => {}),
    }

    const h = renderHook(() => useTournaments(['g1'], store))
    await act(async () => {
      await Promise.resolve()
    })
    expect(store.list).toHaveBeenCalledTimes(1)

    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    await act(async () => {
      vi.advanceTimersByTime(60_000)
      await Promise.resolve()
    })
    expect(store.list).toHaveBeenCalledTimes(1)

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await Promise.resolve()
    })
    expect(store.list).toHaveBeenCalledTimes(2)
    h.unmount()
  })

  it('overall.readCached + fetchOverall supports SWR with stale: false online and deduplicates in-flight fetches', async () => {
    const cachedEntries: OverallEntry[] = [
      { player: { id: 'p1', display_name: 'Alice', avatar: 'A' }, rating: 1050, wins: 5, losses: 1, streak: 2, form: 'WWLWW' },
    ]
    await db.meta.put({ key: 'overall', value: JSON.stringify({ data: cachedEntries, updatedAt: '2026-12-30T00:00:00.000Z' }) })

    let resolveRemote!: (v: OverallEntry[]) => void
    const remote: Remote = {
      overall: vi.fn(() => new Promise<OverallEntry[]>((r) => { resolveRemote = r })),
      history: vi.fn(async () => []),
      playerGroups: vi.fn(async () => []),
      recompute: vi.fn(async () => {}),
    }

    const api = makeOverall(db, remote)
    const snap = await api.readCached<OverallEntry[]>('overall')
    expect(snap?.data).toEqual(cachedEntries)
    expect(snap?.stale).toBe(false)

    // Two concurrent fetchOverall calls share one remote request
    const p1 = api.fetchOverall()
    const p2 = api.fetchOverall()
    expect(remote.overall).toHaveBeenCalledTimes(1)

    const freshEntries: OverallEntry[] = [
      { player: { id: 'p1', display_name: 'Alice', avatar: 'A' }, rating: 1066, wins: 6, losses: 1, streak: 3, form: 'WLWWW' },
    ]
    resolveRemote(freshEntries)
    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1.data).toEqual(freshEntries)
    expect(r2.data).toEqual(freshEntries)
    expect(r1.stale).toBe(false)
  })
})
