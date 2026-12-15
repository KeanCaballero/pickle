import { ArrowDown, ArrowUp, Coins, Trophy } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useGroupLeague } from '../app/league'
import { useOverall } from '../app/overallHooks'
import { useSession } from '../app/session'
import { tournamentStore, type Tournament, type TournamentStore } from '../app/tournamentStore'
import { formatStart, roundName, settingsLine, teamLabel } from '../app/tournamentText'
import { organizerSave, useTournament, useTournamentMatches } from '../app/tournaments'
import { Sheet } from '../components/Sheet'
import { formatDelta } from '../domain/gameLine'
import { Button, Card, Chip, List, PageHeader } from '../ui'
import { startMatch } from '../db/repo'
import { db, type MatchRow } from '../db/schema'
import {
  allDecided, autoPair, callGame, champion, fixtures, fixtureScore, isDecided, MAX_TEAMS, MIN_TEAMS, moveTeam, nextToCall,
  seedByRating, setResult, standings, startTournament, suggestedPools, withdraw,
  type Finished, type Fixture, type TournamentState,
} from '../domain/tournament'
import { START_RATING } from '../domain/rating'

/** One tournament (M8): sign-up, then live courts, standings and bracket. */
export function TournamentPage({ store = tournamentStore }: { store?: TournamentStore }) {
  const { id = '' } = useParams()
  const t = useTournament(id, store)
  if (t === undefined) return null
  if (t === null) {
    return (
      <div>
        <PageHeader title="Tournament" back={{ to: '/home', label: 'Home' }} />
        <p className="font-semibold">This tournament isn't available. You may not be in its group.</p>
      </div>
    )
  }
  return <TournamentView t={t} store={store} />
}

function TournamentView({ t, store }: { t: Tournament; store: TournamentStore }) {
  const { playerId: me } = useSession()
  const data = useGroupLeague(t.groupId)
  const board = useOverall()
  const { finished, matches } = useTournamentMatches(t)
  const [notice, setNotice] = useState<string | null>(null)
  const s = t.state
  const isOrganizer = t.organizerId === me

  const members = data?.members ?? []
  const names = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of data?.league.players ?? []) m.set(p.id, p.display_name)
    return m
  }, [data])
  const nameOf = (pid: string) => names.get(pid) ?? 'Player'
  const teamsById = new Map(s.teams.map((x) => [x.id, x]))
  const label = (team: string | null) => (team ? teamLabel(teamsById.get(team), nameOf) : 'TBD')
  const ratings = new Map((board?.data ?? []).map((e) => [e.player.id, e.rating]))
  const rating = (pid: string) => ratings.get(pid) ?? START_RATING

  async function save(change: Parameters<typeof organizerSave>[1]) {
    setNotice(null)
    const err = await organizerSave(t, change, store)
    if (err) setNotice(err)
    return !err
  }

  return (
    <div>
      <PageHeader title={s.name} back={{ to: `/groups/${t.groupId}`, label: 'Group' }}
        status={<span className="flex items-center gap-1.5 text-sm font-semibold text-muted"><Trophy className="size-4" aria-hidden /> {formatStart(s.startsAt)}</span>} />
      <p className="text-sm font-semibold text-muted">{settingsLine(s)}</p>
      <p className="mt-1 text-sm text-muted">Run by {nameOf(t.organizerId)}{isOrganizer ? ' (you)' : ''}</p>

      {t.status === 'cancelled' && <Card className="mt-5 p-4 font-semibold">This tournament was cancelled.</Card>}
      {t.status === 'done' && <ChampionBanner t={t} done={finished} label={label} />}

      {t.status === 'upcoming' && (
        <Signup t={t} me={me} members={members.map((m) => m.player_id)} nameOf={nameOf} label={label} rating={rating}
          isOrganizer={isOrganizer} store={store} save={save} onNotice={setNotice} />
      )}
      {(t.status === 'live' || t.status === 'done') && (
        <Live t={t} me={me} done={finished} matches={matches} label={label} isOrganizer={isOrganizer} save={save} onNotice={setNotice} />
      )}

      {notice && <p role="alert" className="mt-4 text-sm font-medium text-fault">{notice}</p>}

      {isOrganizer && (t.status === 'upcoming' || t.status === 'live') && (
        <OrganizerTools t={t} me={me} members={members.map((m) => m.player_id)} nameOf={nameOf} label={label} done={finished} store={store} save={save} onNotice={setNotice} />
      )}
    </div>
  )
}

