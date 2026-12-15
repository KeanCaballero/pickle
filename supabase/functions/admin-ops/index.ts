// Admin Operations Edge Function (M19) — Admins only (public.app_admins).
// Actions: overview, pin_status, unlock_pin, add_admin, remove_admin,
//          list_groups, group_rename, group_reset_code, group_make_host, group_remove_member,
//          list_matches, match_events, void_match, list_audit, reset_qa_sandbox.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { newCode } from '../_shared/codes.ts'
import { validGroupName } from '../_shared/groups.ts'
import { corsHeaders, hiddenEmail, json } from '../_shared/http.ts'
import { derivePassword } from '../_shared/pin.ts'

const DENIED = { error: 'Admin access required.' }
const UUID_RE = /^[0-9a-f-]{36}$/i

async function audit(
  admin: SupabaseClient,
  adminId: string,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, unknown> = {},
) {
  try {
    await admin.from('admin_audit_logs').insert({
      admin_id: adminId,
      action,
      target_type: targetType,
      target_id: targetId,
      details,
    })
  } catch {
    // audit logging is best-effort
  }
}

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

  const callerId = caller.user.id
  const { data: isAdmin } = await admin.from('app_admins').select('player_id').eq('player_id', callerId).maybeSingle()
  if (!isAdmin) return json(req, 403, DENIED)

  let body: Record<string, unknown> = {}
  try {
    body = await req.json()
  } catch {
    return json(req, 400, { error: 'Invalid request body.' })
  }

  const action = typeof body.action === 'string' ? body.action : ''

  switch (action) {
    case 'overview': {
      const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString()
      const nowIso = new Date().toISOString()
      const [playersRes, groupsRes, matchesRes, subsRes, locksRes, ratingRes, adminsRes] = await Promise.all([
        admin.from('players').select('id', { count: 'exact', head: true }),
        admin.from('groups').select('id', { count: 'exact', head: true }),
        admin.from('matches').select('id', { count: 'exact', head: true }).gte('created_at', weekAgo),
        admin.from('push_subscriptions').select('endpoint', { count: 'exact', head: true }),
        admin.from('pin_attempts').select('player_id', { count: 'exact', head: true }).gt('locked_until', nowIso),
        admin.from('rating_runs').select('watermark').eq('id', 1).maybeSingle(),
        admin.from('app_admins').select('player_id, created_at, players(display_name, avatar)').order('created_at'),
      ])
      const admins = ((adminsRes.data ?? []) as unknown as {
        player_id: string
        created_at: string
        players: { display_name: string; avatar: string } | null
      }[]).map((a) => ({
        player_id: a.player_id,
        display_name: a.players?.display_name ?? 'Admin',
        avatar: a.players?.avatar ?? '?',
        created_at: a.created_at,
      }))
      return json(req, 200, {
        players: playersRes.count ?? 0,
        groups: groupsRes.count ?? 0,
        matchesLast7d: matchesRes.count ?? 0,
        pushSubscriptions: subsRes.count ?? 0,
        lockedPins: locksRes.count ?? 0,
        lastRatingRun: ratingRes.data?.watermark ?? null,
        admins,
      })
    }

    case 'pin_status': {
      const ids = Array.isArray(body.player_ids)
        ? body.player_ids.filter((id): id is string => typeof id === 'string' && UUID_RE.test(id)).slice(0, 50)
        : []
      if (!ids.length) return json(req, 200, { statuses: {} })
      const { data } = await admin.from('pin_attempts').select('player_id, failures, locked_until').in('player_id', ids)
      const nowMs = Date.now()
      const statuses: Record<string, { failures: number; locked_until: string | null; is_locked: boolean }> = {}
      for (const row of data ?? []) {
        const isLocked = !!row.locked_until && Date.parse(row.locked_until) > nowMs
        statuses[row.player_id] = { failures: row.failures, locked_until: row.locked_until, is_locked: isLocked }
      }
      return json(req, 200, { statuses })
    }

    case 'unlock_pin': {
      const playerId = typeof body.player_id === 'string' ? body.player_id : ''
      if (!UUID_RE.test(playerId)) return json(req, 400, { error: 'Valid player_id required.' })
      const { error } = await admin.rpc('clear_pin_attempts', { p_player: playerId })
      if (error) return json(req, 400, { error: "Couldn't unlock PIN attempts." })
      await audit(admin, callerId, 'unlock_pin', 'player', playerId)
      return json(req, 200, { ok: true })
    }

    case 'add_admin': {
      const playerId = typeof body.player_id === 'string' ? body.player_id : ''
      if (!UUID_RE.test(playerId)) return json(req, 400, { error: 'Valid player_id required.' })
      const { data: p } = await admin.from('players').select('id, display_name').eq('id', playerId).maybeSingle()
      if (!p) return json(req, 404, { error: 'Player not found.' })
      const { error } = await admin.from('app_admins').upsert({ player_id: playerId }, { onConflict: 'player_id' })
      if (error) return json(req, 400, { error: "Couldn't grant admin access." })
      await audit(admin, callerId, 'add_admin', 'player', playerId, { display_name: p.display_name })
      return json(req, 200, { ok: true })
    }

    case 'remove_admin': {
      const playerId = typeof body.player_id === 'string' ? body.player_id : ''
      if (!UUID_RE.test(playerId)) return json(req, 400, { error: 'Valid player_id required.' })
      const { count } = await admin.from('app_admins').select('player_id', { count: 'exact', head: true })
      if ((count ?? 0) <= 1) return json(req, 409, { error: 'At least one admin must remain.' })
      const { error } = await admin.from('app_admins').delete().eq('player_id', playerId)
      if (error) return json(req, 400, { error: "Couldn't remove admin access." })
      await audit(admin, callerId, 'remove_admin', 'player', playerId)
      return json(req, 200, { ok: true })
    }

    case 'list_groups': {
      const q = typeof body.q === 'string' ? body.q.trim() : ''
      let groupsQuery = admin.from('groups').select('id, name, created_at').order('created_at', { ascending: false }).limit(30)
      if (q) {
        const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`)
        const { data: byCode } = await admin.from('group_codes').select('group_id').ilike('code', `%${escaped}%`)
        const codeGroupIds = (byCode ?? []).map((r) => r.group_id)
        if (codeGroupIds.length) {
          groupsQuery = admin
            .from('groups')
            .select('id, name, created_at')
            .or(`name.ilike.%${escaped}%,id.in.(${codeGroupIds.join(',')})`)
            .order('created_at', { ascending: false })
            .limit(30)
        } else {
          groupsQuery = groupsQuery.ilike('name', `%${escaped}%`)
        }
      }
      const { data: groups, error } = await groupsQuery
      if (error) return json(req, 400, { error: "Couldn't load groups." })
      const ids = (groups ?? []).map((g) => g.id)
      if (!ids.length) return json(req, 200, { groups: [] })
      const [codesRes, membersRes] = await Promise.all([
        admin.from('group_codes').select('group_id, code').in('group_id', ids),
        admin.from('group_members').select('group_id, player_id, role, joined_at, players(display_name, avatar)').in('group_id', ids),
      ])
      const codeByGroup = new Map((codesRes.data ?? []).map((c) => [c.group_id, c.code]))
      const membersByGroup = new Map<string, { player_id: string; role: string; display_name: string; avatar: string }[]>()
      for (const m of (membersRes.data ?? []) as unknown as {
        group_id: string
        player_id: string
        role: string
        players: { display_name: string; avatar: string } | null
      }[]) {
        const list = membersByGroup.get(m.group_id) ?? []
        list.push({
          player_id: m.player_id,
          role: m.role,
          display_name: m.players?.display_name ?? 'Player',
          avatar: m.players?.avatar ?? '?',
        })
        membersByGroup.set(m.group_id, list)
      }
      return json(req, 200, {
        groups: (groups ?? []).map((g) => ({
          id: g.id,
          name: g.name,
          created_at: g.created_at,
          code: codeByGroup.get(g.id) ?? null,
          members: (membersByGroup.get(g.id) ?? []).sort((a, b) => (a.role === b.role ? a.display_name.localeCompare(b.display_name) : a.role === 'host' ? -1 : 1)),
        })),
      })
    }

    case 'group_rename': {
      const groupId = typeof body.group_id === 'string' ? body.group_id : ''
      if (!UUID_RE.test(groupId) || !validGroupName(body.name)) return json(req, 400, { error: 'Group names are 1 to 30 characters.' })
      const name = (body.name as string).trim()
      const { error } = await admin.from('groups').update({ name }).eq('id', groupId)
      if (error) return json(req, 400, { error: "Couldn't rename group." })
      await audit(admin, callerId, 'group_rename', 'group', groupId, { name })
      return json(req, 200, { ok: true })
    }

    case 'group_reset_code': {
      const groupId = typeof body.group_id === 'string' ? body.group_id : ''
      if (!UUID_RE.test(groupId)) return json(req, 400, { error: 'Valid group_id required.' })
      for (let i = 0; i < 5; i++) {
        const code = newCode()
        const { error } = await admin.from('group_codes').update({ code, updated_at: new Date().toISOString() }).eq('group_id', groupId)
        if (!error) {
          await audit(admin, callerId, 'group_reset_code', 'group', groupId, { code })
          return json(req, 200, { ok: true, code })
        }
        if (error.code !== '23505') return json(req, 400, { error: "Couldn't reset group code." })
      }
      return json(req, 400, { error: "Couldn't reset group code." })
    }

    case 'group_make_host': {
      const groupId = typeof body.group_id === 'string' ? body.group_id : ''
      const playerId = typeof body.player_id === 'string' ? body.player_id : ''
      if (!UUID_RE.test(groupId) || !UUID_RE.test(playerId)) return json(req, 400, { error: 'Invalid parameters.' })
      const { error } = await admin.from('group_members').update({ role: 'host' }).eq('group_id', groupId).eq('player_id', playerId)
      if (error) return json(req, 400, { error: "Couldn't make player host." })
      await audit(admin, callerId, 'group_make_host', 'group', groupId, { player_id: playerId })
      return json(req, 200, { ok: true })
    }

    case 'group_remove_member': {
      const groupId = typeof body.group_id === 'string' ? body.group_id : ''
      const playerId = typeof body.player_id === 'string' ? body.player_id : ''
      if (!UUID_RE.test(groupId) || !UUID_RE.test(playerId)) return json(req, 400, { error: 'Invalid parameters.' })
      const { data: members } = await admin.from('group_members').select('player_id, role').eq('group_id', groupId)
      const hosts = (members ?? []).filter((m) => m.role === 'host')
      if (hosts.length === 1 && hosts[0]!.player_id === playerId && (members?.length ?? 0) > 1) {
        return json(req, 409, { error: 'Make someone else host before removing the last host.' })
      }
      const { error } = await admin.from('group_members').delete().eq('group_id', groupId).eq('player_id', playerId)
      if (error) return json(req, 400, { error: "Couldn't remove member." })
      await audit(admin, callerId, 'group_remove_member', 'group', groupId, { player_id: playerId })
      return json(req, 200, { ok: true })
    }

    case 'list_matches': {
      const statusFilter = body.status === 'active' || body.status === 'completed' ? body.status : 'all'
      let query = admin
        .from('matches')
        .select('id, number, group_id, format, status, score_a, score_b, winner, created_at, finished_at, groups(name)')
        .order('created_at', { ascending: false })
        .limit(30)
      if (statusFilter !== 'all') query = query.eq('status', statusFilter)
      const { data: matches, error } = await query
      if (error) return json(req, 400, { error: "Couldn't load matches." })
      const ids = (matches ?? []).map((m) => m.id)
      if (!ids.length) return json(req, 200, { matches: [] })
      const [rosterRes, eventsRes] = await Promise.all([
        admin.from('match_players').select('match_id, player_id, team, position, players(display_name, avatar)').in('match_id', ids),
        admin.from('match_events').select('match_id').in('match_id', ids),
      ])
      const eventCounts = new Map<string, number>()
      for (const e of eventsRes.data ?? []) eventCounts.set(e.match_id, (eventCounts.get(e.match_id) ?? 0) + 1)
      const rosterByMatch = new Map<string, { player_id: string; team: string; display_name: string }[]>()
      for (const r of (rosterRes.data ?? []) as unknown as {
        match_id: string
        player_id: string
        team: string
        players: { display_name: string } | null
      }[]) {
        const list = rosterByMatch.get(r.match_id) ?? []
        list.push({ player_id: r.player_id, team: r.team, display_name: r.players?.display_name ?? '?' })
        rosterByMatch.set(r.match_id, list)
      }
      return json(req, 200, {
        matches: (matches ?? []).map((m) => ({
          id: m.id,
          number: m.number,
          group_id: m.group_id,
          group_name: ((m as unknown as { groups: { name: string } | null }).groups)?.name ?? '',
          format: m.format,
          status: m.status,
          score_a: m.score_a,
          score_b: m.score_b,
          winner: m.winner,
          created_at: m.created_at,
          finished_at: m.finished_at,
          event_count: eventCounts.get(m.id) ?? 0,
          roster: rosterByMatch.get(m.id) ?? [],
        })),
      })
    }

    case 'match_events': {
      const matchId = typeof body.match_id === 'string' ? body.match_id : ''
      if (!UUID_RE.test(matchId)) return json(req, 400, { error: 'Valid match_id required.' })
      const { data, error } = await admin
        .from('match_events')
        .select('event_id, seq, type, device_id, user_id, data, created_at')
        .eq('match_id', matchId)
        .order('seq', { ascending: true })
      if (error) return json(req, 400, { error: "Couldn't load match events." })
      return json(req, 200, { events: data ?? [] })
    }

    case 'void_match': {
      const matchId = typeof body.match_id === 'string' ? body.match_id : ''
      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : ''
      if (!UUID_RE.test(matchId)) return json(req, 400, { error: 'Valid match_id required.' })
      const { data: match } = await admin.from('matches').select('*').eq('id', matchId).maybeSingle()
      if (!match) return json(req, 404, { error: 'Match not found.' })
      const { data: roster } = await admin.from('match_players').select('player_id, team').eq('match_id', matchId)
      const { error } = await admin.from('matches').delete().eq('id', matchId)
      if (error) return json(req, 400, { error: "Couldn't void match." })
      await audit(admin, callerId, 'void_match', 'match', matchId, {
        reason: reason || null,
        score: `${match.score_a}-${match.score_b}`,
        format: match.format,
        roster: roster ?? [],
      })
      return json(req, 200, { ok: true })
    }

    case 'list_audit': {
      const { data, error } = await admin
        .from('admin_audit_logs')
        .select('id, admin_id, action, target_type, target_id, details, created_at, players(display_name, avatar)')
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) return json(req, 400, { error: "Couldn't load audit log." })
      return json(req, 200, {
        logs: ((data ?? []) as unknown as {
          id: string
          admin_id: string
          action: string
          target_type: string
          target_id: string | null
          details: Record<string, unknown>
          created_at: string
          players: { display_name: string; avatar: string } | null
        }[]).map((l) => ({
          id: l.id,
          admin_id: l.admin_id,
          admin_name: l.players?.display_name ?? 'Admin',
          admin_avatar: l.players?.avatar ?? '?',
          action: l.action,
          target_type: l.target_type,
          target_id: l.target_id,
          details: l.details,
          created_at: l.created_at,
        })),
      })
    }

    case 'reset_qa_sandbox': {
      const pepper = Deno.env.get('PIN_PEPPER')
      if (!pepper) return json(req, 500, { error: 'Not available right now.' })

      const specs = [
        { name: 'QA Demo', avatar: '👑', pin: '246810' },
        { name: 'QA Mariel', avatar: '🌊', pin: '112233' },
        { name: 'QA Mark', avatar: '🐻', pin: '112233' },
        { name: 'QA Jay', avatar: '⚡', pin: '112233' },
      ]
      const qaIds = new Map<string, string>()
      for (const s of specs) {
        const { data: found } = await admin.from('players').select('id').eq('display_name', s.name).limit(1)
        let pid = found?.[0]?.id as string | undefined
        if (!pid) {
          pid = crypto.randomUUID()
          const { error: uErr } = await admin.auth.admin.createUser({
            id: pid,
            email: hiddenEmail(pid),
            password: await derivePassword(pepper, pid, s.pin),
            email_confirm: true,
          })
          if (uErr) return json(req, 400, { error: `Failed to create ${s.name}.` })
          const { error: pErr } = await admin.from('players').insert({ id: pid, display_name: s.name, avatar: s.avatar })
          if (pErr) return json(req, 400, { error: `Failed to save ${s.name}.` })
        } else {
          await admin.auth.admin.updateUserById(pid, { password: await derivePassword(pepper, pid, s.pin) })
          await admin.from('players').update({ avatar: s.avatar }).eq('id', pid)
          await admin.rpc('clear_pin_attempts', { p_player: pid })
        }
        qaIds.set(s.name, pid)
      }

      const qaId = qaIds.get('QA Demo')!
      const marielId = qaIds.get('QA Mariel')!
      const markId = qaIds.get('QA Mark')!
      const jayId = qaIds.get('QA Jay')!

      await admin.from('app_admins').upsert({ player_id: qaId }, { onConflict: 'player_id' })

      const { data: oldGroups } = await admin.from('groups').select('id').eq('name', 'QA Sandbox Crew')
      for (const g of oldGroups ?? []) {
        await admin.from('matches').delete().eq('group_id', g.id)
        await admin.from('groups').delete().eq('id', g.id)
      }

      const { data: grp, error: gErr } = await admin
        .from('groups')
        .insert({ name: 'QA Sandbox Crew', created_by: qaId })
        .select('id')
        .single()
      if (gErr || !grp) return json(req, 400, { error: "Couldn't recreate QA group." })

      const code = newCode()
      await admin.from('group_codes').insert({ group_id: grp.id, code })
      await admin.from('group_members').insert([
        { group_id: grp.id, player_id: qaId, role: 'host' },
        { group_id: grp.id, player_id: marielId, role: 'member' },
        { group_id: grp.id, player_id: markId, role: 'member' },
        { group_id: grp.id, player_id: jayId, role: 'member' },
      ])

      const fixtures = [
        { at: '2026-09-10T10:00:00Z', format: 'doubles', A: [qaId, marielId], B: [markId, jayId], sa: 11, sb: 6 },
        { at: '2026-09-12T10:00:00Z', format: 'doubles', A: [qaId, marielId], B: [markId, jayId], sa: 11, sb: 8 },
        { at: '2026-09-15T10:00:00Z', format: 'singles', A: [qaId], B: [markId], sa: 11, sb: 5 },
        { at: '2026-09-18T10:00:00Z', format: 'doubles', A: [qaId, marielId], B: [markId, jayId], sa: 8, sb: 11 },
        { at: '2026-09-21T10:00:00Z', format: 'doubles', A: [qaId, marielId], B: [markId, jayId], sa: 11, sb: 7 },
        { at: '2026-09-24T10:00:00Z', format: 'singles', A: [qaId], B: [jayId], sa: 11, sb: 4 },
        { at: '2026-12-01T10:00:00Z', format: 'doubles', A: [qaId, marielId], B: [markId, jayId], sa: 9, sb: 11 },
        { at: '2026-12-03T10:00:00Z', format: 'singles', A: [qaId], B: [markId], sa: 11, sb: 9 },
        { at: '2026-12-05T10:00:00Z', format: 'doubles', A: [qaId, marielId], B: [markId, jayId], sa: 11, sb: 0 },
        { at: '2026-12-07T10:00:00Z', format: 'doubles', A: [qaId, marielId], B: [markId, jayId], sa: 11, sb: 7 },
        { at: '2026-12-09T10:00:00Z', format: 'singles', A: [qaId], B: [markId], sa: 11, sb: 6 },
        { at: '2026-12-11T10:00:00Z', format: 'doubles', A: [qaId, marielId], B: [markId, jayId], sa: 12, sb: 10 },
        { at: '2026-12-13T10:00:00Z', format: 'doubles', A: [qaId, marielId], B: [markId, jayId], sa: 11, sb: 5 },
        { at: '2026-12-15T10:00:00Z', format: 'singles', A: [qaId], B: [jayId], sa: 11, sb: 8 },
      ]

      for (const f of fixtures) {
        const matchId = crypto.randomUUID()
        const startedAt = new Date(Date.parse(f.at) - 15 * 60_000).toISOString()
        const winner = f.sa > f.sb ? 'A' : 'B'
        await admin.from('matches').insert({
          id: matchId,
          group_id: grp.id,
          created_by: qaId,
          scorer_id: qaId,
          format: f.format,
          status: 'completed',
          target_points: 11,
          win_by: 2,
          score_a: f.sa,
          score_b: f.sb,
          winner,
          created_at: startedAt,
          started_at: startedAt,
          finished_at: f.at,
        })
        await admin.from('match_players').insert([
          ...f.A.map((pid, pos) => ({ match_id: matchId, player_id: pid, team: 'A', position: pos })),
          ...f.B.map((pid, pos) => ({ match_id: matchId, player_id: pid, team: 'B', position: pos })),
        ])
        await admin.from('match_events').insert([
          {
            event_id: crypto.randomUUID(),
            match_id: matchId,
            device_id: 'qa-seed',
            user_id: qaId,
            seq: 1,
            type: 'MATCH_STARTED',
            data: { format: f.format, target_points: 11, win_by: 2, teams: { A: f.A, B: f.B } },
            created_at: startedAt,
          },
          {
            event_id: crypto.randomUUID(),
            match_id: matchId,
            device_id: 'qa-seed',
            user_id: qaId,
            seq: 2,
            type: 'SCORE_CORRECTED',
            data: { score: { A: f.sa, B: f.sb } },
            created_at: f.at,
          },
          {
            event_id: crypto.randomUUID(),
            match_id: matchId,
            device_id: 'qa-seed',
            user_id: qaId,
            seq: 3,
            type: 'MATCH_FINISHED',
            data: { winner, score: { A: f.sa, B: f.sb } },
            created_at: f.at,
          },
        ])
      }

      await audit(admin, callerId, 'reset_qa_sandbox', 'group', grp.id, { groupCode: code, matches: fixtures.length })
      return json(req, 200, { ok: true, groupId: grp.id, groupCode: code, matches: fixtures.length })
    }

    default:
      return json(req, 400, { error: 'Unknown admin action.' })
  }
})
