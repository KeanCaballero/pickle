import { Link } from 'react-router-dom'
import { matchNo, teamName } from '../app/hooks'
import type { MatchPlayerRow, MatchRow, PlayerRow } from '../db/schema'

interface Props {
  match: MatchRow
  roster: MatchPlayerRow[]
  players: Map<string, PlayerRow>
  meId?: string | null
}

export function MatchCard({ match, roster, players, meId }: Props) {
  const ids = (t: 'A' | 'B') => roster.filter((r) => r.team === t).sort((a, b) => a.position - b.position).map((r) => r.player_id)
  const live = match.status === 'active' || match.status === 'paused'
  const myTeam = roster.find((r) => r.player_id === meId)?.team
  const result = !live && myTeam && match.winner ? (match.winner === myTeam ? 'W' : 'L') : null
  const date = new Date(match.started_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

  return (
    <Link
      to={`/matches/${match.id}`}
      className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 rounded-2xl bg-surface px-4 py-3.5 hover:bg-raised"
    >
      <p className="flex items-center gap-2 text-xs font-semibold text-muted">
        <span className="numeric">Match {matchNo(match.number)}</span>
        <span>{date}</span>
        {live && <span className="rounded-full bg-paddle px-2 py-0.5 font-extrabold text-court">● LIVE</span>}
      </p>
      <span className="row-span-3 flex items-center gap-3">
        {result && (
          <span className={`grid size-8 place-items-center rounded-lg text-sm font-black ${result === 'W' ? 'bg-pickle text-court' : 'bg-raised text-muted'}`}>
            {result}
          </span>
        )}
        <span className="display numeric text-4xl">
          {match.score_a}–{match.score_b}
        </span>
      </span>
      <p className={`truncate font-bold uppercase ${match.winner === 'A' ? '' : 'text-muted'}`}>{teamName(ids('A'), players)}</p>
      <p className={`truncate font-bold uppercase ${match.winner === 'B' ? '' : 'text-muted'}`}>{teamName(ids('B'), players)}</p>
    </Link>
  )
}
