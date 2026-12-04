import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useLeague } from '../app/league'
import { matchNo, teamName } from '../app/hooks'
import { Avatar } from '../components/Avatar'
import { Form } from '../components/Form'

export function PlayerProfilePage() {
  const { id = '' } = useParams()
  const league = useLeague()
  if (!league) return null
  const player = league.players.find((p) => p.id === id)
  if (!player) {
    return (
      <div>
        <p className="font-semibold">This player isn't on this device.</p>
        <Link to="/players" className="btn btn-ghost mt-4">All players</Link>
      </div>
    )
  }
  const byId = new Map(league.players.map((p) => [p.id, p]))
  const rec = league.recordOf(id)
  const rank = league.ranked.findIndex((r) => r.player.id === id)
  const mine = league.completed
    .filter(({ rated }) => rated.teams.A.includes(id) || rated.teams.B.includes(id))
    .sort((a, b) => b.rated.finished_at.localeCompare(a.rated.finished_at) || b.rated.id.localeCompare(a.rated.id))

  return (
    <div>
      <Link to="/players" className="inline-flex min-h-11 items-center gap-2 font-semibold text-muted">
        <ArrowLeft className="size-5" aria-hidden /> Players
      </Link>
      <div className="mt-4 flex items-center gap-4">
        <Avatar avatar={player.avatar} size="lg" />
        <div>
          <h1 className="display text-5xl">{player.display_name}</h1>
          <p className="mt-1 text-sm font-semibold text-muted">
            {rank >= 0 ? `#${rank + 1} · ` : 'Not ranked yet · '}PickleRank <span className="numeric text-chalk">{league.ratingOf(id)}</span>
          </p>
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile label="Games" value={String(rec.games)} />
        <Tile label="W–L" value={`${rec.wins}–${rec.losses}`} />
        <Tile label="Win rate" value={rec.winRate === null ? '—' : `${Math.round(rec.winRate * 100)}%`} />
        <Tile label="Streak" value={rec.streak ? `${rec.streak.result}${rec.streak.count}` : '—'} />
      </dl>
      {rec.form.length > 0 && (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted">Form <Form form={rec.form} /></p>
      )}

      <section className="mt-8">
        <h2 className="mb-2 text-sm font-bold text-muted">Match history</h2>
        {mine.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">No finished matches yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {mine.map(({ match, rated }) => {
              const myTeam = rated.teams.A.includes(id) ? 'A' : 'B'
              const won = rated.winner === myTeam
              const delta = league.changeFor(match.id, id) ?? 0
              const opp = myTeam === 'A' ? 'B' : 'A'
              return (
                <li key={match.id}>
                  <Link to={`/matches/${match.id}`} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-2xl bg-surface px-4 py-3 hover:bg-raised">
                    <span className={`grid size-8 place-items-center rounded-lg text-sm font-black ${won ? 'bg-pickle text-court' : 'bg-raised text-muted'}`}>{won ? 'W' : 'L'}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold uppercase">vs {teamName(rated.teams[opp], byId)}</span>
                      <span className="numeric text-xs text-muted">Match {matchNo(match.number)} · {myTeam === 'A' ? match.score_a : match.score_b}–{myTeam === 'A' ? match.score_b : match.score_a}</span>
                    </span>
                    <span className={`numeric font-extrabold ${delta >= 0 ? 'text-ball' : 'text-muted'}`}>{delta >= 0 ? '+' : '−'}{Math.abs(delta)}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface px-4 py-3">
      <dt className="text-xs font-semibold text-muted">{label}</dt>
      <dd className="display numeric mt-1 text-4xl">{value}</dd>
    </div>
  )
}
