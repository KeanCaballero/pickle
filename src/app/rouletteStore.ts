/**
 * Where a group's shared Roulette session lives (M4).
 * - live: the `roulette_sessions` table, written only through RPCs that check
 *   membership and the version (see the M4 migration).
 * - demo: localStorage on this device, same interface, no server.
 */
import type { Session } from '../domain/roulette'
import { isDemoMode } from '../lib/env'
import { supabase } from '../lib/supabase'

export interface SharedState {
  target: number
  session: Session
}

export interface SharedSession extends SharedState {
  id: string
  groupId: string
  organizerId: string
  version: number
}

export type SaveResult = 'ok' | 'conflict' | 'denied' | 'offline'
export type OpenResult = { ok: true } | { ok: false; error: 'taken' | 'offline' | 'denied' }

export interface RouletteStore {
  /** The group's active session, null if none, 'offline' if it can't be reached. */
  load(groupId: string): Promise<SharedSession | null | 'offline'>
  open(groupId: string, state: SharedState): Promise<OpenResult>
  /** Saves only if `s.version` is still the latest. */
  save(s: SharedSession, state: SharedState): Promise<SaveResult>
  handover(id: string, playerId: string): Promise<boolean>
  end(id: string): Promise<boolean>
  /** Calls onChange when the group's session may have changed. */
  watch(groupId: string, onChange: () => void): () => void
}

// --- demo ------------------------------------------------------------------------

const DEMO_KEY = 'pickle.roulette.shared'
const me = () => localStorage.getItem('pickle.session.player_id')
const demoListeners = new Set<() => void>()

function readAll(): Record<string, SharedSession> {
  try {
    return JSON.parse(localStorage.getItem(DEMO_KEY) ?? '{}') as Record<string, SharedSession>
  } catch {
    return {}
  }
}
function writeAll(all: Record<string, SharedSession>) {
  localStorage.setItem(DEMO_KEY, JSON.stringify(all))
  for (const fn of demoListeners) fn()
}

export const demoStore: RouletteStore = {
  async load(groupId) {
    return readAll()[groupId] ?? null
  },
  async open(groupId, state) {
    const all = readAll()
    const organizerId = me()
    if (!organizerId) return { ok: false, error: 'denied' }
    if (all[groupId]) return { ok: false, error: 'taken' }
    all[groupId] = { id: crypto.randomUUID(), groupId, organizerId, version: 1, ...state }
    writeAll(all)
    return { ok: true }
  },
  async save(s, state) {
    const all = readAll()
    const cur = all[s.groupId]
    if (!cur || cur.id !== s.id) return 'denied'
    if (cur.version !== s.version) return 'conflict'
    all[s.groupId] = { ...cur, ...state, version: cur.version + 1 }
    writeAll(all)
    return 'ok'
  },
  async handover(id, playerId) {
    const all = readAll()
    const cur = Object.values(all).find((x) => x.id === id)
    if (!cur || cur.organizerId !== me()) return false
    all[cur.groupId] = { ...cur, organizerId: playerId, version: cur.version + 1 }
    writeAll(all)
    return true
  },
  async end(id) {
    const all = readAll()
    const cur = Object.values(all).find((x) => x.id === id)
    if (!cur || cur.organizerId !== me()) return false
    delete all[cur.groupId]
    writeAll(all)
    return true
  },
  watch(_groupId, onChange) {
    demoListeners.add(onChange)
    window.addEventListener('storage', onChange)
    return () => {
      demoListeners.delete(onChange)
      window.removeEventListener('storage', onChange)
    }
  },
}

// --- live ------------------------------------------------------------------------

interface Row {
  id: string
  group_id: string
  organizer_id: string
  version: number
  state: SharedState
}

function liveStore(): RouletteStore {
  const sb = supabase!
  return {
    async load(groupId) {
      if (!navigator.onLine) return 'offline'
      const { data, error } = await sb
        .from('roulette_sessions')
        .select('id, group_id, organizer_id, version, state')
        .eq('group_id', groupId)
        .eq('status', 'active')
        .maybeSingle()
      if (error) return 'offline'
      if (!data) return null
      const r = data as Row
      return { id: r.id, groupId: r.group_id, organizerId: r.organizer_id, version: r.version, ...r.state }
    },
    async open(groupId, state) {
      if (!navigator.onLine) return { ok: false, error: 'offline' }
      const { error } = await sb.rpc('roulette_open', { p_group: groupId, p_state: state })
      if (!error) return { ok: true }
      return { ok: false, error: error.code === '23505' ? 'taken' : error.code === '42501' ? 'denied' : 'offline' }
    },
    async save(s, state) {
      if (!navigator.onLine) return 'offline'
      const { error } = await sb.rpc('roulette_save', { p_session: s.id, p_version: s.version, p_state: state })
      if (!error) return 'ok'
      return error.code === '40001' ? 'conflict' : error.code === '42501' ? 'denied' : 'offline'
    },
    async handover(id, playerId) {
      if (!navigator.onLine) return false
      return !(await sb.rpc('roulette_handover', { p_session: id, p_player: playerId })).error
    },
    async end(id) {
      if (!navigator.onLine) return false
      return !(await sb.rpc('roulette_end', { p_session: id })).error
    },
    watch(groupId, onChange) {
      const channel = sb
        .channel(`roulette:${groupId}:${crypto.randomUUID()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'roulette_sessions', filter: `group_id=eq.${groupId}` }, onChange)
        .subscribe()
      return () => void sb.removeChannel(channel)
    },
  }
}

export const rouletteStore: RouletteStore = isDemoMode ? demoStore : liveStore()
