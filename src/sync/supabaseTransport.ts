/**
 * Transport over Supabase (PostgREST). Thin mapping only; the rules live in
 * the database (RLS, grants, constraints) and the engine.
 *
 * - Column lists are explicit both ways: inserts are column-granted, so an
 *   extra key (e.g. a pulled `updated_at`) would be refused, and cursor
 *   columns are stripped on the way down.
 * - upsertMatch selects first, so a take-over scorer never hits the INSERT
 *   policy for a match they didn't create.
 * - Event pulls are paged (PostgREST caps responses at 1000 rows).
 */
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js'
import type { MatchPlayerRow, PlayerRow } from '../db/schema'
import { classify, SyncError, type PullResult, type RemoteMatch, type Transport, type UploadEvent, type UploadMatch } from './transport'

const MATCH_INSERT_COLS = [
  'id', 'created_by', 'scorer_id', 'format', 'status', 'target_points', 'win_by',
  'score_a', 'score_b', 'winner', 'location', 'notes', 'created_at', 'started_at', 'finished_at',
] as const
const MATCH_SELECT = [...MATCH_INSERT_COLS, 'number', 'updated_at'].join(',')
const EVENT_COLS = ['event_id', 'match_id', 'device_id', 'user_id', 'seq', 'type', 'data', 'created_at'] as const
const EVENT_SELECT = [...EVENT_COLS, 'inserted_at'].join(',')
const PAGE = 1000
const IN_CHUNK = 100

interface Result<T> {
  data: T | null
  error: PostgrestError | null
  status: number
}

function check<T>({ data, error, status }: Result<T>): T {
  if (error) throw new SyncError(classify(status || undefined, error.code), error.message, error.code)
  return data as T
}

const pick = <T extends object, K extends keyof T>(row: T, keys: readonly K[]) =>
  Object.fromEntries(keys.map((k) => [k, row[k]])) as Pick<T, K>

/** Highest timestamp, compared as instants (Postgres returns µs + offset). */
function maxTs(values: string[], since: string | null): string | null {
  let best = since === null ? -Infinity : Date.parse(since)
  let out = since
  for (const v of values) {
    const t = Date.parse(v)
    if (t > best) {
      best = t
      out = new Date(t).toISOString()
    }
  }
  return out
}

export class SupabaseTransport implements Transport {
  constructor(private readonly sb: SupabaseClient) {}

  async upsertMatch(m: UploadMatch) {
    const existing = check(await this.sb.from('matches').select('number').eq('id', m.id).maybeSingle()) as { number: number } | null
    if (!existing) {
      const row = check(
        await this.sb.from('matches').insert(pick(m, MATCH_INSERT_COLS)).select('number').single(),
      ) as { number: number }
      return { number: row.number }
    }
    // 0 rows updated (completed, or not our match) is fine: see the contract.
    const { status, score_a, score_b, winner, notes, finished_at } = m
    check(
      await this.sb
        .from('matches')
        .update({ status, score_a, score_b, winner, notes, finished_at })
        .eq('id', m.id)
        .neq('status', 'completed'),
    )
    return { number: existing.number }
  }

  async insertRoster(rows: MatchPlayerRow[]) {
    if (!rows.length) return
    check(
      await this.sb
        .from('match_players')
        .upsert(rows.map((r) => pick(r, ['match_id', 'player_id', 'team', 'position'])), {
          onConflict: 'match_id,player_id',
          ignoreDuplicates: true,
        }),
    )
  }

  async insertEvents(rows: UploadEvent[]) {
    if (!rows.length) return { inserted: [] }
    const data = check(
      await this.sb
        .from('match_events')
        .upsert(rows.map((r) => pick(r, EVENT_COLS)), { onConflict: 'event_id', ignoreDuplicates: true })
        .select('event_id'),
    ) as { event_id: string }[]
    return { inserted: data.map((d) => d.event_id) }
  }

  async pull(since: string | null): Promise<PullResult> {
    const after = <Q extends { gt: (c: string, v: string) => Q }>(q: Q, col: string) => (since ? q.gt(col, since) : q)

    const players = check(
      await after(this.sb.from('players').select('id,display_name,avatar,created_at,joined_at,updated_at'), 'updated_at'),
    ) as (PlayerRow & { updated_at: string })[]

    const matches = check(await after(this.sb.from('matches').select(MATCH_SELECT), 'updated_at')) as unknown as (RemoteMatch & {
      updated_at: string
    })[]

    const events: (UploadEvent & { inserted_at: string })[] = []
    for (let from = 0; ; from += PAGE) {
      const page = check(
        await after(this.sb.from('match_events').select(EVENT_SELECT), 'inserted_at')
          .order('inserted_at', { ascending: true })
          .order('event_id', { ascending: true })
          .range(from, from + PAGE - 1),
      ) as unknown as (UploadEvent & { inserted_at: string })[]
      events.push(...page)
      if (page.length < PAGE) break
    }

    const ids = [...new Set([...matches.map((m) => m.id), ...events.map((e) => e.match_id)])]
    const roster: MatchPlayerRow[] = []
    for (let i = 0; i < ids.length; i += IN_CHUNK) {
      roster.push(
        ...(check(
          await this.sb.from('match_players').select('match_id,player_id,team,position').in('match_id', ids.slice(i, i + IN_CHUNK)),
        ) as MatchPlayerRow[]),
      )
    }

    return {
      players: players.map(({ updated_at: _u, ...p }) => p),
      matches: matches.map(({ updated_at: _u, ...m }) => m),
      roster,
      events: events.map(({ inserted_at: _i, ...e }) => e as UploadEvent),
      cursor: maxTs([...players.map((p) => p.updated_at), ...matches.map((m) => m.updated_at), ...events.map((e) => e.inserted_at)], since),
    }
  }
}
