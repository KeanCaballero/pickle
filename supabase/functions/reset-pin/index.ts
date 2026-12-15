// POST { player_id, new_pin } with the caller's session → 204
// Admins only (public.app_admins). Sets the player's PIN: their Auth password
// becomes the peppered PIN (see _shared/pin.ts), and any PIN lock is cleared.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, isPin, json } from '../_shared/http.ts'
import { derivePassword } from '../_shared/pin.ts'

const DENIED = { error: "You can't reset PINs." }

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
    return json(req, 400, { error: 'Check the PIN and try again.' })
  }
  const playerId = typeof body.player_id === 'string' ? body.player_id : ''
  if (!/^[0-9a-f-]{36}$/i.test(playerId) || !isPin(body.new_pin)) {
    return json(req, 400, { error: 'Check the PIN and try again.' })
  }

  const pepper = Deno.env.get('PIN_PEPPER')
  if (!pepper) {
    console.error('reset-pin: PIN_PEPPER is not set')
    return json(req, 500, { error: 'Not available right now.' })
  }
  const { error } = await admin.auth.admin.updateUserById(playerId, {
    password: await derivePassword(pepper, playerId, body.new_pin),
  })
  if (error) {
    console.error('reset-pin: updateUserById failed', error.status, error.code)
    return json(req, 400, { error: 'Check the PIN and try again.' })
  }
  await admin.rpc('clear_pin_attempts', { p_player: playerId })
  try {
    await admin.from('admin_audit_logs').insert({
      admin_id: caller.user.id,
      action: 'reset_pin',
      target_type: 'player',
      target_id: playerId,
      details: {},
    })
  } catch {
    // best-effort audit logging
  }
  console.log('reset-pin: admin', caller.user.id, 'reset PIN for', playerId)
  return new Response(null, { status: 204, headers: corsHeaders(req) })
})
