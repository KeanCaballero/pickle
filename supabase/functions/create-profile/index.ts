// POST { display_name, avatar, pin } → 201 { player_id }
// Anyone can create a profile. The app then signs in through `sign-in` and
// starts or joins a group. The Auth password is derived from the PIN with the
// server-only pepper (see _shared/pin.ts). Errors are deliberately generic.
// Secrets: PIN_PEPPER.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, hiddenEmail, isPin, json } from '../_shared/http.ts'
import { derivePassword } from '../_shared/pin.ts'

const BAD_INPUT = { error: 'Check your details and try again.' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const pepper = Deno.env.get('PIN_PEPPER')
  if (!pepper) {
    console.error('create-profile: PIN_PEPPER is not set')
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
  if (!name || name.length > 20 || !avatar || avatar.length > 8 || !isPin(body.pin)) {
    return json(req, 400, BAD_INPUT)
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const id = crypto.randomUUID()
  const { error: userError } = await admin.auth.admin.createUser({
    id,
    email: hiddenEmail(id),
    password: await derivePassword(pepper, id, body.pin),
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
