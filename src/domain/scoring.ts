/**
 * PICKLE scoring engine — a pure function: events in, state out.
 *
 * RULES (side-out scoring, one game per match)
 * ------------------------------------------------------------------------
 * - The game is played to `target_points` (default 11), win by `win_by` (2).
 * - Only the SERVING team can score. A rally won by the receiving team is a
 *   fault for the server and never adds a point.
 *
 * Doubles
 * - The game starts at 0-0-2: Team A serves first, and its first server is
 *   counted as server #2, so Team A's first fault is an immediate side-out.
 * - When the serving team wins a rally it scores +1 and the same player keeps
 *   serving (switching sides with their partner).
 * - When server #1 faults, the partner serves as server #2.
 *   When server #2 faults, it's a side-out: the other team serves as #1.
 * - After a side-out, server #1 is whoever stands in the RIGHT service court.
 *   Players only switch sides when their own team scores, so the team's
 *   starting-right player (teams[x][0]) is on the right when the team score is
 *   even, and the partner (teams[x][1]) when it is odd.
 * - The score call is "serving-receiving-server#", e.g. "4-2-1".
 *
 * Singles
 * - One server per side; every fault is a side-out. Call is "serving-receiving".
 *
 * EVENTS
 * - Events are replayed in `seq` order. The first must be MATCH_STARTED.
 * - RALLY_WON and SCORE_CORRECTED are "undoable". UNDO pops the most recent
 *   undoable event that hasn't been undone yet (a stack; repeated undos keep
 *   popping). UNDO with nothing to undo is a no-op.
 * - SCORE_CORRECTED carries the full serve state (scores, serving team, server
 *   number and server player) because scores alone cannot rebuild it.
 * - The game is DECIDED as soon as a team reaches the target with the
 *   required lead; further rallies are ignored. Undo can re-open a decided game.
 * - MATCH_FINISHED is only accepted once the game is decided. After it the
 *   match is final: every later event (including UNDO) is ignored.
 * - While paused, rallies and corrections are ignored. Blank notes are ignored.
 * - Pause is only possible while active and undecided.
 * - A correction is ignored unless both scores are integers 0–99 and the
 *   server is on the serving team.
 * - `accepts(state, payload)` answers "would replay apply this?" so callers
 *   can refuse to store events the engine would ignore anyway.
 */
import type { EventPayload, MatchEvent, MatchFormat, MatchStartedData, ScoreCorrectedData, TeamId, Teams } from './types'

export type ScoreStatus = 'active' | 'paused' | 'completed'

export interface ScoreState {
  format: MatchFormat
  targetPoints: number
  winBy: number
  teams: Teams
  status: ScoreStatus
  score: Record<TeamId, number>
  servingTeam: TeamId
  serverNumber: 1 | 2
  serverId: string
  /** Team that has won the game, or null while undecided. */
  winner: TeamId | null
  /** Serving team if its next point wins the game, otherwise null. */
  gamePoint: TeamId | null
  scoreCall: string
  notes: string[]
  /** Number of undoable events currently applied (rallies + corrections). */
  undoDepth: number
}

/** Serve-related snapshot that UNDO restores. */
type Core = Pick<ScoreState, 'score' | 'servingTeam' | 'serverNumber' | 'serverId'>

export const other = (t: TeamId): TeamId => (t === 'A' ? 'B' : 'A')

/** Player in the right service court for `team` at its current score. */
function rightCourtPlayer(teams: Teams, team: TeamId, teamScore: number): string {
  const roster = teams[team]
  if (roster.length < 2) return roster[0] ?? ''
  return (teamScore % 2 === 0 ? roster[0] : roster[1]) ?? ''
}

function partnerOf(teams: Teams, team: TeamId, playerId: string): string {
  return teams[team].find((p) => p !== playerId) ?? playerId
}

function decideWinner(core: Core, target: number, winBy: number): TeamId | null {
  for (const t of ['A', 'B'] as const) {
    const lead = core.score[t] - core.score[other(t)]
    if (core.score[t] >= target && lead >= winBy) return t
  }
  return null
}

const validScore = (n: number) => Number.isInteger(n) && n >= 0 && n <= 99

function isValidCorrection(teams: Teams, d: ScoreCorrectedData): boolean {
  return (
    validScore(d.score.A) &&
    validScore(d.score.B) &&
    (d.serving_team === 'A' || d.serving_team === 'B') &&
    teams[d.serving_team].includes(d.server_id)
  )
}

