import { Heart, Share2, Trophy } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { auth } from '../app/auth'
import { formatDuration, matchNo, useMatch, usePlayersById } from '../app/hooks'
import { useKudos } from '../app/kudos'
import { useGroupLeague } from '../app/league'
import { useSession } from '../app/session'
import { useOrganizesSession } from '../app/sharedRoulette'
import { Avatar } from '../components/Avatar'
import { KudosSheet } from '../components/KudosSheet'
import { MatchReplayCard } from '../components/MatchReplayCard'
import { ShareCardSheet } from '../components/ShareCardSheet'
import { Sheet } from '../components/Sheet'
import { sideNames } from '../components/GameOverCard'
import { eligibleKudosRecipients } from '../domain/kudos'
import { buildMatchCard, type ShareCardPayload } from '../domain/shareCard'
import { Button, Chip, PageHeader } from '../ui'
import { useOnline } from '../lib/useOnline'
import { enterFinalScore, isFinalScore } from '../db/repo'
import { db } from '../db/schema'
import { isDemoMode } from '../lib/env'
import { useLiveMatch } from '../sync/liveMatch'

export function MatchDetailPage() {
  const { id = '' } = useParams()
  const view = useMatch(id)
  const players = usePlayersById()
  const { playerId } = useSession()
  const online = useOnline()
  const navigate = useNavigate()
  const [finalOpen, setFinalOpen] = useState(false)
  const [kudosOpen, setKudosOpen] = useState(false)
  const [shareCard, setShareCard] = useState<ShareCardPayload | null>(null)
  const { givenFor } = useKudos()
  const [takeError, setTakeError] = useState<string | null>(null)
  const [taking, setTaking] = useState(false)
  const isLive = !!view && view.state.status !== 'completed'
  useLiveMatch(id, isLive && !isDemoMode)
  const organizer = useOrganizesSession(view?.match.group_id, playerId)
  const league = useGroupLeague(view?.match.group_id)?.league

  if (view === undefined) return null
  if (view === null) {
    return (
      <div>
        <PageHeader title="Game not found" back={{ to: '/matches', label: 'Games' }} />
        <p className="text-muted">This game isn't on this device.</p>
        <Button variant="quiet" to="/matches" className="mt-4">All games</Button>
      </div>
    )
  }
  const { match, state, events } = view
  const live = state.status !== 'completed'
  const pending = events.filter((e) => e.sync_status === 'pending').length
  const rejected = events.filter((e) => e.sync_status === 'rejected').length

  return (
    <div>
      <PageHeader
        title={`Match ${matchNo(match.number)}`}
        back={{ to: '/matches', label: 'Games' }}
        status={live ? <Chip tone="live">{state.status === 'paused' ? 'Paused' : 'Live'}</Chip> : undefined}
      />
      {live && !isDemoMode && !online && (
        <p role="status" className="mt-2 text-sm font-semibold text-live">Reconnecting… showing the last known score.</p>
      )}
      <p className="text-sm text-muted">
        {new Date(match.started_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
        {match.format === 'doubles' ? 'Doubles' : 'Singles'} to {match.target_points} · {formatDuration(match.started_at, match.finished_at)}
      </p>

      <div className="pk-stage-item mt-5 flex flex-col gap-2">
        {(['A', 'B'] as const).map((t) => {
          const won = state.winner === t && !live
          return (
            <div key={t} aria-label={sideNames(state.teams[t], players)} role="group" className={`flex items-center justify-between gap-3 rounded-[1.375rem] px-5 py-4 transition-colors duration-200 ${won ? 'bg-ball text-ink' : 'bg-surface'}`}>
              <div className="flex min-w-0 flex-col gap-1.5">
                {won && (
                  <span className="pk-check-pop inline-flex items-center gap-1.5 self-start rounded-full bg-ink/10 px-2.5 py-0.5 text-[0.8125rem] font-bold text-ink">
                    <Trophy className="size-3.5" aria-hidden /> Winner
                  </span>
                )}
                {state.teams[t].map((pid) => {
                  const p = players.get(pid)
                  return (
                    <span key={pid} className="flex items-center gap-2 font-semibold">
                      <Avatar avatar={p?.avatar ?? '?'} size="sm" /> {p?.display_name ?? 'Unknown'}
                      <RatingDelta delta={live ? undefined : league?.changeFor(id, pid)} />
                    </span>
                  )
                })}
              </div>
              <span key={state.score[t]} data-side-score className="numeric animate-[pop_220ms_var(--ease-snap)] text-7xl leading-none font-semibold">{state.score[t]}</span>
            </div>
          )
        })}
      </div>

      {!live && state.winner && (() => {
        const recipients = playerId && (state.teams.A.includes(playerId) || state.teams.B.includes(playerId))
          ? eligibleKudosRecipients(playerId, [...state.teams.A, ...state.teams.B])
          : []
        const givenCount = playerId ? Object.values(givenFor(id, playerId)).reduce((s, arr) => s + arr.length, 0) : 0
        return (
          <div className="mt-5 flex flex-col gap-2">
            {recipients.length > 0 && (
              <Button icon={Heart} onClick={() => setKudosOpen(true)}>
                {givenCount > 0 ? `Edit kudos (${givenCount})` : 'Give kudos'}
              </Button>
            )}
            <Button
              variant="quiet"
              className="w-full"
              icon={Share2}
              onClick={() =>
                setShareCard(
                  buildMatchCard({
                    completed: true,
                    format: match.format,
                    finishedAt: match.finished_at,
                    winner: state.winner,
                    teamA: state.teams.A.map((pid) => players.get(pid)?.display_name ?? 'Unknown'),
                    teamB: state.teams.B.map((pid) => players.get(pid)?.display_name ?? 'Unknown'),
                    scoreA: state.score.A,
                    scoreB: state.score.B,
                  }),
                )
              }
            >
              Share result
            </Button>
          </div>
        )
      })()}

      {!live && (
        <MatchReplayCard
          events={events}
          teamALabel={sideNames(state.teams.A, players)}
          teamBLabel={sideNames(state.teams.B, players)}
        />
      )}

      {live && match.scorer_id === playerId && (
        <div className="mt-6 flex flex-col gap-2">
          <Button to={`/matches/${id}/score`} className="w-full">Continue scoring</Button>
          <Button variant="quiet" className="w-full" onClick={() => setFinalOpen(true)}>Enter final score</Button>
        </div>
      )}
      {live && match.scorer_id !== playerId && (
        <div className="mt-6">
          <p className="text-sm text-muted">
            Scored by {players.get(match.scorer_id)?.display_name ?? 'another player'}.{!isDemoMode && ' The score updates live.'}
          </p>
          {playerId && (state.teams.A.includes(playerId) || state.teams.B.includes(playerId) || match.created_by === playerId || organizer) && (
            <>
              <Button className="mt-3 w-full" loading={taking} onClick={async () => {
                setTaking(true)
                setTakeError(null)
                const r = await auth.takeOverScoring(id)
                setTaking(false)
                if (r.ok) navigate(`/matches/${id}/score`)
                else setTakeError(r.error)
              }}>
                Score this match
              </Button>
              <p className="mt-2 text-[0.8125rem] text-muted">Their phone stops scoring; points it hasn't synced yet won't count.</p>
              {takeError && <p role="alert" className="pk-text-swap mt-2 text-sm font-semibold text-live">{takeError}</p>}
            </>
          )}
        </div>
      )}
      {live && playerId && (
        <FinalScoreSheet open={finalOpen} onClose={() => setFinalOpen(false)} target={state.targetPoints} winBy={state.winBy}
          sides={{ A: sideNames(state.teams.A, players), B: sideNames(state.teams.B, players) }}
          onSave={(score) => enterFinalScore(db, id, playerId, score)} />
      )}

      {state.notes.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-[0.9375rem] font-semibold">Notes</h2>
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
      <ShareCardSheet card={shareCard} onClose={() => setShareCard(null)} />
      {!live && playerId && (
        <KudosSheet
          open={kudosOpen}
          onClose={() => setKudosOpen(false)}
          matchId={id}
          fromId={playerId}
          recipientIds={eligibleKudosRecipients(playerId, [...state.teams.A, ...state.teams.B])}
          players={players}
        />
      )}
    </div>
  )
}

function FinalScoreSheet({ open, onClose, target, winBy, sides, onSave }: {
  open: boolean
  sides: { A: string; B: string }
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
      <span className="label truncate">{sides[team]}</span>
      <input aria-label={`Team ${team} score`} inputMode="numeric" pattern="[0-9]*" maxLength={2} className="field numeric text-center text-4xl font-semibold"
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
      {error && <p role="alert" className="pk-text-swap mt-3 text-sm font-semibold text-live">{error}</p>}
      <Button className="mt-5 w-full" onClick={() => void save()}>Save final score</Button>
    </Sheet>
  )
}

function RatingDelta({ delta }: { delta: number | undefined }) {
  if (delta === undefined) return null
  return (
    <Chip tone={delta >= 0 ? 'win' : 'loss'} label={`PickleRank ${delta >= 0 ? 'up' : 'down'} ${Math.abs(delta)}`}>
      {delta >= 0 ? '+' : '−'}{Math.abs(delta)}
    </Chip>
  )
}
