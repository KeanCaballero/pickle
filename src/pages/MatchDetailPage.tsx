import { ArrowLeft, Trophy } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { formatDuration, matchNo, useMatch, usePlayersById } from '../app/hooks'
import { useLeague } from '../app/league'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { isDemoMode } from '../lib/env'

export function MatchDetailPage() {
  const { id = '' } = useParams()
  const view = useMatch(id)
  const players = usePlayersById()
  const { playerId } = useSession()
  const league = useLeague()

  if (view === undefined) return null
  if (view === null) {
    return (
      <div>
        <p className="font-semibold">This match doesn't exist on this device.</p>
        <Link to="/matches" className="btn btn-ghost mt-4">All matches</Link>
      </div>
    )
  }
  const { match, state, events } = view
  const live = state.status !== 'completed'
  const pending = events.filter((e) => e.sync_status === 'pending').length
  const rejected = events.filter((e) => e.sync_status === 'rejected').length

  return (
    <div>
      <Link to="/matches" className="inline-flex min-h-11 items-center gap-2 font-semibold text-muted">
        <ArrowLeft className="size-5" aria-hidden /> Matches
      </Link>
      <div className="mt-2 flex items-center gap-3">
        <h1 className="display numeric text-5xl">Match {matchNo(match.number)}</h1>
        {live && <span className="rounded-full bg-paddle px-2.5 py-1 text-xs font-extrabold text-court">● {state.status === 'paused' ? 'PAUSED' : 'LIVE'}</span>}
      </div>
      <p className="mt-1 text-sm text-muted">
        {new Date(match.started_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
        {match.format === 'doubles' ? 'Doubles' : 'Singles'} to {match.target_points} · {formatDuration(match.started_at, match.finished_at)}
      </p>

      <div className="mt-6 flex flex-col gap-2">
        {(['A', 'B'] as const).map((t) => {
          const won = state.winner === t && !live
          return (
            <div key={t} className={`flex items-center justify-between rounded-[var(--radius-panel)] px-5 py-4 ${won ? 'bg-ball text-court' : 'bg-surface'}`}>
              <div className="flex flex-col gap-1.5">
                <span className="flex items-center gap-1.5 text-xs font-extrabold opacity-70">
                  TEAM {t} {won && <><Trophy className="size-3.5" aria-hidden /> WINNER</>}
                </span>
                {state.teams[t].map((pid) => {
                  const p = players.get(pid)
                  return (
                    <span key={pid} className="flex items-center gap-2 font-bold uppercase">
                      <Avatar avatar={p?.avatar ?? '?'} size="sm" /> {p?.display_name ?? 'Unknown'}
                      <RatingDelta delta={live ? undefined : league?.changeFor(id, pid)} />
                    </span>
                  )
                })}
              </div>
              <span className="display numeric text-8xl leading-none">{state.score[t]}</span>
            </div>
          )
        })}
      </div>

      {live && match.scorer_id === playerId && (
        <Link to={`/matches/${id}/score`} className="btn btn-primary mt-6 w-full">Continue scoring</Link>
      )}
      {live && match.scorer_id !== playerId && (
        <p className="mt-6 text-sm text-muted">Scored by {players.get(match.scorer_id)?.display_name ?? 'another player'}. Live watching arrives with sync.</p>
      )}

      {state.notes.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-bold text-muted">Notes</h2>
          <ul className="flex flex-col gap-2">
            {state.notes.map((n, i) => <li key={i} className="rounded-xl bg-surface px-4 py-3">{n}</li>)}
          </ul>
        </section>
      )}

      <p className="mt-8 text-sm text-muted">
        {events.length} events saved on this device
        {!isDemoMode && pending > 0 && ` · ${pending} waiting to sync`}
        {rejected > 0 && ` · ${rejected} rejected`}
      </p>
    </div>
  )
}

function RatingDelta({ delta }: { delta: number | undefined }) {
  if (delta === undefined) return null
  return (
    <span className="numeric text-xs font-extrabold normal-case opacity-70" aria-label={`PickleRank ${delta >= 0 ? 'up' : 'down'} ${Math.abs(delta)}`}>
      {delta >= 0 ? '+' : '−'}{Math.abs(delta)}
    </span>
  )
}
