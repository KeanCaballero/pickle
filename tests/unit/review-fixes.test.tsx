import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePlayerGames } from '../../src/app/analyticsHooks'
import { answerGame, useGame } from '../../src/app/games'
import type { ActResult, Game, GameStore } from '../../src/app/gameStore'
import { useTournaments } from '../../src/app/tournaments'
import type { Tournament, TournamentStore } from '../../src/app/tournamentStore'
import { db } from '../../src/db/schema'
import { clearResourceCaches, scopedStorageKey } from '../../src/lib/resourceCache'
import { overall } from '../../src/sync/overall'

function makeTournament(id: string): Tournament {
  return {
    id,
    groupId: 'g1',
    organizerId: 'playerA',
    status: 'upcoming',
    state: {
      name: 'Private Cup A',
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

describe('Final Review Fix Pass (Critical + Important)', () => {
  beforeEach(async () => {
    localStorage.clear()
    clearResourceCaches()
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    clearResourceCaches()
    localStorage.clear()
    await db.delete()
  })

  it('Critical #1: in-flight fetch from Player A does not write into Player B localStorage after switch', async () => {
    localStorage.setItem('pickle.session.player_id', 'playerA')
    let resolveList!: (v: Tournament[]) => void
    const store: TournamentStore = {
      list: vi.fn(() => new Promise<Tournament[]>((r) => { resolveList = r })),
      load: vi.fn(),
      create: vi.fn(),
      save: vi.fn(),
      join: vi.fn(),
      leave: vi.fn(),
      handover: vi.fn(),
      watch: vi.fn(() => () => {}),
    }

    const h = renderHook(() => useTournaments(['g1'], store))
    // Player switches to playerB while playerA's fetch is still in flight
    clearResourceCaches()
    localStorage.setItem('pickle.session.player_id', 'playerB')

    await act(async () => {
      resolveList([makeTournament('t-secret-A')])
      await Promise.resolve()
    })

    const rawB = localStorage.getItem(scopedStorageKey('pickle.tournaments.cache', 'playerB'))
    expect(rawB).toBeNull()
    h.unmount()
  })

  it('Important #1: usePlayerGames waits for completedVersion (single fetch) and does not cache stale results', async () => {
    const fetchSpy = vi
      .spyOn(overall, 'fetchPlayerHistory')
      .mockResolvedValueOnce({ data: [], updatedAt: '2026-12-30T00:00:00.000Z', stale: true })
      .mockResolvedValueOnce({ data: [], updatedAt: '2026-12-30T00:01:00.000Z', stale: false })

    const h1 = renderHook(() => usePlayerGames('p1'))
    await waitFor(() => expect(h1.result.current?.complete).toBe(false))
    // Must only fetch once (no double-fetch from '' sentinel)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    h1.unmount()

    // Remounting after a stale fetch must re-fetch (stale result was not permanently cached)
    const h2 = renderHook(() => usePlayerGames('p1'))
    await waitFor(() => expect(h2.result.current?.complete).toBe(true))
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    h2.unmount()
  })

  it('Important #2: answerGame patches shared useGame cache immediately on { ok: true }', async () => {
    localStorage.setItem('pickle.session.player_id', 'p1')
    const game: Game = {
      id: 'g-1',
      groupId: 'grp-1',
      hostId: 'p1',
      startsAt: '2026-12-31T10:00:00.000Z',
      tz: 'Asia/Manila',
      place: 'Court 1',
      note: '',
      cap: 4,
      status: 'upcoming',
      createdAt: '2026-12-30T00:00:00.000Z',
      updatedAt: '2026-12-30T00:00:00.000Z',
    }
    const store = {
      list: vi.fn(async () => [game]),
      load: vi.fn(async () => ({ game, rsvps: [] })),
      myAnswers: vi.fn(async () => ({})),
      post: vi.fn(),
      edit: vi.fn(),
      cancel: vi.fn(),
      answer: vi.fn(async (): Promise<ActResult> => ({ ok: true })),
      watch: vi.fn(() => () => {}),
    } as unknown as GameStore

    const h = renderHook(() => useGame('g-1', store))
    await waitFor(() => expect(h.result.current?.game.id).toBe('g-1'))
    expect(h.result.current?.rsvps).toEqual([])

    await act(async () => {
      await answerGame('g-1', 'going', store)
    })

    expect(h.result.current?.rsvps.some((r) => r.playerId === 'p1' && r.answer === 'going')).toBe(true)
    h.unmount()
  })
})
