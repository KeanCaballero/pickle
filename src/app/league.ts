import { useLiveQuery } from 'dexie-react-hooks'
import { db, type GroupMemberRow, type MatchPlayerRow, type MatchRow, type PlayerRow } from '../db/schema'
import { computeRatings, START_RATING, validRoster, type RatedMatch } from '../domain/rating'
import { seasonChampion, seasonOf } from '../domain/seasons'
import { playerRecord, type PlayerRecord } from '../domain/stats'
import type { TeamId } from '../domain/types'

export interface CompletedMatch {
  match: MatchRow
  rated: RatedMatch
}

export interface League {
  players: PlayerRow[]
  completed: CompletedMatch[]
  ratingOf: (playerId: string) => number
  changeFor: (matchId: string, playerId: string) => number | undefined
  recordOf: (playerId: string) => PlayerRecord
  /** Players with at least one completed match, best first. */
  ranked: { player: PlayerRow; rating: number; record: PlayerRecord }[]
  unranked: PlayerRow[]
}

function teamsOf(roster: MatchPlayerRow[]): Record<TeamId, string[]> {
  const ids = (t: TeamId) => roster.filter((r) => r.team === t).sort((a, b) => a.position - b.position).map((r) => r.player_id)
  return { A: ids('A'), B: ids('B') }
}

/** Everything derived from completed matches (spec rule: one source of truth). */
export function buildLeague(players: PlayerRow[], matches: MatchRow[], roster: MatchPlayerRow[]): League {
  const byMatch = new Map<string, MatchPlayerRow[]>()
  for (const r of roster) {
    let list = byMatch.get(r.match_id)
    if (!list) {
      list = []
      byMatch.set(r.match_id, list)
    }
    list.push(r)
  }

  const completed: CompletedMatch[] = matches
    .filter((m) => m.status === 'completed' && m.winner && m.finished_at)
    .map((m) => ({
      match: m,
      rated: { id: m.id, finished_at: m.finished_at!, winner: m.winner!, teams: teamsOf(byMatch.get(m.id) ?? []) },
    }))
    .filter(({ match, rated }) => validRoster({ format: match.format, teams: rated.teams }))

  const { ratings, changes } = computeRatings(completed.map((c) => c.rated))

  const matchesByPlayer = new Map<string, { id: string; finished_at: string; myTeam: TeamId; winner: TeamId }[]>()
  for (const { rated } of completed) {
    for (const pid of rated.teams.A) {
      let list = matchesByPlayer.get(pid)
      if (!list) {
        list = []
        matchesByPlayer.set(pid, list)
      }
      list.push({ id: rated.id, finished_at: rated.finished_at, myTeam: 'A', winner: rated.winner })
    }
    for (const pid of rated.teams.B) {
      let list = matchesByPlayer.get(pid)
      if (!list) {
        list = []
        matchesByPlayer.set(pid, list)
      }
      list.push({ id: rated.id, finished_at: rated.finished_at, myTeam: 'B', winner: rated.winner })
    }
  }

  const recordCache = new Map<string, PlayerRecord>()
  const recordOf = (pid: string) => {
    let rec = recordCache.get(pid)
    if (!rec) {
      rec = playerRecord(matchesByPlayer.get(pid) ?? [])
      recordCache.set(pid, rec)
    }
    return rec
  }

  const ranked = players
    .filter((p) => ratings.has(p.id))
    .map((player) => ({ player, rating: ratings.get(player.id)!, record: recordOf(player.id) }))
    .sort((a, b) => b.rating - a.rating || a.player.display_name.localeCompare(b.player.display_name))

  return {
    players,
    completed,
    ratingOf: (pid) => ratings.get(pid) ?? START_RATING,
    changeFor: (mid, pid) => changes[mid]?.[pid],
    recordOf,
    ranked,
    unranked: players.filter((p) => !ratings.has(p.id)).sort((a, b) => a.display_name.localeCompare(b.display_name)),
  }
}

export function useLeague(): League | undefined {
  return useLiveQuery(async () => {
    const [players, matches, roster] = await Promise.all([
      db.players.toArray(),
      db.matches.toArray(),
      db.match_players.toArray(),
    ])
    return buildLeague(players, matches, roster)
  }, [])
}

export interface GroupLeague {
  league: League
  /** Current members, hosts first, then by name. */
  members: (GroupMemberRow & { player: PlayerRow })[]
  /** Current members without a finished match in this group. */
  unranked: PlayerRow[]
}

/**
 * One group's league: only its matches count. Everyone who played in them
 * stays ranked (even after leaving); "not ranked yet" is current members only.
 */
