/**
 * Match Replay & Momentum Timeline domain engine (M29).
 * Replays stored event-sourced match_events point by point, honoring UNDO,
 * and computes lead changes, side-outs, game points, and biggest scoring runs.
 */
import { replay, type ScoreState } from './scoring'
import type { MatchEvent, TeamId } from './types'

export type ReplayEventKind = 'start' | 'point' | 'sideout' | 'lead_change' | 'game_point' | 'final'

export interface ReplayFrame {
  index: number
  scoreA: number
  scoreB: number
  /** Positive favors Team A, negative favors Team B. */
  diff: number
  scoreCall: string
  servingTeam: TeamId
  serverNumber: 1 | 2
  kind: ReplayEventKind
  scoredBy: TeamId | null
  label: string
}

export interface MomentumRun {
  team: TeamId
  points: number
  fromScore: string
  toScore: string
}

export interface MatchReplaySummary {
  frames: ReplayFrame[]
  leadChanges: number
  sideOuts: number
  gamePoints: number
  biggestRun: MomentumRun | null
  /** True when the match has at least 2 rally-by-rally frames (not just a quick final-score entry). */
  hasPointByPoint: boolean
  maxAbsDiff: number
}

/**
 * Resolves the effective event list (removing undone RALLY_WON / SCORE_CORRECTED
 * events) so the replay timeline shows the true match progression cleanly.
 */
function effectiveEvents(events: readonly MatchEvent[]): MatchEvent[] {
  const ordered = [...events].sort((a, b) => a.seq - b.seq)
  const kept: MatchEvent[] = []
  for (const ev of ordered) {
    if (ev.type === 'UNDO') {
      for (let i = kept.length - 1; i >= 0; i--) {
        if (kept[i]!.type === 'RALLY_WON' || kept[i]!.type === 'SCORE_CORRECTED') {
          kept.splice(i, 1)
          break
        }
      }
      continue
    }
    if (ev.type === 'MATCH_STARTED' || ev.type === 'RALLY_WON' || ev.type === 'SCORE_CORRECTED' || ev.type === 'MATCH_FINISHED') {
      kept.push(ev)
    }
  }
  return kept
}

function leaderOf(s: ScoreState): TeamId | null {
  if (s.score.A > s.score.B) return 'A'
  if (s.score.B > s.score.A) return 'B'
  return null
}

export function buildMatchReplay(events: readonly MatchEvent[]): MatchReplaySummary {
  const clean = effectiveEvents(events)
  if (clean.length === 0 || clean[0]!.type !== 'MATCH_STARTED') {
    return {
      frames: [],
      leadChanges: 0,
      sideOuts: 0,
      gamePoints: 0,
      biggestRun: null,
      hasPointByPoint: false,
      maxAbsDiff: 1,
    }
  }

  const frames: ReplayFrame[] = []
  let prevState = replay([clean[0]!])
  frames.push({
    index: 0,
    scoreA: prevState.score.A,
    scoreB: prevState.score.B,
    diff: 0,
    scoreCall: prevState.scoreCall,
    servingTeam: prevState.servingTeam,
    serverNumber: prevState.serverNumber,
    kind: 'start',
    scoredBy: null,
    label: 'Match start',
  })

  let leadChanges = 0
  let sideOuts = 0
  let gamePoints = 0
  let lastLeader: TeamId | null = null
  let curRun: { team: TeamId; points: number; fromScore: string; toScore: string } | null = null
  let biggestRun: MomentumRun | null = null
  let rallySteps = 0

  const prefix: MatchEvent[] = [clean[0]!]
  for (let i = 1; i < clean.length; i++) {
    const ev = clean[i]!
    prefix.push(ev)
    if (ev.type === 'MATCH_FINISHED') continue
    const nextState = replay(prefix)
    const changed =
      nextState.score.A !== prevState.score.A ||
      nextState.score.B !== prevState.score.B ||
      nextState.servingTeam !== prevState.servingTeam ||
      nextState.serverNumber !== prevState.serverNumber ||
      nextState.winner !== prevState.winner

    if (!changed) continue
    if (ev.type === 'RALLY_WON') rallySteps += 1

    const scoredA = nextState.score.A > prevState.score.A
    const scoredB = nextState.score.B > prevState.score.B
    const scoredBy: TeamId | null = scoredA ? 'A' : scoredB ? 'B' : null
    const isSideOut = nextState.servingTeam !== prevState.servingTeam
    if (isSideOut) sideOuts += 1

    const nextLeader = leaderOf(nextState)
    const isLeadChange = nextLeader !== null && lastLeader !== null && nextLeader !== lastLeader
    if (isLeadChange) leadChanges += 1
    if (nextLeader !== null) lastLeader = nextLeader

    const isGamePoint = !!nextState.gamePoint && !nextState.winner
    if (isGamePoint) gamePoints += 1

    if (scoredBy) {
      const gained = scoredBy === 'A' ? nextState.score.A - prevState.score.A : nextState.score.B - prevState.score.B
      if (curRun && curRun.team === scoredBy) {
        curRun = {
          team: curRun.team,
          points: curRun.points + gained,
          fromScore: curRun.fromScore,
          toScore: `${nextState.score.A}–${nextState.score.B}`,
        }
      } else {
        curRun = {
          team: scoredBy,
          points: gained,
          fromScore: `${prevState.score.A}–${prevState.score.B}`,
          toScore: `${nextState.score.A}–${nextState.score.B}`,
        }
      }
      if (!biggestRun || curRun.points > biggestRun.points) {
        biggestRun = {
          team: curRun.team,
          points: curRun.points,
          fromScore: curRun.fromScore,
          toScore: curRun.toScore,
        }
      }
    } else if (isSideOut) {
      curRun = null
    }

    let kind: ReplayEventKind = 'point'
    let label = `Score ${nextState.scoreCall}`
    if (nextState.winner) {
      kind = 'final'
      label = `Final · ${nextState.score.A}–${nextState.score.B}`
    } else if (isGamePoint) {
      kind = 'game_point'
      label = `Game point · ${nextState.scoreCall}`
    } else if (isLeadChange) {
      kind = 'lead_change'
      label = `Lead change · ${nextState.scoreCall}`
    } else if (isSideOut) {
      kind = 'sideout'
      label = `Side out · ${nextState.scoreCall}`
    } else if (!scoredBy) {
      label = `Server #${nextState.serverNumber} · ${nextState.scoreCall}`
    }

    frames.push({
      index: frames.length,
      scoreA: nextState.score.A,
      scoreB: nextState.score.B,
      diff: nextState.score.A - nextState.score.B,
      scoreCall: nextState.scoreCall,
      servingTeam: nextState.servingTeam,
      serverNumber: nextState.serverNumber,
      kind,
      scoredBy,
      label,
    })

    prevState = nextState
  }

  const maxAbsDiff = Math.max(2, ...frames.map((f) => Math.abs(f.diff)))
  return {
    frames,
    leadChanges,
    sideOuts,
    gamePoints,
    biggestRun: biggestRun && biggestRun.points >= 2 ? biggestRun : null,
    hasPointByPoint: rallySteps >= 2,
    maxAbsDiff,
  }
}
