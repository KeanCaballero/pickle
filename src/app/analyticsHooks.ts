/**
 * A player's whole match history for analytics (M6), loaded page by page.
 * The first page is the cached one (works offline); later pages need signal,
 * and if one fails we keep what we have and say it's partial.
 */
import Dexie from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../db/schema'
import type { Game } from '../domain/analytics'
import type { DetailGame } from '../domain/breakdown'
import type { TeamId } from '../domain/types'
import { getCacheGeneration, registerCacheClearer } from '../lib/resourceCache'
import { HISTORY_PAGE, overall, type HistoryItem } from '../sync/overall'

export interface PlayerGames {
  items: HistoryItem[]
  games: Game[]
  /** False when a later page couldn't load (no signal). */
  complete: boolean
}

const playerGamesCache = new Map<string, PlayerGames>()
const playerGamesInflight = new Map<string, Promise<PlayerGames>>()
registerCacheClearer(() => {
  playerGamesCache.clear()
  playerGamesInflight.clear()
})

export function toGame(item: HistoryItem, playerId: string): Game | null {
  const team = item.roster.find((r) => r.player_id === playerId)?.team as TeamId | undefined
  const { match } = item
  if (!team || !match.winner || !match.finished_at) return null
  return { id: match.id, finished_at: match.finished_at, won: match.winner === team, delta: item.delta, groupId: match.group_id, format: match.format }
}

function loadPlayerGames(playerId: string, cacheKey: string): Promise<PlayerGames> {
  const existing = playerGamesInflight.get(cacheKey)
  if (existing) return existing
  const gen = getCacheGeneration()
  const run = (async () => {
    const first = await overall.fetchPlayerHistory(playerId)
    const items = [...(first.data ?? [])]
    let complete = !first.stale
    let page = first.data ?? []
    while (complete && page.length === HISTORY_PAGE) {
      try {
        page = (await overall.fetchPlayerHistory(playerId, items.at(-1)!.match.finished_at ?? undefined)).data ?? []
        items.push(...page)
      } catch {
        complete = false
      }
    }
    const games = items.flatMap((it) => toGame(it, playerId) ?? [])
    const value: PlayerGames = { items, games, complete }
    if (gen === getCacheGeneration() && complete && !first.stale) {
      playerGamesCache.set(cacheKey, value)
    }
    return value
  })().finally(() => {
    if (playerGamesInflight.get(cacheKey) === run) playerGamesInflight.delete(cacheKey)
  })
  playerGamesInflight.set(cacheKey, run)
  return run
}

export function usePlayerGames(playerId: string | undefined): PlayerGames | undefined {
  const version = useLiveQuery(async () => {
    const range = () =>
      db.matches
        .where('[status+finished_at]')
        .between(['completed', Dexie.minKey], ['completed', Dexie.maxKey])
    const [count, latest] = await Promise.all([range().count(), range().last()])
    return `${count}:${latest?.finished_at ?? ''}`
  }, [])

  const cacheKey = playerId && version !== undefined ? `${playerId}:${version}` : ''
  const [state, setState] = useState<{ key: string; value: PlayerGames } | null>(() => {
    const hit = cacheKey ? playerGamesCache.get(cacheKey) : undefined
    return hit ? { key: cacheKey, value: hit } : null
  })

  useEffect(() => {
    if (!playerId || !cacheKey) return
    const hit = playerGamesCache.get(cacheKey)
    if (hit) {
      setState({ key: cacheKey, value: hit })
      return
    }
    let live = true
    void loadPlayerGames(playerId, cacheKey).then((value) => {
      if (live) setState({ key: cacheKey, value })
    })
    return () => {
      live = false
    }
  }, [playerId, cacheKey])
  return state && state.key === cacheKey ? state.value : (cacheKey ? playerGamesCache.get(cacheKey) : undefined)
}

/** The same game with points and who was on each side (M14 breakdown). */
export function toDetailGame(item: HistoryItem, playerId: string): DetailGame | null {
  const g = toGame(item, playerId)
  if (!g) return null
  const mine = item.roster.find((r) => r.player_id === playerId)!.team
  const { score_a, score_b } = item.match
  return {
    id: g.id, finished_at: g.finished_at, won: g.won, format: g.format,
    myPoints: mine === 'A' ? score_a : score_b,
    theirPoints: mine === 'A' ? score_b : score_a,
    partners: item.roster.filter((r) => r.team === mine && r.player_id !== playerId).map((r) => r.player_id),
    opponents: item.roster.filter((r) => r.team !== mine).map((r) => r.player_id),
  }
}
