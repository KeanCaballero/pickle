// POST { join_code } with the caller's session → { joined: true, admin: boolean }
// Puts the signed-in player into the group. The very first member becomes
// the group admin (so nobody has to run SQL to bootstrap the group).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { constantTimeEqual, corsHeaders, json } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const joinCode = Deno.env.get('JOIN_CODE')
  if (!joinCode) {
    console.error('join-group: JOIN_CODE is not set')
    return json(req, 500, { error: 'Joining is not available right now.' })
  }
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!jwt) return json(req, 401, { error: 'Sign in first.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: caller, error: authError } = await admin.auth.getUser(jwt)
  if (authError || !caller.user) return json(req, 401, { error: 'Sign in first.' })

  let code = ''
  try {
    const body = await req.json()
    code = typeof body.join_code === 'string' ? body.join_code.trim() : ''
  } catch {
    // generic refusal below
  }
  if (!code || !(await constantTimeEqual(code, joinCode))) {
    return json(req, 403, { error: "That code didn't work. Check it with your group." })
  }

  const result = await joinPlayer(admin, caller.user.id)
  if (!result) return json(req, 400, { error: 'Something went wrong. Try again.' })
  return json(req, 200, { joined: true, admin: result.admin })
})

/** Set joined_at (once) and make the first member the admin. */
async function joinPlayer(admin: ReturnType<typeof createClient>, playerId: string) {
  const { data: player, error } = await admin.from('players').select('joined_at').eq('id', playerId).maybeSingle()
  if (error || !player) {
    console.error('join-group: player lookup failed', error?.code)
    return null
  }
  if (!player.joined_at) {
    const { error: upd } = await admin.from('players').update({ joined_at: new Date().toISOString() }).eq('id', playerId)
    if (upd) {
      console.error('join-group: update failed', upd.code)
      return null
    }
  }
  const { count } = await admin.from('app_admins').select('player_id', { count: 'exact', head: true })
  if (count === 0) {
    await admin.from('app_admins').insert({ player_id: playerId })
    console.log('join-group: first member is now admin', playerId)
    return { admin: true }
  }
  const { data: isAdmin } = await admin.from('app_admins').select('player_id').eq('player_id', playerId).maybeSingle()
  return { admin: !!isAdmin }
}
