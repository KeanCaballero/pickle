// POST { group_id, action, name?, player_id? } with the caller's session
//   → 200 { ok: true, code? }
// actions: rename | reset_code | remove_member | make_host (host only), leave (anyone).
// A group always keeps a host while it has members: the last host can't
// leave or be removed until they make someone else host.
// Removing or leaving never deletes past matches.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { newCode } from '../_shared/codes.ts'
import { callerId, validGroupName } from '../_shared/groups.ts'
import { corsHeaders, json } from '../_shared/http.ts'

const LAST_HOST = { error: 'Make someone else host first.' }
const NOT_HOST = { error: 'Only the host can do that.' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const me = await callerId(admin, req)
  if (!me) return json(req, 401, { error: 'Sign in first.' })

  let body: Record<string, unknown> = {}
  try {
    body = await req.json()
  } catch {
    // validated below
  }
  const groupId = typeof body.group_id === 'string' ? body.group_id : ''
  const action = body.action
  const target = typeof body.player_id === 'string' ? body.player_id : ''

  const { data: members, error } = await admin.from('group_members').select('player_id, role').eq('group_id', groupId)
  if (error || !members) return json(req, 400, { error: 'Something went wrong. Try again.' })
  const mine = members.find((m) => m.player_id === me)
  if (!mine) return json(req, 403, { error: "You're not in this group." })
  const hosts = members.filter((m) => m.role === 'host')
  const isLastHost = (pid: string) => hosts.length === 1 && hosts[0]!.player_id === pid && members.length > 1

  const done = (extra: Record<string, unknown> = {}) => json(req, 200, { ok: true, ...extra })
  const check = (e: { code?: string } | null, what: string) => {
    if (e) console.error(`manage-group: ${what} failed`, e.code)
    return e ? json(req, 400, { error: 'Something went wrong. Try again.' }) : null
  }

  if (action === 'leave') {
    if (mine.role === 'host' && isLastHost(me)) return json(req, 409, LAST_HOST)
    const { error: e } = await admin.from('group_members').delete().eq('group_id', groupId).eq('player_id', me)
    return check(e, 'leave') ?? done()
  }

  if (mine.role !== 'host') return json(req, 403, NOT_HOST)

  switch (action) {
    case 'rename': {
      if (!validGroupName(body.name)) return json(req, 400, { error: 'Give your group a name (up to 30 characters).' })
      const { error: e } = await admin.from('groups').update({ name: body.name.trim() }).eq('id', groupId)
      return check(e, 'rename') ?? done()
    }
    case 'reset_code': {
      for (let i = 0; i < 5; i++) {
        const code = newCode()
        const { error: e } = await admin
          .from('group_codes')
          .update({ code, updated_at: new Date().toISOString() })
          .eq('group_id', groupId)
        if (!e) return done({ code })
        if (e.code !== '23505') return check(e, 'reset_code')!
      }
      return json(req, 400, { error: 'Something went wrong. Try again.' })
    }
    case 'remove_member': {
      const t = members.find((m) => m.player_id === target)
      if (!t) return json(req, 404, { error: "That player isn't in this group." })
      if (t.role === 'host' && isLastHost(target)) return json(req, 409, LAST_HOST)
      const { error: e } = await admin.from('group_members').delete().eq('group_id', groupId).eq('player_id', target)
      return check(e, 'remove_member') ?? done()
    }
    case 'make_host': {
      if (!members.some((m) => m.player_id === target)) return json(req, 404, { error: "That player isn't in this group." })
      const { error: e } = await admin.from('group_members').update({ role: 'host' }).eq('group_id', groupId).eq('player_id', target)
      return check(e, 'make_host') ?? done()
    }
    default:
      return json(req, 400, { error: 'Unknown action.' })
  }
})
