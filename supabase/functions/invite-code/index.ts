// POST with the caller's session → { join_code }
// Members only: lets anyone already in the group share the code.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, json } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const joinCode = Deno.env.get('JOIN_CODE')
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!joinCode || !jwt) return json(req, 403, { error: 'Join the group to see its code.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: caller } = await admin.auth.getUser(jwt)
  if (!caller?.user) return json(req, 403, { error: 'Join the group to see its code.' })
  const { data: me } = await admin.from('players').select('joined_at').eq('id', caller.user.id).maybeSingle()
  if (!me?.joined_at) return json(req, 403, { error: 'Join the group to see its code.' })

  return json(req, 200, { join_code: joinCode })
})
