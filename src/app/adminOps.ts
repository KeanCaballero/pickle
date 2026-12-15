/**
 * Admin Console operations facade (M19): unified interface for Demo (Dexie)
 * and Live (Supabase Edge Function `admin-ops`).
 */
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup, startMatch } from '../db/repo'
import { db } from '../db/schema'
import { isDemoMode } from '../lib/env'
import { supabase } from '../lib/supabase'
import { overall } from '../sync/overall'
import type { AuthResult } from './auth'

export interface AdminMember {
  player_id: string
  display_name: string
  avatar: string
  created_at: string
}

export interface AdminOverview {
  players: number
  groups: number
  matchesLast7d: number
  pushSubscriptions: number
  lockedPins: number
  lastRatingRun: string | null
  admins: AdminMember[]
}

export interface PinLockStatus {
  failures: number
  locked_until: string | null
  is_locked: boolean
}

export interface AdminGroupMember {
  player_id: string
  role: string
  display_name: string
  avatar: string
}

export interface AdminGroup {
  id: string
  name: string
  created_at: string
  code: string | null
  members: AdminGroupMember[]
}

export interface AdminMatch {
  id: string
  number: number | null
  group_id: string
  group_name: string
  format: string
  status: string
  score_a: number
  score_b: number
  winner: string | null
  created_at: string
  finished_at: string | null
  event_count: number
  roster: { player_id: string; team: string; display_name: string }[]
}

export interface AdminMatchEvent {
  event_id: string
  seq: number
  type: string
  device_id: string
  user_id: string
  data: unknown
  created_at: string
}

export interface AdminAuditEntry {
  id: string
  admin_id: string
  admin_name: string
  admin_avatar: string
  action: string
  target_type: string
  target_id: string | null
  details: Record<string, unknown>
  created_at: string
}

export interface AdminOps {
  overview(): Promise<AuthResult<AdminOverview>>
  pinStatus(playerIds: string[]): Promise<AuthResult<Record<string, PinLockStatus>>>
  unlockPin(playerId: string): Promise<AuthResult>
  addAdmin(playerId: string): Promise<AuthResult>
  removeAdmin(playerId: string): Promise<AuthResult>
  listGroups(q?: string): Promise<AuthResult<AdminGroup[]>>
  renameGroup(groupId: string, name: string): Promise<AuthResult>
  resetGroupCode(groupId: string): Promise<AuthResult<string>>
  makeGroupHost(groupId: string, playerId: string): Promise<AuthResult>
  removeGroupMember(groupId: string, playerId: string): Promise<AuthResult>
  listMatches(status?: 'all' | 'active' | 'completed'): Promise<AuthResult<AdminMatch[]>>
  matchEvents(matchId: string): Promise<AuthResult<AdminMatchEvent[]>>
  voidMatch(matchId: string, reason?: string): Promise<AuthResult>
  recomputeRatings(): Promise<AuthResult>
  listAudit(): Promise<AuthResult<AdminAuditEntry[]>>
  resetQaSandbox(): Promise<AuthResult<{ groupCode: string; matches: number }>>
}

const OFFLINE = "You're offline. This needs a connection."
const GENERIC = 'Something went wrong. Try again.'

const DEMO_ADMINS_KEY = 'pickle.demo.admins.v1'
const DEMO_PIN_LOCKS_KEY = 'pickle.demo.pinlocks.v1'
const DEMO_AUDIT_KEY = 'pickle.demo.audit.v1'
const DEMO_GROUP_CODES_KEY = 'pickle.demo.groupcodes.v1'
const DEMO_LAST_RATING_KEY = 'pickle.demo.rating_run.v1'

const currentPlayer = () => localStorage.getItem('pickle.session.player_id')

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, val: unknown): void {
  localStorage.setItem(key, JSON.stringify(val))
}

async function getDemoAdminIds(): Promise<string[]> {
  const stored = readJson<string[] | null>(DEMO_ADMINS_KEY, null)
  if (stored && stored.length > 0) return stored
  const first = (await db.players.toArray()).sort((a, b) => a.created_at.localeCompare(b.created_at))[0]
  return first ? [first.id] : []
}

export async function recordDemoAudit(action: string, targetType: string, targetId: string | null, details: Record<string, unknown> = {}) {
  const adminId = currentPlayer() ?? (await getDemoAdminIds())[0] ?? 'admin'
  const adminPlayer = await db.players.get(adminId)
  const list = readJson<AdminAuditEntry[]>(DEMO_AUDIT_KEY, [])
  list.unshift({
    id: crypto.randomUUID(),
    admin_id: adminId,
    admin_name: adminPlayer?.display_name ?? 'Admin',
    admin_avatar: adminPlayer?.avatar ?? '👑',
    action,
    target_type: targetType,
    target_id: targetId,
    details,
    created_at: new Date().toISOString(),
  })
  writeJson(DEMO_AUDIT_KEY, list.slice(0, 50))
}

