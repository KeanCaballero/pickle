// POST { player_id, pin } → 200 { access_token, refresh_token }
//                          | 400 { error, tries_left } | 423 { error, retry_after_sec }
// The only way the app signs in. Each try is reserved atomically in SQL
// (public.reserve_pin_attempt) BEFORE the PIN is checked: 5 wrong PINs in a
// row lock the profile for 15 minutes on every device. A correct PIN clears
// the count. The Auth password is derived from the PIN with a server-only
// pepper (see _shared/pin.ts), so Auth can't be guessed against directly.
// Secrets: PIN_PEPPER. SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY
// are provided by the platform.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, hiddenEmail, isPin, json } from '../_shared/http.ts'
import { LOCK_AFTER, derivePassword, lockedMessage, triesLeft } from '../_shared/pin.ts'

const WRONG = "PIN didn't match. Try again."
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const opts = { auth: { persistSession: false, autoRefreshToken: false } }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const pepper = Deno.env.get('PIN_PEPPER')
  if (!pepper) {
    console.error('sign-in: PIN_PEPPER is not set')
    return json(req, 500, { error: 'Signing in is not available right now.' })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json(req, 400, { error: WRONG })
  }
  const playerId = typeof body.player_id === 'string' ? body.player_id : ''
  if (!UUID.test(playerId) || !isPin(body.pin)) return json(req, 400, { error: WRONG })

  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, opts)

  const { data, error } = await admin.rpc('reserve_pin_attempt', { p_player: playerId })
  const slot = (data as { allowed: boolean; retry_after_sec: number; failures: number }[] | null)?.[0]
  if (error || !slot) {
    // 23503 = no such player: answer like a wrong PIN.
    if (error?.code !== '23503') console.error('sign-in: reserve failed', error?.code)
    return json(req, 400, { error: WRONG })
  }
  if (!slot.allowed) {
    return json(req, 423, { error: lockedMessage(slot.retry_after_sec), retry_after_sec: slot.retry_after_sec })
  }

  const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, opts)
  const { data: auth, error: authError } = await anon.auth.signInWithPassword({
    email: hiddenEmail(playerId),
    password: await derivePassword(pepper, playerId, body.pin),
  })
  if (authError || !auth.session) {
    if (authError?.status === 429) {
      console.error('sign-in: Auth rate limit hit')
      return json(req, 429, { error: 'Too many sign-ins right now. Wait a minute, then try again.' })
    }
    if (slot.failures >= LOCK_AFTER) {
      return json(req, 423, { error: lockedMessage(15 * 60), retry_after_sec: 15 * 60 })
    }
    return json(req, 400, { error: WRONG, tries_left: triesLeft(slot.failures) })
  }

  await admin.rpc('clear_pin_attempts', { p_player: playerId })
  return json(req, 200, { access_token: auth.session.access_token, refresh_token: auth.session.refresh_token })
})
