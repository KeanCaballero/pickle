/** Local repositories over Dexie. All writes are local-first. */
import { accepts, replay } from '../domain/scoring'
import type { EventPayload, MatchEvent, MatchFormat, Teams } from '../domain/types'
import { deviceId, uuid } from '../lib/ids'
import type { MatchPlayerRow, MatchRow, PickleDB, PlayerRow } from './schema'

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

export async function verifyLocalPin(db: PickleDB, playerId: string, pin: string): Promise<boolean> {
  const row = await db.local_pins.get(playerId)
  if (!row) return false
  return row.pin_hash === (await sha256(`${playerId}:${pin}`))
}

// --- matches --------------------------------------------------------------

export interface StartMatchInput {
  scorer_id: string
  format: MatchFormat
  target_points: number
  win_by: number
  teams: Teams
  location?: string | null
}

export async function startMatch(db: PickleDB, input: StartMatchInput): Promise<MatchRow> {
  const now = new Date().toISOString()
  const id = uuid()
  return db.transaction('rw', db.matches, db.match_players, db.match_events, async () => {
    const number = (await db.matches.count()) + 1
    const match: MatchRow = {
      id,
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
    if (!accepts(replay(events), payload)) return null
    const seq = (events.at(-1)?.seq ?? 0) + 1
    const ev = makeEvent(matchId, userId, seq, payload)
    await db.match_events.add(ev)
    const state = replay([...events, ev])
    const finished = state.status === 'completed'
    const prev = await db.matches.get(matchId)
    await db.matches.update(matchId, {
      status: state.status,
      score_a: state.score.A,
      score_b: state.score.B,
      winner: finished ? state.winner : null,
      notes: state.notes.length ? state.notes.join('\n') : null,
      finished_at: finished ? (prev?.finished_at ?? ev.created_at) : null,
    })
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
