/** Local repositories over Dexie. All writes are local-first. */
import { accepts, replay } from '../domain/scoring'
import type { EventPayload, MatchEvent, MatchFormat, Teams } from '../domain/types'
import { isDemoMode } from '../lib/env'
import { deviceId, uuid } from '../lib/ids'
import type { GroupRow, MatchPlayerRow, MatchRow, PickleDB, PlayerRow } from './schema'

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// --- players --------------------------------------------------------------

export async function createLocalPlayer(
  db: PickleDB,
  input: { display_name: string; avatar: string; pin: string },
): Promise<PlayerRow> {
  const id = uuid()
  const row: PlayerRow = {
    id,
    display_name: input.display_name.trim(),
    avatar: input.avatar,
    created_at: new Date().toISOString(),
  }
  const pin_hash = await sha256(`${id}:${input.pin}`)
  await db.transaction('rw', db.players, db.local_pins, async () => {
    await db.players.add(row)
    await db.local_pins.put({ player_id: id, pin_hash })
  })
  return row
}

/** Demo admin reset: replace a player's PIN hash. */
export async function setLocalPin(db: PickleDB, playerId: string, pin: string): Promise<void> {
  await db.local_pins.put({ player_id: playerId, pin_hash: await sha256(`${playerId}:${pin}`) })
}

export async function verifyLocalPin(db: PickleDB, playerId: string, pin: string): Promise<boolean> {
  const row = await db.local_pins.get(playerId)
  if (!row) return false
  return row.pin_hash === (await sha256(`${playerId}:${pin}`))
}

// --- groups (demo mode; live groups come from the server) -------------------

export async function createLocalGroup(db: PickleDB, input: { name: string; created_by: string }): Promise<GroupRow> {
  const now = new Date().toISOString()
  const group: GroupRow = { id: uuid(), name: input.name.trim(), created_by: input.created_by, created_at: now }
  await db.transaction('rw', db.groups, db.group_members, async () => {
    await db.groups.add(group)
    await db.group_members.add({ group_id: group.id, player_id: input.created_by, role: 'host', joined_at: now })
  })
  return group
}

export async function joinLocalGroup(db: PickleDB, groupId: string, playerId: string): Promise<void> {
  if (await db.group_members.get([groupId, playerId])) return
  await db.group_members.add({ group_id: groupId, player_id: playerId, role: 'member', joined_at: new Date().toISOString() })
}

// --- matches --------------------------------------------------------------

export interface StartMatchInput {
  /** The group the match counts for; scorer and every player must be members. */
  group_id: string
  scorer_id: string
  format: MatchFormat
  target_points: number
  win_by: number
  teams: Teams
  location?: string | null
  /** 'local' = count + 1 (demo). 'server' = null until the first sync assigns it. */
  numbering?: 'local' | 'server'
  /** Use this id (a tournament records the call before the match exists). */
  id?: string
}

export async function startMatch(db: PickleDB, input: StartMatchInput): Promise<MatchRow> {
  const now = new Date().toISOString()
  const id = input.id ?? uuid()
  return db.transaction('rw', [db.matches, db.match_players, db.match_events, db.group_members], async () => {
    const everyone = [input.scorer_id, ...input.teams.A, ...input.teams.B]
    for (const pid of everyone) {
      if (!(await db.group_members.get([input.group_id, pid]))) throw new Error('NOT_A_MEMBER')
    }
    const numbering = input.numbering ?? (isDemoMode ? 'local' : 'server')
    const number = numbering === 'local' ? (await db.matches.count()) + 1 : null
    const match: MatchRow = {
      id,
      group_id: input.group_id,
      number,
      created_by: input.scorer_id,
      scorer_id: input.scorer_id,
      format: input.format,
      status: 'active',
      target_points: input.target_points,
      win_by: input.win_by,
      score_a: 0,
      score_b: 0,
      winner: null,
      location: input.location ?? null,
      notes: null,
      created_at: now,
      started_at: now,
      finished_at: null,
      sync_status: 'pending',
    }
    const roster: MatchPlayerRow[] = (['A', 'B'] as const).flatMap((team) =>
      input.teams[team].map((player_id, position) => ({ match_id: id, player_id, team, position })),
    )
    await db.matches.add(match)
    await db.match_players.bulkAdd(roster)
    await db.match_events.add(
      makeEvent(id, input.scorer_id, 1, {
        type: 'MATCH_STARTED',
        data: {
          format: input.format,
          target_points: input.target_points,
          win_by: input.win_by,
          teams: input.teams,
        },
      }),
    )
    return match
  })
}

