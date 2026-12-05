/**
 * Today's Roulette session, kept on the organizer's phone (localStorage) so it
 * survives reloads and works offline. One session per device.
 */
import { useCallback, useSyncExternalStore } from 'react'
import type { Session } from '../domain/roulette'

const KEY = 'pickle.roulette'

export interface SavedSession {
  groupId: string
  target: number
  session: Session
}

const listeners = new Set<() => void>()
let cache: { raw: string | null; value: SavedSession | null } = { raw: null, value: null }

function read(): SavedSession | null {
  const raw = localStorage.getItem(KEY)
  if (raw !== cache.raw) {
    let value: SavedSession | null = null
    try {
      value = raw ? (JSON.parse(raw) as SavedSession) : null
    } catch {
      value = null
    }
    cache = { raw, value }
  }
  return cache.value
}

export function saveSession(s: SavedSession | null) {
  if (s) localStorage.setItem(KEY, JSON.stringify(s))
  else localStorage.removeItem(KEY)
  for (const fn of listeners) fn()
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  window.addEventListener('storage', fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('storage', fn)
  }
}

export function useRouletteSession(): [SavedSession | null, (s: SavedSession | null) => void] {
  const value = useSyncExternalStore(subscribe, read, read)
  return [value, useCallback((s: SavedSession | null) => saveSession(s), [])]
}
