import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeftRight, ChevronDown, ChevronUp, Megaphone, Minus, Plus, Shuffle, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useGame } from '../app/games'
import { FindGroupCard, useMyGroups } from '../app/groups'
import { useGroupLeague } from '../app/league'
import type { SharedState } from '../app/rouletteStore'
import { LAST_GROUP_KEY, useSharedRoulette, type SharedRoulette } from '../app/sharedRoulette'
import { useSession } from '../app/session'
import { LazyAnnouncerSheet } from '../components/lazySheets'
import { Avatar } from '../components/Avatar'
import { Sheet } from '../components/Sheet'
import { startMatch } from '../db/repo'
import { db, type MatchRow, type PlayerRow } from '../db/schema'
import { announceRouletteRound } from '../domain/announcer'
import { lineup } from '../domain/games'
import { courtSize, pairKey, sessionPlayers, startSession, type RouletteMode } from '../domain/roulette'
import { allowed, newSeed, type BaseOptions, type RouletteAction } from '../domain/rouletteActions'
import type { MatchFormat, Teams } from '../domain/types'
import { speak, useAnnouncerConfig } from '../lib/speech'
import { ActionBar, Button, Card, Chip, PageHeader, Segmented } from '../ui'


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
  // An alert opens /matches/new?group=… (redirected to /play) on that group's board.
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
        <PageHeader title="Roulette" />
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
        <div className="mb-4">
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
          <PageHeader title="Roulette" />
          <p className="text-sm text-muted">You're offline. Roulette needs a connection to load your group's courts.</p>
        </div>
      ) : (
        <Setup key={groupId} groupId={groupId} onSpin={(s) => void open(s)} />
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
  // From a game's "Start Roulette": tick its Going players once (not the waitlist).
  const gameId = new URLSearchParams(useLocation().search).get('game')
  const prefilled = useRef(false)
  const prefill = (going: string[]) => {
    if (prefilled.current || players.length === 0) return
    prefilled.current = true
    const inGroup = new Set(players.map((p) => p.id))
    setHere(new Set(going.filter((id) => inGroup.has(id)).slice(0, MAX_PLAYERS)))
  }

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

  const reason = present.length < size ? `Pick at least ${size} players` : null

  return (
    <div className="pb-24">
      <PageHeader title="Roulette" />
      <p className="text-[0.9375rem] text-muted">Pick who's here, then spin. Everyone in the group sees the courts.</p>

      {gameId && players.length > 0 && <GoingFromGame gameId={gameId} groupId={groupId} onGoing={prefill} />}
      <div className="mt-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-5">
        <div className="flex flex-col gap-4 lg:col-span-7">
          <Card as="section" aria-label="Who's here" className="p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[0.9375rem] font-semibold">Who's here? <span className="font-normal text-muted">{present.length} picked</span></h2>
              {players.length > 0 && (
                <Button variant="quiet" size="md"
                  onClick={() => setHere(allPicked ? new Set() : new Set(players.slice(0, MAX_PLAYERS).map((p) => p.id)))}>
                  {allPicked ? 'Clear' : 'Everyone'}
                </Button>
              )}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {players.map((p) => (
                <li key={p.id}>
                  <button onClick={() => toggle(p.id)} aria-pressed={here.has(p.id)}
                    className={`pressable flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left font-semibold ${here.has(p.id) ? 'pk-confirm-pulse bg-ball text-ink' : 'bg-raised hover:bg-surface'}`}>
                    <Avatar avatar={p.avatar} size="sm" />
                    <span className="truncate">{p.display_name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Button variant="ghost" to="/play/pick" className="w-full">Pick teams myself</Button>
        </div>

        <div className="mt-4 flex flex-col gap-4 lg:col-span-5 lg:mt-0">
          <Card as="section" aria-label="Game" className="flex flex-col gap-4 p-4">
            <h2 className="text-[0.9375rem] font-semibold">Game</h2>
            <Row label="Format">
              <Segmented<MatchFormat> label="Format" value={format} onChange={setFormat} options={[['doubles', 'Doubles'], ['singles', 'Singles']]} />
            </Row>
            <Row label="Teams" hint={mode === 'random' ? 'Anyone with anyone.' : 'Even games by PickleRank, mixing up recent partners.'}>
              <Segmented<RouletteMode> label="Teams" value={mode} onChange={setMode} options={[['random', 'Random'], ['balanced', 'Balanced']]} />
            </Row>
            <Row label="Courts">
              <div className="flex items-center justify-between rounded-full bg-raised p-1">
                <button className="pressable grid size-11 place-items-center rounded-full disabled:opacity-40" aria-label="Fewer courts"
                  disabled={courtCount <= 1} onClick={() => setCourts(courtCount - 1)}><Minus className="size-5" aria-hidden /></button>
                <span key={courtCount} className="numeric animate-[pop_180ms_var(--ease-snap)] text-xl font-semibold" aria-live="polite" aria-label={`${courtCount} courts`}>{courtCount}</span>
                <button className="pressable grid size-11 place-items-center rounded-full disabled:opacity-40" aria-label="More courts"
                  disabled={courtCount >= maxCourts} onClick={() => setCourts(courtCount + 1)}><Plus className="size-5" aria-hidden /></button>
              </div>
            </Row>
            <Row label="Play to">
              <Segmented<number> label="Play to" value={target} onChange={setTarget} options={[[11, '11'], [15, '15'], [21, '21']]} />
            </Row>
          </Card>
        </div>
      </div>

      <ActionBar>
        {reason && <p className="flex-1 self-center text-[0.9375rem] text-muted">{reason}</p>}
        <Button icon={Shuffle} disabled={!!reason} onClick={spin} className={reason ? '' : 'flex-1'}>
          {`Spin · ${present.length} picked`}
        </Button>
      </ActionBar>
    </div>
  )
}

/** One labelled setting in the Game card. */
/** Loads a game and reports its Going players (in order), if it belongs to this group. */
function GoingFromGame({ gameId, groupId, onGoing }: { gameId: string; groupId: string; onGoing: (ids: string[]) => void }) {
  const data = useGame(gameId)
  useEffect(() => {
    if (data && data.game.groupId === groupId) onGoing(lineup(data.rsvps, data.game.cap).in)
  }, [data, groupId, onGoing])
  return null
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <p aria-hidden className="mb-2 text-[0.8125rem] font-semibold text-muted">{label}</p>
      {children}
      {hint && <p className="mt-2 text-[0.8125rem] text-muted">{hint}</p>}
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
  /** The court player the organizer is swapping out. */
  const [swapping, setSwapping] = useState<{ court: number; out: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const name = (id: string) => byId.get(id)?.display_name ?? 'Player'
  const inSession = new Set(sessionPlayers(session))
  const notHere = players.filter((p) => !inSession.has(p.id))
  const canReshuffle = isOrganizer && session.courts.some((c) => c.teams && !c.matchId)
  const myCourt = session.courts.findIndex((c) => c.teams && [...c.teams.A, ...c.teams.B].includes(me))
  const myPlace = session.queue.indexOf(me)
  const canSitOut = myPlace >= 0 && myPlace < session.queue.length - 1

  /** To the back of the line. A member sends leave + arrive: the server lets only the organizer reorder the line. */
  function sitOut() {
    if (isOrganizer) return r.dispatch({ type: 'move', playerId: me, toIndex: session.queue.length - 1 })
    r.dispatch({ type: 'remove', playerId: me, seed: newSeed() })
    r.dispatch({ type: 'add', playerId: me, seed: newSeed() })
  }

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

  const { config: announcerCfg } = useAnnouncerConfig()
  const [announcerOpen, setAnnouncerOpen] = useState(false)
  const readyCourts = session.courts
    .map((c, idx) =>
      c.teams
        ? { court: idx + 1, teamA: c.teams.A.map(name), teamB: c.teams.B.map(name) }
        : null,
    )
    .filter((x): x is { court: number; teamA: string[]; teamB: string[] } => !!x)

  const announceCourts = () => {
    const line = announceRouletteRound(readyCourts, announcerCfg.style)
    if (!line) return
    speak(line, {
      style: announcerCfg.style,
      voiceURI: announcerCfg.voiceURI,
      rate: announcerCfg.rate,
      sfx: 'roulette',
      sfxEnabled: announcerCfg.sfx,
    })
  }

  const lastAnnouncedKey = useRef('')
  useEffect(() => {
    const sig = readyCourts.map((c) => `${c.court}:${c.teamA.join(',')}-${c.teamB.join(',')}`).join('|')
    if (!sig || sig === lastAnnouncedKey.current) return
    const hadPrevious = lastAnnouncedKey.current !== ''
    lastAnnouncedKey.current = sig
    if (hadPrevious && announcerCfg.enabled) {
      announceCourts()
    }
  })

  return (
    <div>
      <PageHeader
        title="Today's courts"
        action={
          isOrganizer ? (
            <Button variant="ghost" size="md" onClick={() => setSheet('end')} className="shrink-0">
              End session
            </Button>
          ) : undefined
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm text-muted">
            {session.format === 'doubles' ? 'Doubles' : 'Singles'} to {target} · {session.mode === 'balanced' ? 'balanced' : 'random'} teams
          </p>
          <p className="mt-0.5 text-sm text-muted">Organizer: {name(shared.organizerId)}{isOrganizer ? ' (you)' : ''}</p>
        </div>
        <div className="flex items-center gap-1.5">
          {readyCourts.length > 0 && (
            <Button variant="quiet" size="md" icon={Megaphone} onClick={announceCourts}>
              Announce
            </Button>
          )}
          <button
            type="button"
            aria-label="Announcer settings"
            title="Announcer voice & SFX"
            onClick={() => setAnnouncerOpen(true)}
            className="pressable inline-flex size-11 items-center justify-center rounded-full bg-surface text-muted hover:bg-raised hover:text-text"
          >
            <SlidersHorizontal className="size-4" aria-hidden />
          </button>
        </div>
      </div>
      <LazyAnnouncerSheet open={announcerOpen} onClose={() => setAnnouncerOpen(false)} />

      <div className="pk-stage-item mt-4 flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2" aria-live="polite">
        <p key={`${myCourt}-${myPlace}`} className="pk-text-swap font-bold">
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
            <section key={i} aria-label={`Court ${i + 1}`} className="pk-stage-item panel rounded-[var(--radius-panel)] p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-semibold">Court {i + 1}</h2>
                {c.matchId && !done && <Chip tone="live">{match?.status === 'paused' ? 'Paused' : 'Live'}</Chip>}
                {done && <Chip tone="neutral">Final</Chip>}
              </div>
              {c.teams ? (
                <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  {(['A', 'B'] as const).map((t, k) => (
                    <div key={t} className={`flex flex-col gap-1 ${k === 1 ? 'order-3 items-end text-right' : ''}`}>
                      {c.teams![t].map((id) => {
                        const body = (
                          <>
                            {k === 0 && <Avatar avatar={byId.get(id)?.avatar ?? '?'} size="sm" />}
                            <span className="truncate">{name(id)}</span>
                            {k === 1 && <Avatar avatar={byId.get(id)?.avatar ?? '?'} size="sm" />}
                          </>
                        )
                        return !c.matchId && session.queue.length > 0 && can({ type: 'swap', court: i, out: id, in: '' }) ? (
                          <button key={id} aria-label={`Swap ${name(id)}`} onClick={() => setSwapping({ court: i, out: id })}
                            className={`pressable flex min-h-11 max-w-full items-center gap-2 rounded-full font-bold ${k === 1 ? 'pl-2' : 'pr-2'}`}>
                            {k === 1 && <ArrowLeftRight className="size-4 shrink-0 text-muted" aria-hidden />}
                            {body}
                            {k === 0 && <ArrowLeftRight className="size-4 shrink-0 text-muted" aria-hidden />}
                          </button>
                        ) : (
                          <span key={id} className="flex items-center gap-2 font-bold">{body}</span>
                        )
                      })}
                      {match && <span key={t === 'A' ? match.score_a : match.score_b} className="numeric animate-[pop_220ms_var(--ease-snap)] text-5xl leading-none font-semibold">{t === 'A' ? match.score_a : match.score_b}</span>}
                    </div>
                  ))}
                  <span className="order-2 text-[0.8125rem] font-semibold text-muted">vs</span>
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted">Waiting for players. Add someone or finish another court.</p>
              )}

              <div className="mt-4 flex gap-2">
                {c.teams && !c.matchId && can({ type: 'attach', court: i, matchId: '' }) && (
                  <Button className="flex-1" onClick={() => void start(i, c.teams!)}>Start court {i + 1}</Button>
                )}
                {c.matchId && !match && <p className="text-sm text-muted">Loading the score…</p>}
                {c.matchId && match && !done && (
                  <>
                    {match.scorer_id === playerId && (
                      <Button to={`/matches/${c.matchId}/score`} className="flex-1">Score</Button>
                    )}
                    <Link to={`/matches/${c.matchId}`} viewTransition className="pressable inline-flex min-h-13 flex-1 items-center justify-center rounded-full bg-raised px-5 font-bold">
                      {match.scorer_id === playerId ? 'Final score' : `Scored by ${name(match.scorer_id)}`}
                    </Link>
                  </>
                )}
                {done && can({ type: 'next', court: i, matchId: c.matchId!, seed: 0 }) && (
                  <Button className="flex-1" onClick={() => r.dispatch({ type: 'next', court: i, matchId: c.matchId!, seed: newSeed() })}>
                    Next match
                  </Button>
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
                <span className="flex-1 truncate font-bold">{name(id)}</span>
                {isOrganizer && k > 0 && (
                  <button aria-label={`Move ${name(id)} up`} className="pressable grid size-11 place-items-center rounded-full hover:bg-raised"
                    onClick={() => r.dispatch({ type: 'move', playerId: id, toIndex: k - 1 })}>
                    <ChevronUp className="size-5" aria-hidden />
                  </button>
                )}
                {isOrganizer && k < session.queue.length - 1 && (
                  <button aria-label={`Move ${name(id)} down`} className="pressable grid size-11 place-items-center rounded-full hover:bg-raised"
                    onClick={() => r.dispatch({ type: 'move', playerId: id, toIndex: k + 1 })}>
                    <ChevronDown className="size-5" aria-hidden />
                  </button>
                )}
                {isOrganizer && id !== me && (
                  <button aria-label={`${name(id)} left`} className="pressable grid size-11 place-items-center rounded-full hover:bg-raised"
                    onClick={() => r.dispatch({ type: 'remove', playerId: id, seed: newSeed() })}>
                    <X className="size-5" aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
        {canSitOut && (
          <button className="btn btn-ghost mt-3 w-full" onClick={sitOut}>Sit out a round</button>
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
              <button className="pressable flex min-h-12 w-full items-center gap-3 rounded-2xl bg-surface px-3 font-bold hover:bg-raised"
                onClick={() => { r.dispatch({ type: 'add', playerId: p.id, seed: newSeed() }); setSheet(null) }}>
                <Avatar avatar={p.avatar} size="sm" /> {p.display_name}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      {isOrganizer && (
      <Sheet open={!!swapping} onClose={() => setSwapping(null)} title={swapping ? `Swap ${name(swapping.out)} for…` : ''}>
        <p className="mb-4 text-sm text-muted">They take this spot on Court {(swapping?.court ?? 0) + 1}. {swapping ? name(swapping.out) : ''} takes their place in the line.</p>
        <ul className="flex flex-col gap-2">
          {session.queue.map((id) => (
            <li key={id}>
              <button aria-label={name(id)} className="pressable flex min-h-12 w-full items-center gap-3 rounded-2xl bg-surface px-3 font-bold hover:bg-raised"
                onClick={() => { if (swapping) r.dispatch({ type: 'swap', court: swapping.court, out: swapping.out, in: id }); setSwapping(null) }}>
                <Avatar avatar={byId.get(id)?.avatar ?? '?'} size="sm" /> {name(id)}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
      )}

      <Sheet open={sheet === 'organizer'} onClose={() => setSheet(null)} title="Who organizes now?">
        <p className="mb-4 text-sm text-muted">They can re-shuffle, add people and end the session. You stay a player.</p>
        <ul className="flex flex-col gap-2">
          {players.filter((p) => p.id !== me).map((p) => (
            <li key={p.id}>
              <button aria-label={p.display_name} className="pressable flex min-h-12 w-full items-center gap-3 rounded-2xl bg-surface px-3 font-bold hover:bg-raised"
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
