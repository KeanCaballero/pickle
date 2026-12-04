// POST { display_name, avatar, pin, join_code } → { player_id }
// Creates the auth user (id = player id, hidden email, PIN as password) and the
// players row, after checking the group join code. Errors are deliberately
// generic: they never say whether a name or code exists.
// Secrets: JOIN_CODE (required). SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are
// provided by the platform and never leave the server.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { constantTimeEqual, corsHeaders, hiddenEmail, isPin, json } from '../_shared/http.ts'

const BAD_INPUT = { error: 'Check your details and try again.' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const joinCode = Deno.env.get('JOIN_CODE')
  if (!joinCode) {
    console.error('create-profile: JOIN_CODE is not set')
    return json(req, 500, { error: 'Sign-up is not available right now.' })
  }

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

  if (!name || name.length > 20 || !avatar || avatar.length > 8 || !isPin(pin) || !code) {
    return json(req, 400, BAD_INPUT)
  }
  if (!(await constantTimeEqual(code, joinCode))) {
    return json(req, 403, { error: "That join code didn't work." })
  }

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

  const { error: rowError } = await admin.from('players').insert({ id, display_name: name, avatar })
  if (rowError) {
    console.error('create-profile: players insert failed', rowError.code)
    await admin.auth.admin.deleteUser(id) // don't leave an orphan login behind
    return json(req, 400, BAD_INPUT)
  }

  return json(req, 201, { player_id: id })
})
