// POST {} (from the database trigger, no login) → { sent }
//   Claims stored board changes and sends the turn alerts they cause.
//   Safe to call by anyone: it only drains events already in the database.
// POST { test: true, endpoint } with the caller's session → { sent }
//   "Send me a test alert" to that device, if it belongs to the caller.
// Design: docs/superpowers/specs/2026-12-05-m7-alerts-design.md
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import {
  computeAlerts, computeGameAlerts, computeKudosAlerts, computeTournamentAlerts, type Alert, type AlertKind, type BoardEvent, type BoardState,
  type GameAlertState, type KudosAlertState, type TournamentAlertState,
} from '../_shared/alerts.ts'
import { callerId } from '../_shared/groups.ts'
import { corsHeaders, json } from '../_shared/http.ts'
import { parseVapidJwk, sendPush } from '../_shared/webpush.ts'

const SUBJECT = 'https://pickle-hq.vercel.app'

type Sub = {
  endpoint: string; player_id: string; p256dh: string; auth: string
  alert_court: boolean; alert_next: boolean; alert_session: boolean; alert_organizer: boolean; alert_reminder: boolean; alert_games: boolean; alert_kudos?: boolean
}
type EventRow = {
  id: number; session_id: string; group_id: string; kind: 'opened' | 'changed' | 'tournament' | 'reminder' | 'game' | 'kudos'
  old_state: BoardState | null; new_state: BoardState
  old_organizer: string | null; new_organizer: string; actor: string | null
}

const wants = (s: Sub, k: AlertKind) =>
  ({
    court: s.alert_court, next: s.alert_next, session: s.alert_session, organizer: s.alert_organizer,
    reminder: s.alert_reminder, games: s.alert_games ?? true, in: true, kudos: s.alert_kudos ?? true,
  })[k]



/** Sends to each device; deletes devices the push service says are gone. */
async function deliver(admin: SupabaseClient, jwk: JsonWebKey, items: { sub: Sub; payload: unknown }[]): Promise<number> {
  let sent = 0
  await Promise.all(items.map(async ({ sub, payload }) => {
    try {
      const status = await sendPush(sub, payload, jwk, SUBJECT)
      if (status === 404 || status === 410) await admin.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
      else if (status < 300) sent++
      else console.error('push failed', status, new URL(sub.endpoint).host)
    } catch (e) {
      console.error('push error', String(e))
    }
  }))
  return sent
}

async function dispatch(admin: SupabaseClient, jwk: JsonWebKey): Promise<number> {
  const { data: events, error } = await admin.rpc('push_claim_events')
  if (error) throw error
  if (!events?.length) return 0

  const alerts: Alert[] = []
  for (const e of events as EventRow[]) {
    if (e.kind === 'kudos') {
      const k = e.new_state as unknown as KudosAlertState
      const { data: sender } = await admin.from('players').select('display_name').eq('id', k.fromId).maybeSingle()
      alerts.push(...computeKudosAlerts(k, { nameOf: () => sender?.display_name ?? 'A teammate' }))
      continue
    }
    if (e.kind === 'game') {
      alerts.push(...computeGameAlerts(e.session_id, e.new_state as unknown as GameAlertState, e.actor))
      continue
    }
    if (e.kind === 'tournament' || e.kind === 'reminder') {
      const t = e.new_state as unknown as TournamentAlertState
      const ids = [...t.teams.flatMap((x) => x.players), ...t.solo]
      const { data: players } = await admin.from('players').select('id, display_name').in('id', ids)
      const names = new Map((players ?? []).map((p: { id: string; display_name: string }) => [p.id, p.display_name]))
      alerts.push(...computeTournamentAlerts(
        { kind: e.kind, tournamentId: e.session_id, oldState: e.old_state as unknown as TournamentAlertState | null, newState: t, actor: e.actor },
        { nameOf: (id) => names.get(id) ?? 'Player' },
      ))
      continue
    }
    const ids = new Set<string>([e.new_organizer])
    for (const c of e.new_state.session.courts) for (const id of c.teams ? [...c.teams.A, ...c.teams.B] : []) ids.add(id)
    const [{ data: group }, { data: members }, { data: sent }] = await Promise.all([
      admin.from('groups').select('name').eq('id', e.group_id).maybeSingle(),
      e.kind === 'opened' ? admin.from('group_members').select('player_id').eq('group_id', e.group_id) : Promise.resolve({ data: [] }),
      admin.from('push_next_sent').select('player_id').eq('session_id', e.session_id),
    ])
    const { data: players } = await admin.from('players').select('id, display_name').in('id', [...ids])
    const names = new Map((players ?? []).map((p: { id: string; display_name: string }) => [p.id, p.display_name]))
    const before = new Set((sent ?? []).map((r: { player_id: string }) => r.player_id))

    const event: BoardEvent = {
      kind: e.kind, sessionId: e.session_id, groupId: e.group_id, oldState: e.old_state, newState: e.new_state,
      oldOrganizer: e.old_organizer, newOrganizer: e.new_organizer, actor: e.actor,
    }
    const out = computeAlerts(event, {
      groupName: group?.name ?? 'Your group',
      nameOf: (id) => names.get(id) ?? 'Player',
      members: (members ?? []).map((m: { player_id: string }) => m.player_id),
      nextSent: before,
    })
    alerts.push(...out.alerts)

    const added = [...out.nextSent].filter((id) => !before.has(id))
    const removed = [...before].filter((id) => !out.nextSent.has(id))
    if (added.length) await admin.from('push_next_sent').upsert(added.map((player_id) => ({ session_id: e.session_id, player_id })))
    if (removed.length) await admin.from('push_next_sent').delete().eq('session_id', e.session_id).in('player_id', removed)
  }
  if (!alerts.length) return 0

  const { data: subs } = await admin.from('push_subscriptions').select('*').in('player_id', [...new Set(alerts.map((a) => a.playerId))])
  const items = alerts.flatMap((a) =>
    ((subs ?? []) as Sub[])
      .filter((s) => s.player_id === a.playerId && wants(s, a.kind))
      .map((sub) => ({ sub, payload: { title: a.title, body: a.body, url: a.url, tag: a.tag } })),
  )
  return deliver(admin, jwk, items)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const key = parseVapidJwk(Deno.env.get('VAPID_PRIVATE_JWK'))
  if ('problem' in key) return json(req, 503, { error: 'Alerts are not set up on the server yet.', detail: key.problem })
  const jwk = key.jwk

  const body = (await req.json().catch(() => ({}))) as { test?: boolean; endpoint?: unknown }
  if (body.test) {
    const me = await callerId(admin, req)
    if (!me) return json(req, 401, { error: 'Sign in first.' })
    if (typeof body.endpoint !== 'string') return json(req, 400, { error: 'No device.' })
    const { data: sub } = await admin.from('push_subscriptions').select('*').eq('endpoint', body.endpoint).eq('player_id', me).maybeSingle()
    if (!sub) return json(req, 404, { error: 'Alerts are off on this device.' })
    const sent = await deliver(admin, jwk, [{
      sub: sub as Sub,
      payload: { title: 'PICKLE alerts work', body: "You'll get alerts like this when it's your turn.", url: '/profile', tag: 'test' },
    }])
    return json(req, 200, { sent })
  }

  try {
    return json(req, 200, { sent: await dispatch(admin, jwk) })
  } catch (e) {
    console.error('dispatch failed', String(e))
    return json(req, 500, { error: 'Dispatch failed.' })
  }
})
