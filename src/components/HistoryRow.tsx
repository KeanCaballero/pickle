import { Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDelta, gameLine } from '../domain/gameLine'
import type { HistoryItem } from '../sync/overall'
import { Chip } from '../ui/Chip'

/** One finished game from `pid`'s side: "Beat Sam & Jay · with Mariel · Crew", score and +/−. */
export function HistoryRow({ item, pid, nameOf, linked, tournament = false }: { item: HistoryItem; pid: string; nameOf: (id: string) => string; linked: boolean; tournament?: boolean }) {
  const g = gameLine(item, pid, nameOf)
  const body = (
    <>
      <Chip tone={g.won ? 'win' : 'loss'} label={g.won ? 'Won' : 'Lost'}>{g.won ? 'W' : 'L'}</Chip>
      <span className="min-w-0">
        <span className="block truncate font-semibold">{g.title}</span>
        <span className="flex min-w-0 items-center gap-1 text-[0.8125rem] text-muted">
          {tournament && <Trophy className="size-4 shrink-0" role="img" aria-label="Tournament game" />}
          {g.partner && <span className="shrink-0">{g.partner} ·</span>}
          <span className="truncate">{item.groupName || 'Former group'}</span>
        </span>
      </span>
      <span className="text-right">
        <span className="numeric block font-semibold whitespace-nowrap">{g.score}</span>
        {g.delta !== null && (
          <span className={`numeric block text-[0.8125rem] font-semibold ${g.delta >= 0 ? 'text-win' : 'text-live'}`} aria-label={`PickleRank ${g.delta >= 0 ? 'up' : 'down'} ${Math.abs(g.delta)}`}>
            {formatDelta(g.delta)}
          </span>
        )}
      </span>
    </>
  )
  const cls = 'grid min-h-15 grid-cols-[auto_1fr_auto] items-center gap-3 rounded-2xl bg-surface px-4 py-2.5'
  return linked ? <Link to={`/matches/${item.match.id}`} viewTransition className={`pk-row-interactive pk-card-hover ${cls} hover:bg-raised`}>{body}</Link> : <div className={cls}>{body}</div>
}
