// Limits and helpers shared by the group Edge Functions.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const MAX_GROUPS_PER_PLAYER = 20
export const MAX_MEMBERS_PER_GROUP = 100
export const MAX_WRONG_CODES_PER_HOUR = 10

export const validGroupName = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= 30

/** The signed-in caller's player id, or null. */
export async function callerId(admin: SupabaseClient, req: Request): Promise<string | null> {
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!jwt) return null
  const { data, error } = await admin.auth.getUser(jwt)
  return error || !data.user ? null : data.user.id
}

export async function groupCount(admin: SupabaseClient, playerId: string): Promise<number> {
  const { count } = await admin.from('group_members').select('group_id', { count: 'exact', head: true }).eq('player_id', playerId)
  return count ?? 0
}