function randomCode(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

const demoAdminOps: AdminOps = {
  async overview() {
    const [players, groups, matches] = await Promise.all([
      db.players.toArray(),
      db.groups.count(),
      db.matches.toArray(),
    ])
    const weekAgo = Date.now() - 7 * 86_400_000
    const matchesLast7d = matches.filter((m) => Date.parse(m.created_at) >= weekAgo).length
    const locks = readJson<Record<string, PinLockStatus>>(DEMO_PIN_LOCKS_KEY, {})
    const now = Date.now()
    const lockedPins = Object.values(locks).filter((s) => s.locked_until && Date.parse(s.locked_until) > now).length
    const adminIds = await getDemoAdminIds()
    const byId = new Map(players.map((p) => [p.id, p]))
    const admins: AdminMember[] = adminIds.map((pid) => {
      const p = byId.get(pid)
      return {
        player_id: pid,
        display_name: p?.display_name ?? 'Admin',
        avatar: p?.avatar ?? '👑',
        created_at: p?.created_at ?? new Date().toISOString(),
      }
    })
    return {
      ok: true,
      value: {
        players: players.length,
        groups,
        matchesLast7d,
        pushSubscriptions: 0,
        lockedPins,
        lastRatingRun: localStorage.getItem(DEMO_LAST_RATING_KEY),
        admins,
      },
    }
  },

  async pinStatus(playerIds) {
    const locks = readJson<Record<string, PinLockStatus>>(DEMO_PIN_LOCKS_KEY, {})
    const now = Date.now()
    const out: Record<string, PinLockStatus> = {}
    for (const id of playerIds) {
      const s = locks[id]
      if (!s) continue
      out[id] = { ...s, is_locked: !!s.locked_until && Date.parse(s.locked_until) > now }
    }
    return { ok: true, value: out }
  },

  async unlockPin(playerId) {
    const locks = readJson<Record<string, PinLockStatus>>(DEMO_PIN_LOCKS_KEY, {})
    delete locks[playerId]
    writeJson(DEMO_PIN_LOCKS_KEY, locks)
    await recordDemoAudit('unlock_pin', 'player', playerId)
    return { ok: true, value: undefined }
  },

  async addAdmin(playerId) {
    const p = await db.players.get(playerId)
    if (!p) return { ok: false, error: 'Player not found.' }
    const ids = await getDemoAdminIds()
    if (!ids.includes(playerId)) ids.push(playerId)
    writeJson(DEMO_ADMINS_KEY, ids)
    await recordDemoAudit('add_admin', 'player', playerId, { display_name: p.display_name })
    return { ok: true, value: undefined }
  },

  async removeAdmin(playerId) {
    const ids = await getDemoAdminIds()
    if (ids.length <= 1) return { ok: false, error: 'At least one admin must remain.' }
    const next = ids.filter((id) => id !== playerId)
    if (next.length === 0) return { ok: false, error: 'At least one admin must remain.' }
    writeJson(DEMO_ADMINS_KEY, next)
    await recordDemoAudit('remove_admin', 'player', playerId)
    return { ok: true, value: undefined }
  },

  async listGroups(q = '') {
    const [groups, members, players] = await Promise.all([
      db.groups.toArray(),
      db.group_members.toArray(),
      db.players.toArray(),
    ])
    const codes = readJson<Record<string, string>>(DEMO_GROUP_CODES_KEY, {})
    const byId = new Map(players.map((p) => [p.id, p]))
    const needle = q.trim().toLowerCase()
    const out: AdminGroup[] = groups
      .map((g) => {
        const code = codes[g.id] ?? g.id.slice(0, 6).toUpperCase()
        const gMembers: AdminGroupMember[] = members
          .filter((m) => m.group_id === g.id)
          .map((m) => ({
            player_id: m.player_id,
            role: m.role,
            display_name: byId.get(m.player_id)?.display_name ?? 'Player',
            avatar: byId.get(m.player_id)?.avatar ?? '?',
          }))
          .sort((a, b) => (a.role === b.role ? a.display_name.localeCompare(b.display_name) : a.role === 'host' ? -1 : 1))
        return { id: g.id, name: g.name, created_at: g.created_at, code, members: gMembers }
      })
      .filter((g) => !needle || g.name.toLowerCase().includes(needle) || (g.code ?? '').toLowerCase().includes(needle))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
    return { ok: true, value: out }
  },

  async renameGroup(groupId, name) {
    const trimmed = name.trim()
    if (!trimmed || trimmed.length > 30) return { ok: false, error: 'Group names are 1 to 30 characters.' }
    await db.groups.update(groupId, { name: trimmed })
    await recordDemoAudit('group_rename', 'group', groupId, { name: trimmed })
    return { ok: true, value: undefined }
  },

  async resetGroupCode(groupId) {
    const codes = readJson<Record<string, string>>(DEMO_GROUP_CODES_KEY, {})
    const code = randomCode()
    codes[groupId] = code
    writeJson(DEMO_GROUP_CODES_KEY, codes)
    await recordDemoAudit('group_reset_code', 'group', groupId, { code })
    return { ok: true, value: code }
  },

  async makeGroupHost(groupId, playerId) {
    await db.group_members.update([groupId, playerId], { role: 'host' })
    await recordDemoAudit('group_make_host', 'group', groupId, { player_id: playerId })
    return { ok: true, value: undefined }
  },

  async removeGroupMember(groupId, playerId) {
    const members = await db.group_members.where('group_id').equals(groupId).toArray()
    const hosts = members.filter((m) => m.role === 'host')
    if (hosts.length === 1 && hosts[0]!.player_id === playerId && members.length > 1) {
      return { ok: false, error: 'Make someone else host before removing the last host.' }
    }
    await db.group_members.delete([groupId, playerId])
    await recordDemoAudit('group_remove_member', 'group', groupId, { player_id: playerId })
    return { ok: true, value: undefined }
  },

  async listMatches(status = 'all') {
    const [matches, roster, events, players, groups] = await Promise.all([
      db.matches.toArray(),
      db.match_players.toArray(),
      db.match_events.toArray(),
      db.players.toArray(),
      db.groups.toArray(),
    ])
    const pMap = new Map(players.map((p) => [p.id, p]))
    const gMap = new Map(groups.map((g) => [g.id, g.name]))
    const filtered = matches
      .filter((m) => status === 'all' || m.status === status)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 30)
    return {
      ok: true,
      value: filtered.map((m) => ({
        id: m.id,
        number: m.number,
        group_id: m.group_id,
        group_name: gMap.get(m.group_id) ?? 'Demo group',
        format: m.format,
        status: m.status,
        score_a: m.score_a,
        score_b: m.score_b,
        winner: m.winner,
        created_at: m.created_at,
        finished_at: m.finished_at,
        event_count: events.filter((e) => e.match_id === m.id).length,
        roster: roster
          .filter((r) => r.match_id === m.id)
          .map((r) => ({ player_id: r.player_id, team: r.team, display_name: pMap.get(r.player_id)?.display_name ?? '?' })),
      })),
    }
  },

  async matchEvents(matchId) {
    const rows = await db.match_events.where('match_id').equals(matchId).sortBy('seq')
    return {
      ok: true,
      value: rows.map((r) => ({
        event_id: r.event_id,
        seq: r.seq,
        type: r.type,
        device_id: r.device_id,
        user_id: r.user_id,
        data: r.data,
        created_at: r.created_at,
      })),
    }
  },

  async voidMatch(matchId, reason) {
    const m = await db.matches.get(matchId)
    if (!m) return { ok: false, error: 'Match not found.' }
    await db.transaction('rw', [db.matches, db.match_players, db.match_events], async () => {
      await db.match_events.where('match_id').equals(matchId).delete()
      await db.match_players.where('match_id').equals(matchId).delete()
      await db.matches.delete(matchId)
    })
    await overall.requestRecompute()
    await recordDemoAudit('void_match', 'match', matchId, { reason: reason || null, score: `${m.score_a}-${m.score_b}` })
    return { ok: true, value: undefined }
  },

  async recomputeRatings() {
    await overall.requestRecompute()
    localStorage.setItem(DEMO_LAST_RATING_KEY, new Date().toISOString())
    await recordDemoAudit('recompute_ratings', 'system', null)
    return { ok: true, value: undefined }
  },

  async listAudit() {
    return { ok: true, value: readJson<AdminAuditEntry[]>(DEMO_AUDIT_KEY, []) }
  },

  async resetQaSandbox() {
    const existingPlayers = await db.players.toArray()
    const findOrMake = async (name: string, avatar: string, pin: string) => {
      const existing = existingPlayers.find((p) => p.display_name === name)
      if (existing) return existing.id
      return (await createLocalPlayer(db, { display_name: name, avatar, pin })).id
    }
    const qaId = await findOrMake('QA Demo', '👑', '246810')
    const marielId = await findOrMake('QA Mariel', '🌊', '112233')
    const markId = await findOrMake('QA Mark', '🐻', '112233')
    const jayId = await findOrMake('QA Jay', '⚡', '112233')
    const grp = await createLocalGroup(db, { name: 'QA Sandbox Crew', created_by: qaId })
    for (const pid of [marielId, markId, jayId]) await joinLocalGroup(db, grp.id, pid)
    const m = await startMatch(db, {
      group_id: grp.id,
      scorer_id: qaId,
      format: 'doubles',
      target_points: 11,
      win_by: 2,
      teams: { A: [qaId, marielId], B: [markId, jayId] },
    })
    await enterFinalScore(db, m.id, qaId, { A: 11, B: 0 })
    const code = randomCode()
    await recordDemoAudit('reset_qa_sandbox', 'group', grp.id, { groupCode: code, matches: 1 })
    return { ok: true, value: { groupCode: code, matches: 1 } }
  },
}

