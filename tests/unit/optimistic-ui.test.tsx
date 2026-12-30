import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { answerGame, failedAnswer, pendingAnswer, useWaitingAnswer } from '../../src/app/games'
import type { ActResult, GameStore } from '../../src/app/gameStore'
import { useSharedRoulette } from '../../src/app/sharedRoulette'
import type { RouletteStore, SharedSession } from '../../src/app/rouletteStore'
import { organizerSave, useTournament } from '../../src/app/tournaments'
import type { Tournament, TournamentStore } from '../../src/app/tournamentStore'
import { clearResourceCaches } from '../../src/lib/resourceCache'

function makeTournament(id = 't1'): Tournament {
  return {
    id,
    groupId: 'g1',
    organizerId: 'p1',
    status: 'upcoming',
    state: {
      name: 'Original Cup',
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

describe('Task 6: Optimistic UI with rollback', () => {
  beforeEach(() => {
    localStorage.clear()
    clearResourceCaches()
    localStorage.setItem('pickle.session.player_id', 'p1')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    clearResourceCaches()
    localStorage.clear()
  })

  it('answerGame applies online optimistic RSVP without triggering pendingAnswer, and rolls back on refusal', async () => {
    let resolveAnswer!: (r: ActResult) => void
    const store = {
      list: vi.fn(async () => []),
      load: vi.fn(async () => null),
      myAnswers: vi.fn(async () => ({})),
      post: vi.fn(),
      edit: vi.fn(),
      cancel: vi.fn(),
      answer: vi.fn(() => new Promise<ActResult>((r) => { resolveAnswer = r })),
      watch: vi.fn(() => () => {}),
    } as unknown as GameStore

    const { result } = renderHook(() => useWaitingAnswer('game-1'))
    expect(result.current.optimistic).toBeNull()
    expect(result.current.pending).toBeNull()

    let promise!: Promise<ActResult>
    act(() => {
      promise = answerGame('game-1', 'going', store)
    })

    // Optimistic state flips immediately while online, without setting offline pendingAnswer
    expect(result.current.optimistic).toBe('going')
    expect(pendingAnswer('game-1')).toBeNull()

    await act(async () => {
      resolveAnswer({ ok: false, error: 'Game is full' })
      await promise
    })

    expect(result.current.optimistic).toBeNull()
    expect(failedAnswer('game-1')).toBe('Game is full')
  })

  it('organizerSave updates tournament cache optimistically and rolls back on denied', async () => {
    const initial = makeTournament('t1')
    let resolveSave!: (r: 'ok' | 'conflict' | 'offline' | 'denied') => void
    const store: TournamentStore = {
      list: vi.fn(async () => [initial]),
      load: vi.fn(async () => initial),
      create: vi.fn(),
      save: vi.fn(() => new Promise<'ok' | 'conflict' | 'offline' | 'denied'>((r) => { resolveSave = r })),
      join: vi.fn(),
      leave: vi.fn(),
      handover: vi.fn(),
      watch: vi.fn(() => () => {}),
    }

    const { result } = renderHook(() => useTournament('t1', store))
    await waitFor(() => expect(result.current?.state.name).toBe('Original Cup'))

    let savePromise!: Promise<string | null>
    act(() => {
      savePromise = organizerSave(
        initial,
        (s) => ({ state: { ...s, name: 'Optimistic Cup' } }),
        store,
      )
    })

    expect(result.current?.state.name).toBe('Optimistic Cup')

    let err: string | null = null
    await act(async () => {
      resolveSave('denied')
      err = await savePromise
    })

    expect(err).toBe('Only the organizer can change this tournament.')
    expect(result.current?.state.name).toBe('Original Cup')
  })

  it('useSharedRoulette end() clears view optimistically and restores on failure', async () => {
    const session: SharedSession = {
      id: 's1',
      groupId: 'g1',
      organizerId: 'p1',
      version: 1,
      target: 11,
      session: {
        format: 'doubles',
        courts: [],
        queue: ['p1', 'p2', 'p3', 'p4'],
        resting: [],
        played: {},
      } as unknown as SharedSession['session'],
    }
    let resolveEnd!: (ok: boolean) => void
    const store: RouletteStore = {
      load: vi.fn(async () => session),
      open: vi.fn(),
      save: vi.fn(),
      handover: vi.fn(),
      end: vi.fn(() => new Promise<boolean>((r) => { resolveEnd = r })),
      watch: vi.fn(() => () => {}),
    }

    const { result } = renderHook(() =>
      useSharedRoulette('g1', { rating: () => 1000, recentPartners: new Set() }, store),
    )
    await waitFor(() => expect(result.current.view).not.toBeNull())

    let endPromise!: Promise<boolean>
    act(() => {
      endPromise = result.current.end()
    })

    expect(result.current.view).toBeNull()

    let ok = true
    await act(async () => {
      resolveEnd(false)
      ok = await endPromise
    })

    expect(ok).toBe(false)
    expect(result.current.view).not.toBeNull()
  })
})
