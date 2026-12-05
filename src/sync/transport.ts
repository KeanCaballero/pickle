/**
 * The sync engine talks to the server only through this interface, so it can
 * be tested against an in-memory fake (tests/unit/fakeServer.ts) and the
 * Supabase adapter stays a thin mapping layer.
 *
 * Contract (the Supabase migrations implement exactly this):
 * - upsertMatch: insert if new (the server assigns `number`), otherwise update
 *   the summary columns only while the match is not completed. Updating a
 *   completed match is a silent no-op, so a retried upload never fails.
 *   Returns the server-assigned number.
 * - insertRoster: insert, ignoring rows that already exist.
 * - insertEvents: insert, ignoring rows whose event_id already exists. Returns
 *   the event_ids actually inserted. A (match_id, seq) clash with a different
 *   event_id fails the whole call with a `rejected` SyncError (23505).
 * - pull: every row changed on the server after `since` (server clock:
 *   players.updated_at, matches.updated_at, match_events.inserted_at), the
 *   roster of every match that changed or got new events, and the new cursor.
 *   Rows may repeat across calls. Only matches in the caller's groups, or
 *   that the caller is rostered in (and their events / players), come down.
 *   `groups` and `members` are full snapshots of the caller's groups every
 *   time (not cursor-based), so leaving or being removed shows up.
 * Every failure is thrown as a SyncError.
 *
 * Supabase adapter notes: `upsert(…, { ignoreDuplicates: true })` returns no
 * row for an existing match, so read `number` with a separate select; update
 * the summary with `.update(summary).eq('id', id).neq('status', 'completed')`
 * (0 rows updated is fine).
 */
import type { GroupMemberRow, GroupRow, MatchPlayerRow, MatchRow, PlayerRow } from '../db/schema'
import type { MatchEvent } from '../domain/types'

export type SyncErrorKind = 'network' | 'auth' | 'rejected'

export class SyncError extends Error {
  constructor(
    readonly kind: SyncErrorKind,
    message: string,
    readonly code?: string,
  ) {
    super(message)
    this.name = 'SyncError'
  }
}

/**
 * Map an HTTP status / Postgres error code to what the engine should do.
 * - auth: expired or missing session → pause and refresh, never reject.
 * - rejected: the server refuses this row (RLS, constraint, bad data) → never retry.
 * - network: anything else (offline, timeout, 5xx, rate limit) → retry with backoff.
 */
export function classify(status: number | undefined, code?: string): SyncErrorKind {
  if (status === 401 || code === 'PGRST301' || code === 'PGRST303') return 'auth'
  if (code && /^(42501|23\d{3}|22\d{3})$/.test(code)) return 'rejected'
  if (status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429) return 'rejected'
  return 'network'
}

/** What goes up: never the local-only `sync_status`, never `number`. */
export type UploadMatch = Omit<MatchRow, 'number' | 'sync_status'>
export type UploadEvent = Omit<MatchEvent, 'sync_status'>
export type RemoteMatch = UploadMatch & { number: number }

export interface PullResult {
  players: PlayerRow[]
  matches: RemoteMatch[]
  roster: MatchPlayerRow[]
  events: UploadEvent[]
  groups: GroupRow[]
  members: GroupMemberRow[]
  /** Highest server timestamp seen, or the previous cursor if nothing changed. */
  cursor: string | null
}

export interface Transport {
  upsertMatch(match: UploadMatch): Promise<{ number: number }>
  insertRoster(rows: MatchPlayerRow[]): Promise<void>
  insertEvents(rows: UploadEvent[]): Promise<{ inserted: string[] }>
  pull(since: string | null): Promise<PullResult>
}
