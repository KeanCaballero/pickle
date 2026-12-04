/**
 * Sign-in for both modes behind one interface, so pages don't branch.
 * - demo: PIN hashes in a local table (not secure, labelled as such).
 * - live: Supabase Auth; the PIN is the password of a hidden address.
 * Errors come back as plain messages for the UI, never thrown.
 */
import { createLocalPlayer, joinLocalGroup, verifyLocalPin } from '../db/repo'
import { DEMO_GROUP_ID, db, type PlayerRow } from '../db/schema'
import { isDemoMode } from '../lib/env'
import { hiddenEmail, supabase } from '../lib/supabase'
import { requestSync } from '../sync/requestSync'

export type AuthResult<T = void> = { ok: true; value: T } | { ok: false; error: string; field?: 'joinCode' }

export interface NewProfile {
  display_name: string
  avatar: string
  pin: string
  /** Optional: joins the group straight away when it's right. */
  joinCode: string
}

export interface Auth {
  /** Live only: fetch the group's profiles onto this device with the join code. */
  loadProfiles(joinCode: string): Promise<AuthResult<number>>
  signIn(playerId: string, pin: string): Promise<AuthResult>
  createProfile(p: NewProfile): Promise<AuthResult<PlayerRow>>
  /** Join the group as the signed-in player; downloads the group's history. */
  joinGroup(playerId: string, code: string): Promise<AuthResult>
  /** Members only: the code to share with new players. */
  inviteCode(): Promise<AuthResult<string>>
  signOut(): Promise<void>
}

const OFFLINE = "You're offline. Signing in needs a connection."
const WRONG_PIN = "PIN didn't match. Try again."
const TOO_MANY = 'Too many tries. Wait a minute, then try again.'
const GENERIC = 'Something went wrong. Try again.'

const demoAuth: Auth = {
  async loadProfiles() {
    return { ok: true, value: await db.players.count() }
  },
  async signIn(playerId, pin) {
    return (await verifyLocalPin(db, playerId, pin)) ? { ok: true, value: undefined } : { ok: false, error: WRONG_PIN }
  },
  async createProfile(p) {
    // Demo mode: the join code is required but not checked (no server).
    const row = await createLocalPlayer(db, { display_name: p.display_name, avatar: p.avatar, pin: p.pin })
    // Interim until the Join / Start choice lands: demo players share one group.
    if (!(await db.groups.get(DEMO_GROUP_ID))) {
      await db.groups.add({ id: DEMO_GROUP_ID, name: 'Demo group', created_by: row.id, created_at: row.created_at })
      await db.group_members.add({ group_id: DEMO_GROUP_ID, player_id: row.id, role: 'host', joined_at: row.created_at })
    } else {
      await joinLocalGroup(db, DEMO_GROUP_ID, row.id)
    }
    return { ok: true, value: row }
  },
  async joinGroup() {
    return { ok: true, value: undefined } // demo players are always in the group
  },
  async inviteCode() {
    return { ok: false, error: 'Demo mode has no group code.' }
  },
  async signOut() {},
}

/** Read the JSON error message an Edge Function returned, if any. */
async function functionError(error: unknown): Promise<{ status?: number; message?: string }> {
  const ctx = (error as { context?: Response }).context
  if (!(ctx instanceof Response)) return {}
  try {
    return { status: ctx.status, message: ((await ctx.clone().json()) as { error?: string }).error }
  } catch {
    return { status: ctx.status }
  }
}

function liveAuth(): Auth {
  const sb = supabase!
  return {
    async loadProfiles(joinCode) {
      if (!navigator.onLine) return { ok: false, error: OFFLINE }
      const { data, error } = await sb.functions.invoke<{ players: PlayerRow[] }>('list-profiles', {
        body: { join_code: joinCode.trim() },
      })
      if (error || !data) {
        const { status, message } = await functionError(error)
        return { ok: false, error: status === 403 ? (message ?? "That join code didn't work.") : GENERIC, field: 'joinCode' }
      }
      await db.players.bulkPut(data.players)
      return { ok: true, value: data.players.length }
    },

    async signIn(playerId, pin) {
      if (!navigator.onLine) return { ok: false, error: OFFLINE }
      const { error } = await sb.auth.signInWithPassword({ email: hiddenEmail(playerId), password: pin })
      if (!error) return { ok: true, value: undefined }
      if (error.status === 429) return { ok: false, error: TOO_MANY }
      if (error.status === 400) return { ok: false, error: WRONG_PIN }
      return { ok: false, error: GENERIC }
    },

    async createProfile(p) {
      if (!navigator.onLine) return { ok: false, error: OFFLINE }
      const { data, error } = await sb.functions.invoke<{ player_id: string; joined: boolean }>('create-profile', {
        body: { display_name: p.display_name.trim(), avatar: p.avatar, pin: p.pin, join_code: p.joinCode.trim() },
      })
      if (error || !data) {
        const { message } = await functionError(error)
        return { ok: false, error: message ?? GENERIC }
      }
      const signedIn = await this.signIn(data.player_id, p.pin)
      if (!signedIn.ok) return signedIn
      const now = new Date().toISOString()
      const row: PlayerRow = {
        id: data.player_id,
        display_name: p.display_name.trim(),
        avatar: p.avatar,
        created_at: now,
      }
      await db.players.put(row) // the next pull replaces it with the server copy
      return { ok: true, value: row }
    },

    async joinGroup(_playerId, code) {
      if (!navigator.onLine) return { ok: false, error: "You're offline. Joining needs a connection." }
      const { error } = await sb.functions.invoke('join-group', { body: { join_code: code.trim() } })
      if (error) {
        const { status, message } = await functionError(error)
        return { ok: false, error: status === 403 ? (message ?? "That code didn't work.") : (message ?? GENERIC), field: 'joinCode' }
      }
      // Before joining, the server only showed us our own row, so the cursor
      // already skipped everyone else's history. Start the download over.
      await db.meta.delete('pull_cursor')
      void requestSync()
      return { ok: true, value: undefined }
    },

    async inviteCode() {
      if (!navigator.onLine) return { ok: false, error: "You're offline. The code needs a connection." }
      const { data, error } = await sb.functions.invoke<{ join_code: string }>('invite-code', { body: {} })
      if (error || !data) {
        const { message } = await functionError(error)
        return { ok: false, error: message ?? GENERIC }
      }
      return { ok: true, value: data.join_code }
    },

    async signOut() {
      // local scope: works offline and doesn't sign out the player's other devices
      await sb.auth.signOut({ scope: 'local' })
    },
  }
}

export const auth: Auth = isDemoMode ? demoAuth : liveAuth()
