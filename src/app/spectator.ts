/**
 * Read-only Tournament Spectator loader (M20C): works in Demo mode (localStorage + Dexie)
 * and Live mode (public_tournament_view RPC with 10s polling while live).
 */
import { useEffect, useState } from 'react'
import { db } from '../db/schema'
import type { Finished, TournamentState } from '../domain/tournament'
import { isDemoMode } from '../lib/env'
import { supabase } from '../lib/supabase'
import { demoTournaments, type TournamentStatus } from './tournamentStore'

export interface SpectatorMatch {
  id: string
  status: string
  score_a: number
  score_b: number
  winner: 'A' | 'B' | null
}

export interface SpectatorTournament {
  id: string
  groupName: string
  status: TournamentStatus
  version: number
  updatedAt: string | null
  state: TournamentState
  championPlayers: string[]
  players: Map<string, { display_name: string; avatar: string }>
  matches: Map<string, SpectatorMatch>
  finished: Finished
}

function buildFinished(_state: TournamentState, matches: Map<string, SpectatorMatch>): Finished {
  const done: Finished = new Map()
  for (const m of matches.values()) {
    if (m.status === 'completed') {
      done.set(m.id, { A: m.score_a, B: m.score_b })
    }
  }
  return done
}

async function loadDemoSpectator(id: string): Promise<SpectatorTournament | null> {
  const t = await demoTournaments.load(id)
  if (!t || t === 'offline') return null
  const [group, allPlayers, allMatches] = await Promise.all([
    db.groups.get(t.groupId),
    db.players.toArray(),
    db.matches.toArray(),
  ])
  const players = new Map(allPlayers.map((p) => [p.id, { display_name: p.display_name, avatar: p.avatar }]))
  const matchIds = new Set(Object.values(t.state.called).map((c) => c?.matchId).filter((x): x is string => !!x))
  const matches = new Map<string, SpectatorMatch>(
    allMatches
      .filter((m) => matchIds.has(m.id))
      .map((m) => [m.id, { id: m.id, status: m.status, score_a: m.score_a, score_b: m.score_b, winner: m.winner }]),
  )
  return {
    id: t.id,
    groupName: group?.name ?? 'Group',
    status: t.status,
    version: t.version,
    updatedAt: t.updatedAt ?? null,
    state: t.state,
    championPlayers: t.championPlayers,
    players,
    matches,
    finished: buildFinished(t.state, matches),
  }
}

async function loadLiveSpectator(id: string): Promise<SpectatorTournament | null | 'offline'> {
  if (!supabase || !navigator.onLine) return 'offline'
  const { data, error } = await supabase.rpc('public_tournament_view', { p_id: id })
  if (error) return 'offline'
  if (!data) return null
  const raw = data as {
    id: string
    group_name: string
    status: TournamentStatus
    version: number
    updated_at: string | null
    state: TournamentState
    champion_players: string[]
    players: { id: string; display_name: string; avatar: string }[]
    matches: SpectatorMatch[]
  }
  const players = new Map((raw.players ?? []).map((p) => [p.id, { display_name: p.display_name, avatar: p.avatar }]))
  const matches = new Map((raw.matches ?? []).map((m) => [m.id, m]))
  return {
    id: raw.id,
    groupName: raw.group_name ?? 'Group',
    status: raw.status,
    version: raw.version,
    updatedAt: raw.updated_at,
    state: raw.state,
    championPlayers: raw.champion_players ?? [],
    players,
    matches,
    finished: buildFinished(raw.state, matches),
  }
}

export function useSpectatorTournament(id: string): SpectatorTournament | null | 'offline' | undefined {
  const [data, setData] = useState<SpectatorTournament | null | 'offline' | undefined>(undefined)

  useEffect(() => {
    if (!id) {
      setData(null)
      return
    }
    let live = true
    const load = async () => {
      const next = isDemoMode ? await loadDemoSpectator(id) : await loadLiveSpectator(id)
      if (live) setData(next)
    }
    void load()
    const unwatch = isDemoMode ? demoTournaments.watch(() => void load()) : () => {}
    const timer = setInterval(() => void load(), 10_000)
    return () => {
      live = false
      unwatch()
      clearInterval(timer)
    }
  }, [id])

  return data
}
