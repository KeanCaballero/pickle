/**
 * Where tournaments live (M8).
 * - live: the `tournaments` table, written only through RPCs (M8 migration):
 *   members join/leave their own entry; the organizer saves everything else
 *   with a version check.
 * - demo: localStorage on this device, same interface, no server.
 */
import { teamId, type TournamentState } from '../domain/tournament'
import { isDemoMode } from '../lib/env'
import { supabase } from '../lib/supabase'

export type TournamentStatus = 'upcoming' | 'live' | 'done' | 'cancelled'

export interface Tournament {
  id: string
  groupId: string
  organizerId: string
  version: number
  status: TournamentStatus
  state: TournamentState
  championPlayers: string[]
  /** When it last changed (older cached copies may not have it). */
  updatedAt?: string
}

export type SaveResult = 'ok' | 'conflict' | 'denied' | 'offline'
export type ActResult = { ok: true } | { ok: false; error: string }

export interface TournamentStore {
  /** Tournaments of these groups, newest start first. 'offline' if they can't be loaded. */
  list(groupIds: readonly string[]): Promise<Tournament[] | 'offline'>
  load(id: string): Promise<Tournament | null | 'offline'>
  create(groupId: string, state: TournamentState): Promise<{ ok: true; id: string } | { ok: false; error: string }>
  /** Organizer only; saves only if `t.version` is still the latest. */
  save(t: Tournament, state: TournamentState, status: TournamentStatus, champions?: string[]): Promise<SaveResult>
  join(id: string, partner: string | null): Promise<ActResult>
  leave(id: string): Promise<ActResult>
  handover(id: string, playerId: string): Promise<boolean>
  watch(onChange: () => void): () => void
}

const OFFLINE = "You're offline. This needs a connection."

// --- demo ------------------------------------------------------------------------

const DEMO_KEY = 'pickle.tournaments'
const me = () => localStorage.getItem('pickle.session.player_id')
const listeners = new Set<() => void>()
function readAll(): Record<string, Tournament> {
  try {
    return JSON.parse(localStorage.getItem(DEMO_KEY) ?? '{}') as Record<string, Tournament>
  } catch {
    return {}
  }
}
function writeAll(all: Record<string, Tournament>) {
  localStorage.setItem(DEMO_KEY, JSON.stringify(all))
  for (const fn of listeners) fn()
}
const byStart = (a: Tournament, b: Tournament) => b.state.startsAt.localeCompare(a.state.startsAt)
const signedUp = (s: TournamentState) => [...s.teams.flatMap((t) => t.players), ...s.solo]

