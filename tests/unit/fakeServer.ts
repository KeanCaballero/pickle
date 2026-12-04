/**
 * In-memory stand-in for Supabase, enforcing the same rules the migrations
 * will: identity match numbers, unique event_id and (match_id, seq), the
 * scorer-only RLS policies, and a server clock for the pull cursor.
 */
import type { GroupMemberRow, GroupRow, MatchPlayerRow, PlayerRow } from '../../src/db/schema'
import { SyncError, type PullResult, type RemoteMatch, type Transport, type UploadEvent, type UploadMatch } from '../../src/sync/transport'

type Stamped<T> = T & { ts: string }

export class FakeServer implements Transport {
  private clock = 0
  private nextNumber = 1
  players = new Map<string, Stamped<PlayerRow>>()
  matches = new Map<string, Stamped<RemoteMatch>>()
  roster = new Map<string, MatchPlayerRow>()
  events = new Map<string, Stamped<UploadEvent>>()
  groups = new Map<string, GroupRow>()
  /** key `${group_id}:${player_id}` */
  members = new Map<string, GroupMemberRow>()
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

  addGroup(g: GroupRow) {
    this.groups.set(g.id, g)
  }

  join(playerId: string, groupId: string, role: GroupMemberRow['role'] = 'member') {
    this.members.set(`${groupId}:${playerId}`, { group_id: groupId, player_id: playerId, role, joined_at: '2026-01-01T00:00:00.000Z' })
  }

  leave(playerId: string, groupId: string) {
    this.members.delete(`${groupId}:${playerId}`)
  }

  private isMember(playerId: string, groupId: string) {
    return this.members.has(`${groupId}:${playerId}`)
  }

  /** pull_matches filter: a match in one of my groups, or one I'm rostered in. */
  private visible(matchId: string) {
    const m = this.matches.get(matchId)
    if (!m) return false
    return this.isMember(this.authUser, m.group_id) || this.roster.has(`${matchId}:${this.authUser}`)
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
      if (m.created_by !== this.authUser || m.scorer_id !== this.authUser || !this.isMember(this.authUser, m.group_id)) throw this.rls()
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
      const m = this.matches.get(r.match_id)
      if (m?.created_by !== this.authUser) throw this.rls()
      // same-group trigger (an existing row passes: on conflict do nothing)
      if (!this.roster.has(`${r.match_id}:${r.player_id}`) && !this.isMember(r.player_id, m.group_id)) throw this.rls()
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
    const myGroups = new Set([...this.members.values()].filter((r) => r.player_id === this.authUser).map((r) => r.group_id))
    const coPlayers = new Set(
      [...this.roster.values()]
        .filter((r) => this.roster.has(`${r.match_id}:${this.authUser}`))
        .map((r) => r.player_id),
    )
    const mates = new Set([...this.members.values()].filter((r) => myGroups.has(r.group_id)).map((r) => r.player_id))
    const players = after(this.players.values()).filter((p) => p.id === this.authUser || mates.has(p.id) || coPlayers.has(p.id))
    const matches = after(this.matches.values()).filter((m) => this.visible(m.id))
    const events = after(this.events.values())
      .filter((e) => this.visible(e.match_id))
      .sort((a, b) => a.ts.localeCompare(b.ts))
    // Roster rows carry no timestamp: send the roster of every match that changed
    // or got new events (the roster is always written before a match's events).
    const ids = new Set([...matches.map((m) => m.id), ...events.map((e) => e.match_id)])
    const all = [...players, ...matches, ...events].map((r) => r.ts)
    return {
      players: players.map(strip),
      matches: matches.map(strip),
      roster: [...this.roster.values()].filter((r) => ids.has(r.match_id)),
      events: events.map(strip),
      groups: [...this.groups.values()].filter((g) => myGroups.has(g.id)),
      members: [...this.members.values()].filter((r) => myGroups.has(r.group_id)),
      cursor: all.length ? all.sort().at(-1)! : since,
    }
  }
}
