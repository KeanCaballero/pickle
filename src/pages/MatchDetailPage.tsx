import { ArrowLeft, Trophy } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { auth } from '../app/auth'
import { formatDuration, matchNo, useMatch, usePlayersById } from '../app/hooks'
import { useLeague } from '../app/league'
import { useSession } from '../app/session'
import { useOrganizesSession } from '../app/sharedRoulette'
import { Avatar } from '../components/Avatar'
import { Sheet } from '../components/Sheet'
import { useOnline } from '../components/StatusPill'
import { enterFinalScore, isFinalScore } from '../db/repo'
import { db } from '../db/schema'
import { isDemoMode } from '../lib/env'
import { useLiveMatch } from '../sync/liveMatch'

export function MatchDetailPage() {
  const { id = '' } = useParams()
  const view = useMatch(id)
  const players = usePlayersById()
  const { playerId } = useSession()
  const league = useLeague()
  const online = useOnline()
  const navigate = useNavigate()
  const [finalOpen, setFinalOpen] = useState(false)
  const [takeError, setTakeError] = useState<string | null>(null)
  const [taking, setTaking] = useState(false)
  const isLive = !!view && view.state.status !== 'completed'
  useLiveMatch(id, isLive && !isDemoMode)
  const organizer = useOrganizesSession(view?.match.group_id, playerId)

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
      {live && !isDemoMode && !online && (
        <p role="status" className="mt-2 text-sm font-semibold text-paddle">Reconnecting… showing the last known score.</p>
      )}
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
        <div className="mt-6 flex flex-col gap-2">
          <Link to={`/matches/${id}/score`} className="btn btn-primary w-full">Continue scoring</Link>
          <button className="btn btn-ghost w-full" onClick={() => setFinalOpen(true)}>Enter final score</button>
        </div>
      )}
      {live && match.scorer_id !== playerId && (
        <div className="mt-6">
          <p className="text-sm text-muted">
            Scored by {players.get(match.scorer_id)?.display_name ?? 'another player'}.{!isDemoMode && ' The score updates live.'}
          </p>
          {playerId && (state.teams.A.includes(playerId) || state.teams.B.includes(playerId) || match.created_by === playerId || organizer) && (
            <>
              <button className="btn btn-primary mt-3 w-full" disabled={taking} onClick={async () => {
                setTaking(true)
                setTakeError(null)
                const r = await auth.takeOverScoring(id)
                setTaking(false)
                if (r.ok) navigate(`/matches/${id}/score`)
                else setTakeError(r.error)
              }}>
                Score this match
              </button>
              <p className="mt-2 text-xs text-muted">Their phone stops scoring; points it hasn't synced yet won't count.</p>
              {takeError && <p role="alert" className="mt-2 text-sm font-semibold text-paddle">{takeError}</p>}
            </>
          )}
        </div>
      )}
      {live && playerId && (
        <FinalScoreSheet open={finalOpen} onClose={() => setFinalOpen(false)} target={state.targetPoints} winBy={state.winBy}
          onSave={(score) => enterFinalScore(db, id, playerId, score)} />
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

function FinalScoreSheet({ open, onClose, target, winBy, onSave }: {
  open: boolean
  onClose: () => void
  target: number
  winBy: number
  onSave: (score: { A: number; B: number }) => Promise<boolean>
}) {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [error, setError] = useState<string | null>(null)
  const field = (team: 'A' | 'B', value: string, set: (v: string) => void) => (
    <label className="flex flex-1 flex-col gap-1">
      <span className="label">Team {team}</span>
      <input aria-label={`Team ${team} score`} inputMode="numeric" pattern="[0-9]*" maxLength={2} className="field display numeric text-center text-4xl"
        value={value} onChange={(e) => set(e.target.value.replace(/\D/g, ''))} />
    </label>
  )
  async function save() {
    const score = { A: Number(a), B: Number(b) }
    if (a === '' || b === '' || !isFinalScore(score, target, winBy)) {
      return setError(`That score can't end a game to ${target}, win by ${winBy}.`)
    }
    if (await onSave(score)) onClose()
    else setError("Couldn't save. The match may already be finished.")
  }
  return (
    <Sheet open={open} onClose={onClose} title="Enter final score">
      <p className="text-sm text-muted">For a court nobody scored live. Ratings and stats count it.</p>
      <div className="mt-4 flex gap-3">
        {field('A', a, setA)}
        {field('B', b, setB)}
      </div>
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-paddle">{error}</p>}
      <button className="btn btn-primary mt-5 w-full" onClick={save}>Save final score</button>
    </Sheet>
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
