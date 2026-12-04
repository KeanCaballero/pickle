// POST { join_code } → { players: [{ id, display_name, avatar, created_at }] }
// Lets a new device show "Who's playing?" before anyone signs in. Only the
// public profile fields, only with the group join code. The device never
// stores the code.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { constantTimeEqual, corsHeaders, json } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const joinCode = Deno.env.get('JOIN_CODE')
  if (!joinCode) {
    console.error('list-profiles: JOIN_CODE is not set')
    return json(req, 500, { error: 'Not available right now.' })
  }
  let code = ''
  try {
    const body = await req.json()
    code = typeof body.join_code === 'string' ? body.join_code.trim() : ''
  } catch {
    // fall through to the generic refusal
  }
  if (!code || !(await constantTimeEqual(code, joinCode))) {
    return json(req, 403, { error: "That join code didn't work." })
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await admin.from('players').select('id,display_name,avatar,created_at,joined_at').not('joined_at', 'is', null).order('display_name')
  if (error) {
    console.error('list-profiles: select failed', error.code)
    return json(req, 500, { error: 'Not available right now.' })
  }
  return json(req, 200, { players: data })
})
