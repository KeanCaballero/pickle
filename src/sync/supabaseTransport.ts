/**
 * Transport over Supabase (PostgREST). Thin mapping only; the rules live in
 * the database (RLS, grants, constraints) and the engine.
 *
 * - Column lists are explicit both ways: inserts are column-granted, so an
 *   extra key (e.g. a pulled `updated_at`) would be refused, and cursor
 *   columns are stripped on the way down.
 * - upsertMatch selects first, so a take-over scorer never hits the INSERT
 *   policy for a match they didn't create.
 * - Pulls go through the pull_players / pull_matches / pull_events RPCs,
 *   which return only my groups' matches and the ones I'm rostered in.
 *   Event pulls are paged (PostgREST caps responses at 1000 rows).
 * - Groups and members come down as full snapshots every pull.
 */
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js'
import type { GroupMemberRow, GroupRow, MatchPlayerRow, PlayerRow } from '../db/schema'
import { classify, SyncError, type PullResult, type RemoteMatch, type Transport, type UploadEvent, type UploadMatch } from './transport'

const MATCH_INSERT_COLS = [
  'id', 'group_id', 'created_by', 'scorer_id', 'format', 'status', 'target_points', 'win_by',
  'score_a', 'score_b', 'winner', 'location', 'notes', 'created_at', 'started_at', 'finished_at',
] as const
const EVENT_COLS = ['event_id', 'match_id', 'device_id', 'user_id', 'seq', 'type', 'data', 'created_at'] as const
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
    const [playersRes, matchesRes, firstEventsRes, { groups, members }] = await Promise.all([
      this.sb.rpc('pull_players', { p_since: since }),
      this.sb.rpc('pull_matches', { p_since: since }),
      this.sb.rpc('pull_events', { p_since: since, p_from: 0, p_limit: PAGE }),
      this.myGroups(),
    ])
    const players = check(playersRes) as (PlayerRow & { updated_at: string })[]
    const matches = check(matchesRes) as unknown as (RemoteMatch & { updated_at: string })[]

    const firstEvents = check(firstEventsRes) as unknown as (UploadEvent & { inserted_at: string })[]
    const events: (UploadEvent & { inserted_at: string })[] = [...firstEvents]
    if (firstEvents.length === PAGE) {
      for (let from = PAGE; ; from += PAGE) {
        const page = check(
          await this.sb.rpc('pull_events', { p_since: since, p_from: from, p_limit: PAGE }),
        ) as unknown as (UploadEvent & { inserted_at: string })[]
        events.push(...page)
        if (page.length < PAGE) break
      }
    }

    const ids = [...new Set([...matches.map((m) => m.id), ...events.map((e) => e.match_id)])]
    const chunks: string[][] = []
    for (let i = 0; i < ids.length; i += IN_CHUNK) chunks.push(ids.slice(i, i + IN_CHUNK))
    const rosterPages = await Promise.all(
      chunks.map((chunk) =>
        this.sb.from('match_players').select('match_id,player_id,team,position').in('match_id', chunk),
      ),
    )
    const roster: MatchPlayerRow[] = rosterPages.flatMap((res) => check(res) as MatchPlayerRow[])

    return {
      players: players.map((p) => pick(p, ['id', 'display_name', 'avatar', 'created_at'])),
      matches: matches.map((m) => pick(m, [...MATCH_INSERT_COLS, 'number'])),
      roster,
      events: events.map((e) => pick(e, EVENT_COLS) as UploadEvent),
      groups,
      members,
      cursor: maxTs([...players.map((p) => p.updated_at), ...matches.map((m) => m.updated_at), ...events.map((e) => e.inserted_at)], since),
    }
  }

  /** Snapshot of my groups and everyone in them. */
  private async myGroups(): Promise<{ groups: GroupRow[]; members: GroupMemberRow[] }> {
    const uid = (await this.sb.auth.getSession()).data.session?.user.id
    if (!uid) throw new SyncError('auth', 'not signed in')
    const mine = check(await this.sb.from('group_members').select('group_id').eq('player_id', uid)) as { group_id: string }[]
    const ids = mine.map((r) => r.group_id)
    if (!ids.length) return { groups: [], members: [] }
    const [groupsRes, membersRes] = await Promise.all([
      this.sb.from('groups').select('id,name,created_by,created_at').in('id', ids),
      this.sb.from('group_members').select('group_id,player_id,role,joined_at').in('group_id', ids),
    ])
    const groups = check(groupsRes) as GroupRow[]
    const members = check(membersRes) as GroupMemberRow[]
    return { groups, members }
  }
}
