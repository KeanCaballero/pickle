/**
 * Local IndexedDB (Dexie) schema. Tables mirror the Supabase tables so the
 * M2 sync layer can upload rows as-is. Scoring never waits on the network:
 * every tap is written here first.
 */
import Dexie, { type Table } from 'dexie'
import type { MatchEvent, MatchFormat, MatchStatus, TeamId } from '../domain/types'

export interface PlayerRow {
  id: string
  display_name: string
  avatar: string
  created_at: string
  /** Demo mode only: SHA-256 of the PIN. Never synced. */
  pin_hash?: string
}

export interface MatchRow {
  id: string
  number: number
  created_by: string
  scorer_id: string
  format: MatchFormat
  status: MatchStatus
  target_points: number
  win_by: number
  score_a: number
  score_b: number
  winner: TeamId | null
  location: string | null
  notes: string | null
  created_at: string
  started_at: string
  finished_at: string | null
}

export interface MatchPlayerRow {
  match_id: string
  player_id: string
  team: TeamId
  /** 0 = starting right-court player. */
  position: number
}

export class PickleDB extends Dexie {
  players!: Table<PlayerRow, string>
  matches!: Table<MatchRow, string>
  match_players!: Table<MatchPlayerRow, [string, string]>
  match_events!: Table<MatchEvent, string>

  constructor(name = 'pickle') {
    super(name)
    this.version(1).stores({
      players: 'id, display_name',
      matches: 'id, status, created_at, finished_at',
      match_players: '[match_id+player_id], match_id, player_id',
      match_events: 'event_id, match_id, [match_id+seq], sync_status',
    })
  }
}

export const db = new PickleDB()
