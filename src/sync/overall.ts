/**
 * The overall picture: everyone's overall PickleRank, any player's match
 * history, and their groups with their rank in each. Live mode reads what
 * the server stores (recompute-ratings writes it); demo mode works it out
 * from this device. Every answer is kept in `meta`, so with no signal the
 * screens show the last copy, marked stale.
 */
import { buildLeague } from '../app/league'
import { db as defaultDb, type MatchPlayerRow, type MatchRow, type PickleDB } from '../db/schema'
import { computeRatings, validRoster } from '../domain/rating'
import type { TeamId } from '../domain/types'
import { getCacheGeneration, registerCacheClearer } from '../lib/resourceCache'
import { supabase } from '../lib/supabase'
import { summarize } from '../../supabase/functions/_shared/overall.ts'

export interface PublicPlayer {
  id: string
  display_name: string
  avatar: string
}

export interface OverallEntry {
  player: PublicPlayer
  rating: number
  wins: number
  losses: number
  /** +3 = three wins in a row, -2 = two losses. */
  streak: number
  /** Last 5 results, oldest → newest. */
  form: string
}

export type HistoryMatch = Pick<
  MatchRow,
  'id' | 'number' | 'group_id' | 'format' | 'status' | 'score_a' | 'score_b' | 'winner' | 'finished_at' | 'location'
>

export interface HistoryItem {
  match: HistoryMatch
  roster: (MatchPlayerRow & { display_name: string; avatar: string })[]
  groupName: string
  /** This player's overall rating change from the match, if known. */
  delta: number | null
}

export interface PlayerGroup {
  groupId: string
  name: string
  rating: number | null
  /** 1 = top of the group; null before their first match there. */
  rank: number | null
}

export interface Cached<T> {
  data: T | null
  updatedAt: string | null
  stale: boolean
}

/** Where live answers come from (the Supabase adapter below; fakes in tests). */
export interface Remote {
  overall(): Promise<OverallEntry[]>
  history(playerId: string, before?: string): Promise<HistoryItem[]>
  playerGroups(playerId: string): Promise<PlayerGroup[]>
  recompute(): Promise<void>
}

export const HISTORY_PAGE = 30

export function makeOverall(db: PickleDB, remote: Remote | null) {
  const mem = new Map<string, { data: unknown; updatedAt: string }>()
  const inflight = new Map<string, Promise<Cached<unknown>>>()
  registerCacheClearer(() => {
    mem.clear()
    inflight.clear()
  })

  async function readCached<T>(key: string): Promise<Cached<T> | null> {
    const inMem = mem.get(key)
    if (inMem) return { data: inMem.data as T, updatedAt: inMem.updatedAt, stale: false }
    const saved = await db.meta.get(key)
    if (!saved) return null
    try {
      const parsed = JSON.parse(saved.value) as { data: T; updatedAt: string }
      mem.set(key, parsed)
      return { data: parsed.data, updatedAt: parsed.updatedAt, stale: false }
    } catch {
      return null
    }
  }

  async function cached<T>(key: string, load: () => Promise<T>): Promise<Cached<T>> {
    const existing = inflight.get(key) as Promise<Cached<T>> | undefined
    if (existing) return existing
    const gen = getCacheGeneration()
    const run: Promise<Cached<T>> = (async () => {
      if (!remote) {
        const data = await load()
        const updatedAt = new Date().toISOString()
        if (gen === getCacheGeneration()) mem.set(key, { data, updatedAt })
        return { data, updatedAt, stale: false }
      }
      try {
        const data = await load()
        const updatedAt = new Date().toISOString()
        if (gen === getCacheGeneration()) {
          mem.set(key, { data, updatedAt })
          await db.meta.put({ key, value: JSON.stringify({ data, updatedAt }) })
        }
        return { data, updatedAt, stale: false }
      } catch {
        const saved = await db.meta.get(key)
        if (!saved) return { data: null, updatedAt: null, stale: true }
        const { data, updatedAt } = JSON.parse(saved.value) as { data: T; updatedAt: string }
        if (gen === getCacheGeneration()) mem.set(key, { data, updatedAt })
        return { data, updatedAt, stale: true }
      }
    })().finally(() => {
      if (inflight.get(key) === run) inflight.delete(key)
    })
    inflight.set(key, run as Promise<Cached<unknown>>)
    return run
  }

  return {
    readCached,
    fetchOverall: () => cached('overall', () => (remote ? remote.overall() : localOverall(db))),
    fetchPlayerHistory: (playerId: string, before?: string) =>
      // Only the first page is kept for offline use.
      before
        ? (remote ? remote.history(playerId, before) : localHistory(db, playerId, before)).then((data) => ({ data, updatedAt: new Date().toISOString(), stale: false }))
        : cached(`history:${playerId}`, () => (remote ? remote.history(playerId) : localHistory(db, playerId))),
    fetchPlayerGroups: (playerId: string) =>
      cached(`groups:${playerId}`, () => (remote ? remote.playerGroups(playerId) : localPlayerGroups(db, playerId))),
    /** Ask the server to refresh overall ratings (a no-op there if nothing changed). */
    requestRecompute: async () => {
      try {
        await remote?.recompute()
      } catch {
        // next completed match or screen visit tries again
      }
    },
  }
}