function applyRally(core: Core, start: MatchStartedData, winnerOfRally: TeamId): Core {
  const serving = core.servingTeam
  if (winnerOfRally === serving) {
    return { ...core, score: { ...core.score, [serving]: core.score[serving] + 1 } }
  }
  // Fault by the serving team.
  if (start.format === 'doubles' && core.serverNumber === 1) {
    return { ...core, serverNumber: 2, serverId: partnerOf(start.teams, serving, core.serverId) }
  }
  const next = other(serving)
  return {
    ...core,
    servingTeam: next,
    serverNumber: 1,
    serverId: rightCourtPlayer(start.teams, next, core.score[next]),
  }
}

function finalize(
  start: MatchStartedData,
  core: Core,
  status: ScoreStatus,
  notes: string[],
  undoDepth: number,
): ScoreState {
  const winner = decideWinner(core, start.target_points, start.win_by)
  const s = core.servingTeam
  const r = other(s)
  const ifScored = { ...core, score: { ...core.score, [s]: core.score[s] + 1 } }
  const gamePoint =
    winner === null && decideWinner(ifScored, start.target_points, start.win_by) === s ? s : null
  const scoreCall =
    start.format === 'doubles'
      ? `${core.score[s]}-${core.score[r]}-${core.serverNumber}`
      : `${core.score[s]}-${core.score[r]}`
  return {
    format: start.format,
    targetPoints: start.target_points,
    winBy: start.win_by,
    teams: start.teams,
    status,
    ...core,
    winner,
    gamePoint,
    scoreCall,
    notes,
    undoDepth,
  }
}

/** Rebuild match state by replaying its events in `seq` order. */
export function replay(events: readonly MatchEvent[]): ScoreState {
  const ordered = [...events].sort((a, b) => a.seq - b.seq)
  const first = ordered[0]
  if (!first || first.type !== 'MATCH_STARTED') {
    throw new Error('Match must begin with MATCH_STARTED')
  }
  const start = first.data
  const isDoubles = start.format === 'doubles'

  let core: Core = {
    score: { A: 0, B: 0 },
    servingTeam: 'A',
    serverNumber: isDoubles ? 2 : 1,
    serverId: rightCourtPlayer(start.teams, 'A', 0),
  }
  let status: ScoreStatus = 'active'
  const notes: string[] = []
  const history: Core[] = []

  const decided = () => decideWinner(core, start.target_points, start.win_by) !== null

  for (const ev of ordered.slice(1)) {
    if (status === 'completed') break
    switch (ev.type) {
      case 'RALLY_WON':
        if (status !== 'active' || decided()) break
        history.push(core)
        core = applyRally(core, start, ev.data.team)
        break
      case 'SCORE_CORRECTED':
        if (status !== 'active' || !isValidCorrection(start.teams, ev.data)) break
        history.push(core)
        core = {
          score: { ...ev.data.score },
          servingTeam: ev.data.serving_team,
          serverNumber: isDoubles ? ev.data.server_number : 1,
          serverId: ev.data.server_id,
        }
        break
      case 'UNDO': {
        const prev = history.pop()
        if (prev) core = prev
        break
      }
      case 'MATCH_PAUSED':
        if (status === 'active' && !decided()) status = 'paused'
        break
      case 'MATCH_RESUMED':
        if (status === 'paused') status = 'active'
        break
      case 'NOTE_ADDED':
        if (ev.data.text.trim()) notes.push(ev.data.text)
        break
      case 'MATCH_FINISHED':
        if (decided()) status = 'completed'
        break
      case 'MATCH_STARTED':
        break // duplicate start is ignored
    }
  }

  return finalize(start, core, status, notes, history.length)
}

/**
 * Would `replay` apply this payload on top of `state`? Mirrors the guards in
 * `replay` exactly; a rejected payload never changes the replayed state.
 */
export function accepts(state: ScoreState, p: EventPayload): boolean {
  if (state.status === 'completed') return false
  switch (p.type) {
    case 'RALLY_WON':
      return state.status === 'active' && state.winner === null
    case 'SCORE_CORRECTED':
      return state.status === 'active' && isValidCorrection(state.teams, p.data)
    case 'UNDO':
      return state.undoDepth > 0
    case 'MATCH_PAUSED':
      return state.status === 'active' && state.winner === null
    case 'MATCH_RESUMED':
      return state.status === 'paused'
    case 'NOTE_ADDED':
      return p.data.text.trim().length > 0
    case 'MATCH_FINISHED':
      return state.winner !== null
    case 'MATCH_STARTED':
      return false
  }
}
