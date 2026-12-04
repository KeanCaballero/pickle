// POST { name } with the caller's session → 201 { group_id, code }
// Starts a group; the caller becomes its host and gets the code to share.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { newCode } from '../_shared/codes.ts'
import { MAX_GROUPS_PER_PLAYER, callerId, groupCount, validGroupName } from '../_shared/groups.ts'
import { corsHeaders, json } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const me = await callerId(admin, req)
  if (!me) return json(req, 401, { error: 'Sign in first.' })

  let name: unknown
  try {
    name = (await req.json()).name
  } catch {
    // validated below
  }
  if (!validGroupName(name)) return json(req, 400, { error: 'Give your group a name (up to 30 characters).' })
  if ((await groupCount(admin, me)) >= MAX_GROUPS_PER_PLAYER) {
    return json(req, 409, { error: `You can be in up to ${MAX_GROUPS_PER_PLAYER} groups.` })
  }

  const { data: group, error } = await admin.from('groups').insert({ name: name.trim(), created_by: me }).select('id').single()
  if (error || !group) {
    console.error('create-group: insert failed', error?.code)
    return json(req, 400, { error: 'Something went wrong. Try again.' })
  }
  const fail = async (what: string, code?: string) => {
    console.error(`create-group: ${what} failed`, code)
    await admin.from('groups').delete().eq('id', group.id) // cascades
    return json(req, 400, { error: 'Something went wrong. Try again.' })
  }

  const { error: memberError } = await admin.from('group_members').insert({ group_id: group.id, player_id: me, role: 'host' })
  if (memberError) return fail('member insert', memberError.code)

  for (let i = 0; i < 5; i++) {
    const code = newCode()
    const { error: codeError } = await admin.from('group_codes').insert({ group_id: group.id, code })
    if (!codeError) return json(req, 201, { group_id: group.id, code })
    if (codeError.code !== '23505') return fail('code insert', codeError.code)
  }
  return fail('code generation', 'clashes')
})
