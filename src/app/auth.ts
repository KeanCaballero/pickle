/**
 * Sign-in and group actions for both modes behind one interface, so pages
 * don't branch.
 * - demo: PIN hashes and groups in local tables (not secure, labelled as such).
 * - live: Edge Functions. Sign-in goes through `sign-in` (PIN lock, peppered
 *   Auth password); the app never calls Supabase password sign-in itself.
 * Errors come back as plain messages for the UI, never thrown.
 */
import { createLocalGroup, createLocalPlayer, joinLocalGroup, setLocalPin, verifyLocalPin } from '../db/repo'
import { db, type PlayerRow } from '../db/schema'
import { isDemoMode } from '../lib/env'
import { supabase } from '../lib/supabase'
import { requestSync } from '../sync/requestSync'
import { demoStore } from './rouletteStore'

export type AuthResult<T = void> = { ok: true; value: T } | { ok: false; error: string }

export interface NewProfile {
  display_name: string
  avatar: string
  pin: string
}

export interface FoundPlayer {
  id: string
  display_name: string
  avatar: string
  /** Names of their groups, to tell two players with the same name apart. */
  groups: string[]
}

export type GroupAction = 'rename' | 'reset_code' | 'remove_member' | 'make_host' | 'leave'

export interface Auth {
  /** Sign-in search by name (2+ characters). */
  findPlayers(q: string): Promise<AuthResult<FoundPlayer[]>>
  signIn(playerId: string, pin: string): Promise<AuthResult>
  /** Creates the profile and signs in. */
  createProfile(p: NewProfile): Promise<AuthResult<PlayerRow>>
  createGroup(name: string): Promise<AuthResult<{ groupId: string; code: string }>>
  joinGroup(code: string): Promise<AuthResult<{ groupId: string; name: string }>>
  /** Members only: the code to share. */
  groupCode(groupId: string): Promise<AuthResult<string>>
  manageGroup(groupId: string, action: GroupAction, extra?: { name?: string; player_id?: string }): Promise<AuthResult<{ code?: string }>>
  /** Become this match's scorer (a player on the court, or the organizer who started it). */
  takeOverScoring(matchId: string): Promise<AuthResult>
  /** Is the signed-in player a PICKLE admin? false when unknown (e.g. offline). */
  isAdmin(): Promise<boolean>
  /** Admins only. */
  resetPin(playerId: string, pin: string): Promise<AuthResult>
  /** Admins only. */
  editPlayer(playerId: string, changes: { display_name: string; avatar: string }): Promise<AuthResult>
  signOut(): Promise<void>
}

const OFFLINE = "You're offline. This needs a connection."
const WRONG_PIN = "PIN didn't match. Try again."
const GENERIC = 'Something went wrong. Try again.'

/** Who to sign in as on this device (demo: the creator of the action). */
const currentPlayer = () => localStorage.getItem('pickle.session.player_id')

