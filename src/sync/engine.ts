/**
 * Sync engine: local-first upload and download over a Transport.
 *
 * Upload (push), per pending match, oldest first:
 *   match summary → roster → pending events (in seq order).
 *   Never sends players (created server-side), local PINs, `number` or
 *   `sync_status`. Outcomes per event: SUCCESS (inserted), DUPLICATE (server
 *   already had it — marked synced), REJECTED (server refused — kept locally,
 *   shown, never retried, and excluded from the score).
 *   If a batch is rejected (e.g. a (match_id, seq) clash after someone took
 *   over scoring), the events are retried one by one so one bad row can't
 *   stall the rest.
 *
 * Download (pull): everything changed since the stored server-clock cursor,
 *   minus an overlap window (commit order ≠ timestamp order). Every write is an
 *   idempotent put by primary key. Local pending events and pending match
 *   summaries are never overwritten; summaries are rebuilt by replaying events.
 *
 * Scheduler (SyncEngine): one run at a time; triggers during a run coalesce
 *   into one more run. Network errors back off 1s → 2s → 4s … capped at 60s and
 *   reset after a success. Auth errors pause and ask for a session refresh.
 */
import { getMatchEvents, getRoster, refreshSummary } from '../db/repo'
import type { MatchRow, PickleDB } from '../db/schema'
import type { MatchEvent } from '../domain/types'
import { SyncError, type Transport, type UploadEvent, type UploadMatch } from './transport'

export const OVERLAP_MS = 5000
export const BACKOFF_START_MS = 1000
export const BACKOFF_MAX_MS = 60_000
const CURSOR_KEY = 'pull_cursor'

export interface PushReport {
  success: number
  duplicate: number
  rejected: number
  /** Completed matches the server accepted this run (overall ratings need a refresh). */
  completedUploaded: number
}

const isRejected = (e: unknown) => e instanceof SyncError && e.kind === 'rejected'

const SUMMARY_KEYS = ['status', 'score_a', 'score_b', 'winner', 'notes', 'finished_at'] as const
const summaryOf = (m: MatchRow) => JSON.stringify(SUMMARY_KEYS.map((k) => m[k]))

function toUploadMatch({ number: _n, sync_status: _s, ...rest }: MatchRow): UploadMatch {
  return rest
}
function toUploadEvent({ sync_status: _s, ...rest }: MatchEvent): UploadEvent {
  return rest as UploadEvent
}

/**
 * Upload what `userId` (the signed-in player) is allowed to write: matches
 * they created or score, and only their own events. On a shared phone,
 * another player's unsynced rows stay pending until that player signs in —
 * they are never sent under the wrong session (which would REJECT them).
 */
export async function push(db: PickleDB, transport: Transport, userId: string): Promise<PushReport> {
  const report: PushReport = { success: 0, duplicate: 0, rejected: 0, completedUploaded: 0 }
  const matches = (await db.matches.where('sync_status').equals('pending').sortBy('created_at')).filter(
    (m) => m.created_by === userId || m.scorer_id === userId,
  )

  for (const match of matches) {
    const pendingEvents = () =>
      getMatchEvents(db, match.id).then((evs) =>
        evs.filter((e) => e.sync_status === 'pending' && e.user_id === userId),
      )
    let number: number
    try {
      ;({ number } = await transport.upsertMatch(toUploadMatch(match)))
      if (match.status === 'completed') report.completedUploaded++
      // Only the creator writes the roster (a take-over scorer never needs to).
      if (match.created_by === userId) await transport.insertRoster(await getRoster(db, match.id))
    } catch (e) {
      if (!isRejected(e)) throw e
      const evs = await pendingEvents()
      await db.transaction('rw', db.matches, db.match_events, async () => {
        await db.matches.update(match.id, { sync_status: 'rejected' })
        await db.match_events.bulkUpdate(evs.map((ev) => ({ key: ev.event_id, changes: { sync_status: 'rejected' as const } })))
      })
      report.rejected += evs.length
      continue
    }

    const evs = await pendingEvents()
    const synced: string[] = []
    const rejected: string[] = []
    if (evs.length) {
      try {
        const { inserted } = await transport.insertEvents(evs.map(toUploadEvent))
        synced.push(...evs.map((e) => e.event_id))
        report.success += inserted.length
        report.duplicate += evs.length - inserted.length
      } catch (e) {
        if (!isRejected(e)) throw e
        for (const ev of evs) {
          try {
            const { inserted } = await transport.insertEvents([toUploadEvent(ev)])
            synced.push(ev.event_id)
            if (inserted.length) report.success++
            else report.duplicate++
          } catch (e2) {
            if (!isRejected(e2)) throw e2
            rejected.push(ev.event_id)
            report.rejected++
          }
        }
      }
    }

    await db.transaction('rw', db.matches, db.match_events, async () => {
      await db.match_events.bulkUpdate([
        ...synced.map((key) => ({ key, changes: { sync_status: 'synced' as const } })),
        ...rejected.map((key) => ({ key, changes: { sync_status: 'rejected' as const } })),
      ])
      const current = await db.matches.get(match.id)
      if (!current) return
      if (rejected.length) await refreshSummary(db, match.id) // the score no longer counts them
      const after = (await db.matches.get(match.id))!
      // Only mark synced if what the server now holds is what we have.
      const unchanged = summaryOf(after) === summaryOf(match)
      await db.matches.update(match.id, { number, sync_status: unchanged ? 'synced' : 'pending' })
    })
  }
  return report
}