async function functionError(error: unknown): Promise<string | undefined> {
  const ctx = (error as { context?: Response }).context
  if (!(ctx instanceof Response)) return undefined
  try {
    const b = (await ctx.clone().json()) as { error?: unknown }
    return typeof b?.error === 'string' ? b.error : undefined
  } catch {
    return undefined
  }
}

function liveAdminOps(): AdminOps {
  const sb = supabase!
  async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<AuthResult<T>> {
    if (!navigator.onLine) return { ok: false, error: OFFLINE }
    const { data, error } = await sb.functions.invoke<T>('admin-ops', { body: { action, ...payload } })
    if (error || data === null) {
      const msg = await functionError(error)
      return { ok: false, error: msg ?? GENERIC }
    }
    return { ok: true, value: data }
  }

  return {
    overview: () => call<AdminOverview>('overview'),
    async pinStatus(playerIds) {
      const r = await call<{ statuses: Record<string, PinLockStatus> }>('pin_status', { player_ids: playerIds })
      return r.ok ? { ok: true, value: r.value.statuses } : r
    },
    async unlockPin(playerId) {
      const r = await call<{ ok: true }>('unlock_pin', { player_id: playerId })
      return r.ok ? { ok: true, value: undefined } : r
    },
    async addAdmin(playerId) {
      const r = await call<{ ok: true }>('add_admin', { player_id: playerId })
      return r.ok ? { ok: true, value: undefined } : r
    },
    async removeAdmin(playerId) {
      const r = await call<{ ok: true }>('remove_admin', { player_id: playerId })
      return r.ok ? { ok: true, value: undefined } : r
    },
    async listGroups(q) {
      const r = await call<{ groups: AdminGroup[] }>('list_groups', { q })
      return r.ok ? { ok: true, value: r.value.groups } : r
    },
    async renameGroup(groupId, name) {
      const r = await call<{ ok: true }>('group_rename', { group_id: groupId, name })
      return r.ok ? { ok: true, value: undefined } : r
    },
    async resetGroupCode(groupId) {
      const r = await call<{ ok: true; code: string }>('group_reset_code', { group_id: groupId })
      return r.ok ? { ok: true, value: r.value.code } : r
    },
    async makeGroupHost(groupId, playerId) {
      const r = await call<{ ok: true }>('group_make_host', { group_id: groupId, player_id: playerId })
      return r.ok ? { ok: true, value: undefined } : r
    },
    async removeGroupMember(groupId, playerId) {
      const r = await call<{ ok: true }>('group_remove_member', { group_id: groupId, player_id: playerId })
      return r.ok ? { ok: true, value: undefined } : r
    },
    async listMatches(status = 'all') {
      const r = await call<{ matches: AdminMatch[] }>('list_matches', { status })
      return r.ok ? { ok: true, value: r.value.matches } : r
    },
    async matchEvents(matchId) {
      const r = await call<{ events: AdminMatchEvent[] }>('match_events', { match_id: matchId })
      return r.ok ? { ok: true, value: r.value.events } : r
    },
    async voidMatch(matchId, reason) {
      const r = await call<{ ok: true }>('void_match', { match_id: matchId, reason })
      if (!r.ok) return r
      await overall.requestRecompute().catch(() => {})
      return { ok: true, value: undefined }
    },
    async recomputeRatings() {
      if (!navigator.onLine) return { ok: false, error: OFFLINE }
      try {
        await overall.requestRecompute()
        return { ok: true, value: undefined }
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : GENERIC }
      }
    },
    async listAudit() {
      const r = await call<{ logs: AdminAuditEntry[] }>('list_audit')
      return r.ok ? { ok: true, value: r.value.logs } : r
    },
    async resetQaSandbox() {
      const r = await call<{ ok: true; groupCode: string; matches: number }>('reset_qa_sandbox')
      if (!r.ok) return r
      await overall.requestRecompute().catch(() => {})
      return { ok: true, value: { groupCode: r.value.groupCode, matches: r.value.matches } }
    },
  }
}

export const adminOps: AdminOps = isDemoMode ? demoAdminOps : liveAdminOps()
