// Node-side helpers for the E2E tests. Uses the service-role key from
// .env.e2e.local (loaded by playwright.config.ts). Never imported by src/.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export function e2eCreds(): { url: string; anonKey: string; serviceKey: string } | null {
  const url = process.env.VITE_SUPABASE_URL
  const anonKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  return url && anonKey && serviceKey ? { url, anonKey, serviceKey } : null
}

let admin: SupabaseClient | undefined
export function adminClient(): SupabaseClient {
  const c = e2eCreds()
  if (!c) throw new Error('not run — no backend credentials')
  admin ??= createClient(c.url, c.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  return admin
}

const randomPin = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')

/** A throwaway profile through the real create-profile function. Returns its id. */
export async function createTestPlayer(name: string, pin = randomPin()): Promise<string> {
  const c = e2eCreds()!
  const res = await fetch(`${c.url}/functions/v1/create-profile`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: c.anonKey, authorization: `Bearer ${c.anonKey}` },
    body: JSON.stringify({ display_name: name, avatar: '🧪', pin }),
  })
  const body = (await res.json()) as { player_id?: string; error?: string }
  if (!res.ok || !body.player_id) throw new Error(`create-profile ${res.status}: ${body.error}`)
  return body.player_id
}

async function must<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(`${what}: ${error.message}`)
  return data as T
}

/** Deletes these players and everything they made: groups, matches, events, ratings, Auth users. */
export async function cleanupPlayers(ids: string[]): Promise<void> {
  if (!ids.length) return
  const db = adminClient()
  const groups = await must(db.from('groups').select('id').in('created_by', ids), 'groups')
  const groupIds = groups.map((g: { id: string }) => g.id)
  const made = await must(db.from('matches').select('id').in('created_by', ids), 'matches by creator')
  const inGroups = groupIds.length ? await must(db.from('matches').select('id').in('group_id', groupIds), 'matches by group') : []
  const played = await must(db.from('match_players').select('match_id').in('player_id', ids), 'rostered matches')
  const matchIds = [...new Set([
    ...made.map((m: { id: string }) => m.id),
    ...inGroups.map((m: { id: string }) => m.id),
    ...played.map((r: { match_id: string }) => r.match_id),
  ])]
  if (matchIds.length) {
    for (const table of ['match_rating_changes', 'match_events', 'match_players', 'matches'] as const) {
      await must(db.from(table).delete().in(table === 'matches' ? 'id' : 'match_id', matchIds), `delete ${table}`)
    }
  }
  if (groupIds.length) await must(db.from('groups').delete().in('id', groupIds), 'delete groups')
  for (const id of ids) {
    const { error } = await db.auth.admin.deleteUser(id)
    if (error && error.status !== 404) throw new Error(`delete user ${id}: ${error.message}`)
  }
}

/** Exactly the names the tests make: `E2E <base36 run id> <A|B|X>` — never a real player's name. */
export const isTestPlayerName = (name: string) => /^E2E [0-9a-z]{6,12} [ABX]$/.test(name)

/** Removes test players left by a crashed run more than an hour ago. */
export async function sweepStale(): Promise<number> {
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
  const rows = await must(
    adminClient().from('players').select('id, display_name').like('display_name', 'E2E %').lt('created_at', hourAgo),
    'stale players',
  )
  const stale = rows.filter((p: { display_name: string }) => isTestPlayerName(p.display_name))
  await cleanupPlayers(stale.map((p: { id: string }) => p.id))
  return stale.length
}

export async function remainingPlayers(prefix: string): Promise<number> {
  const rows = await must(adminClient().from('players').select('id').like('display_name', `${prefix}%`), 'remaining')
  return rows.length
}
