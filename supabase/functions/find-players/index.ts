// POST { q } → { players: [{ id, display_name, avatar, groups: string[] }] }
// Sign-in search on a new device: name contains `q` (2–20 chars), max 10.
// Group names help tell two players with the same name apart. Only public
// profile fields; the PIN lock in sign-in protects the accounts.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, json } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  let q = ''
  try {
    const body = await req.json()
    q = typeof body.q === 'string' ? body.q.trim() : ''
  } catch {
    // empty query → empty result
  }
  if (q.length < 2 || q.length > 20) return json(req, 200, { players: [] })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
  const { data: players, error } = await admin
    .from('players')
    .select('id,display_name,avatar')
    .ilike('display_name', pattern)
    .order('display_name')
    .limit(10)
  if (error) {
    console.error('find-players: select failed', error.code)
    return json(req, 500, { error: 'Search is not available right now.' })
  }
  const ids = (players ?? []).map((p) => p.id)
  const groupsOf = new Map<string, string[]>()
  if (ids.length) {
    const { data: rows } = await admin.from('group_members').select('player_id, groups(name)').in('player_id', ids)
    for (const r of (rows ?? []) as unknown as { player_id: string; groups: { name: string } | null }[]) {
      if (r.groups) groupsOf.set(r.player_id, [...(groupsOf.get(r.player_id) ?? []), r.groups.name])
    }
  }
  return json(req, 200, {
    players: (players ?? []).map((p) => ({ ...p, groups: (groupsOf.get(p.id) ?? []).sort() })),
  })
})
