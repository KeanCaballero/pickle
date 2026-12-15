/**
 * Where scheduled games live (M10).
 * - live: the `games` and `game_rsvps` tables, written only through RPCs
 *   (m10_games migration): hosts post, edit and cancel; members answer.
 * - demo: localStorage on this device, same interface, no server.
 */
import { answerAfter, isPast, type Answer, type Rsvp } from '../domain/games'
import { isDemoMode } from '../lib/env'
import { supabase } from '../lib/supabase'

export type GameStatus = 'upcoming' | 'cancelled'

export interface Game {
  id: string
  groupId: string
  hostId: string
  startsAt: string
  /** The poster's time zone (alert text uses it). */
  tz: string
  place: string
  note: string
  cap: number | null
  status: GameStatus
  /** When it was posted and last changed (older cached copies may not have them). */
  createdAt?: string
  updatedAt?: string
}

export interface GameInput {
  groupId: string
  startsAt: string
  tz: string
  place: string
  note: string
  cap: number | null
}

export type ActResult = { ok: true } | { ok: false; error: string }

export interface GameStore {
  /** Games of these groups that aren't past, soonest first (cancelled included). */
  list(groupIds: readonly string[]): Promise<Game[] | 'offline'>
  load(id: string): Promise<{ game: Game; rsvps: Rsvp[] } | null | 'offline'>
  post(input: GameInput): Promise<{ ok: true; id: string } | { ok: false; error: string }>
  edit(id: string, input: Omit<GameInput, 'groupId'>): Promise<ActResult>
  cancel(id: string): Promise<ActResult>
  answer(id: string, a: Answer): Promise<ActResult | 'offline'>
  /** This player's answers to these games, by game id. */
  myAnswers(playerId: string, gameIds: readonly string[]): Promise<Record<string, Answer> | 'offline'>
  watch(onChange: () => void): () => void
}

export const OFFLINE = "You're offline. This needs a connection."
export const OVER = 'This game is over or was cancelled.'
const NOT_MEMBER = 'Only group members can answer.'
const HOSTS_ONLY = 'Only hosts can do that.'
const BAD_TIME = 'Pick a time in the next year.'

const soonest = (a: Game, b: Game) => a.startsAt.localeCompare(b.startsAt)
const validTime = (iso: string) => {
  const t = Date.parse(iso)
  return t > Date.now() && t <= Date.now() + 366 * 86_400_000
}

// --- demo ------------------------------------------------------------------------

const DEMO_KEY = 'pickle.games'
const me = () => localStorage.getItem('pickle.session.player_id')
const listeners = new Set<() => void>()
interface DemoData { games: Record<string, Game>; rsvps: Record<string, Rsvp[]> }
function readAll(): DemoData {
  try {
    const v = JSON.parse(localStorage.getItem(DEMO_KEY) ?? '') as DemoData
    return { games: v.games ?? {}, rsvps: v.rsvps ?? {} }
  } catch {
    return { games: {}, rsvps: {} }
  }
}
function writeAll(d: DemoData) {
  localStorage.setItem(DEMO_KEY, JSON.stringify(d))
  for (const fn of listeners) fn()
}
const open = (g: Game | undefined): g is Game => !!g && g.status === 'upcoming' && !isPast(g.startsAt)

