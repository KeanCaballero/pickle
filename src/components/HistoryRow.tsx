import { Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { matchNo } from '../app/hooks'
import type { TeamId } from '../domain/types'
import type { HistoryItem } from '../sync/overall'

const sideOf = (pid: string, item: HistoryItem): TeamId | null =>
  item.roster.find((r) => r.player_id === pid)?.team ?? null

/** One finished match from `pid`'s side: result, opponents, group, score, rating change. */
export function HistoryRow({ item, pid, nameOf, linked, tournament = false }: { item: HistoryItem; pid: string; nameOf: (id: string) => string; linked: boolean; tournament?: boolean }) {
  const { match } = item
  const side = sideOf(pid, item) ?? 'A'
  const opp: TeamId = side === 'A' ? 'B' : 'A'
  const won = match.winner === side
  const delta = item.delta
  const opponents = item.roster.filter((r) => r.team === opp).sort((a, b) => a.position - b.position).map((r) => nameOf(r.player_id)).join(' + ')
  const body = (
    <>
      <span className={`grid size-8 place-items-center rounded-lg text-sm font-black ${won ? 'bg-pickle text-ink' : 'bg-raised text-muted'}`}>{won ? 'W' : 'L'}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold">vs {opponents}</span>
        <span className="flex gap-2 text-xs text-muted">
          {tournament && <Trophy className="size-4 shrink-0 text-muted" role="img" aria-label="Tournament game" />}
          <span className="truncate font-semibold">{item.groupName || 'Former group'}</span>
          <span className="numeric">Match {matchNo(match.number)} · {side === 'A' ? match.score_a : match.score_b}–{side === 'A' ? match.score_b : match.score_a}</span>
        </span>
      </span>
      {delta !== null ? (
        <span className={`numeric font-extrabold ${delta >= 0 ? 'text-accent' : 'text-muted'}`}>{delta >= 0 ? '+' : '−'}{Math.abs(delta)}</span>
      ) : <span />}
    </>
  )
  const cls = 'grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-2xl bg-surface px-4 py-3'
  return linked ? <Link to={`/matches/${match.id}`} className={`${cls} hover:bg-raised`}>{body}</Link> : <div className={cls}>{body}</div>
}

