/** Shared domain types. Pure data — no React, no IO. */

export type TeamId = 'A' | 'B'
export type MatchFormat = 'singles' | 'doubles'
export type MatchStatus = 'active' | 'paused' | 'completed' | 'cancelled'
export type SyncStatus = 'pending' | 'synced' | 'rejected'

export interface Player {
  id: string
  display_name: string
  avatar: string // emoji
  created_at: string
}

/**
 * Team roster. Index 0 is the player standing in the RIGHT service court at
 * 0 points (the team's first server). For singles each team has one player.
 */
export interface Teams {
  A: string[]
  B: string[]
}

export interface MatchStartedData {
  format: MatchFormat
  target_points: number
  win_by: number
  teams: Teams
}

export interface RallyWonData {
  team: TeamId
}

export interface ScoreCorrectedData {
  score: Record<TeamId, number>
  serving_team: TeamId
  server_number: 1 | 2
  server_id: string
}

export interface NoteAddedData {
  text: string
}

export type EventPayload =
  | { type: 'MATCH_STARTED'; data: MatchStartedData }
  | { type: 'RALLY_WON'; data: RallyWonData }
  | { type: 'MATCH_PAUSED'; data: Record<string, never> }
  | { type: 'MATCH_RESUMED'; data: Record<string, never> }
  | { type: 'UNDO'; data: Record<string, never> }
  | { type: 'SCORE_CORRECTED'; data: ScoreCorrectedData }
  | { type: 'NOTE_ADDED'; data: NoteAddedData }
  | { type: 'MATCH_FINISHED'; data: Record<string, never> }

export type EventType = EventPayload['type']

export type MatchEvent = EventPayload & {
  event_id: string
  match_id: string
  device_id: string
  user_id: string
  seq: number
  created_at: string
  sync_status: SyncStatus
}