export async function pull(db: PickleDB, transport: Transport): Promise<void> {
  const cursor = (await db.meta.get(CURSOR_KEY))?.value ?? null
  const since = cursor === null ? null : new Date(Date.parse(cursor) - OVERLAP_MS).toISOString()
  const r = await transport.pull(since)

  await db.transaction('rw', [db.players, db.matches, db.match_players, db.match_events, db.meta, db.groups, db.group_members], async () => {
    // Groups and members are full snapshots: replace, so leaving or being
    // removed shows up. Matches are never deleted — your own games stay.
    await db.groups.clear()
    await db.groups.bulkPut(r.groups)
    await db.group_members.clear()
    await db.group_members.bulkPut(r.members)
    await db.players.bulkPut(r.players)
    await db.match_players.bulkPut(r.roster)

    const touched = new Set<string>()
    if (r.matches.length) {
      const existingMatches = await db.matches.bulkGet(r.matches.map((m) => m.id))
      const toPut: MatchRow[] = []
      const toUpdate: { key: string; changes: Partial<MatchRow> }[] = []
      for (let i = 0; i < r.matches.length; i++) {
        const m = r.matches[i]!
        const local = existingMatches[i]
        if (local && local.sync_status !== 'synced') {
          // Our summary is newer, but the server owns everything else — e.g. a
          // take-over changes scorer_id, and this device must stop scoring.
          const { status: _st, score_a: _a, score_b: _b, winner: _w, notes: _n, finished_at: _f, ...owned } = m
          toUpdate.push({ key: m.id, changes: owned })
        } else {
          toPut.push({ ...m, sync_status: 'synced' })
          touched.add(m.id)
        }
      }
      if (toPut.length) await db.matches.bulkPut(toPut)
      if (toUpdate.length) await db.matches.bulkUpdate(toUpdate)
    }

    if (r.events.length) {
      const existingEvents = await db.match_events.bulkGet(r.events.map((ev) => ev.event_id))
      const toPutEvents: MatchEvent[] = []
      for (let i = 0; i < r.events.length; i++) {
        const ev = r.events[i]!
        if (existingEvents[i]?.sync_status === 'synced') continue
        // Same event_id = same event; a pending local copy is now confirmed.
        toPutEvents.push({ ...ev, sync_status: 'synced' } as MatchEvent)
        touched.add(ev.match_id)
      }
      if (toPutEvents.length) await db.match_events.bulkPut(toPutEvents)
    }

    if (touched.size) {
      const touchedIds = [...touched]
      const touchedRows = await db.matches.bulkGet(touchedIds)
      for (let i = 0; i < touchedIds.length; i++) {
        const m = touchedRows[i]
        if (m && m.sync_status === 'synced') await refreshSummary(db, m.id)
      }
    }

    if (r.cursor && (cursor === null || r.cursor > cursor)) await db.meta.put({ key: CURSOR_KEY, value: r.cursor })
  })
}

export type SyncState = 'idle' | 'syncing' | 'retrying' | 'offline' | 'auth' | 'error'

export interface SyncEngineOptions {
  db: PickleDB
  transport: Transport
  sleep?: (ms: number) => Promise<void>
  isOnline?: () => boolean
  /** The signed-in server user, or null when there is no usable session. */
  userId: () => string | null
  /** Try to refresh the session; resolve true if sync should continue. */
  onAuthError?: () => Promise<boolean>
  /** Called after each successful push (e.g. to ask for an overall ratings refresh). */
  onPushed?: (report: PushReport) => void
}

export class SyncEngine {
  state: SyncState = 'idle'
  lastError: string | null = null
  private running: Promise<void> | null = null
  private again = false
  private listeners = new Set<(s: SyncState) => void>()
  private readonly sleep: (ms: number) => Promise<void>
  private readonly isOnline: () => boolean

  constructor(private readonly opts: SyncEngineOptions) {
    this.sleep = opts.sleep ?? ((ms) => new Promise((res) => setTimeout(res, ms)))
    this.isOnline = opts.isOnline ?? (() => navigator.onLine)
  }

  subscribe(fn: (s: SyncState) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private set(state: SyncState) {
    this.state = state
    for (const fn of this.listeners) fn(state)
  }

  /** Ask for a sync. Resolves when this request (and any it coalesced) is done. */
  trigger(): Promise<void> {
    if (this.running) {
      this.again = true
      return this.running
    }
    this.running = (async () => {
      do {
        this.again = false
        await this.runWithRetry()
      } while (this.again)
    })().finally(() => {
      this.running = null
    })
    return this.running
  }

  private async runWithRetry() {
    let delay = BACKOFF_START_MS
    let refreshed = false
    for (;;) {
      if (!this.isOnline()) return this.set('offline')
      const uid = this.opts.userId()
      if (!uid) return this.set('auth')
      this.set('syncing')
      try {
        const report = await push(this.opts.db, this.opts.transport, uid)
        this.opts.onPushed?.(report)
        await pull(this.opts.db, this.opts.transport)
        this.lastError = null
        return this.set('idle')
      } catch (e) {
        const kind = e instanceof SyncError ? e.kind : 'network'
        this.lastError = e instanceof Error ? e.message : String(e)
        if (kind === 'auth') {
          this.set('auth')
          if (!refreshed && (await this.opts.onAuthError?.())) {
            refreshed = true
            continue
          }
          return
        }
        if (kind === 'rejected') return this.set('error') // a pull the server refuses: don't hammer it
        this.set('retrying')
        await this.sleep(delay)
        delay = Math.min(delay * 2, BACKOFF_MAX_MS)
      }
    }
  }

  /** Sync now and whenever the device comes back online or the app is reopened. */
  start(): () => void {
    const kick = () => void this.trigger()
    const onVisible = () => document.visibilityState === 'visible' && kick()
    window.addEventListener('online', kick)
    document.addEventListener('visibilitychange', onVisible)
    kick()
    return () => {
      window.removeEventListener('online', kick)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }
}