export const demoGames: GameStore = {
  async list(groupIds) {
    return Object.values(readAll().games).filter((g) => groupIds.includes(g.groupId) && !isPast(g.startsAt)).sort(soonest)
  },
  async load(id) {
    const d = readAll()
    const game = d.games[id]
    return game ? { game, rsvps: d.rsvps[id] ?? [] } : null
  },
  async post(input) {
    const host = me()
    if (!host) return { ok: false, error: 'Sign in first.' }
    if (!validTime(input.startsAt)) return { ok: false, error: BAD_TIME }
    const d = readAll()
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    d.games[id] = { id, hostId: host, status: 'upcoming', ...input, place: input.place.trim(), note: input.note.trim(), createdAt: now, updatedAt: now }
    writeAll(d)
    return { ok: true, id }
  },
  async edit(id, input) {
    const d = readAll()
    if (!open(d.games[id])) return { ok: false, error: OVER }
    if (!validTime(input.startsAt)) return { ok: false, error: BAD_TIME }
    d.games[id] = { ...d.games[id], ...input, place: input.place.trim(), note: input.note.trim(), updatedAt: new Date().toISOString() }
    writeAll(d)
    return { ok: true }
  },
  async cancel(id) {
    const d = readAll()
    if (!open(d.games[id])) return { ok: false, error: OVER }
    d.games[id] = { ...d.games[id], status: 'cancelled', updatedAt: new Date().toISOString() }
    writeAll(d)
    return { ok: true }
  },
  async answer(id, a) {
    const who = me()
    const d = readAll()
    if (!who) return { ok: false, error: NOT_MEMBER }
    if (!open(d.games[id])) return { ok: false, error: OVER }
    const list = d.rsvps[id] ?? []
    const prev = list.find((r) => r.playerId === who)
    d.rsvps[id] = [...list.filter((r) => r.playerId !== who), answerAfter(prev, who, a, new Date().toISOString())]
    writeAll(d)
    return { ok: true }
  },
  async myAnswers(playerId, gameIds) {
    const d = readAll()
    const out: Record<string, Answer> = {}
    for (const g of gameIds) {
      const a = d.rsvps[g]?.find((r) => r.playerId === playerId)?.answer
      if (a) out[g] = a
    }
    return out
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

interface GameRow {
  id: string; group_id: string; host_id: string; starts_at: string; tz: string
  place: string; note: string; cap: number | null; status: GameStatus
  created_at: string; updated_at: string
}
interface RsvpRow { player_id: string; answer: Answer; going_since: string | null }
const COLUMNS = 'id, group_id, host_id, starts_at, tz, place, note, cap, status, created_at, updated_at'
const fromRow = (r: GameRow): Game => ({
  id: r.id, groupId: r.group_id, hostId: r.host_id, startsAt: new Date(r.starts_at).toISOString(), tz: r.tz,
  place: r.place, note: r.note, cap: r.cap, status: r.status,
  createdAt: new Date(r.created_at).toISOString(), updatedAt: new Date(r.updated_at).toISOString(),
})
const message = (code: string | undefined, denied: string, fallback: string) =>
  code === '22023' ? OVER : code === '42501' ? denied : fallback

function liveGames(): GameStore {
  const sb = supabase!
  const args = (i: Omit<GameInput, 'groupId'>) => ({
    p_starts_at: i.startsAt, p_tz: i.tz, p_place: i.place, p_note: i.note, p_cap: i.cap,
  })
  return {
    async list(groupIds) {
      if (!navigator.onLine) return 'offline'
      if (!groupIds.length) return []
      const since = new Date(Date.now() - 6 * 3_600_000).toISOString()
      const { data, error } = await sb.from('games').select(COLUMNS).in('group_id', [...groupIds])
        .gt('starts_at', since).order('starts_at').limit(100)
      return error ? 'offline' : (data as GameRow[]).map(fromRow)
    },
    async load(id) {
      if (!navigator.onLine) return 'offline'
      const [g, r] = await Promise.all([
        sb.from('games').select(COLUMNS).eq('id', id).maybeSingle(),
        sb.from('game_rsvps').select('player_id, answer, going_since').eq('game_id', id),
      ])
      if (g.error || r.error) return 'offline'
      if (!g.data) return null
      return {
        game: fromRow(g.data as GameRow),
        rsvps: (r.data as RsvpRow[]).map((x) => ({ playerId: x.player_id, answer: x.answer, goingSince: x.going_since })),
      }
    },
    async post(input) {
      if (!navigator.onLine) return { ok: false, error: OFFLINE }
      if (!validTime(input.startsAt)) return { ok: false, error: BAD_TIME }
      const { data, error } = await sb.rpc('game_post', { p_group: input.groupId, ...args(input) })
      if (error) return { ok: false, error: error.code === '22023' ? BAD_TIME : message(error.code, HOSTS_ONLY, "Couldn't post the game. Try again.") }
      return { ok: true, id: data as string }
    },
    async edit(id, input) {
      if (!navigator.onLine) return { ok: false, error: OFFLINE }
      if (!validTime(input.startsAt)) return { ok: false, error: BAD_TIME }
      const { error } = await sb.rpc('game_edit', { p_id: id, ...args(input) })
      return error ? { ok: false, error: message(error.code, HOSTS_ONLY, "Couldn't save. Try again.") } : { ok: true }
    },
    async cancel(id) {
      if (!navigator.onLine) return { ok: false, error: OFFLINE }
      const { error } = await sb.rpc('game_cancel', { p_id: id })
      return error ? { ok: false, error: message(error.code, HOSTS_ONLY, "Couldn't cancel. Try again.") } : { ok: true }
    },
    async answer(id, a) {
      if (!navigator.onLine) return 'offline'
      const { error } = await sb.rpc('game_rsvp', { p_id: id, p_answer: a })
      if (!error) return { ok: true }
      if (error.code === '22023' || error.code === '42501') return { ok: false, error: message(error.code, NOT_MEMBER, '') }
      return 'offline'
    },
    async myAnswers(playerId, gameIds) {
      if (!gameIds.length) return {}
      if (!navigator.onLine) return 'offline'
      const { data, error } = await sb.from('game_rsvps').select('game_id, answer').eq('player_id', playerId).in('game_id', [...gameIds])
      if (error) return 'offline'
      return Object.fromEntries((data as { game_id: string; answer: Answer }[]).map((r) => [r.game_id, r.answer]))
    },
    watch(onChange) {
      const channel = sb
        .channel(`games:${crypto.randomUUID()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'games' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'game_rsvps' }, onChange)
        .subscribe()
      return () => void sb.removeChannel(channel)
    },
  }
}

export const gameStore: GameStore = isDemoMode ? demoGames : liveGames()
