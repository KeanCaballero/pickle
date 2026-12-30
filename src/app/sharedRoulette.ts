/**
 * The shared Roulette session on this phone (M4): the last known server copy,
 * plus this phone's changes that haven't reached the server yet. Changes are
 * actions (domain/rouletteActions) kept in a per-group queue in localStorage,
 * so they survive a reload and send, in order, when the signal is back. Each
 * one is replayed on the latest server state, so another phone's change is
 * never overwritten.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session } from '../domain/roulette'
import { applyAction, type BaseOptions, type RouletteAction } from '../domain/rouletteActions'
import { currentPlayerId, getCacheGeneration, scopedStorageKey } from '../lib/resourceCache'
import { LIVE_POLL_MS } from '../sync/liveMatch'
import { requestSync } from '../sync/requestSync'
import { rouletteStore, type RouletteStore, type SharedSession, type SharedState } from './rouletteStore'

/** The group the Roulette page opens on. */
export const LAST_GROUP_KEY = 'pickle.last-group'
const PENDING_KEY = 'pickle.roulette.pending'
/** The last board loaded per group, so a reopen with no signal still shows it. */
const CACHE_BASE = 'pickle.roulette.cache'
/** Give up after this many clashes in one flush (someone else keeps changing it). */
const MAX_TRIES = 20

function readPending(): Record<string, RouletteAction[]> {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY) ?? '{}') as Record<string, RouletteAction[]>
  } catch {
    return {}
  }
}
function writePending(groupId: string, actions: RouletteAction[]) {
  const all = readPending()
  if (actions.length) all[groupId] = actions
  else delete all[groupId]
  localStorage.setItem(PENDING_KEY, JSON.stringify(all))
}

function readCache(): Record<string, SharedSession> {
  try {
    return JSON.parse(localStorage.getItem(scopedStorageKey(CACHE_BASE)) ?? '{}') as Record<string, SharedSession>
  } catch {
    return {}
  }
}
export const cachedSession = (groupId: string): SharedSession | null => readCache()[groupId] ?? null
function writeCache(groupId: string, s: SharedSession | null) {
  const all = readCache()
  if (s) all[groupId] = s
  else delete all[groupId]
  localStorage.setItem(scopedStorageKey(CACHE_BASE), JSON.stringify(all))
}

export const pendingFor = (groupId: string): RouletteAction[] => readPending()[groupId] ?? []

export function queueAction(groupId: string, a: RouletteAction) {
  writePending(groupId, [...pendingFor(groupId), a])
}

const flushing = new Map<string, Promise<void>>()

/** Send this phone's waiting changes, oldest first. One flush per group at a time. */
export function flushPending(store: RouletteStore, groupId: string, base: BaseOptions): Promise<void> {
  const running = flushing.get(groupId)
  if (running) return running.then(() => flushPending(store, groupId, base))
  const run = (async () => {
    for (let tries = 0; tries < MAX_TRIES && pendingFor(groupId).length; tries++) {
      const cur = await store.load(groupId)
      if (cur === 'offline') return
      if (cur === null) return writePending(groupId, []) // the session ended
      const [a, ...rest] = pendingFor(groupId)
      const next = applyAction(cur.session, a!, base)
      if (!next) {
        writePending(groupId, rest) // no longer applies (someone did it already)
        continue
      }
      const r = await store.save(cur, { target: cur.target, session: next })
      if (r === 'offline') return
      if (r === 'ok' || r === 'denied') writePending(groupId, rest)
      // 'conflict': reload and replay the same action
    }
  })().finally(() => flushing.delete(groupId))
  flushing.set(groupId, run)
  return run
}

/** What this phone shows: the server copy with its own waiting changes on top. */
export function withPending(session: Session, pending: RouletteAction[], base: BaseOptions): Session {
  return pending.reduce((s, a) => applyAction(s, a, base) ?? s, session)
}

export interface SharedRoulette {
  /** undefined while loading the first time. */
  shared: SharedSession | null | undefined
  /** The board to show (server copy + waiting changes). */
  view: Session | null
  pending: number
  offline: boolean
  dispatch: (a: RouletteAction) => void
  open: (state: SharedState) => Promise<'ok' | 'taken' | 'offline' | 'denied'>
  handover: (playerId: string) => Promise<boolean>
  end: () => Promise<boolean>
}

