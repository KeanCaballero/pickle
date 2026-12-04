// POST { display_name, avatar, pin, join_code? } → { player_id, joined }
// Creates the auth user (id = player id, hidden email, PIN as password) and the
// players row. Anyone can create a profile; group data stays hidden until the
// player joins (here with an optional code, or later via join-group).
// A wrong optional code doesn't block sign-up: the profile is created and
// `joined` comes back false. Errors are deliberately generic.
// Secrets: JOIN_CODE. SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are provided by
// the platform and never leave the server.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { constantTimeEqual, corsHeaders, hiddenEmail, isPin, json } from '../_shared/http.ts'

const BAD_INPUT = { error: 'Check your details and try again.' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const joinCode = Deno.env.get('JOIN_CODE') ?? ''

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json(req, 400, BAD_INPUT)
  }
  const name = typeof body.display_name === 'string' ? body.display_name.trim() : ''
  const avatar = typeof body.avatar === 'string' ? body.avatar : ''
  const pin = body.pin
  const code = typeof body.join_code === 'string' ? body.join_code.trim() : ''

  if (!name || name.length > 20 || !avatar || avatar.length > 8 || !isPin(pin)) {
    return json(req, 400, BAD_INPUT)
  }
  const joins = !!code && !!joinCode && (await constantTimeEqual(code, joinCode))

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const id = crypto.randomUUID()
  const { error: userError } = await admin.auth.admin.createUser({
    id,
    email: hiddenEmail(id),
    password: pin,
    email_confirm: true,
  })
  if (userError) {
    console.error('create-profile: createUser failed', userError.status, userError.code)
    return json(req, 400, BAD_INPUT)
  }

  const { error: rowError } = await admin
    .from('players')
    .insert({ id, display_name: name, avatar, joined_at: joins ? new Date().toISOString() : null })
  if (rowError) {
    console.error('create-profile: players insert failed', rowError.code)
    await admin.auth.admin.deleteUser(id) // don't leave an orphan login behind
    return json(req, 400, BAD_INPUT)
  }

  if (joins) {
    // First member of the group becomes its admin.
    const { count } = await admin.from('app_admins').select('player_id', { count: 'exact', head: true })
    if (count === 0) await admin.from('app_admins').insert({ player_id: id })
  }

  return json(req, 201, { player_id: id, joined: joins })
})
