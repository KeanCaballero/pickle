/**
 * A player's whole match history for analytics (M6), loaded page by page.
 * The first page is the cached one (works offline); later pages need signal,
 * and if one fails we keep what we have and say it's partial.
 */
import { useEffect, useState } from 'react'
import type { Game } from '../domain/analytics'
import type { TeamId } from '../domain/types'
import { HISTORY_PAGE, overall, type HistoryItem } from '../sync/overall'

export interface PlayerGames {
  items: HistoryItem[]
  games: Game[]
  /** False when a later page couldn't load (no signal). */
  complete: boolean
}

export function toGame(item: HistoryItem, playerId: string): Game | null {
  const team = item.roster.find((r) => r.player_id === playerId)?.team as TeamId | undefined
  const { match } = item
  if (!team || !match.winner || !match.finished_at) return null
  return { id: match.id, finished_at: match.finished_at, won: match.winner === team, delta: item.delta, groupId: match.group_id, format: match.format }
}

export function usePlayerGames(playerId: string | undefined): PlayerGames | undefined {
  const [state, setState] = useState<{ for: string; value: PlayerGames } | null>(null)
  useEffect(() => {
    if (!playerId) return
    let live = true
    void (async () => {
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
      if (live) setState({ for: playerId, value: { items, games, complete } })
    })()
    return () => {
      live = false
    }
  }, [playerId])
  return state && state.for === playerId ? state.value : undefined
}
