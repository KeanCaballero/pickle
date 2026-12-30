/**
 * React access to scheduled games (M10), kept fresh by realtime + polling and
 * cached for offline. Answers tapped without signal wait on this phone and
 * are sent when it's back online; one the server refuses is kept as an error
 * to show on the game page, never dropped silently.
 */
import { useEffect, useState } from 'react'
import type { Answer, Rsvp } from '../domain/games'
import {
  currentPlayerId,
  findSharedResource,
  objectKey,
  registerCacheClearer,
  scopedStorageKey,
  useSharedResource,
} from '../lib/resourceCache'
import { LIVE_POLL_MS } from '../sync/liveMatch'
import { gameStore, type ActResult, type Game, type GameStore } from './gameStore'
import { useMyGroups } from './groups'

// --- answers waiting on this phone ---------------------------------------------

const ANSWERS_KEY = 'pickle.gameAnswers'
/** Answers per player: phones are shared, so one player's answer is never sent as another's. */
interface Waiting { pending: Record<string, Answer>; failed: Record<string, string> }
type Stored = Waiting & { byPlayer?: Record<string, Waiting> }
const signedIn = () => localStorage.getItem('pickle.session.player_id') ?? ''
const empty = (): Waiting => ({ pending: {}, failed: {} })
function readStored(): Stored {
  try {
    return JSON.parse(localStorage.getItem(ANSWERS_KEY) ?? '') as Stored
  } catch {
    return empty()
  }
}
function readWaiting(): Waiting {
  const s = readStored()
  const mine = s.byPlayer?.[signedIn()]
  if (mine) return { pending: mine.pending ?? {}, failed: mine.failed ?? {} }
  // Older format (no owner): only shown until this player saves their own.
  return s.byPlayer ? empty() : { pending: s.pending ?? {}, failed: s.failed ?? {} }
}
const answerListeners = new Set<() => void>()
const optimisticAnswers = new Map<string, Answer>()
registerCacheClearer(() => optimisticAnswers.clear())
const notifyAnswers = () => {
  for (const fn of answerListeners) fn()
}
function writeWaiting(w: Waiting) {
  const s = readStored()
  const byPlayer = { ...(s.byPlayer ?? {}), [signedIn()]: w }
  localStorage.setItem(ANSWERS_KEY, JSON.stringify({ pending: {}, failed: {}, byPlayer }))
  notifyAnswers()
}

export const optimisticAnswer = (gameId: string): Answer | null => optimisticAnswers.get(gameId) ?? null

/** Keep this answer to send later (the latest one wins). */
export function queueAnswer(gameId: string, a: Answer): void {
  const w = readWaiting()
  w.pending[gameId] = a
  delete w.failed[gameId]
  writeWaiting(w)
}
export const pendingAnswer = (gameId: string): Answer | null => readWaiting().pending[gameId] ?? null
export const failedAnswer = (gameId: string): string | null => readWaiting().failed[gameId] ?? null

let flushing: Promise<void> | null = null
/** Send every waiting answer. Runs on 'online' and at app start. */
export function flushAnswers(store: GameStore = gameStore): Promise<void> {
  if (flushing) return flushing
  const run = (async () => {
    const owner = signedIn()
    if (!owner) return
    for (const [id, a] of Object.entries(readWaiting().pending)) {
      if (signedIn() !== owner) return // switched player: the rest wait for their owner
      const r = await store.answer(id, a)
      if (r === 'offline') continue
      const w = readWaiting()
      if (w.pending[id] === a) delete w.pending[id]
      if (!r.ok) w.failed[id] = r.error
      writeWaiting(w)
    }
  })()
  flushing = run
  // Clear the marker only after it was set, even when the run finished at once.
  run.finally(() => {
    if (flushing === run) flushing = null
  }).catch(() => {})
  return run
}

/** Answer now with immediate online optimistic UI (rolling back on error), or queue when offline. */
export async function answerGame(id: string, a: Answer, store: GameStore = gameStore): Promise<ActResult> {
  if (!navigator.onLine) {
    queueAnswer(id, a)
    return { ok: true }
  }
  optimisticAnswers.set(id, a)
  notifyAnswers()
  const r = await store.answer(id, a)
  if (optimisticAnswers.get(id) === a) optimisticAnswers.delete(id)
  if (r === 'offline') {
    queueAnswer(id, a)
    return { ok: true }
  }
  const w = readWaiting()
  delete w.pending[id]
  if (r.ok) {
    delete w.failed[id]
    const me = signedIn()
    if (me) {
      const itemKey = `${me}:games:item:${objectKey(store)}:${id}`
      const res = findSharedResource<{ game: Game; rsvps: Rsvp[] } | null>(itemKey)
      if (res) {
        res.patch((prev) => {
          if (!prev) return prev
          const existing = prev.rsvps.find((rv) => rv.playerId === me)
          const others = prev.rsvps.filter((rv) => rv.playerId !== me)
          const latestMs = others.reduce((mx, rv) => Math.max(mx, Date.parse(rv.goingSince ?? '') || 0), 0)
          const goingSince =
            a === 'going'
              ? existing?.answer === 'going' && existing.goingSince
                ? existing.goingSince
                : new Date(Math.max(Date.now(), latestMs + 1)).toISOString()
              : null
          const nextRsvps: Rsvp[] = [...others, { playerId: me, answer: a, goingSince }]
          writeCache([prev.game], { [id]: nextRsvps })
          return { game: prev.game, rsvps: nextRsvps }
        })
      }
    }
  } else {
    w.failed[id] = r.error
  }
  writeWaiting(w)
  return r
}

