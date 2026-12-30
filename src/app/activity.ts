import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { db, type MatchPlayerRow } from '../db/schema'
import { achievements } from '../domain/achievements'
import { buildActivity, type ActivityItem } from '../domain/activity'
import type { Answer } from '../domain/games'
import { toAchievementMatch } from '../components/Achievements'
import { usePlayerGames } from './analyticsHooks'
import { gameStore, type GameStore } from './gameStore'
import { pendingAnswer, useGames } from './games'
import { useMyGroups } from './groups'
import { useSession } from './session'
import { useTournaments } from './tournaments'

const seenKey = (playerId: string) => `pickle.activity.seen.${playerId}`
const SEEN_EVENT = 'pickle:activity-seen'

/** The feed for the signed-in player; undefined while loading. */
export function useActivity(store: GameStore = gameStore): ActivityItem[] | undefined {
  const { playerId } = useSession()
  const me = playerId ?? ''
  const groups = useMyGroups()
  const ids = groups?.map((g) => g.id)
  const games = useGames(ids, store)
  const tournaments = useTournaments(ids)
  const history = usePlayerGames(playerId ?? undefined)
  const [answers, setAnswers] = useState<{ key: string; v: Record<string, Answer> }>()
  const gameKey = games ? games.map((g) => g.id).join() : null

  useEffect(() => {
    if (!games || gameKey === null || !me) return
    let live = true
    void store.myAnswers(me, games.map((g) => g.id)).then((r) => {
      if (live) setAnswers({ key: gameKey, v: r === 'offline' ? {} : r })
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameKey, me, store])

  const local = useLiveQuery(async () => {
    if (!ids) return undefined
    if (!ids.length) return { matches: [], roster: [] as MatchPlayerRow[], members: [] }
    const [matches, members] = await Promise.all([
      db.matches
        .where('[group_id+status]')
        .anyOf(ids.map((gid) => [gid, 'completed'] as [string, string]))
        .toArray(),
      db.group_members.where('group_id').anyOf(ids).toArray(),
    ])
    const matchIds = matches.map((m) => m.id)
    const roster = matchIds.length ? await db.match_players.where('match_id').anyOf(matchIds).toArray() : []
    return { matches, roster, members }
  }, [ids?.join()])

  return useMemo(() => {
    if (!groups || !games || !tournaments || !local || !history || answers?.key !== gameKey) return undefined
    const rosterByMatch = new Map<string, { A: MatchPlayerRow[]; B: MatchPlayerRow[] }>()
    for (const r of local.roster) {
      let entry = rosterByMatch.get(r.match_id)
      if (!entry) {
        entry = { A: [], B: [] }
        rosterByMatch.set(r.match_id, entry)
      }
      entry[r.team].push(r)
    }
    const team = (matchId: string, side: 'A' | 'B') =>
      (rosterByMatch.get(matchId)?.[side] ?? []).sort((a, b) => a.position - b.position).map((r) => r.player_id)

    return buildActivity({
      matches: local.matches.filter((m) => m.finished_at).map((m) => ({
        id: m.id, groupId: m.group_id, finishedAt: m.finished_at!, winner: m.winner, scoreA: m.score_a, scoreB: m.score_b,
        teams: { A: team(m.id, 'A'), B: team(m.id, 'B') },
      })),
      games: games.filter((g) => g.createdAt).map((g) => ({
        id: g.id, groupId: g.groupId, hostId: g.hostId, startsAt: g.startsAt, place: g.place, status: g.status,
        createdAt: g.createdAt!, updatedAt: g.updatedAt ?? g.createdAt!, myAnswer: pendingAnswer(g.id) ?? answers.v[g.id] ?? null,
      })),
      members: local.members.map((m) => ({ groupId: m.group_id, playerId: m.player_id, joinedAt: m.joined_at })),
      tournaments: tournaments.filter((t) => t.updatedAt).map((t) => ({
        id: t.id, groupId: t.groupId, name: t.state.name, status: t.status, updatedAt: t.updatedAt!, champions: t.championPlayers,
      })),
      badges: achievements(history.items.map(toAchievementMatch), me)
        .filter((b) => b.earnedAt).map((b) => ({ id: b.id, title: b.title, earnedAt: b.earnedAt! })),
    }, me)
  }, [groups, games, tournaments, local, history, answers, gameKey, me])
}

/** When this player last opened Activity (ISO), or '' if never. */
export function useSeen(): [string, () => void] {
  const { playerId } = useSession()
  const key = seenKey(playerId ?? '')
  const [seen, setSeen] = useState(() => localStorage.getItem(key) ?? '')
  useEffect(() => {
    const sync = () => setSeen(localStorage.getItem(key) ?? '')
    sync()
    window.addEventListener(SEEN_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(SEEN_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [key])
  const markSeen = () => {
    localStorage.setItem(key, new Date().toISOString())
    window.dispatchEvent(new Event(SEEN_EVENT))
  }
  return [seen, markSeen]
}

/** Something in "For you" is newer than the last visit to Activity. */
export function useUnread(): boolean {
  const items = useActivity()
  const [seen] = useSeen()
  return !!items?.some((i) => i.forYou && i.at > seen)
}
