/**
 * Lightweight ref-counted SWR resource cache & subscription deduplicator.
 * Multiple components subscribing to the same resource key share one in-flight
 * fetch, one realtime watch handle, and one visibility-aware polling interval.
 */
import { useEffect, useState } from 'react'

export const currentPlayerId = (): string => localStorage.getItem('pickle.session.player_id') ?? ''

export const scopedStorageKey = (base: string, playerId = currentPlayerId()): string =>
  `${base}.${playerId || 'anon'}`

let cacheGeneration = 0
export const getCacheGeneration = (): number => cacheGeneration

const storeIds = new WeakMap<object, number>()
let nextStoreId = 1
export function objectKey(obj: object): number {
  let id = storeIds.get(obj)
  if (!id) {
    id = nextStoreId++
    storeIds.set(obj, id)
  }
  return id
}

export interface ResourceOptions<T> {
  load: () => Promise<T | 'offline'>
  readInitial?: () => T | undefined
  onOffline?: () => T | undefined
  onLoaded?: (value: T) => void
  watch?: (kick: () => void) => () => void
  pollMs?: number
  onKick?: () => void
}

export interface SharedResource<T> {
  get(): T | undefined
  refresh(): Promise<void>
  patch(next: T | ((prev: T | undefined) => T | undefined)): void
  subscribe(listener: () => void): () => void
  dispose(): void
}

class ResourceEntry<T> implements SharedResource<T> {
  private value: T | undefined
  private hasValue = false
  private listeners = new Set<() => void>()
  private inflight: Promise<void> | null = null
  private stopWatch: (() => void) | null = null
  private pollTimer: ReturnType<typeof setInterval> | null = null
  private onVisibility: (() => void) | null = null
  private onOnline: (() => void) | null = null
  private disposed = false

  constructor(private opts: ResourceOptions<T>) {
    const initial = opts.readInitial?.()
    if (initial !== undefined) {
      this.value = initial
      this.hasValue = true
    }
  }

  updateOptions(opts: ResourceOptions<T>) {
    this.opts = opts
  }

  get(): T | undefined {
    return this.hasValue ? this.value : undefined
  }

  private emit() {
    for (const fn of this.listeners) fn()
  }

  patch(next: T | ((prev: T | undefined) => T | undefined)) {
    const resolved = typeof next === 'function' ? (next as (p: T | undefined) => T | undefined)(this.get()) : next
    this.value = resolved
    this.hasValue = resolved !== undefined
    this.emit()
  }

  refresh(): Promise<void> {
    if (this.inflight) return this.inflight
    const gen = cacheGeneration
    const owner = currentPlayerId()
    const run = (async () => {
      const r = await this.opts.load()
      if (this.disposed || gen !== cacheGeneration || owner !== currentPlayerId()) return
      if (r === 'offline') {
        const fallback = this.opts.onOffline?.()
        if (fallback !== undefined) {
          this.value = fallback
          this.hasValue = true
          this.emit()
        }
        return
      }
      this.opts.onLoaded?.(r)
      this.value = r
      this.hasValue = true
      this.emit()
    })().finally(() => {
      if (this.inflight === run) this.inflight = null
    })
    this.inflight = run
    return run
  }

  subscribe(listener: () => void): () => void {
    const first = this.listeners.size === 0
    this.listeners.add(listener)
    if (first) this.start()
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) this.stop()
    }
  }

  private start() {
    void this.refresh()
    const kick = () => {
      void this.refresh()
      this.opts.onKick?.()
    }
    this.stopWatch = this.opts.watch?.(kick) ?? null
    if (this.opts.pollMs) {
      this.pollTimer = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
        kick()
      }, this.opts.pollMs)
    }
    if (typeof document !== 'undefined') {
      this.onVisibility = () => {
        if (document.visibilityState === 'visible') kick()
      }
      document.addEventListener('visibilitychange', this.onVisibility)
    }
    if (typeof window !== 'undefined') {
      this.onOnline = () => kick()
      window.addEventListener('online', this.onOnline)
    }
  }

  private stop() {
    this.stopWatch?.()
    this.stopWatch = null
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
    if (this.onVisibility && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility)
      this.onVisibility = null
    }
    if (this.onOnline && typeof window !== 'undefined') {
      window.removeEventListener('online', this.onOnline)
      this.onOnline = null
    }
  }

  dispose() {
    this.disposed = true
    this.stop()
    this.listeners.clear()
  }
}

const registry = new Map<string, ResourceEntry<unknown>>()
const clearers = new Set<() => void>()

export function getSharedResource<T>(key: string, opts: ResourceOptions<T>): SharedResource<T> {
  const existing = registry.get(key) as ResourceEntry<T> | undefined
  if (existing) {
    existing.updateOptions(opts)
    return existing
  }
  const entry = new ResourceEntry<T>(opts)
  registry.set(key, entry as ResourceEntry<unknown>)
  return entry
}

export function findSharedResource<T>(key: string): SharedResource<T> | undefined {
  return registry.get(key) as SharedResource<T> | undefined
}

export function forEachSharedResource(prefix: string, fn: (res: SharedResource<unknown>, key: string) => void) {
  for (const [k, v] of registry) {
    if (k.startsWith(prefix)) fn(v, k)
  }
}

export function registerCacheClearer(fn: () => void): () => void {
  clearers.add(fn)
  return () => clearers.delete(fn)
}

export function clearResourceCaches(): void {
  cacheGeneration++
  for (const entry of registry.values()) entry.dispose()
  registry.clear()
  for (const fn of clearers) fn()
}

export function useSharedResource<T>(key: string | null, opts: ResourceOptions<T>): T | undefined {
  const resource = key ? getSharedResource(key, opts) : null
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!resource) return
    setTick((n) => n + 1)
    return resource.subscribe(() => setTick((n) => n + 1))
  }, [resource])

  return resource ? resource.get() : undefined
}