// --- worked out on this device (demo mode) ----------------------------------

async function completedWithTeams(db: PickleDB) {
  const [matches, roster] = await Promise.all([db.matches.where('status').equals('completed').toArray(), db.match_players.toArray()])
  const byMatch = new Map<string, MatchPlayerRow[]>()
  for (const r of roster) byMatch.set(r.match_id, [...(byMatch.get(r.match_id) ?? []), r])
  return matches
    .filter((m) => m.winner && m.finished_at)
    .map((m) => {
      const rows = (byMatch.get(m.id) ?? []).sort((a, b) => a.position - b.position)
      const teams = { A: rows.filter((r) => r.team === 'A').map((r) => r.player_id), B: rows.filter((r) => r.team === 'B').map((r) => r.player_id) }
      return { m, rows, rated: { id: m.id, finished_at: m.finished_at!, winner: m.winner as TeamId, format: m.format, teams } }
    })
    .filter((x) => validRoster(x.rated))
}

async function localOverall(db: PickleDB): Promise<OverallEntry[]> {
  const all = await completedWithTeams(db)
  const { rows } = summarize(all.map((x) => x.rated))
  const players = new Map((await db.players.toArray()).map((p) => [p.id, p]))
  return rows
    .flatMap((r) => {
      const p = players.get(r.player_id)
      return p ? [{ player: { id: p.id, display_name: p.display_name, avatar: p.avatar }, rating: r.rating, wins: r.wins, losses: r.losses, streak: r.streak, form: r.form }] : []
    })
    .sort((a, b) => b.rating - a.rating || a.player.display_name.localeCompare(b.player.display_name))
}

async function localHistory(db: PickleDB, playerId: string, before?: string): Promise<HistoryItem[]> {
  const all = await completedWithTeams(db)
  const { changes } = computeRatings(all.map((x) => x.rated))
  const players = new Map((await db.players.toArray()).map((p) => [p.id, p]))
  const groups = new Map((await db.groups.toArray()).map((g) => [g.id, g.name]))
  return all
    .filter((x) => x.rows.some((r) => r.player_id === playerId) && (!before || x.m.finished_at! < before))
    .sort((a, b) => b.m.finished_at!.localeCompare(a.m.finished_at!) || b.m.id.localeCompare(a.m.id))
    .slice(0, HISTORY_PAGE)
    .map(({ m, rows }) => ({
      match: pickMatch(m),
      roster: rows.map((r) => ({ ...r, display_name: players.get(r.player_id)?.display_name ?? '?', avatar: players.get(r.player_id)?.avatar ?? '?' })),
      groupName: groups.get(m.group_id) ?? '',
      delta: changes[m.id]?.[playerId] ?? null,
    }))
}

