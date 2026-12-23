/**
 * Read-only Live Tournament Spectator View (M20C): accessible via `/watch/tournament/:id`
 * without signing in. Shows live courts, standings, bracket (incl. double-elim), and champion.
 */
import { Eye, Trophy } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useSpectatorTournament } from '../app/spectator'
import { formatStart, settingsLine, teamLabel } from '../app/tournamentText'
import { Logo } from '../components/Logo'
import { TournamentBracket, TournamentStandings } from '../components/TournamentBoard'
import { champion, fixtures, isDecided, standings } from '../domain/tournament'
import { Button, Card, Chip, PageHeader } from '../ui'

const STATUS_LABEL = {
  upcoming: 'Sign-up open',
  live: 'Live now',
  done: 'Finished',
  cancelled: 'Cancelled',
} as const

export function TournamentWatchPage() {
  const { id = '' } = useParams()
  const t = useSpectatorTournament(id)

  if (t === undefined) return null

  if (t === 'offline') {
    return (
      <main className="mx-auto max-w-3xl px-5 py-6">
        <Logo />
        <Card className="mt-6 p-5">
          <p className="font-semibold">Connect to watch this live tournament.</p>
          <p className="mt-1 text-sm text-muted">Spectator mode refreshes automatically when online.</p>
        </Card>
      </main>
    )
  }

  if (t === null) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-6">
        <Logo />
        <Card className="mt-6 p-5">
          <p className="font-semibold">Tournament not found.</p>
          <p className="mt-1 text-sm text-muted">Check the link and try again.</p>
          <Button className="mt-4" to="/">Open PICKLE</Button>
        </Card>
      </main>
    )
  }

  const s = t.state
  const nameOf = (pid: string) => t.players.get(pid)?.display_name ?? 'Player'
  const teamsById = new Map(s.teams.map((x) => [x.id, x]))
  const label = (team: string | null) => (team ? teamLabel(teamsById.get(team), nameOf) : 'TBD')

  const all = fixtures(s, t.finished)
  const byId = new Map(all.map((f) => [f.id, f]))
  const onCourt = Object.entries(s.called)
    .flatMap(([fid, c]) => {
      const f = byId.get(fid)
      return f && c && c.a === f.a && c.b === f.b && !isDecided(s, f, t.finished) ? [{ fid, ...c }] : []
    })
    .sort((x, y) => x.court - y.court)

  const tables = standings(s, t.finished)
  const bracket = all.filter((f) => f.stage !== 'pool')
  const winner =
    t.status === 'done'
      ? (champion(s, t.finished) ?? s.teams.find((x) => x.players.join() === [...t.championPlayers].sort().join())?.id ?? null)
      : null

  return (
    <main className="mx-auto max-w-4xl px-5 pt-4 pb-12">
      <div className="flex items-center justify-between gap-3">
        <Logo />
        <Chip tone={t.status === 'live' ? 'live' : 'neutral'}>{STATUS_LABEL[t.status]}</Chip>
      </div>

      <PageHeader
        title={s.name}
        status={
          <span className="flex items-center gap-1.5 text-sm font-semibold text-muted">
            <Eye className="size-4" aria-hidden /> Spectator view · {t.groupName}
          </span>
        }
      />

      <p className="text-sm font-semibold text-muted">
        {settingsLine(s)} · {formatStart(s.startsAt)}
      </p>

      {t.status === 'cancelled' && <Card className="mt-5 p-4 font-semibold">This tournament was cancelled.</Card>}

      {t.status === 'done' && (
        <section className="pk-stage-item mt-5 rounded-[var(--radius-panel)] bg-ball p-5 text-ink" aria-label="Champions">
          <p className="flex items-center gap-1.5 text-sm font-semibold opacity-80">
            <Trophy className="size-4" aria-hidden /> {s.matchFormat === 'singles' ? 'Champion' : 'Champions'}
          </p>
          <p className="mt-1 text-3xl font-semibold">{winner ? label(winner) : 'Decided'}</p>
        </section>
      )}

      {t.status === 'upcoming' && (
        <Card className="mt-5 p-4">
          <p className="font-semibold">Sign-up is open ({s.teams.length} teams signed up).</p>
          <p className="mt-1 text-sm text-muted">Live scores and bracket will appear here as soon as the organizer starts.</p>
        </Card>
      )}

      {t.status === 'live' && (
        <section className="mt-6" aria-label="Live courts">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Live courts</h2>
            <span className="text-xs font-semibold text-muted">Auto-refreshes every 10s</span>
          </div>
          {onCourt.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Waiting for the next match to be called.</p>
          ) : (
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {onCourt.map((c) => {
                const m = t.matches.get(c.matchId)
                return (
                  <li key={c.fid} className="pk-stage-item pk-card-hover rounded-2xl bg-ball px-4 py-3 text-ink">
                    <span className="text-xs font-bold opacity-70">Court {c.court}</span>
                    <span className="mt-1 flex items-center gap-3">
                      <span className="min-w-0 flex-1 text-sm font-bold">
                        {label(c.a)} <span className="opacity-60">vs</span> {label(c.b)}
                      </span>
                      {m && <span key={`${m.score_a}-${m.score_b}`} className="numeric display animate-[pop_220ms_var(--ease-snap)] text-2xl">{m.score_a}–{m.score_b}</span>}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {(t.status === 'live' || t.status === 'done') && (
        <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:items-start md:gap-6">
          <TournamentStandings s={s} tables={tables} label={label} />
          {bracket.length > 0 && <TournamentBracket s={s} fixtures={bracket} done={t.finished} label={label} />}
        </div>
      )}

      <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <p className="text-xs font-semibold text-muted">Powered by PICKLE</p>
        <Button variant="quiet" size="md" to={`/tournaments/${t.id}`}>
          Open in PICKLE
        </Button>
      </div>
    </main>
  )
}
