/**
 * Local IndexedDB (Dexie) schema. Tables mirror the Supabase tables so the
 * M2 sync layer can upload rows as-is. Scoring never waits on the network:
 * every tap is written here first.
 */
import Dexie, { type Table } from 'dexie'
import type { MatchEvent, MatchFormat, MatchStatus, SyncStatus, TeamId } from '../domain/types'
import { isDemoMode } from '../lib/env'

export interface PlayerRow {
  id: string
  display_name: string
  avatar: string
  created_at: string
  equipped_fx?: string | null
}

export interface GroupRow {
  id: string
  name: string
  created_by: string
  created_at: string
}

export interface GroupMemberRow {
  group_id: string
  player_id: string
  role: 'host' | 'member'
  joined_at: string
}

/** Demo databases from before groups: everyone and every match goes here. */
export const DEMO_GROUP_ID = 'demo-group'

/** Demo mode only: SHA-256 of `id:pin`. Local table, never synced (G-001). */
export interface LocalPinRow {
  player_id: string
  pin_hash: string
}

export interface MatchRow {
  id: string
  /** The group this match counts for. Every rostered player is a member. */
  group_id: string
  /** Server-assigned in live mode (null until first sync); local count in demo mode. */
  number: number | null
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
  /** Local only: does the server need this row's summary? Never uploaded. */
  sync_status: SyncStatus
}

/** Local key/value store, e.g. the download cursor. Never synced. */
export interface MetaRow {
  key: string
  value: string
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
  local_pins!: Table<LocalPinRow, string>
  meta!: Table<MetaRow, string>
  groups!: Table<GroupRow, string>
  group_members!: Table<GroupMemberRow, [string, string]>

  constructor(name = 'pickle') {
    super(name)
    this.version(1).stores({
      players: 'id, display_name',
      matches: 'id, status, created_at, finished_at',
      match_players: '[match_id+player_id], match_id, player_id',
      match_events: 'event_id, match_id, [match_id+seq], sync_status',
    })
    // v2: move demo PIN hashes off the synced players row.
    this.version(2)
      .stores({ local_pins: 'player_id' })
      .upgrade(async (tx) => {
        const pins: LocalPinRow[] = []
        await tx
          .table('players')
          .toCollection()
          .modify((p: PlayerRow & { pin_hash?: string }) => {
            if (p.pin_hash) pins.push({ player_id: p.id, pin_hash: p.pin_hash })
            delete p.pin_hash
          })
        await tx.table('local_pins').bulkPut(pins)
      })
    // v3: per-match sync status (summary upload) and the download cursor.
    this.version(3)
      .stores({ matches: 'id, status, created_at, finished_at, sync_status', meta: 'key' })
      .upgrade((tx) =>
        tx
          .table('matches')
          .toCollection()
          .modify((m: Partial<MatchRow>) => {
            m.sync_status ??= 'pending'
          }),
      )
    // v4: groups. An existing (demo) database gets one Demo group holding
    // every player (the first-created is host) and every match.
    this.version(4)
      .stores({
        matches: 'id, status, created_at, finished_at, sync_status, group_id',
        groups: 'id',
        group_members: '[group_id+player_id], group_id, player_id',
      })
      .upgrade(async (tx) => {
        const players = (await tx.table('players').toArray()) as PlayerRow[]
        if (!players.length) return
        players.sort((a, b) => a.created_at.localeCompare(b.created_at))
        const host = players[0]!
        await tx.table('groups').add({ id: DEMO_GROUP_ID, name: 'Demo group', created_by: host.id, created_at: host.created_at })
        await tx.table('group_members').bulkAdd(
          players.map((p, i) => ({ group_id: DEMO_GROUP_ID, player_id: p.id, role: i === 0 ? 'host' : 'member', joined_at: p.created_at })),
        )
        await tx
          .table('matches')
          .toCollection()
          .modify((m: Partial<MatchRow>) => {
            m.group_id ??= DEMO_GROUP_ID
          })
      })
    // v5: compound indexes for group-scoped status filters and fast completed-version checks.
    this.version(5).stores({
      matches: 'id, status, created_at, finished_at, sync_status, group_id, [group_id+status], [status+finished_at]',
    })
  }
}

/** Demo data and real (synced) data never share a database (G-002). */
export const dbNameFor = (demo: boolean) => (demo ? 'pickle' : 'pickle-live')

export const db = new PickleDB(dbNameFor(isDemoMode))