export const demoTournaments: TournamentStore = {
  async list(groupIds) {
    return Object.values(readAll()).filter((t) => groupIds.includes(t.groupId)).sort(byStart)
  },
  async load(id) {
    return readAll()[id] ?? null
  },
  async create(groupId, state) {
    const organizerId = me()
    if (!organizerId) return { ok: false, error: 'Sign in first.' }
    const id = crypto.randomUUID()
    writeAll({ ...readAll(), [id]: { id, groupId, organizerId, version: 1, status: 'upcoming', state, championPlayers: [], updatedAt: new Date().toISOString() } })
    return { ok: true, id }
  },
  async save(t, state, status, champions = []) {
    const all = readAll()
    const cur = all[t.id]
    if (!cur || cur.organizerId !== me() || cur.status === 'done' || cur.status === 'cancelled') return 'denied'
    if (cur.version !== t.version) return 'conflict'
    all[t.id] = { ...cur, state, status, version: cur.version + 1, championPlayers: status === 'done' ? champions : [], updatedAt: new Date().toISOString() }
    writeAll(all)
    return 'ok'
  },
  async join(id, partner) {
    const all = readAll()
    const t = all[id]
    const who = me()
    if (!t || !who || t.status !== 'upcoming' || t.state.phase !== 'signup') return { ok: false, error: 'Sign-up is closed.' }
    const taken = signedUp(t.state)
    if (taken.includes(who) || (partner && taken.includes(partner))) return { ok: false, error: 'Already signed up.' }
    const s = t.state
    const next: TournamentState = partner
      ? { ...s, teams: [...s.teams, { id: teamId([who, partner]), players: [who, partner].sort() }] }
      : s.matchFormat === 'doubles'
        ? { ...s, solo: [...s.solo, who] }
        : { ...s, teams: [...s.teams, { id: who, players: [who] }] }
    all[id] = { ...t, state: next, version: t.version + 1 }
    writeAll(all)
    return { ok: true }
  },
  async leave(id) {
    const all = readAll()
    const t = all[id]
    const who = me()
    if (!t || !who || t.status !== 'upcoming' || t.state.phase !== 'signup') return { ok: false, error: 'Sign-up is closed.' }
    all[id] = {
      ...t,
      version: t.version + 1,
      state: { ...t.state, teams: t.state.teams.filter((x) => !x.players.includes(who)), solo: t.state.solo.filter((p) => p !== who) },
    }
    writeAll(all)
    return { ok: true }
  },
  async handover(id, playerId) {
    const all = readAll()
    const t = all[id]
    if (!t || t.organizerId !== me()) return false
    all[id] = { ...t, organizerId: playerId, version: t.version + 1 }
    writeAll(all)
    return true
  },
  watch(onChange) {
    listeners.add(onChange)
    window.addEventListener('storage', onChange)
    return () => {
      listeners.delete(onChange)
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
  status: TournamentStatus
  state: TournamentState
  champion_players: string[]
  updated_at: string
}
const COLUMNS = 'id, group_id, organizer_id, version, status, state, champion_players, updated_at'
const fromRow = (r: Row): Tournament => ({
  id: r.id, groupId: r.group_id, organizerId: r.organizer_id, version: r.version, status: r.status, state: r.state, championPlayers: r.champion_players ?? [],
  updatedAt: new Date(r.updated_at).toISOString(),
})

function liveTournaments(): TournamentStore {
  const sb = supabase!
  const message = (code: string | undefined, fallback: string) =>
    code === '23505' ? 'Already signed up.' : code === '42501' ? 'Sign-up is closed.' : fallback
  return {
    async list(groupIds) {
      if (!navigator.onLine) return 'offline'
      if (!groupIds.length) return []
      const { data, error } = await sb.from('tournaments').select(COLUMNS).in('group_id', [...groupIds]).order('starts_at', { ascending: false }).limit(200)
      return error ? 'offline' : (data as Row[]).map(fromRow)
    },
    async load(id) {
      if (!navigator.onLine) return 'offline'
      const { data, error } = await sb.from('tournaments').select(COLUMNS).eq('id', id).maybeSingle()
      if (error) return 'offline'
      return data ? fromRow(data as Row) : null
    },
    async create(groupId, state) {
      if (!navigator.onLine) return { ok: false, error: OFFLINE }
      const { data, error } = await sb.rpc('tournament_create', { p_group: groupId, p_state: state })
      return error ? { ok: false, error: "Couldn't create the tournament. Try again." } : { ok: true, id: data as string }
    },
    async save(t, state, status, champions = []) {
      if (!navigator.onLine) return 'offline'
      const { error } = await sb.rpc('tournament_save', { p_id: t.id, p_version: t.version, p_state: state, p_status: status, p_champions: champions })
      if (!error) return 'ok'
      return error.code === '40001' ? 'conflict' : error.code === '42501' ? 'denied' : 'offline'
    },
    async join(id, partner) {
      if (!navigator.onLine) return { ok: false, error: OFFLINE }
      const { error } = await sb.rpc('tournament_join', { p_id: id, p_partner: partner })
      return error ? { ok: false, error: message(error.code, "Couldn't sign up. Try again.") } : { ok: true }
    },
    async leave(id) {
      if (!navigator.onLine) return { ok: false, error: OFFLINE }
      const { error } = await sb.rpc('tournament_leave', { p_id: id })
      return error ? { ok: false, error: message(error.code, "Couldn't leave. Try again.") } : { ok: true }
    },
    async handover(id, playerId) {
      if (!navigator.onLine) return false
      return !(await sb.rpc('tournament_handover', { p_id: id, p_player: playerId })).error
    },
    watch(onChange) {
      const channel = sb
        .channel(`tournaments:${crypto.randomUUID()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tournaments' }, onChange)
        .subscribe()
      return () => void sb.removeChannel(channel)
    },
  }
}

export const tournamentStore: TournamentStore = isDemoMode ? demoTournaments : liveTournaments()
