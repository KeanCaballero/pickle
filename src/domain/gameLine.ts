/** One finished game written from a player's side: "Beat Sam & Jay · with Mariel · 11–9 · +15". */
import type { HistoryItem } from '../sync/overall'

export interface GameLine {
  won: boolean
  /** "Beat Sam & Jay" or "Lost to Sam & Jay". */
  title: string
  /** "with Mariel"; null in singles. */
  partner: string | null
  /** My score first, en dash. */
  score: string
  delta: number | null
}

export function formatDelta(d: number): string {
  return d < 0 ? `−${Math.abs(d)}` : `+${d}`
}

export function gameLine(item: HistoryItem, pid: string, nameOf: (id: string) => string): GameLine {
  const { match, roster } = item
  const side = roster.find((r) => r.player_id === pid)?.team ?? 'A'
  const names = (team: 'A' | 'B', skip?: string) =>
    roster.filter((r) => r.team === team && r.player_id !== skip).sort((a, b) => a.position - b.position).map((r) => nameOf(r.player_id))
  const won = match.winner === side
  const opponents = names(side === 'A' ? 'B' : 'A').join(' & ')
  const partners = names(side, pid)
  const [mine, theirs] = side === 'A' ? [match.score_a, match.score_b] : [match.score_b, match.score_a]
  return {
    won,
    title: `${won ? 'Beat' : 'Lost to'} ${opponents}`,
    partner: partners.length ? `with ${partners.join(' & ')}` : null,
    score: `${mine}–${theirs}`,
    delta: item.delta,
  }
}
