// POST { player_id, display_name, avatar } with the caller's session → 200 { ok: true }
// Admins only (public.app_admins). Changes a player's name and avatar. The
// player's id — and so their matches and ratings — never changes.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, json } from '../_shared/http.ts'

const DENIED = { error: "You can't edit players." }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!jwt) return json(req, 401, DENIED)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: caller, error: authError } = await admin.auth.getUser(jwt)
  if (authError || !caller.user) return json(req, 401, DENIED)

  const { data: isAdmin } = await admin.from('app_admins').select('player_id').eq('player_id', caller.user.id).maybeSingle()
  if (!isAdmin) return json(req, 403, DENIED)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json(req, 400, { error: 'Check the name and avatar.' })
  }
  const playerId = typeof body.player_id === 'string' ? body.player_id : ''
  const name = typeof body.display_name === 'string' ? body.display_name.trim() : ''
  const avatar = typeof body.avatar === 'string' ? body.avatar : ''
  // Same limits as create-profile and the players table.
  if (!/^[0-9a-f-]{36}$/i.test(playerId) || !name || name.length > 20 || !avatar || avatar.length > 8) {
    return json(req, 400, { error: 'Check the name and avatar.' })
  }

  const { data, error } = await admin.from('players').update({ display_name: name, avatar }).eq('id', playerId).select('id')
  if (error) {
    console.error('admin-edit-player: update failed', error.code)
    return json(req, 400, { error: 'Check the name and avatar.' })
  }
  if (!data?.length) return json(req, 404, { error: 'No player with that id.' })
  try {
    await admin.from('admin_audit_logs').insert({
      admin_id: caller.user.id,
      action: 'edit_player',
      target_type: 'player',
      target_id: playerId,
      details: { display_name: name, avatar },
    })
  } catch {
    // best-effort audit logging
  }
  console.log('admin-edit-player: admin', caller.user.id, 'edited', playerId)
  return json(req, 200, { ok: true })
})