export function buildGroupLeague(players: PlayerRow[], matches: MatchRow[], roster: MatchPlayerRow[], memberRows: GroupMemberRow[]): GroupLeague {
  const league = buildLeague(players, matches, roster)
  const byId = new Map(players.map((p) => [p.id, p]))
  const rated = new Set(league.ranked.map((r) => r.player.id))
  const members = memberRows
    .flatMap((m) => (byId.has(m.player_id) ? [{ ...m, player: byId.get(m.player_id)! }] : []))
    .sort((a, b) => (a.role === b.role ? a.player.display_name.localeCompare(b.player.display_name) : a.role === 'host' ? -1 : 1))
  const unranked = members
    .filter((m) => !rated.has(m.player_id))
    .map((m) => m.player)
    .sort((a, b) => a.display_name.localeCompare(b.display_name))
  return { league, members, unranked }
}

export function useGroupLeague(groupId: string | undefined): GroupLeague | undefined {
  return useLiveQuery(async () => {
    if (!groupId) return undefined
    const [players, matches, memberRows] = await Promise.all([
      db.players.toArray(),
      db.matches.where('[group_id+status]').equals([groupId, 'completed']).toArray(),
      db.group_members.where('group_id').equals(groupId).toArray(),
    ])
    const matchIds = matches.map((m) => m.id)
    const roster = matchIds.length ? await db.match_players.where('match_id').anyOf(matchIds).toArray() : []
    return buildGroupLeague(players, matches, roster, memberRows)
  }, [groupId])
}

export interface PastSeason {
  id: string
  league: League
  /** Best-ranked player with enough matches that season, or null. */
  champion: League['ranked'][number] | null
}

export interface GroupSeasons {
  current: { id: string } & GroupLeague
  /** Seasons before the current one that had finished matches, newest first. */
  past: PastSeason[]
}

/** A group's league per season: only that season's matches count, so everyone starts at 1000. */
export function buildGroupSeasons(players: PlayerRow[], matches: MatchRow[], roster: MatchPlayerRow[], memberRows: GroupMemberRow[], now: Date): GroupSeasons {
  const currentId = seasonOf(now.toISOString())
  const bySeason = new Map<string, MatchRow[]>()
  for (const m of matches) {
    if (m.status !== 'completed' || !m.finished_at) continue
    const id = seasonOf(m.finished_at)
    let list = bySeason.get(id)
    if (!list) {
      list = []
      bySeason.set(id, list)
    }
    list.push(m)
  }
  const past = [...bySeason.keys()]
    .filter((id) => id < currentId)
    .sort((a, b) => b.localeCompare(a))
    .map((id) => {
      const league = buildLeague(players, bySeason.get(id)!, roster)
      return { id, league, champion: seasonChampion(league.ranked) }
    })
    .filter((s) => s.league.completed.length > 0)
  return { current: { id: currentId, ...buildGroupLeague(players, bySeason.get(currentId) ?? [], roster, memberRows) }, past }
}

export function useGroupSeasons(groupId: string | undefined): GroupSeasons | undefined {
  return useLiveQuery(async () => {
    if (!groupId) return undefined
    const [players, matches, memberRows] = await Promise.all([
      db.players.toArray(),
      db.matches.where('[group_id+status]').equals([groupId, 'completed']).toArray(),
      db.group_members.where('group_id').equals(groupId).toArray(),
    ])
    const matchIds = matches.map((m) => m.id)
    const roster = matchIds.length ? await db.match_players.where('match_id').anyOf(matchIds).toArray() : []
    return buildGroupSeasons(players, matches, roster, memberRows, new Date())
  }, [groupId])
}

export function usePlayerSeasonTitles(playerId: string | undefined): number {
  return useLiveQuery(
    async () => {
      if (!playerId) return 0
      const [players, members] = await Promise.all([
        db.players.toArray(),
        db.group_members.where('player_id').equals(playerId).toArray(),
      ])
      const groupIds = members.map((m) => m.group_id)
      if (!groupIds.length) return 0
      const matches = await db.matches
        .where('[group_id+status]')
        .anyOf(groupIds.map((gid) => [gid, 'completed'] as [string, string]))
        .toArray()
      const matchIds = matches.map((m) => m.id)
      const roster = matchIds.length ? await db.match_players.where('match_id').anyOf(matchIds).toArray() : []
      const matchesByGroup = new Map<string, MatchRow[]>()
      for (const m of matches) {
        let list = matchesByGroup.get(m.group_id)
        if (!list) {
          list = []
          matchesByGroup.set(m.group_id, list)
        }
        list.push(m)
      }
      const now = new Date()
      let count = 0
      for (const gid of groupIds) {
        const seasons = buildGroupSeasons(players, matchesByGroup.get(gid) ?? [], roster, [], now)
        for (const s of seasons.past) {
          if (s.champion?.player.id === playerId) count++
        }
      }
      return count
    },
    [playerId],
    0,
  )
}