/** Re-render when this phone's waiting or online-optimistic answers change. */
export function useWaitingAnswer(gameId: string): { pending: Answer | null; optimistic: Answer | null; failed: string | null } {
  const [, tick] = useState(0)
  useEffect(() => {
    const fn = () => tick((n) => n + 1)
    answerListeners.add(fn)
    return () => void answerListeners.delete(fn)
  }, [])
  return { pending: pendingAnswer(gameId), optimistic: optimisticAnswer(gameId), failed: failedAnswer(gameId) }
}

// --- cache + hooks -------------------------------------------------------------

const CACHE_BASE = 'pickle.games.cache'
interface Cached { games: Record<string, Game>; rsvps: Record<string, Rsvp[]> }
function readCache(): Cached {
  try {
    const v = JSON.parse(localStorage.getItem(scopedStorageKey(CACHE_BASE)) ?? '') as Cached
    return { games: v.games ?? {}, rsvps: v.rsvps ?? {} }
  } catch {
    return { games: {}, rsvps: {} }
  }
}
function writeCache(games: Game[], rsvps?: Record<string, Rsvp[]>) {
  const c = readCache()
  for (const g of games) c.games[g.id] = g
  Object.assign(c.rsvps, rsvps ?? {})
  localStorage.setItem(scopedStorageKey(CACHE_BASE), JSON.stringify(c))
}

/** Upcoming games of these groups (SWR cached + deduplicated); undefined while loading. */
export function useGames(groupIds: readonly string[] | undefined, store: GameStore = gameStore): Game[] | undefined {
  const normalized = groupIds ? [...groupIds].sort().join(',') : null
  const key = normalized !== null ? `${currentPlayerId()}:games:list:${objectKey(store)}:${normalized}` : null
  return useSharedResource<Game[]>(key, {
    readInitial: () => {
      if (!groupIds) return undefined
      const cached = Object.values(readCache().games).filter((g) => groupIds.includes(g.groupId))
      return cached.length ? cached.sort((a, b) => a.startsAt.localeCompare(b.startsAt)) : undefined
    },
    onOffline: () => {
      if (!groupIds) return []
      return Object.values(readCache().games)
        .filter((g) => groupIds.includes(g.groupId))
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    },
    load: () => (groupIds ? store.list(groupIds) : Promise.resolve([])),
    onLoaded: (list) => writeCache(list),
    watch: (kick) => store.watch(kick),
    pollMs: LIVE_POLL_MS,
  })
}

/** One game and its answers; null if it doesn't exist (or isn't yours to see). */
export function useGame(id: string, store: GameStore = gameStore): { game: Game; rsvps: Rsvp[] } | null | undefined {
  const key = `${currentPlayerId()}:games:item:${objectKey(store)}:${id}`
  return useSharedResource<{ game: Game; rsvps: Rsvp[] } | null>(key, {
    readInitial: () => {
      const c = readCache()
      return c.games[id] && Object.prototype.hasOwnProperty.call(c.rsvps, id)
        ? { game: c.games[id], rsvps: c.rsvps[id]! }
        : undefined
    },
    onOffline: () => {
      const c = readCache()
      return c.games[id] ? { game: c.games[id], rsvps: c.rsvps[id] ?? [] } : null
    },
    load: () => store.load(id),
    onLoaded: (r) => {
      if (r) writeCache([r.game], { [id]: r.rsvps })
    },
    watch: (kick) => store.watch(kick),
    pollMs: LIVE_POLL_MS,
  })
}

/** The soonest upcoming (not cancelled) game in any of my groups. */
export function useNextGame(store: GameStore = gameStore): Game | null | undefined {
  const groups = useMyGroups()
  const list = useGames(groups?.map((g) => g.id), store)
  if (!list) return undefined
  return list.find((g) => g.status === 'upcoming') ?? null
}