const demoAuth: Auth = {
  async findPlayers(q) {
    const needle = q.trim().toLowerCase()
    const players = (await db.players.toArray()).filter((p) => p.display_name.toLowerCase().includes(needle))
    const value = await Promise.all(
      players.map(async (p) => {
        const ids = (await db.group_members.where('player_id').equals(p.id).toArray()).map((m) => m.group_id)
        const names = (await db.groups.bulkGet(ids)).flatMap((g) => (g ? [g.name] : []))
        return { id: p.id, display_name: p.display_name, avatar: p.avatar, groups: names.sort() }
      }),
    )
    return { ok: true, value }
  },
  async signIn(playerId, pin) {
    return (await verifyLocalPin(db, playerId, pin)) ? { ok: true, value: undefined } : { ok: false, error: WRONG_PIN }
  },
  async createProfile(p) {
    const row = await createLocalPlayer(db, { display_name: p.display_name, avatar: p.avatar, pin: p.pin })
    return { ok: true, value: row }
  },
  async createGroup(name) {
    const me = currentPlayer()
    if (!me) return { ok: false, error: GENERIC }
    const g = await createLocalGroup(db, { name, created_by: me })
    return { ok: true, value: { groupId: g.id, code: g.name } } // demo: friends join with the name
  },
  async joinGroup(code) {
    // Demo mode has no codes: the code is a group's name.
    const me = currentPlayer()
    const g = (await db.groups.toArray()).find((x) => x.name.toLowerCase() === code.trim().toLowerCase())
    if (!me || !g) return { ok: false, error: "No demo group with that name. Demo codes are group names." }
    await joinLocalGroup(db, g.id, me)
    return { ok: true, value: { groupId: g.id, name: g.name } }
  },
  async groupCode(groupId) {
    // Demo codes are group names (see createGroup and joinGroup).
    const g = await db.groups.get(groupId)
    return g ? { ok: true, value: g.name } : { ok: false, error: 'This group no longer exists.' }
  },
  async manageGroup(groupId, action, extra) {
    const me = currentPlayer()
    if (!me) return { ok: false, error: GENERIC }
    if (action === 'rename' && extra?.name) await db.groups.update(groupId, { name: extra.name.trim() })
    if (action === 'leave') await db.group_members.delete([groupId, me])
    if (action === 'remove_member' && extra?.player_id) await db.group_members.delete([groupId, extra.player_id])
    if (action === 'make_host' && extra?.player_id) await db.group_members.update([groupId, extra.player_id], { role: 'host' })
    return { ok: true, value: {} }
  },
  async takeOverScoring(matchId) {
    const me = currentPlayer()
    const m = await db.matches.get(matchId)
    const onCourt = me ? !!(await db.match_players.get([matchId, me])) : false
    // the organizer of the group's active Roulette session may take over any court
    const session = m ? await demoStore.load(m.group_id) : null
    const organizer = !!session && session !== 'offline' && session.organizerId === me
    if (!me || !m || m.status === 'completed' || !(onCourt || m.created_by === me || organizer)) {
      return { ok: false, error: "You can't score this match." }
    }
    await db.matches.update(matchId, { scorer_id: me })
    return { ok: true, value: undefined }
  },
  async isAdmin() {
    const me = currentPlayer()
    if (!me) return false
    try {
      const raw = localStorage.getItem('pickle.demo.admins.v1')
      if (raw) {
        const list = JSON.parse(raw) as unknown
        if (Array.isArray(list) && list.length > 0) return list.includes(me)
      }
    } catch {
      // ignore
    }
    // Demo: the first profile made on this device is the admin (not secure).
    const first = (await db.players.toArray()).sort((a, b) => a.created_at.localeCompare(b.created_at))[0]
    return !!first && first.id === me
  },
  async resetPin(playerId, pin) {
    if (!(await this.isAdmin())) return { ok: false, error: "You can't reset PINs." }
    await setLocalPin(db, playerId, pin)
    try {
      const locks = JSON.parse(localStorage.getItem('pickle.demo.pinlocks.v1') ?? '{}') as Record<string, unknown>
      delete locks[playerId]
      localStorage.setItem('pickle.demo.pinlocks.v1', JSON.stringify(locks))
    } catch {
      // ignore
    }
    return { ok: true, value: undefined }
  },
  async editPlayer(playerId, changes) {
    if (!(await this.isAdmin())) return { ok: false, error: "You can't edit players." }
    await db.players.update(playerId, { display_name: changes.display_name.trim(), avatar: changes.avatar })
    return { ok: true, value: undefined }
  },
  async signOut() {},
}

/** Read the JSON error an Edge Function returned, if any. */
async function functionError(error: unknown): Promise<{ status?: number; body?: Record<string, unknown> }> {
  const ctx = (error as { context?: Response }).context
  if (!(ctx instanceof Response)) return {}
  try {
    return { status: ctx.status, body: (await ctx.clone().json()) as Record<string, unknown> }
  } catch {
    return { status: ctx.status }
  }
}
const messageOf = (body?: Record<string, unknown>) => (typeof body?.error === 'string' ? body.error : undefined)

/** Joining or leaving changes which matches come down: start the download over. */
async function resync() {
  await db.meta.delete('pull_cursor')
  void requestSync()
}