type Save = (change: (s: TournamentState) => { state: TournamentState; status?: Tournament['status']; champions?: string[] }) => Promise<boolean>

// --- sign-up ---------------------------------------------------------------------

function Signup({ t, me, members, nameOf, label, rating, isOrganizer, store, save, onNotice }: {
  t: Tournament; me: string | null; members: string[]; nameOf: (id: string) => string; label: (team: string) => string
  rating: (pid: string) => number; isOrganizer: boolean; store: TournamentStore; save: Save; onNotice: (n: string | null) => void
}) {
  const s = t.state
  const taken = new Set([...s.teams.flatMap((x) => x.players), ...s.solo])
  const signedUp = !!me && taken.has(me)
  const free = members.filter((p) => p !== me && !taken.has(p)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
  const [partner, setPartner] = useState('')
  const [pools, setPools] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const poolCount = pools ?? suggestedPools(s.teams.length)

  async function act(fn: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setBusy(true)
    onNotice(null)
    const r = await fn()
    setBusy(false)
    if (!r.ok) onNotice(r.error)
  }

  async function begin() {
    setBusy(true)
    await save((cur) => {
      const seeded = cur.manualSeeds ? cur : seedByRating(cur, rating)
      return { state: startTournament(seeded, { poolCount: cur.format === 'pools' ? poolCount : undefined }), status: 'live' }
    }).catch(() => onNotice(`A tournament needs ${MIN_TEAMS} to ${MAX_TEAMS} teams.`))
    setBusy(false)
  }

  return (
    <section className="mt-6" aria-label="Sign-up">
      <h2 className="font-semibold">Teams <span className="font-normal text-muted">{s.teams.length} signed up</span></h2>
      {s.teams.length === 0 ? (
        <p className="mt-2 rounded-2xl border border-dashed border-line p-4 text-sm text-muted">No teams yet. Be the first to sign up.</p>
      ) : (
        <ol className="mt-2 flex flex-col gap-2">
          {s.teams.map((team, i) => (
            <li key={team.id} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-2">
              <span className="numeric w-6 text-sm font-bold text-muted">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-bold">{label(team.id)}</span>
              {isOrganizer && (
                <span className="flex gap-1">
                  <button className="grid size-9 place-items-center rounded-full hover:bg-raised disabled:opacity-30" aria-label={`Move ${label(team.id)} up`}
                    disabled={busy || i === 0} onClick={() => save((cur) => ({ state: moveTeam(cur, cur.teams.findIndex((x) => x.id === team.id), -1) }))}>
                    <ArrowUp className="size-4" aria-hidden />
                  </button>
                  <button className="grid size-9 place-items-center rounded-full hover:bg-raised disabled:opacity-30" aria-label={`Move ${label(team.id)} down`}
                    disabled={busy || i === s.teams.length - 1} onClick={() => save((cur) => ({ state: moveTeam(cur, cur.teams.findIndex((x) => x.id === team.id), 1) }))}>
                    <ArrowDown className="size-4" aria-hidden />
                  </button>
                  <Button variant="ghost" size="md" className="px-3" aria-label={`Remove ${label(team.id)}`}
                    onClick={() => save((cur) => ({ state: { ...cur, teams: cur.teams.filter((x) => x.id !== team.id) } }))}>
                    Remove
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
      {isOrganizer && s.teams.length > 1 && (
        <p className="mt-2 text-sm text-muted">
          {s.manualSeeds ? 'You set the seeds by hand. ' : 'Seeds follow PickleRank when you start. '}
          <button className="font-bold text-text underline" onClick={() => save((cur) => ({ state: seedByRating(cur, rating) }))}>Seed by PickleRank</button>
        </p>
      )}

      {s.matchFormat === 'doubles' && s.solo.length > 0 && (
        <div className="mt-5">
          <h3 className="font-semibold">Looking for a partner</h3>
          <p className="mt-1 text-sm">{s.solo.map(nameOf).join(', ')}</p>
          {isOrganizer && s.solo.length >= 2 && (
            <div className="mt-2 flex gap-2">
              <Button variant="ghost" className="flex-1" onClick={() => save((cur) => ({ state: autoPair(cur, 'balanced', rating, Math.random) }))}>Auto-pair: balanced</Button>
              <Button variant="ghost" className="flex-1" onClick={() => save((cur) => ({ state: autoPair(cur, 'random', rating, Math.random) }))}>Auto-pair: random</Button>
            </div>
          )}
        </div>
      )}

      {me && (signedUp ? (
        <Button variant="ghost" className="mt-5 w-full" disabled={busy} onClick={() => act(() => store.leave(t.id))}>Leave the tournament</Button>
      ) : s.matchFormat === 'doubles' ? (
        <div className="mt-5 rounded-2xl bg-surface p-4">
          <label htmlFor="t-partner" className="label mb-2 block">Your partner</label>
          <select id="t-partner" className="field w-full" value={partner} onChange={(e) => setPartner(e.target.value)}>
            <option value="">Choose a partner</option>
            {free.map((p) => <option key={p} value={p}>{nameOf(p)}</option>)}
          </select>
          <Button className="mt-3 w-full" disabled={busy || !partner} onClick={() => act(() => store.join(t.id, partner))}>Sign up as a pair</Button>
          <Button variant="ghost" className="mt-2 w-full" disabled={busy} onClick={() => act(() => store.join(t.id, null))}>Sign up alone, pair me up</Button>
        </div>
      ) : (
        <Button className="mt-5 w-full" disabled={busy} onClick={() => act(() => store.join(t.id, null))}>Sign up</Button>
      ))}

      {isOrganizer && (
        <div className="mt-6 rounded-2xl bg-surface p-4">
          {s.format === 'pools' && (
            <>
              <label htmlFor="t-pools" className="label mb-2 block">Pools</label>
              <select id="t-pools" className="field mb-3 w-full" value={poolCount} onChange={(e) => setPools(Number(e.target.value))}>
                {[2, 3, 4, 5, 6, 7, 8].filter((n) => n * 3 <= Math.max(6, s.teams.length)).map((n) => (
                  <option key={n} value={n}>{n} pools</option>
                ))}
              </select>
            </>
          )}
          {s.solo.length > 0 && <p className="mb-2 text-sm text-muted">{s.solo.length} without a partner won't play. Auto-pair them first.</p>}
          <Button className="w-full" disabled={busy || s.teams.length < MIN_TEAMS || s.teams.length > MAX_TEAMS} onClick={begin}>
            Start the tournament
          </Button>
          {s.teams.length < MIN_TEAMS && <p className="mt-2 text-sm text-muted">Needs at least {MIN_TEAMS} teams.</p>}
          {s.teams.length > MAX_TEAMS && <p className="mt-2 text-sm text-muted">At most {MAX_TEAMS} teams.</p>}
        </div>
      )}
    </section>
  )
}

// --- live ------------------------------------------------------------------------

function Live({ t, me, done, matches, label, isOrganizer, save, onNotice }: {
  t: Tournament; me: string | null; done: Finished; matches: Map<string, MatchRow>
  label: (team: string | null) => string; isOrganizer: boolean; save: Save; onNotice: (n: string | null) => void
}) {
  const s = t.state
  const all = fixtures(s, done)
  const byId = new Map(all.map((f) => [f.id, f]))
  const onCourt = Object.entries(s.called)
    .filter(([fid, c]) => {
      const f = byId.get(fid)
      return f && c.a === f.a && c.b === f.b && !isDecided(s, f, done) && matches.get(c.matchId)?.status !== 'cancelled'
    })
    .map(([fid, c]) => ({ fid, ...c }))
    .sort((x, y) => x.court - y.court)

  useAutoCaller(t, me, done, matches, isOrganizer && t.status === 'live', save, onNotice)

  const busy = new Set(onCourt.flatMap((c) => [c.a, c.b]))
  const upNext = t.status === 'live' ? nextToCall(s, done, busy).slice(0, 3) : []
  const tables = s.format === 'single_elim' || s.format === 'double_elim' ? [] : standings(s, done)
  const bracket = all.filter((f) => f.stage !== 'pool')

  return (
    <>
      {t.status === 'live' && (
        <section className="mt-6" aria-label="On court">
          <h2 className="font-semibold">On court</h2>
          {onCourt.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{isOrganizer ? 'Calling the next games…' : 'Waiting for the organizer to call the next games.'}</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {onCourt.map((c) => {
                const m = matches.get(c.matchId)
                return (
                  <li key={c.fid}>
                    <Link to={`/matches/${c.matchId}`} className="block rounded-2xl bg-ball px-4 py-3 text-ink">
                      <span className="text-xs font-bold opacity-70">Court {c.court}</span>
                      <span className="mt-1 flex items-center gap-3">
                        <span className="min-w-0 flex-1 text-sm font-bold">{label(c.a)} <span className="opacity-60">vs</span> {label(c.b)}</span>
                        {m && <span className="numeric display text-2xl">{m.score_a}–{m.score_b}</span>}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          {upNext.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-bold text-muted">Up next</h3>
              <ul className="mt-1 flex flex-col gap-1">
                {upNext.map((f) => <li key={f.id} className="text-sm font-semibold">{label(f.a)} <span className="text-muted">vs</span> {label(f.b)}</li>)}
              </ul>
            </>
          )}
        </section>
      )}

      <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:items-start md:gap-6">
        {tables.length > 0 && (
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
                          {r.coin && <span role="img" aria-label="Placed by a coin flip" title="Tied on everything: placed by a coin flip"><Coins className="size-4 text-muted" aria-hidden /></span>}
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
        )}
        {bracket.length > 0 && <Bracket s={s} fixtures={bracket} done={done} label={label} />}
      </div>
    </>
  )
}

function Bracket({ s, fixtures: fx, done, label }: { s: TournamentState; fixtures: Fixture[]; done: Finished; label: (team: string | null) => string }) {
  const main = fx.filter((f) => f.stage === 'bracket')
  const rounds = Math.max(0, ...main.map((f) => f.round + 1))
  const third = fx.find((f) => f.stage === 'third')
  const waiting = s.format === 'pools' && main.every((f) => !f.a && !f.b)
  const columns = s.format === 'double_elim' ? doubleColumns(fx) : [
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
                {c.games.map((f) => <GameRow key={f.id} s={s} f={f} done={done} label={label} />)}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/** Double elimination: winners rounds, losers rounds, then the grand final (and its game 2). */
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

function ChampionBanner({ t, done, label }: { t: Tournament; done: Finished; label: (team: string | null) => string }) {
  const winner = champion(t.state, done) ?? t.state.teams.find((x) => x.players.join() === [...t.championPlayers].sort().join())?.id ?? null
  return (
    <section className="mt-5 rounded-[var(--radius-panel)] bg-ball p-5 text-ink" aria-label="Champions">
      <p className="flex items-center gap-1.5 text-sm font-semibold opacity-80"><Trophy className="size-4" aria-hidden /> {t.state.matchFormat === 'singles' ? 'Champion' : 'Champions'}</p>
      <p className="mt-1 text-3xl font-semibold">{winner ? label(winner) : 'Decided'}</p>
    </section>
  )
}

/**
 * On the organizer's phone while the page is open: fills every free court
 * with the next games (no team twice at once), creating each match here.
 * When every game is decided, finishes the tournament.
 */
function useAutoCaller(t: Tournament, me: string | null, done: Finished, matches: Map<string, MatchRow>, active: boolean, save: Save, onNotice: (n: string | null) => void) {
  const running = useRef(false)
  /** The version we last saved from: wait for a newer one before acting again. */
  const savedFrom = useRef<number | null>(null)
  /** After a failed save, try again in a few seconds (not on every render). */
  const retryLater = () => setTimeout(() => { savedFrom.current = null }, 5000)
  useEffect(() => {
    if (!active || !me || running.current || savedFrom.current === t.version) return
    const s = t.state
    const all = fixtures(s, done)
    const byId = new Map(all.map((f) => [f.id, f]))

    if (allDecided(s, done)) {
      const win = champion(s, done)
      const players = s.teams.find((x) => x.id === win)?.players ?? []
      running.current = true
      savedFrom.current = t.version
      void save((cur) => ({ state: { ...cur, phase: 'done' }, status: 'done', champions: players }))
        .then((ok) => { if (!ok) retryLater() })
        .finally(() => { running.current = false })
      return
    }

    // A called game whose match was cancelled goes back in the queue.
    const dropped = Object.entries(s.called).filter(([fid, c]) => !s.results[fid] && matches.get(c.matchId)?.status === 'cancelled').map(([fid]) => fid)
    if (dropped.length) {
      running.current = true
      savedFrom.current = t.version
      void save((cur) => {
        const called = { ...cur.called }
        for (const fid of dropped) if (called[fid]?.matchId === s.called[fid]!.matchId) delete called[fid]
        return { state: { ...cur, called } }
      }).then((ok) => { if (!ok) retryLater() }).finally(() => { running.current = false })
      return
    }

    const live = Object.entries(s.called).filter(([fid, c]) => {
      const f = byId.get(fid)
      return f && c.a === f.a && c.b === f.b && !isDecided(s, f, done)
    })
    const usedCourts = new Set(live.map(([, c]) => c.court))
    const freeCourts = Array.from({ length: s.courts }, (_, i) => i + 1).filter((c) => !usedCourts.has(c))
    if (!freeCourts.length) return
    const busy = new Set(live.flatMap(([, c]) => [c.a, c.b]))
    const picks: Fixture[] = []
    for (const f of nextToCall(s, done, busy)) {
      if (picks.length === freeCourts.length) break
      if (busy.has(f.a!) || busy.has(f.b!)) continue
      picks.push(f)
      busy.add(f.a!).add(f.b!)
    }
    if (!picks.length) return

    running.current = true
    savedFrom.current = t.version
    void (async () => {
      // Record the calls first, then create the matches: a failed save leaves no stray match behind.
      const planned = picks.map((f, i) => ({ f, matchId: crypto.randomUUID(), court: freeCourts[i]! }))
      let applied: typeof planned = []
      const ok = await save((cur) => {
        applied = planned.filter((g) => !cur.called[g.f.id])
        return { state: applied.reduce((acc, g) => callGame(acc, g.f.id, g.matchId, g.court, g.f.a!, g.f.b!), cur) }
      })
      if (!ok) { retryLater(); return }
      const teams = new Map(s.teams.map((x) => [x.id, x.players]))
      const failed: string[] = []
      for (const g of applied) {
        try {
          await startMatch(db, {
            id: g.matchId, group_id: t.groupId, scorer_id: me, format: s.matchFormat, target_points: s.target, win_by: 2,
            teams: { A: teams.get(g.f.a!)!, B: teams.get(g.f.b!)! },
          })
        } catch {
          failed.push(g.f.id)
        }
      }
      if (failed.length) {
        onNotice("Couldn't start a game: everyone playing must still be in the group. Withdraw the team or set the result.")
        await save((cur) => {
          const called = { ...cur.called }
          for (const fid of failed) if (called[fid]?.matchId === planned.find((g) => g.f.id === fid)!.matchId) delete called[fid]
          return { state: { ...cur, called } }
        })
      }
    })().catch(() => { retryLater() }).finally(() => { running.current = false })
  }, [t, me, done, matches, active, save, onNotice])
}

// --- organizer tools -------------------------------------------------------------

function OrganizerTools({ t, me, members, nameOf, label, done, store, save, onNotice }: {
  t: Tournament; me: string | null; members: string[]; nameOf: (id: string) => string; label: (team: string | null) => string
  done: Finished; store: TournamentStore; save: Save; onNotice: (n: string | null) => void
}) {
  const s = t.state
  const [sheet, setSheet] = useState<null | 'handover' | 'cancel' | 'withdraw' | { fix: Fixture }>(null)
  const [pick, setPick] = useState('')
  const [score, setScore] = useState({ a: '', b: '' })
  const [warned, setWarned] = useState<string[] | null>(null)
  const others = members.filter((p) => p !== me).sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
  const playable = fixtures(s, done).filter((f) => f.a && f.b)
  const active = s.teams.filter((x) => !s.withdrawn.includes(x.id))
  const close = () => { setSheet(null); setPick(''); setWarned(null); setScore({ a: '', b: '' }) }

  async function submitResult(e: FormEvent) {
    e.preventDefault()
    if (!sheet || typeof sheet !== 'object') return
    const a = Number(score.a)
    const b = Number(score.b)
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a === b) return onNotice('Enter two different scores.')
    const fid = sheet.fix.id
    const { cleared } = setResult(s, fid, { a, b }, done)
    if (cleared.length && !warned) return setWarned(cleared)
    close()
    await save((cur) => ({ state: setResult(cur, fid, { a, b }, done).state }))
  }

  return (
    <section className="mt-8 rounded-2xl border border-line p-4" aria-label="Organizer">
      <h2 className="font-semibold">Organizer</h2>
      {t.status === 'live' && (
        <>
          <p className="mt-1 text-sm text-muted">Keep this page open: it calls games to courts as they free up.</p>
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer py-2 font-bold">Fix a result</summary>
            <ul className="flex flex-col gap-1">
              {playable.map((f) => {
                const sc = fixtureScore(s, f, done)
                return (
                  <li key={f.id}>
                    <button className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm hover:bg-surface" onClick={() => setSheet({ fix: f })}>
                      <span className="min-w-0 flex-1 truncate">{label(f.a)} vs {label(f.b)}</span>
                      <span className="numeric font-bold">{sc ? `${sc.a}–${sc.b}` : 'Set'}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </details>
          <Button variant="ghost" className="mt-2 w-full" onClick={() => setSheet('withdraw')}>Withdraw a team</Button>
        </>
      )}
      <Button variant="ghost" className="mt-2 w-full" onClick={() => setSheet('handover')}>Hand over to someone else</Button>
      {t.status === 'upcoming' && <Button variant="danger" className="mt-2 w-full" onClick={() => setSheet('cancel')}>Cancel the tournament</Button>}

      <Sheet open={sheet === 'handover'} onClose={close} title="Hand over the tournament">
        <p className="text-muted">They'll run it from their phone. You can't undo this yourself.</p>
        <select aria-label="New organizer" className="field mt-4 w-full" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Choose a member</option>
          {others.map((p) => <option key={p} value={p}>{nameOf(p)}</option>)}
        </select>
        <Button className="mt-4 w-full" disabled={!pick} onClick={async () => {
          const ok = await store.handover(t.id, pick)
          close()
          if (!ok) onNotice("Couldn't hand it over. Try again.")
        }}>Hand over</Button>
        <Button variant="ghost" className="mt-2 w-full" onClick={close}>Cancel</Button>
      </Sheet>

      <Sheet open={sheet === 'withdraw'} onClose={close} title="Withdraw a team">
        <p className="text-muted">{s.format !== 'round_robin'
          ? 'Their remaining games are lost by forfeit and opponents go through. Forfeits don’t change PickleRank.'
          : 'Their remaining games count as losses by forfeit. Forfeits don’t change PickleRank.'}</p>
        <select aria-label="Team" className="field mt-4 w-full" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Choose a team</option>
          {active.map((x) => <option key={x.id} value={x.id}>{label(x.id)}</option>)}
        </select>
        <Button className="mt-4 w-full" disabled={!pick} onClick={async () => {
          const team = pick
          close()
          await save((cur) => ({ state: withdraw(cur, team) }))
        }}>Withdraw</Button>
        <Button variant="ghost" className="mt-2 w-full" onClick={close}>Cancel</Button>
      </Sheet>

      <Sheet open={sheet === 'cancel'} onClose={close} title="Cancel the tournament?">
        <p className="text-muted">Everyone in the group sees it as cancelled.</p>
        <Button className="mt-5 w-full" onClick={async () => { close(); await save((cur) => ({ state: cur, status: 'cancelled' })) }}>Cancel tournament</Button>
        <Button variant="ghost" className="mt-2 w-full" onClick={close}>Keep it</Button>
      </Sheet>

      <Sheet open={!!sheet && typeof sheet === 'object'} onClose={close} title="Fix a result">
        {sheet && typeof sheet === 'object' && (
          <form onSubmit={submitResult}>
            <p className="text-sm text-muted">Counts for the tournament only. PickleRank keeps the score as played.</p>
            {(['a', 'b'] as const).map((k) => (
              <div key={k} className="mt-3">
                <label htmlFor={`fix-${k}`} className="label mb-1 block">{label(sheet.fix[k])}</label>
                <input id={`fix-${k}`} inputMode="numeric" className="field w-full" value={score[k]}
                  onChange={(e) => { setWarned(null); setScore({ ...score, [k]: e.target.value.replace(/\D/g, '').slice(0, 2) }) }} />
              </div>
            ))}
            {warned && (
              <p role="alert" className="mt-3 text-sm font-semibold text-fault">
                This changes who goes through. {warned.length} later {warned.length === 1 ? 'game' : 'games'} will be reset and played again. Tap Save again to go ahead.
              </p>
            )}
            <Button type="submit" className="mt-4 w-full" disabled={!score.a || !score.b}>Save</Button>
            <Button variant="ghost" className="mt-2 w-full" onClick={close}>Cancel</Button>
          </form>
        )}
      </Sheet>
    </section>
  )
}
