// POST { code } with the caller's session → 200 { group_id, name }
// Joins the group with that code (idempotent if already a member).
// 10 wrong codes per player per hour, then 429.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { normalizeCode } from '../_shared/codes.ts'
import {
  MAX_GROUPS_PER_PLAYER,
  MAX_MEMBERS_PER_GROUP,
  MAX_WRONG_CODES_PER_HOUR,
  callerId,
  groupCount,
} from '../_shared/groups.ts'
import { corsHeaders, json } from '../_shared/http.ts'

const WRONG = { error: "That code didn't work. Check it with your group." }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const me = await callerId(admin, req)
  if (!me) return json(req, 401, { error: 'Sign in first.' })

  const hourAgo = new Date(Date.now() - 3600_000).toISOString()
  const { count: wrong } = await admin
    .from('join_attempts')
    .select('player_id', { count: 'exact', head: true })
    .eq('player_id', me)
    .gt('at', hourAgo)
  if ((wrong ?? 0) >= MAX_WRONG_CODES_PER_HOUR) {
    return json(req, 429, { error: 'Too many wrong codes. Try again in an hour.' })
  }

  let code = ''
  try {
    const body = await req.json()
    code = typeof body.code === 'string' ? normalizeCode(body.code) : ''
  } catch {
    // wrong code below
  }
  const { data: found } = code
    ? await admin.from('group_codes').select('group_id, groups(name)').eq('code', code).maybeSingle()
    : { data: null }
  const row = found as { group_id: string; groups: { name: string } | null } | null
  if (!row) {
    await admin.from('join_attempts').insert({ player_id: me })
    return json(req, 403, WRONG)
  }
  const result = { group_id: row.group_id, name: row.groups?.name ?? '' }

  const { data: already } = await admin
    .from('group_members')
    .select('player_id')
    .eq('group_id', row.group_id)
    .eq('player_id', me)
    .maybeSingle()
  if (already) return json(req, 200, result)

  if ((await groupCount(admin, me)) >= MAX_GROUPS_PER_PLAYER) {
    return json(req, 409, { error: `You can be in up to ${MAX_GROUPS_PER_PLAYER} groups.` })
  }
  const { count: members } = await admin
    .from('group_members')
    .select('player_id', { count: 'exact', head: true })
    .eq('group_id', row.group_id)
  if ((members ?? 0) >= MAX_MEMBERS_PER_GROUP) {
    return json(req, 409, { error: 'This group is full.' })
  }

  const { error } = await admin.from('group_members').insert({ group_id: row.group_id, player_id: me, role: 'member' })
  if (error && error.code !== '23505') {
    console.error('join-group: insert failed', error.code)
    return json(req, 400, { error: 'Something went wrong. Try again.' })
  }
  return json(req, 200, result)
})
