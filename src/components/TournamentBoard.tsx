/**
 * Shared read-only tournament Standings & Bracket display (M8 + M14 + M20C).
 */
import { Coins } from 'lucide-react'
import { roundName } from '../app/tournamentText'
import { formatDelta } from '../domain/gameLine'
import {
  fixtureScore,
  type Finished,
  type Fixture,
  type StandingRow,
  type TournamentState,
} from '../domain/tournament'
import { Chip, List } from '../ui'

export function TournamentStandings({
  s,
  tables,
  label,
}: {
  s: TournamentState
  tables: StandingRow[][]
  label: (team: string | null) => string
}) {
  if (!tables.length) return null
  return (
    <div>
      {tables.map((rows, i) => {
        const name = tables.length > 1 ? `Pool ${String.fromCharCode(65 + i)}` : 'Standings'
        return (
          <section key={i} className="mt-6">
            <h2 className="mb-2 font-semibold">{name}</h2>
            <List label={name}>
              {rows.map((r, n) => (
                <li key={r.team} className="flex min-h-13 items-center gap-3 px-4 py-2">
                  <span className="numeric w-5 text-sm font-semibold text-muted">{n + 1}</span>
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="truncate font-semibold">{label(r.team)}</span>
                    {s.withdrawn.includes(r.team) && <Chip tone="neutral">withdrew</Chip>}
                    {r.coin && (
                      <span role="img" aria-label="Placed by a coin flip" title="Tied on everything: placed by a coin flip">
                        <Coins className="size-4 text-muted" aria-hidden />
                      </span>
                    )}
                  </span>
                  <span className="numeric font-semibold">{r.wins}–{r.losses}</span>
                  <span className="numeric w-10 text-right text-sm text-muted">{formatDelta(r.pointsFor - r.pointsAgainst)}</span>
                </li>
              ))}
            </List>
          </section>
        )
      })}
      {tables.some((rows) => rows.some((r) => r.coin)) && (
        <p className="mt-2 text-[0.8125rem] text-muted">Ties go to wins, head-to-head, point difference, points scored, then a coin flip.</p>
      )}
    </div>
  )
}

export function TournamentBracket({
  s,
  fixtures: fx,
  done,
  label,
}: {
  s: TournamentState
  fixtures: Fixture[]
  done: Finished
  label: (team: string | null) => string
}) {
  const main = fx.filter((f) => f.stage === 'bracket')
  const rounds = Math.max(0, ...main.map((f) => f.round + 1))
  const third = fx.find((f) => f.stage === 'third')
  const waiting = s.format === 'pools' && main.every((f) => !f.a && !f.b)
  const columns =
    s.format === 'double_elim'
      ? doubleColumns(fx)
      : [
          ...Array.from({ length: rounds }, (_, r) => ({ title: roundName(r, rounds), games: main.filter((f) => f.round === r) })),
          ...(third ? [{ title: '3rd place', games: [third] }] : []),
        ]
  return (
    <section className="mt-6 min-w-0">
      <h2 className="font-semibold">Bracket</h2>
      {waiting && <p className="mt-1 text-sm text-muted">Fills in when every pool game is done.</p>}
      <div role="region" aria-label="Bracket" tabIndex={0} className="-mx-5 mt-2 overflow-x-auto px-5 pb-2 md:mx-0 md:px-0">
        <div className="flex gap-3">
          {columns.map((c) => (
            <div key={c.title} className="w-60 shrink-0">
              <h3 className="text-sm font-semibold text-muted">{c.title}</h3>
              <ul className="mt-1 flex flex-col gap-2">
                {c.games.map((f) => (
                  <GameRow key={f.id} s={s} f={f} done={done} label={label} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function doubleColumns(fx: Fixture[]): { title: string; games: Fixture[] }[] {
  const side = (stage: 'bracket' | 'losers', word: string) => {
    const games = fx.filter((f) => f.stage === stage)
    const rounds = [...new Set(games.map((f) => f.round))].sort((x, y) => x - y)
    return rounds.map((r, i) => ({
      title: i === rounds.length - 1 ? `${word} final` : `${word} round ${i + 1}`,
      games: games.filter((f) => f.round === r),
    }))
  }
  const finals = fx.filter((f) => f.stage === 'final')
  return [
    ...side('bracket', 'Winners'),
    ...side('losers', 'Losers'),
    ...finals.map((f) => ({ title: f.id === 'gf2' ? 'Grand final, game 2' : 'Grand final', games: [f] })),
  ]
}

function GameRow({ s, f, done, label }: { s: TournamentState; f: Fixture; done: Finished; label: (team: string | null) => string }) {
  const score = fixtureScore(s, f, done)
  const bye = f.stage === 'bracket' && f.round === 0 && (f.a === null) !== (f.b === null)
  const side = (team: string | null, pts: number | undefined, won: boolean) => (
    <span className={`flex items-center gap-2 ${score && !won ? 'text-muted' : ''}`}>
      <span className="min-w-0 flex-1 truncate font-semibold">{team ? label(team) : bye ? 'Bye' : 'TBD'}</span>
      {pts !== undefined && <span className="numeric font-semibold">{pts}</span>}
    </span>
  )
  return (
    <li className="rounded-2xl bg-surface px-4 py-2 text-sm shadow-[var(--pk-shadow)]">
      {side(f.a, score?.a, !!score && score.a > score.b)}
      {side(f.b, score?.b, !!score && score.b > score.a)}
    </li>
  )
}
