import { useLiveQuery } from 'dexie-react-hooks'
import { Shuffle, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { FindGroupCard, useMyGroups } from '../app/groups'
import { useGroupLeague } from '../app/league'
import type { SharedState } from '../app/rouletteStore'
import { LAST_GROUP_KEY, useSharedRoulette, type SharedRoulette } from '../app/sharedRoulette'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { Sheet } from '../components/Sheet'
import { startMatch } from '../db/repo'
import { db, type MatchRow, type PlayerRow } from '../db/schema'
import { courtSize, pairKey, sessionPlayers, startSession, type RouletteMode } from '../domain/roulette'
import { allowed, newSeed, type BaseOptions, type RouletteAction } from '../domain/rouletteActions'
import type { MatchFormat, Teams } from '../domain/types'


const MAX_PLAYERS = 30
/** Partnerships from this many recent group matches count as "recent". */
const RECENT_MATCHES = 10

/** Ratings and recent partners for balanced mode, from the group's own matches. */
function useRouletteOptions(groupId: string | undefined): BaseOptions {
  const data = useGroupLeague(groupId)
  return useMemo(() => {
    const completed = [...(data?.league.completed ?? [])]
      .sort((a, b) => (b.rated.finished_at ?? '').localeCompare(a.rated.finished_at ?? ''))
      .slice(0, RECENT_MATCHES)
    const recentPartners = new Set(
      completed.flatMap(({ rated }) => [rated.teams.A, rated.teams.B].filter((t) => t.length === 2).map(([a, b]) => pairKey(a!, b!))),
    )
    return { rating: (id: string) => data?.league.ratingOf(id) ?? 1000, recentPartners }
  }, [data])
}

function useGroupPlayers(groupId: string | undefined) {
  return useLiveQuery(
    async () => {
      if (!groupId) return []
      const ids = (await db.group_members.where('group_id').equals(groupId).toArray()).map((m) => m.player_id)
      const rows = (await db.players.bulkGet(ids)).filter((p): p is PlayerRow => !!p)
      return rows.sort((a, b) => a.display_name.localeCompare(b.display_name))
    },
    [groupId],
    [] as PlayerRow[],
  )
}

export function RoulettePage() {
  const myGroups = useMyGroups()
  // An alert opens /matches/new?group=… on that group's board.
  const fromAlert = new URLSearchParams(useLocation().search).get('group')
  const [picked, setPicked] = useState<string | null>(() => fromAlert || localStorage.getItem(LAST_GROUP_KEY))
  useEffect(() => {
    if (!fromAlert) return
    localStorage.setItem(LAST_GROUP_KEY, fromAlert)
    setPicked(fromAlert)
  }, [fromAlert])
  const groupId = myGroups?.some((g) => g.id === picked) ? picked! : myGroups?.[0]?.id
  const base = useRouletteOptions(groupId)
  const shared = useSharedRoulette(groupId, base)
  const [error, setError] = useState<string | null>(null)

  if (myGroups && myGroups.length === 0) {
    return (
      <div>
        <h1 className="display text-6xl">Pickle Roulette</h1>
        <FindGroupCard reason="Join or start a group first: Roulette shuffles your group's players onto courts." />
      </div>
    )
  }

  async function open(state: SharedState) {
    setError(null)
    const r = await shared.open(state)
    if (r === 'taken') setError('Someone in the group just started a session. Here it is.')
    if (r === 'offline') setError("You're offline. Starting a session needs a connection.")
    if (r === 'denied') setError("You can't start a session for this group.")
  }

  return (
    <div>
      {myGroups && myGroups.length > 1 && (
        <div className="mb-6">
          <label htmlFor="roulette-group" className="label mb-2 block">Which group?</label>
          <select id="roulette-group" className="field w-full" value={groupId ?? ''}
            onChange={(e) => { setPicked(e.target.value); localStorage.setItem(LAST_GROUP_KEY, e.target.value); setError(null) }}>
            {myGroups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
      )}
      {error && <p role="alert" className="mb-4 rounded-xl bg-paddle/20 px-4 py-3 text-sm font-semibold">{error}</p>}
      {!groupId || shared.shared === undefined ? null : shared.shared && shared.view ? (
        <Board groupId={groupId} r={shared} />
      ) : shared.offline ? (
        <div>
          <h1 className="display text-6xl">Pickle Roulette</h1>
          <p className="mt-4 text-sm text-muted">You're offline. Roulette needs a connection to load your group's courts.</p>
        </div>
      ) : (
        <div>
          <h1 className="display text-6xl">Pickle Roulette</h1>
          <Setup key={groupId} groupId={groupId} onSpin={(s) => void open(s)} />
        </div>
      )}
    </div>
  )
}

// --- setup ---------------------------------------------------------------------

function Setup({ groupId, onSpin }: { groupId: string; onSpin: (s: SharedState) => void }) {
  const players = useGroupPlayers(groupId)
  const options = useRouletteOptions(groupId)
  const [here, setHere] = useState<Set<string>>(new Set())
  const [format, setFormat] = useState<MatchFormat>('doubles')
  const [target, setTarget] = useState(11)
  const [courts, setCourts] = useState(1)
  const [mode, setMode] = useState<RouletteMode>('random')

  const size = courtSize(format)
  const present = players.filter((p) => here.has(p.id)).map((p) => p.id)
  const maxCourts = Math.max(1, Math.floor(present.length / size))
  const courtCount = Math.min(courts, maxCourts)
  const allPicked = players.length > 0 && present.length === Math.min(players.length, MAX_PLAYERS)
  const toggle = (id: string) =>
    setHere((h) => {
      const next = new Set(h)
      if (next.has(id)) next.delete(id)
      else if (next.size < MAX_PLAYERS) next.add(id)
      return next
    })

  function spin() {
    if (present.length < size) return
    onSpin({ target, session: startSession(present, courtCount, format, mode, { ...options, rng: Math.random }) })
  }

  return (
    <div>
      <p className="mt-2 text-sm text-muted">Pick who's here, then spin. Everyone in the group sees the courts.</p>

      <div className="mt-6 flex items-end justify-between gap-3">
        <h2 className="font-bold">Who's here? <span className="font-normal text-muted">{present.length} picked</span></h2>
        {players.length > 0 && (
          <button className="btn btn-ghost min-h-11 px-3 text-xs"
            onClick={() => setHere(allPicked ? new Set() : new Set(players.slice(0, MAX_PLAYERS).map((p) => p.id)))}>
            {allPicked ? 'Clear' : 'Everyone'}
          </button>
        )}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {players.map((p) => (
          <li key={p.id}>
            <button onClick={() => toggle(p.id)} aria-pressed={here.has(p.id)}
              className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left font-bold uppercase ${here.has(p.id) ? 'bg-ball text-court' : 'bg-surface'}`}>
              <Avatar avatar={p.avatar} size="sm" />
              <span className="truncate">{p.display_name}</span>
            </button>
          </li>
        ))}
      </ul>

      <Choice label="Format" value={format} onChange={(f) => setFormat(f as MatchFormat)} options={[['doubles', 'Doubles'], ['singles', 'Singles']]} />
      <Choice label="Teams" value={mode} onChange={(m) => setMode(m as RouletteMode)} options={[['random', 'Random'], ['balanced', 'Balanced']]} />
      <p className="mt-2 text-xs text-muted">
        {mode === 'random' ? 'Anyone with anyone.' : 'Even games by PickleRank, mixing up recent partners.'}
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <span className="text-sm font-semibold text-muted">Courts</span>
        <div className="flex items-center gap-1 rounded-full bg-surface p-1">
          <button className="size-11 rounded-full text-xl font-bold disabled:opacity-40" aria-label="Fewer courts"
            disabled={courtCount <= 1} onClick={() => setCourts(courtCount - 1)}>−</button>
          <span className="display numeric w-8 text-center text-2xl" aria-live="polite" aria-label={`${courtCount} courts`}>{courtCount}</span>
          <button className="size-11 rounded-full text-xl font-bold disabled:opacity-40" aria-label="More courts"
            disabled={courtCount >= maxCourts} onClick={() => setCourts(courtCount + 1)}>+</button>
        </div>
        <span className="text-sm font-semibold text-muted">Play to</span>
        {[11, 15, 21].map((n) => (
          <button key={n} aria-pressed={target === n} onClick={() => setTarget(n)}
            className={`display numeric min-h-11 min-w-12 rounded-xl text-2xl ${target === n ? 'bg-ball text-court' : 'bg-surface'}`}>
            {n}
          </button>
        ))}
      </div>

      {present.length > 0 && present.length < size && (
        <p className="mt-4 text-sm text-muted">Pick at least {size} players for {format}.</p>
      )}
      <button className="btn btn-primary mt-8 w-full" disabled={present.length < size} onClick={spin}>
        <Shuffle className="size-5" aria-hidden /> Spin
      </button>
      <Link to="/matches/new/pick" className="btn btn-ghost mt-3 w-full">Pick teams myself</Link>
    </div>
  )
}

function Choice({ label, value, onChange, options }: {
  label: string
  value: string
  onChange: (v: string) => void
  options: [string, string][]
}) {
  return (
    <div className="mt-5 grid grid-cols-2 gap-2 rounded-full bg-surface p-1" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`min-h-11 rounded-full text-sm font-extrabold uppercase ${value === v ? 'bg-chalk text-court' : 'text-muted'}`}>
          {text}
        </button>
      ))}
    </div>
  )
}

// --- the shared board ------------------------------------------------------------

function Board({ groupId, r }: { groupId: string; r: SharedRoulette }) {
  const { playerId } = useSession()
  const shared = r.shared!
  const session = r.view!
  const { target } = shared
  const me = playerId ?? ''
  const isOrganizer = me === shared.organizerId
  const can = (a: RouletteAction) => allowed(a, { me, organizerId: shared.organizerId, session })
  const players = useGroupPlayers(groupId)
  const byId = new Map(players.map((p) => [p.id, p]))
  const matchIds = session.courts.flatMap((c) => (c.matchId ? [c.matchId] : []))
  const matches = useLiveQuery(
    async () => new Map((await db.matches.bulkGet(matchIds)).flatMap((m) => (m ? [[m.id, m] as const] : []))),
    [matchIds.join()],
    new Map<string, MatchRow>(),
  )
  const [sheet, setSheet] = useState<null | 'end' | 'add' | 'organizer'>(null)
  const [error, setError] = useState<string | null>(null)

  const name = (id: string) => byId.get(id)?.display_name ?? 'Player'
  const inSession = new Set(sessionPlayers(session))
  const notHere = players.filter((p) => !inSession.has(p.id))
  const canReshuffle = isOrganizer && session.courts.some((c) => c.teams && !c.matchId)
  const myCourt = session.courts.findIndex((c) => c.teams && [...c.teams.A, ...c.teams.B].includes(me))
  const myPlace = session.queue.indexOf(me)

  async function start(i: number, teams: Teams) {
    if (!playerId) return
    setError(null)
    try {
      const m = await startMatch(db, { group_id: groupId, scorer_id: playerId, format: session.format, target_points: target, win_by: 2, teams })
      r.dispatch({ type: 'attach', court: i, matchId: m.id })
    } catch {
      setError("Couldn't start that court: everyone must still be in the group.")
    }
  }

  async function end() {
    setSheet(null)
    if (!(await r.end())) setError("Couldn't end the session. Ending needs a connection.")
  }

  async function handover(id: string) {
    setSheet(null)
    if (!(await r.handover(id))) setError("Couldn't change the organizer. That needs a connection.")
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="display text-5xl">Today's courts</h1>
          <p className="mt-1 text-sm text-muted">
            {session.format === 'doubles' ? 'Doubles' : 'Singles'} to {target} · {session.mode === 'balanced' ? 'balanced' : 'random'} teams
          </p>
          <p className="mt-1 text-sm text-muted">Organizer: {name(shared.organizerId)}{isOrganizer ? ' (you)' : ''}</p>
        </div>
        {isOrganizer && (
          <button className="btn btn-ghost min-h-11 px-3 text-xs" onClick={() => setSheet('end')}>End session</button>
        )}
      </div>

      <div className="mt-4 flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2" aria-live="polite">
        <p className="font-bold">
          {myCourt >= 0
            ? `You're on Court ${myCourt + 1}${session.courts[myCourt]!.matchId ? ' · playing now' : ' · head over'}`
            : myPlace >= 0
              ? `You're #${myPlace + 1} in line`
              : 'Not playing today'}
        </p>
        {inSession.has(me) ? (
          !session.leaving.includes(me) && (
            <button className="btn btn-ghost min-h-11 px-3 text-xs" onClick={() => r.dispatch({ type: 'remove', playerId: me, seed: newSeed() })}>
              I'm leaving
            </button>
          )
        ) : (
          <button className="btn btn-primary min-h-11 px-3 text-xs" onClick={() => r.dispatch({ type: 'add', playerId: me, seed: newSeed() })}>
            I'm here
          </button>
        )}
      </div>

      {(r.offline || r.pending > 0) && (
        <p className="mt-3 text-sm text-muted">
          {r.offline ? "Offline. The board updates when you're back" : 'Sending'}
          {r.pending > 0 ? ` · ${r.pending} ${r.pending === 1 ? 'change' : 'changes'} waiting` : ''}
        </p>
      )}
      {error && <p role="alert" className="mt-4 rounded-xl bg-paddle/20 px-4 py-3 text-sm font-semibold">{error}</p>}

      <div className="mt-6 flex flex-col gap-3">
        {session.courts.map((c, i) => {
          const match = c.matchId ? matches.get(c.matchId) : undefined
          const done = match?.status === 'completed'
          return (
            <section key={i} aria-label={`Court ${i + 1}`} className="panel rounded-[var(--radius-panel)] p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="display text-3xl">Court {i + 1}</h2>
                {c.matchId && !done && (
                  <span className="rounded-full bg-paddle px-2.5 py-1 text-xs font-extrabold text-court">● {match?.status === 'paused' ? 'PAUSED' : 'LIVE'}</span>
                )}
                {done && <span className="rounded-full bg-ball px-2.5 py-1 text-xs font-extrabold text-court">FINAL</span>}
              </div>
              {c.teams ? (
                <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  {(['A', 'B'] as const).map((t, k) => (
                    <div key={t} className={`flex flex-col gap-1 ${k === 1 ? 'order-3 items-end text-right' : ''}`}>
                      {c.teams![t].map((id) => (
                        <span key={id} className="flex items-center gap-2 font-bold uppercase">
                          {k === 0 && <Avatar avatar={byId.get(id)?.avatar ?? '?'} size="sm" />}
                          <span className="truncate">{name(id)}</span>
                          {k === 1 && <Avatar avatar={byId.get(id)?.avatar ?? '?'} size="sm" />}
                        </span>
                      ))}
                      {match && <span className="display numeric text-5xl leading-none">{t === 'A' ? match.score_a : match.score_b}</span>}
                    </div>
                  ))}
                  <span className="order-2 text-xs font-extrabold text-muted">VS</span>
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted">Waiting for players. Add someone or finish another court.</p>
              )}

              <div className="mt-4 flex gap-2">
                {c.teams && !c.matchId && can({ type: 'attach', court: i, matchId: '' }) && (
                  <button className="btn btn-primary flex-1" onClick={() => void start(i, c.teams!)}>Start court {i + 1}</button>
                )}
                {c.matchId && !match && <p className="text-sm text-muted">Loading the score…</p>}
                {c.matchId && match && !done && (
                  <>
                    {match.scorer_id === playerId && (
                      <Link to={`/matches/${c.matchId}/score`} className="btn btn-primary flex-1">Score</Link>
                    )}
                    <Link to={`/matches/${c.matchId}`} className="btn btn-ghost flex-1">
                      {match.scorer_id === playerId ? 'Final score' : `Scored by ${name(match.scorer_id)}`}
                    </Link>
                  </>
                )}
                {done && can({ type: 'next', court: i, matchId: c.matchId!, seed: 0 }) && (
                  <button className="btn btn-primary flex-1" onClick={() => r.dispatch({ type: 'next', court: i, matchId: c.matchId!, seed: newSeed() })}>
                    Next match
                  </button>
                )}
              </div>
            </section>
          )
        })}
      </div>

      {canReshuffle && (
        <button className="btn btn-ghost mt-3 w-full" onClick={() => r.dispatch({ type: 'reshuffle', seed: newSeed() })}>
          <Shuffle className="size-5" aria-hidden /> {session.started ? 'New teams' : 'Re-shuffle'}
        </button>
      )}

      <section aria-label="Sitting out" className="mt-8">
        <h2 className="font-bold">Sitting out <span className="font-normal text-muted">· next up first</span></h2>
        {session.queue.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nobody. Everyone's on a court.</p>
        ) : (
          <ol className="mt-3 flex flex-col gap-2">
            {session.queue.map((id, k) => (
              <li key={id} className="flex min-h-12 items-center gap-3 rounded-2xl bg-surface px-3">
                <span className="w-5 text-sm font-bold text-muted">{k + 1}</span>
                <Avatar avatar={byId.get(id)?.avatar ?? '?'} size="sm" />
                <span className="flex-1 truncate font-bold uppercase">{name(id)}</span>
                {isOrganizer && id !== me && (
                  <button aria-label={`${name(id)} left`} className="grid size-11 place-items-center rounded-full hover:bg-white/10"
                    onClick={() => r.dispatch({ type: 'remove', playerId: id, seed: newSeed() })}>
                    <X className="size-5" aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
        {session.leaving.length > 0 && (
          <p className="mt-2 text-sm text-muted">Leaving after this game: {session.leaving.map(name).join(', ')}</p>
        )}
        {isOrganizer && notHere.length > 0 && (
          <button className="btn btn-ghost mt-3 w-full" onClick={() => setSheet('add')}>Someone arrived</button>
        )}
        {isOrganizer && players.length > 1 && (
          <button className="btn btn-ghost mt-3 w-full" onClick={() => setSheet('organizer')}>Make someone organizer</button>
        )}
      </section>

      <Sheet open={sheet === 'add'} onClose={() => setSheet(null)} title="Who arrived?">
        <ul className="flex flex-col gap-2">
          {notHere.map((p) => (
            <li key={p.id}>
              <button className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-surface px-3 font-bold uppercase"
                onClick={() => { r.dispatch({ type: 'add', playerId: p.id, seed: newSeed() }); setSheet(null) }}>
                <Avatar avatar={p.avatar} size="sm" /> {p.display_name}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      <Sheet open={sheet === 'organizer'} onClose={() => setSheet(null)} title="Who organizes now?">
        <p className="mb-4 text-sm text-muted">They can re-shuffle, add people and end the session. You stay a player.</p>
        <ul className="flex flex-col gap-2">
          {players.filter((p) => p.id !== me).map((p) => (
            <li key={p.id}>
              <button aria-label={p.display_name} className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-surface px-3 font-bold uppercase"
                onClick={() => void handover(p.id)}>
                <Avatar avatar={p.avatar} size="sm" /> {p.display_name}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      <Sheet open={sheet === 'end'} onClose={() => setSheet(null)} title="End today's session?">
        <p className="text-sm text-muted">Ends it for everyone in the group. Matches already played stay in history; live courts keep going and can still be scored from Matches.</p>
        <div className="mt-5 flex gap-2">
          <button className="btn btn-ghost flex-1" onClick={() => setSheet(null)}>Keep playing</button>
          <button className="btn btn-primary flex-1" onClick={() => void end()}>End</button>
        </div>
      </Sheet>
    </div>
  )
}