async function localPlayerGroups(db: PickleDB, playerId: string): Promise<PlayerGroup[]> {
  const ids = (await db.group_members.where('player_id').equals(playerId).toArray()).map((m) => m.group_id)
  if (!ids.length) return []
  const [players, groups, allMatches] = await Promise.all([
    db.players.toArray(),
    db.groups.bulkGet(ids),
    db.matches.where('[group_id+status]').anyOf(ids.map((gid) => [gid, 'completed'] as [string, string])).toArray(),
  ])
  const matchIds = allMatches.map((m) => m.id)
  const roster = matchIds.length ? await db.match_players.where('match_id').anyOf(matchIds).toArray() : []
  const matchesByGroup = new Map<string, MatchRow[]>()
  for (const m of allMatches) {
    let list = matchesByGroup.get(m.group_id)
    if (!list) {
      list = []
      matchesByGroup.set(m.group_id, list)
    }
    list.push(m)
  }
  const out: PlayerGroup[] = []
  for (let idx = 0; idx < ids.length; idx++) {
    const g = groups[idx]
    if (!g) continue
    const league = buildLeague(players, matchesByGroup.get(g.id) ?? [], roster)
    const i = league.ranked.findIndex((r) => r.player.id === playerId)
    out.push({ groupId: g.id, name: g.name, rating: i >= 0 ? league.ranked[i]!.rating : null, rank: i >= 0 ? i + 1 : null })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

const pickMatch = (m: HistoryMatch): HistoryMatch => ({
  id: m.id, number: m.number, group_id: m.group_id, format: m.format, status: m.status,
  score_a: m.score_a, score_b: m.score_b, winner: m.winner, finished_at: m.finished_at, location: m.location,
})

// --- Supabase -----------------------------------------------------------------

function supabaseRemote(): Remote | null {
  const sb = supabase
  if (!sb) return null
  const fail = (e: unknown) => {
    throw e instanceof Error ? e : new Error(String((e as { message?: string })?.message ?? e))
  }
  return {
    async overall() {
      const { data, error } = await sb
        .from('player_ratings')
        .select('player_id,rating,wins,losses,streak,form,players(id,display_name,avatar)')
        .order('rating', { ascending: false })
      if (error) fail(error)
      return ((data ?? []) as unknown as (Omit<OverallEntry, 'player'> & { players: PublicPlayer | null })[])
        .filter((r) => r.players)
        .map(({ players, ...r }) => ({ player: players!, rating: r.rating, wins: r.wins, losses: r.losses, streak: r.streak, form: r.form }))
    },
    async history(playerId, before) {
      const { data, error } = await sb.rpc('player_matches', { p_player: playerId, p_before: before ?? null, p_limit: HISTORY_PAGE })
      if (error) fail(error)
      return ((data ?? []) as { match: HistoryMatch; roster: HistoryItem['roster'] | null; group_name: string; deltas: Record<string, number> | null }[]).map(
        (r) => ({ match: pickMatch(r.match), roster: r.roster ?? [], groupName: r.group_name, delta: r.deltas?.[playerId] ?? null }),
      )
    },
    async playerGroups(playerId) {
      const { data, error } = await sb.from('group_members').select('group_id, groups(name)').eq('player_id', playerId)
      if (error) fail(error)
      const rows = (data ?? []) as unknown as { group_id: string; groups: { name: string } | null }[]
      const ids = rows.map((r) => r.group_id)
      if (!ids.length) return []
      const { data: ratings, error: e2 } = await sb.from('group_ratings').select('group_id,player_id,rating').in('group_id', ids)
      if (e2) fail(e2)
      const all = (ratings ?? []) as { group_id: string; player_id: string; rating: number }[]
      return rows
        .map((r) => {
          const board = all.filter((x) => x.group_id === r.group_id).sort((a, b) => b.rating - a.rating)
          const i = board.findIndex((x) => x.player_id === playerId)
          return { groupId: r.group_id, name: r.groups?.name ?? '', rating: i >= 0 ? board[i]!.rating : null, rank: i >= 0 ? i + 1 : null }
        })
        .sort((a, b) => a.name.localeCompare(b.name))
    },
    async recompute() {
      const { error } = await sb.functions.invoke('recompute-ratings', { body: {} })
      if (error) fail(error)
    },
  }
}

export const overall = makeOverall(defaultDb, supabaseRemote())