export function useSharedRoulette(groupId: string | undefined, base: BaseOptions, store: RouletteStore = rouletteStore): SharedRoulette {
  const [state, setState] = useState<{ for?: string; shared?: SharedSession | null; offline: boolean }>(() => {
    if (!groupId) return { offline: false }
    const cached = cachedSession(groupId)
    return cached ? { for: groupId, shared: cached, offline: false } : { offline: false }
  })
  const [pending, setPending] = useState<RouletteAction[]>(() => (groupId ? pendingFor(groupId) : []))
  const baseRef = useRef(base)
  baseRef.current = base
  const activeGroupRef = useRef<string | undefined>(groupId)
  activeGroupRef.current = groupId

  const refresh = useCallback(async () => {
    if (!groupId) return
    const gen = getCacheGeneration()
    const owner = currentPlayerId()
    await flushPending(store, groupId, baseRef.current)
    const r = await store.load(groupId)
    if (gen !== getCacheGeneration() || owner !== currentPlayerId() || activeGroupRef.current !== groupId) return
    setPending(pendingFor(groupId))
    if (r !== 'offline') writeCache(groupId, r)
    setState(r === 'offline' ? { for: groupId, offline: true, shared: cachedSession(groupId) } : { for: groupId, shared: r, offline: false })
  }, [groupId, store])

  useEffect(() => {
    if (!groupId) return
    const cached = cachedSession(groupId)
    if (cached) setState((prev) => (prev.for === groupId ? prev : { for: groupId, shared: cached, offline: false }))
    void refresh()
    const kick = () => {
      void refresh()
      void requestSync() // other phones' courts: bring down their matches and scores
    }
    const stop = store.watch(groupId, kick)
    const poll = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      kick()
    }, LIVE_POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') kick()
    }
    window.addEventListener('online', kick)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stop()
      clearInterval(poll)
      window.removeEventListener('online', kick)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [groupId, store, refresh])

  const shared = state.for === groupId ? state.shared : undefined
  const dispatch = useCallback(
    (a: RouletteAction) => {
      if (!groupId) return
      queueAction(groupId, a)
      setPending(pendingFor(groupId))
      void refresh()
    },
    [groupId, refresh],
  )

  return {
    shared,
    view: shared ? withPending(shared.session, pending, base) : null,
    pending: pending.length,
    offline: state.offline,
    dispatch,
    async open(s) {
      if (!groupId) return 'denied'
      const r = await store.open(groupId, s)
      await refresh()
      return r.ok ? 'ok' : r.error
    },
    async handover(playerId) {
      if (!shared || !groupId) return false
      const gen = getCacheGeneration()
      const owner = currentPlayerId()
      const prev = shared
      const optimistic: SharedSession = { ...shared, organizerId: playerId }
      writeCache(groupId, optimistic)
      setState({ for: groupId, shared: optimistic, offline: false })
      const ok = await store.handover(shared.id, playerId)
      if (gen !== getCacheGeneration() || owner !== currentPlayerId() || activeGroupRef.current !== groupId) return ok
      if (!ok) {
        writeCache(groupId, prev)
        setState({ for: groupId, shared: prev, offline: false })
        return false
      }
      await refresh()
      return true
    },
    async end() {
      if (!shared || !groupId) return false
      const gen = getCacheGeneration()
      const owner = currentPlayerId()
      const prev = shared
      writeCache(groupId, null)
      setState({ for: groupId, shared: null, offline: false })
      const ok = await store.end(shared.id)
      if (gen !== getCacheGeneration() || owner !== currentPlayerId() || activeGroupRef.current !== groupId) return ok
      if (!ok) {
        writeCache(groupId, prev)
        setState({ for: groupId, shared: prev, offline: false })
        return false
      }
      writePending(groupId, [])
      await refresh()
      return true
    },
  }
}

/**
 * Read-only view of a group's active session, for Home: the server copy, or
 * the last one seen when there's no signal. Never sends anything; the board
 * page does that.
 */
export function useActiveSession(groupId: string, store: RouletteStore = rouletteStore): SharedSession | null | undefined {
  const [s, setS] = useState<SharedSession | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    const load = async () => {
      const r = await store.load(groupId)
      if (live) setS(r === 'offline' ? cachedSession(groupId) : r)
    }
    const kick = () => {
      void load()
      void requestSync() // bring down the courts' live scores from other phones
    }
    void load()
    const stop = store.watch(groupId, kick)
    const poll = setInterval(kick, LIVE_POLL_MS)
    return () => {
      live = false
      stop()
      clearInterval(poll)
    }
  }, [groupId, store])
  return s
}

/** Is `playerId` organizing an active Roulette session in this group? (last known; false when unknown) */
export async function organizesSession(groupId: string, playerId: string, store: RouletteStore = rouletteStore): Promise<boolean> {
  const r = await store.load(groupId)
  const s = r === 'offline' ? cachedSession(groupId) : r
  return !!s && s.organizerId === playerId
}

export function useOrganizesSession(groupId: string | undefined, playerId: string | null): boolean {
  const [value, setValue] = useState<{ key: string; v: boolean } | null>(null)
  const key = `${groupId}|${playerId}`
  useEffect(() => {
    if (!groupId || !playerId) return
    let live = true
    void organizesSession(groupId, playerId).then((v) => live && setValue({ key, v }))
    return () => {
      live = false
    }
  }, [groupId, playerId, key])
  return value?.key === key && value.v
}