function makeEvent(matchId: string, userId: string, seq: number, payload: EventPayload): MatchEvent {
  return {
    ...payload,
    event_id: uuid(),
    match_id: matchId,
    device_id: deviceId(),
    user_id: userId,
    seq,
    created_at: new Date().toISOString(),
    sync_status: 'pending',
  } as MatchEvent
}

export async function getMatchEvents(db: PickleDB, matchId: string): Promise<MatchEvent[]> {
  return db.match_events.where('[match_id+seq]').between([matchId, 0], [matchId, Infinity]).toArray()
}

/** Events that count: rejected events stay visible but never score (server is the truth). */
export const countedEvents = (events: readonly MatchEvent[]) => events.filter((e) => e.sync_status !== 'rejected')

/**
 * Rebuild a match's summary columns from a replay of its counted events.
 * Leaves sync_status alone; callers decide whether the change is local.
 * Returns false when there is nothing to replay yet.
 */
export async function refreshSummary(db: PickleDB, matchId: string): Promise<boolean> {
  const events = countedEvents(await getMatchEvents(db, matchId))
  if (events[0]?.type !== 'MATCH_STARTED') return false
  const state = replay(events)
  const finished = state.status === 'completed'
  const prev = await db.matches.get(matchId)
  const finishEvent = [...events].reverse().find((e) => e.type === 'MATCH_FINISHED')
  await db.matches.update(matchId, {
    status: state.status,
    score_a: state.score.A,
    score_b: state.score.B,
    winner: finished ? state.winner : null,
    notes: state.notes.length ? state.notes.join('\n') : null,
    finished_at: finished ? (prev?.finished_at ?? finishEvent?.created_at ?? null) : null,
  })
  return true
}

/**
 * Append one event, then refresh the match summary row from a full replay.
 * Returns null and writes nothing when the engine would ignore the event
 * (e.g. a rally tapped just as the match was paused).
 */
export async function appendEvent(
  db: PickleDB,
  matchId: string,
  userId: string,
  payload: EventPayload,
): Promise<MatchEvent | null> {
  return db.transaction('rw', db.matches, db.match_events, async () => {
    const events = await getMatchEvents(db, matchId)
    if (!accepts(replay(countedEvents(events)), payload)) return null
    const seq = (events.at(-1)?.seq ?? 0) + 1
    const ev = makeEvent(matchId, userId, seq, payload)
    await db.match_events.add(ev)
    await refreshSummary(db, matchId)
    await db.matches.update(matchId, { sync_status: 'pending' })
    return ev
  })
}

export async function listMatches(db: PickleDB): Promise<MatchRow[]> {
  return db.matches.orderBy('created_at').reverse().toArray()
}

export async function getRoster(db: PickleDB, matchId: string): Promise<MatchPlayerRow[]> {
  const rows = await db.match_players.where('match_id').equals(matchId).toArray()
  return rows.sort((a, b) => a.team.localeCompare(b.team) || a.position - b.position)
}

/**
 * A score a finished game can end on: the winner reached the target with the
 * required lead, and the game didn't already end earlier (past the target,
 * the lead is exactly `winBy`, as in 12–10 or 14–12).
 */
export function isFinalScore(score: Record<'A' | 'B', number>, target: number, winBy: number): boolean {
  const [hi, lo] = score.A >= score.B ? [score.A, score.B] : [score.B, score.A]
  if (!Number.isInteger(hi) || !Number.isInteger(lo) || lo < 0 || hi > 99) return false
  if (hi < target || hi - lo < winBy) return false
  return hi === target || hi - lo === winBy
}

/**
 * "Enter final score": for a court nobody could score live. Records the score
 * as a correction, then finishes the match, so ratings and stats count it.
 * Returns false (and writes nothing) if the score couldn't end this game.
 */
export async function enterFinalScore(db: PickleDB, matchId: string, userId: string, score: Record<'A' | 'B', number>): Promise<boolean> {
  return db.transaction('rw', db.matches, db.match_events, async () => {
    const state = replay(countedEvents(await getMatchEvents(db, matchId)))
    if (state.status === 'completed' || !isFinalScore(score, state.targetPoints, state.winBy)) return false
    if (state.status === 'paused') await appendEvent(db, matchId, userId, { type: 'MATCH_RESUMED', data: {} })
    const server = state.teams.A[0]!
    const corrected = await appendEvent(db, matchId, userId, {
      type: 'SCORE_CORRECTED',
      data: { score: { A: score.A, B: score.B }, serving_team: 'A', server_number: 1, server_id: server },
    })
    if (!corrected) throw new Error('FINAL_SCORE_REFUSED') // rolls the transaction back
    await appendEvent(db, matchId, userId, { type: 'MATCH_FINISHED', data: {} })
    return true
  })
}
