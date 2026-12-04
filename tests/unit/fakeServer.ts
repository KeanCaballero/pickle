/**
 * In-memory stand-in for Supabase, enforcing the same rules the migrations
 * will: identity match numbers, unique event_id and (match_id, seq), the
 * scorer-only RLS policies, and a server clock for the pull cursor.
 */
import type { MatchPlayerRow, PlayerRow } from '../../src/db/schema'
import { SyncError, type PullResult, type RemoteMatch, type Transport, type UploadEvent, type UploadMatch } from '../../src/sync/transport'

type Stamped<T> = T & { ts: string }

export class FakeServer implements Transport {
  private clock = 0
  private nextNumber = 1
  players = new Map<string, Stamped<PlayerRow>>()
  matches = new Map<string, Stamped<RemoteMatch>>()
  roster = new Map<string, MatchPlayerRow>()
  events = new Map<string, Stamped<UploadEvent>>()
  /** auth.uid() of the signed-in device. */
  constructor(public authUser: string) {}
  /** Failures to throw on the next calls, in order. */
  failures: SyncError[] = []
  calls: string[] = []
  inFlight = 0
  maxInFlight = 0

  private now() {
    return new Date(Date.UTC(2026, 0, 1) + ++this.clock * 1000).toISOString()
  }

  private async enter(op: string) {
    this.calls.push(op)
    this.inFlight++
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight)
    await Promise.resolve()
    this.inFlight--
    const f = this.failures.shift()
    if (f) throw f
  }

  private rls() {
    return new SyncError('rejected', 'new row violates row-level security policy', '42501')
  }

  seedPlayer(p: PlayerRow) {
    this.players.set(p.id, { ...p, ts: this.now() })
  }

  /** Another device's match, already on the server. */
  seedMatch(m: UploadMatch, roster: MatchPlayerRow[], events: UploadEvent[]) {
    this.matches.set(m.id, { ...m, number: this.nextNumber++, ts: this.now() })
    for (const r of roster) this.roster.set(`${r.match_id}:${r.player_id}`, r)
    for (const e of events) this.events.set(e.event_id, { ...e, ts: this.now() })
  }

  /** take_over_scoring(p_match) called by `player`. */
  takeOver(matchId: string, player: string) {
    const m = this.matches.get(matchId)!
    this.matches.set(matchId, { ...m, scorer_id: player, ts: this.now() })
  }

  async upsertMatch(m: UploadMatch) {
    await this.enter('upsertMatch')
    const existing = this.matches.get(m.id)
    if (!existing) {
      if (m.created_by !== this.authUser || m.scorer_id !== this.authUser) throw this.rls()
      const row = { ...m, number: this.nextNumber++, ts: this.now() }
      this.matches.set(m.id, row)
      return { number: row.number }
    }
    // UPDATE … WHERE status <> 'completed', filtered by RLS (scorer only): 0 rows is not an error.
    if (existing.scorer_id === this.authUser && existing.status !== 'completed') {
      const { status, score_a, score_b, winner, notes, finished_at } = m
      this.matches.set(m.id, { ...existing, status, score_a, score_b, winner, notes, finished_at, ts: this.now() })
    }
    return { number: existing.number }
  }

  async insertRoster(rows: MatchPlayerRow[]) {
    await this.enter('insertRoster')
    for (const r of rows) {
      if (this.matches.get(r.match_id)?.created_by !== this.authUser) throw this.rls()
    }
    for (const r of rows) {
      const key = `${r.match_id}:${r.player_id}`
      if (!this.roster.has(key)) this.roster.set(key, r)
    }
  }

  async insertEvents(rows: UploadEvent[]) {
    await this.enter('insertEvents')
    // all-or-nothing, like a single INSERT statement
    for (const e of rows) {
      if (e.user_id !== this.authUser || this.matches.get(e.match_id)?.scorer_id !== this.authUser) throw this.rls()
      if (this.events.has(e.event_id)) continue
      const clash = [...this.events.values()].some((x) => x.match_id === e.match_id && x.seq === e.seq)
      if (clash) throw new SyncError('rejected', 'duplicate key value violates unique constraint "match_events_match_id_seq_key"', '23505')
    }
    const inserted: string[] = []
    for (const e of rows) {
      if (this.events.has(e.event_id)) continue
      this.events.set(e.event_id, { ...e, ts: this.now() })
      inserted.push(e.event_id)
    }
    return { inserted }
  }

  async pull(since: string | null): Promise<PullResult> {
    await this.enter('pull')
    const after = <T extends { ts: string }>(rows: Iterable<T>) => [...rows].filter((r) => since === null || r.ts > since)
    const strip = <T extends { ts: string }>({ ts: _ts, ...rest }: T) => rest
    const players = after(this.players.values())
    const matches = after(this.matches.values())
    const events = after(this.events.values()).sort((a, b) => a.ts.localeCompare(b.ts))
    // Roster rows carry no timestamp: send the roster of every match that changed
    // or got new events (the roster is always written before a match's events).
    const ids = new Set([...matches.map((m) => m.id), ...events.map((e) => e.match_id)])
    const all = [...players, ...matches, ...events].map((r) => r.ts)
    return {
      players: players.map(strip),
      matches: matches.map(strip),
      roster: [...this.roster.values()].filter((r) => ids.has(r.match_id)),
      events: events.map(strip),
      cursor: all.length ? all.sort().at(-1)! : since,
    }
  }
}