function liveAuth(): Auth {
  const sb = supabase!
  async function call<T>(name: string, body: object): Promise<AuthResult<T>> {
    if (!navigator.onLine) return { ok: false, error: OFFLINE }
    const { data, error } = await sb.functions.invoke<T>(name, { body })
    if (error || data === null) {
      const { body: b } = await functionError(error)
      return { ok: false, error: messageOf(b) ?? GENERIC }
    }
    return { ok: true, value: data }
  }

  return {
    async findPlayers(q) {
      const r = await call<{ players: FoundPlayer[] }>('find-players', { q: q.trim() })
      if (!r.ok) return r
      // Public profile fields, so the PIN screen can show who's signing in.
      const now = new Date().toISOString()
      for (const p of r.value.players) {
        if (!(await db.players.get(p.id))) await db.players.put({ id: p.id, display_name: p.display_name, avatar: p.avatar, created_at: now })
      }
      return { ok: true, value: r.value.players }
    },

    async signIn(playerId, pin) {
      if (!navigator.onLine) return { ok: false, error: "You're offline. Signing in needs a connection." }
      const { data, error } = await sb.functions.invoke<{ access_token: string; refresh_token: string }>('sign-in', {
        body: { player_id: playerId, pin },
      })
      if (error || !data) {
        const { status, body } = await functionError(error)
        const left = typeof body?.tries_left === 'number' ? body.tries_left : null
        if (status === 400 && left !== null && left <= 2) {
          return { ok: false, error: `${WRONG_PIN} ${left} ${left === 1 ? 'try' : 'tries'} left.` }
        }
        return { ok: false, error: messageOf(body) ?? (status === 400 ? WRONG_PIN : GENERIC) }
      }
      const { error: sessionError } = await sb.auth.setSession(data)
      return sessionError ? { ok: false, error: GENERIC } : { ok: true, value: undefined }
    },

    async createProfile(p) {
      const r = await call<{ player_id: string }>('create-profile', {
        display_name: p.display_name.trim(),
        avatar: p.avatar,
        pin: p.pin,
      })
      if (!r.ok) return r
      const signedIn = await this.signIn(r.value.player_id, p.pin)
      if (!signedIn.ok) return signedIn
      const row: PlayerRow = { id: r.value.player_id, display_name: p.display_name.trim(), avatar: p.avatar, created_at: new Date().toISOString() }
      await db.players.put(row) // the next pull replaces it with the server copy
      return { ok: true, value: row }
    },

    async createGroup(name) {
      const r = await call<{ group_id: string; code: string }>('create-group', { name: name.trim() })
      if (!r.ok) return r
      await resync()
      return { ok: true, value: { groupId: r.value.group_id, code: r.value.code } }
    },

    async joinGroup(code) {
      const r = await call<{ group_id: string; name: string }>('join-group', { code: code.trim() })
      if (!r.ok) return r
      await resync()
      return { ok: true, value: { groupId: r.value.group_id, name: r.value.name } }
    },

    async groupCode(groupId) {
      if (!navigator.onLine) return { ok: false, error: OFFLINE }
      const { data, error } = await sb.from('group_codes').select('code').eq('group_id', groupId).maybeSingle()
      if (error || !data) return { ok: false, error: "Couldn't load the code. Try again." }
      return { ok: true, value: (data as { code: string }).code }
    },

    async manageGroup(groupId, action, extra) {
      const r = await call<{ ok: true; code?: string }>('manage-group', { group_id: groupId, action, ...extra })
      if (!r.ok) return r
      await resync()
      return { ok: true, value: { code: r.value.code } }
    },

    async takeOverScoring(matchId) {
      if (!navigator.onLine) return { ok: false, error: "You're offline. Taking over scoring needs a connection once." }
      const { error } = await sb.rpc('take_over_scoring', { p_match: matchId })
      if (error) return { ok: false, error: "You can't score this match (it may be finished)." }
      await requestSync() // bring down every event so far and the new scorer
      return { ok: true, value: undefined }
    },

    async isAdmin() {
      const { data: s } = await sb.auth.getSession()
      const uid = s.session?.user.id
      if (!uid || !navigator.onLine) return false
      const { data } = await sb.from('app_admins').select('player_id').eq('player_id', uid).maybeSingle()
      return !!data
    },

    async resetPin(playerId, pin) {
      if (!navigator.onLine) return { ok: false, error: OFFLINE }
      // reset-pin answers 204 with no body, so only the error matters
      const { error } = await sb.functions.invoke('reset-pin', { body: { player_id: playerId, new_pin: pin } })
      if (!error) return { ok: true, value: undefined }
      const { body } = await functionError(error)
      return { ok: false, error: messageOf(body) ?? GENERIC }
    },

    async editPlayer(playerId, changes) {
      const r = await call<{ ok: true }>('admin-edit-player', { player_id: playerId, ...changes, display_name: changes.display_name.trim() })
      if (!r.ok) return r
      await db.players.update(playerId, { display_name: changes.display_name.trim(), avatar: changes.avatar })
      return { ok: true, value: undefined }
    },

    async signOut() {
      // local scope: works offline and doesn't sign out the player's other devices
      await sb.auth.signOut({ scope: 'local' })
    },
  }
}

export const auth: Auth = isDemoMode ? demoAuth : liveAuth()
