// POST {} with the caller's session → { ran: boolean }
// Rebuilds overall and per-group ratings by replaying every completed match
// with the app's own rating code (_shared/rating.ts). Any signed-in player's
// app calls it after uploading a completed match; it returns at once
// ({ ran: false }) when no match completed since the last run, so extra calls
// cost one query. Writes are upserts, so two overlapping runs are harmless.
// Trusts each match's summary (winner, finished_at, roster) as uploaded.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { callerId } from '../_shared/groups.ts'
import { corsHeaders, json } from '../_shared/http.ts'
import { summarize, type OverallMatch } from '../_shared/overall.ts'

const PAGE = 1000
const CHUNK = 500

type Row = { id: string; finished_at: string; winner: 'A' | 'B'; format: 'singles' | 'doubles'; group_id: string; updated_at: string }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  if (!(await callerId(admin, req))) return json(req, 401, { error: 'Sign in first.' })

  const { data: newest } = await admin
    .from('matches')
    .select('updated_at')
    .eq('status', 'completed')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  const { data: run } = await admin.from('rating_runs').select('watermark').eq('id', 1).maybeSingle()
  if (!newest || (run?.watermark && newest.updated_at <= run.watermark)) return json(req, 200, { ran: false })

  try {
    const matches: Row[] = []
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await admin
        .from('matches')
        .select('id,finished_at,winner,format,group_id,updated_at')
        .eq('status', 'completed')
        .order('id')
        .range(from, from + PAGE - 1)
      if (error) throw error
      matches.push(...(data as Row[]))
      if (data.length < PAGE) break
    }

    const teams = new Map<string, { A: string[]; B: string[] }>()
    for (let i = 0; i < matches.length; i += 100) {
      const { data, error } = await admin
        .from('match_players')
        .select('match_id,player_id,team,position')
        .in('match_id', matches.slice(i, i + 100).map((m) => m.id))
        .order('position')
      if (error) throw error
      for (const r of data as { match_id: string; player_id: string; team: 'A' | 'B' }[]) {
        const t = teams.get(r.match_id) ?? { A: [], B: [] }
        t[r.team].push(r.player_id)
        teams.set(r.match_id, t)
      }
    }

    const rated = (ms: Row[]): OverallMatch[] =>
      ms.map((m) => ({ id: m.id, finished_at: m.finished_at, winner: m.winner, format: m.format, teams: teams.get(m.id) ?? { A: [], B: [] } }))

    const now = new Date().toISOString()
    const overall = summarize(rated(matches))
    await upsert(admin, 'player_ratings', overall.rows.map((r) => ({ ...r, updated_at: now })), 'player_id')
    await upsert(admin, 'match_rating_changes', overall.changes, 'match_id,player_id')

    const byGroup = new Map<string, Row[]>()
    for (const m of matches) byGroup.set(m.group_id, [...(byGroup.get(m.group_id) ?? []), m])
    const groupRows = [...byGroup].flatMap(([group_id, ms]) =>
      summarize(rated(ms)).rows.map((r) => ({ group_id, player_id: r.player_id, rating: r.rating, wins: r.wins, losses: r.losses })),
    )
    await upsert(admin, 'group_ratings', groupRows, 'group_id,player_id')

    const watermark = matches.reduce((max, m) => (m.updated_at > max ? m.updated_at : max), newest.updated_at)
    const { error } = await admin.from('rating_runs').upsert({ id: 1, watermark })
    if (error) throw error
    return json(req, 200, { ran: true })
  } catch (e) {
    console.error('recompute-ratings: failed', (e as { code?: string }).code ?? String(e))
    return json(req, 500, { error: 'Ratings are not available right now.' })
  }
})

async function upsert(admin: ReturnType<typeof createClient>, table: string, rows: object[], onConflict: string) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await admin.from(table).upsert(rows.slice(i, i + CHUNK), { onConflict })
    if (error) throw error
  }
}
