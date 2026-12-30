import { ArrowLeft, MessageSquarePlus, Pause, PencilLine, Play, SlidersHorizontal, Undo2, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { matchNo, useMatch, usePlayersById } from '../app/hooks'
import { useSession } from '../app/session'
import { LazyAnnouncerSheet } from '../components/lazySheets'
import { GameOverCard, sideNames } from '../components/GameOverCard'
import { Sheet } from '../components/Sheet'
import { SyncIndicator } from '../ui/SyncIndicator'
import { appendEvent } from '../db/repo'
import { isDemoMode } from '../lib/env'
import { db, type PlayerRow } from '../db/schema'
import { announcement, sfxForAnnouncement } from '../domain/announcer'
import type { ScoreState } from '../domain/scoring'
import { speak, useAnnouncerConfig } from '../lib/speech'
import { buzz } from '../lib/vibration'
import { useWakeLock } from '../lib/wakeLock'
import type { EventPayload, TeamId } from '../domain/types'

type SheetKind = 'correct' | 'note' | 'announcer' | null

/** Live scoring — designed for 360–390px phones. The score dominates. */
export function ScorePage() {
  const { id = '' } = useParams()
  const view = useMatch(id)
  const players = usePlayersById()
  const { playerId } = useSession()
  const navigate = useNavigate()
  const [sheet, setSheet] = useState<SheetKind>(null)
  const saveRef = useRef<HTMLButtonElement>(null)
  const gameOver = !!view && view.state.winner !== null
  const { config: announcerCfg, toggle: toggleAnnounce } = useAnnouncerConfig()
  const announce = announcerCfg.enabled
  // What the last tap was, so the next state change is called as a rally or a correction.
  const lastTap = useRef<'rally' | 'fix'>('rally')
  const lastState = useRef<ScoreState | null>(null)
  const runRef = useRef<{ team: TeamId | null; count: number }>({ team: null, count: 0 })
  const maxDeficitRef = useRef<{ A: number; B: number }>({ A: 0, B: 0 })
  const current = view?.state ?? null
  useEffect(() => {
    if (!current) return
    const prev = lastState.current
    lastState.current = current
    const diffA = current.score.B - current.score.A
    const diffB = current.score.A - current.score.B
    if (diffA > maxDeficitRef.current.A) maxDeficitRef.current.A = diffA
    if (diffB > maxDeficitRef.current.B) maxDeficitRef.current.B = diffB
    if (!prev) return
    if (current.score.A > prev.score.A) {
      runRef.current = runRef.current.team === 'A' ? { team: 'A', count: runRef.current.count + 1 } : { team: 'A', count: 1 }
    } else if (current.score.B > prev.score.B) {
      runRef.current = runRef.current.team === 'B' ? { team: 'B', count: runRef.current.count + 1 } : { team: 'B', count: 1 }
    } else if (prev.servingTeam !== current.servingTeam) {
      runRef.current = { team: null, count: 0 }
    }
    if (!announce) return
    const comeback = current.winner ? maxDeficitRef.current[current.winner] >= 4 : false
    const text = announcement(
      prev,
      current,
      lastTap.current,
      (pid) => players.get(pid)?.display_name ?? 'Player',
      { style: announcerCfg.style, run: runRef.current.count, comeback },
    )
    const sfx = sfxForAnnouncement(prev, current, lastTap.current)
    if (text) {
      speak(text, {
        style: announcerCfg.style,
        voiceURI: announcerCfg.voiceURI,
        rate: announcerCfg.rate,
        sfx,
        sfxEnabled: announcerCfg.sfx,
      })
    }
  }, [current, announce, announcerCfg.style, announcerCfg.voiceURI, announcerCfg.rate, announcerCfg.sfx, players])

  // The deciding rally disables the rally buttons, and browsers then drop focus to
  // <body>. Hand it to Save result so a keyboard or switch user keeps their place.
  useEffect(() => {
    const active = document.activeElement
    const lost = !active || active === document.body || active.getAttribute('aria-label')?.startsWith('Rally won')
    if (gameOver && lost) saveRef.current?.focus()
  }, [gameOver])
  // Keep the phone's screen on while scoring.
  useWakeLock(!!view && view.state.status !== 'completed')

  if (view === undefined) return null
  if (view === null) return <Navigate to="/matches" replace />
  const { match, state } = view
  if (match.scorer_id !== playerId || state.status === 'completed') {
    return <Navigate to={`/matches/${id}`} replace />
  }

  const send = (payload: EventPayload) => {
    if (!playerId) return
    buzz(12)
    lastTap.current = payload.type === 'RALLY_WON' ? 'rally' : 'fix'
    void appendEvent(db, id, playerId, payload)
  }
  const name = (pid: string) => players.get(pid)?.display_name ?? '?'
  const decided = state.winner !== null
  const paused = state.status === 'paused'
  const canRally = !decided && !paused

  return (
    <div className={`mx-auto ${isDemoMode ? 'h-[calc(100dvh-2rem)]' : 'h-dvh'} max-w-xl score-layout gap-2 px-3 landscape:max-w-none pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]`}>
      <header className="score-head flex items-center justify-between gap-2 px-1">
        <Link to={`/matches/${id}`} className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full px-1 font-semibold text-muted hover:text-text">
          <ArrowLeft className="size-5" aria-hidden /> <span className="max-[420px]:sr-only">Back</span>
        </Link>
        <p className="numeric whitespace-nowrap text-lg font-semibold landscape:hidden">Match {matchNo(match.number)}</p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Announce score"
            aria-pressed={announce}
            title={announce ? 'Announcer on' : 'Announcer off'}
            onClick={toggleAnnounce}
            className={`pressable inline-flex size-11 items-center justify-center rounded-full ${announce ? 'bg-ball text-ink' : 'bg-surface text-muted'}`}
          >
            <span key={announce ? 'on' : 'off'} className="pk-icon-swap inline-flex">
              {announce ? <Volume2 className="size-5" aria-hidden /> : <VolumeX className="size-5" aria-hidden />}
            </span>
          </button>
          <button
            type="button"
            aria-label="Announcer settings"
            title="Announcer voice & SFX"
            onClick={() => setSheet('announcer')}
            className="pressable inline-flex size-11 items-center justify-center rounded-full bg-surface text-muted hover:bg-raised hover:text-text"
          >
            <SlidersHorizontal className="size-4" aria-hidden />
          </button>
          <SyncIndicator />
        </div>
      </header>

      <p key={state.scoreCall} className="score-call pk-text-swap numeric px-2 text-center text-3xl font-semibold whitespace-nowrap" aria-label={`Score call ${state.scoreCall}`}>
        {state.scoreCall}
      </p>

      <StatusStrip state={state} name={name} side={(t) => sideNames(state.teams[t], players)} />

      <div className="score-panels flex flex-col gap-2">
        {(['A', 'B'] as const).map((team) => (
          <TeamPanel
            key={team}
            team={team}
            state={state}
            players={players}
            disabled={!canRally}
            onRally={() => send({ type: 'RALLY_WON', data: { team } })}
          />
        ))}
      </div>

      {decided ? (
        <GameOverCard
          state={state}
          match={match}
          players={players}
          me={playerId}
          saveRef={saveRef}
          className="score-over"
          onUndo={() => send({ type: 'UNDO', data: {} })}
          onSave={async () => {
            if (!playerId) return
            await appendEvent(db, id, playerId, { type: 'MATCH_FINISHED', data: {} })
            navigate(`/matches/${id}`, { replace: true })
          }}
        />
      ) : (
      <div className="score-tools grid grid-cols-4 gap-2 landscape:flex landscape:gap-1">
        <Control label="Undo" icon={Undo2} disabled={state.undoDepth === 0} onClick={() => send({ type: 'UNDO', data: {} })} />
        <Control label="Correct" icon={PencilLine} disabled={paused} onClick={() => setSheet('correct')} />
        {paused ? (
          <Control label="Resume" icon={Play} active onClick={() => send({ type: 'MATCH_RESUMED', data: {} })} />
        ) : (
          <Control label="Pause" icon={Pause} disabled={decided} onClick={() => send({ type: 'MATCH_PAUSED', data: {} })} />
        )}
        <Control label="Note" icon={MessageSquarePlus} onClick={() => setSheet('note')} />
      </div>
      )}

      <CorrectSheet open={sheet === 'correct'} state={state} name={name} side={(t) => sideNames(state.teams[t], players)} onClose={() => setSheet(null)} onSave={(d) => send({ type: 'SCORE_CORRECTED', data: d })} />
      <NoteSheet open={sheet === 'note'} onClose={() => setSheet(null)} onSave={(text) => send({ type: 'NOTE_ADDED', data: { text } })} />
      <LazyAnnouncerSheet open={sheet === 'announcer'} onClose={() => setSheet(null)} />
    </div>
  )
}

function StatusStrip({ state, name, side }: { state: ScoreState; name: (id: string) => string; side: (t: TeamId) => string }) {
  const server = `${name(state.serverId)}${state.format === 'doubles' ? ` (${state.serverNumber})` : ''}`
  let flag: { text: string; tone: string } | null = null
  if (state.winner) flag = { text: `${side(state.winner)} ${state.teams[state.winner].length > 1 ? 'win' : 'wins'}`, tone: 'bg-ball text-ink' }
  else if (state.status === 'paused') flag = { text: 'Paused', tone: 'bg-chalk text-court' }
  else if (state.gamePoint) flag = { text: 'Game point', tone: 'bg-paddle text-ink' }

  return (
    <div className="score-status flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-2xl bg-surface px-4" aria-live="polite">
      <p key={server} className="pk-text-swap truncate text-sm font-semibold">
        <span className="text-muted">Server </span>
        {server}
      </p>
      {flag && <span key={flag.text} className={`pk-text-swap shrink-0 rounded-full px-3 py-1 text-[0.8125rem] font-bold ${flag.tone}`}>{flag.text}</span>}
    </div>
  )
}

function TeamPanel({
  team,
  state,
  players,
  disabled,
  onRally,
}: {
  team: TeamId
  state: ScoreState
  players: Map<string, PlayerRow>
  disabled: boolean
  onRally: () => void
}) {
  const serving = state.servingTeam === team
  const score = state.score[team]
  const names = state.teams[team].map((p) => players.get(p)?.display_name ?? '?')
  // Re-key the number so the pop animation replays on each point.
  const [bump, setBump] = useState(0)
  useEffect(() => setBump((b) => b + 1), [score])
  // Instant feedback on the tap itself, before the point is written (people tapped twice).
  const [flash, setFlash] = useState(false)
  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(false), 150)
    return () => clearTimeout(t)
  }, [flash])

  return (
    <button
      type="button"
      onClick={() => { setFlash(true); onRally() }}
      disabled={disabled}
      aria-label={`Rally won by ${names.join(' and ')}. Score ${score}${serving ? ', serving' : ''}`}
      className={`relative flex min-w-0 flex-1 items-center justify-between overflow-hidden rounded-[1.75rem] px-5 text-left transition-[transform,background-color] duration-150 active:scale-[0.985] disabled:active:scale-100 ${
        serving ? 'bg-ball text-ink' : 'bg-surface text-chalk'
      } ${disabled ? 'opacity-90' : ''} ${flash ? 'ring-2 ring-text/60' : ''}`}
    >
      {/* court line motif */}
      <span aria-hidden className={`absolute inset-y-0 left-[58%] w-px ${serving ? 'bg-ink/15' : 'bg-line'}`} />
      <span className="relative flex flex-col gap-1">
        {names.map((n, i) => (
          <span key={i} className="flex items-center gap-2 text-[clamp(1.375rem,6vw,2rem)] leading-tight font-semibold">
            {n}
            {serving && state.teams[team][i] === state.serverId && (
              <span aria-label="serving" className="inline-block size-3 rounded-full bg-ink" />
            )}
          </span>
        ))}
        <span className="mt-2 text-[0.8125rem] opacity-70">
          {disabled ? '' : 'Tap when this side wins the rally'}
        </span>
      </span>
      <span
        key={bump}
        className="score-number numeric relative animate-[pop_220ms_var(--ease-snap)] leading-[0.8] font-semibold"
      >
        {score}
      </span>
    </button>
  )
}

function Control({
  label,
  icon: Icon,
  onClick,
  disabled,
  active,
}: {
  label: string
  icon: typeof Undo2
  onClick: () => void
  disabled?: boolean
  active?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`pressable flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl text-[0.8125rem] font-semibold disabled:opacity-35 landscape:size-11 landscape:min-h-11 ${
        active ? 'bg-chalk text-court' : 'bg-surface'
      }`}
    >
      <Icon className="size-5" aria-hidden />
      <span className="landscape:sr-only">{label}</span>
    </button>
  )
}

function CorrectSheet({
  open,
  state,
  name,
  side,
  onClose,
  onSave,
}: {
  open: boolean
  state: ScoreState
  name: (id: string) => string
  side: (t: TeamId) => string
  onClose: () => void
  onSave: (d: { score: Record<TeamId, number>; serving_team: TeamId; server_number: 1 | 2; server_id: string }) => void
}) {
  const [a, setA] = useState(state.score.A)
  const [b, setB] = useState(state.score.B)
  const [team, setTeam] = useState<TeamId>(state.servingTeam)
  const [num, setNum] = useState<1 | 2>(state.serverNumber)
  const [server, setServer] = useState(state.serverId)

  useEffect(() => {
    if (!open) return
    setA(state.score.A)
    setB(state.score.B)
    setTeam(state.servingTeam)
    setNum(state.serverNumber)
    setServer(state.serverId)
  }, [open]) // only re-seed the form when the sheet opens

  const roster = state.teams[team]
  const doubles = state.format === 'doubles'

  return (
    <Sheet open={open} onClose={onClose} title="Correct score">
      <div className="grid grid-cols-2 gap-3">
        <Stepper label={side('A')} value={a} onChange={setA} />
        <Stepper label={side('B')} value={b} onChange={setB} />
      </div>
      <p className="mt-5 mb-2 text-sm font-semibold">Serving</p>
      <div className="grid grid-cols-2 gap-2">
        {(['A', 'B'] as const).map((t) => (
          <button key={t} aria-pressed={team === t} onClick={() => { setTeam(t); setServer(state.teams[t][0] ?? '') }}
            className={`pressable min-h-11 rounded-xl font-bold ${team === t ? 'bg-ball text-ink' : 'bg-raised'}`}>
            {side(t)}
          </button>
        ))}
      </div>
      {doubles && (
        <>
          <p className="mt-4 mb-2 text-sm font-semibold">Server</p>
          <div className="grid grid-cols-2 gap-2">
            {roster.map((p) => (
              <button key={p} aria-pressed={server === p} onClick={() => setServer(p)}
                className={`pressable min-h-11 truncate rounded-xl px-2 font-bold ${server === p ? 'bg-chalk text-court' : 'bg-raised'}`}>
                {name(p)}
              </button>
            ))}
            {([1, 2] as const).map((n) => (
              <button key={n} aria-pressed={num === n} onClick={() => setNum(n)}
                className={`pressable min-h-11 rounded-xl font-bold ${num === n ? 'bg-chalk text-court' : 'bg-raised'}`}>
                Server {n}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="mt-6 grid grid-cols-2 gap-3">
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button
          className="btn btn-primary"
          onClick={() => {
            onSave({ score: { A: a, B: b }, serving_team: team, server_number: doubles ? num : 1, server_id: doubles ? server : (roster[0] ?? '') })
            onClose()
          }}
        >
          Save score
        </button>
      </div>
    </Sheet>
  )
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="rounded-2xl bg-raised p-3 text-center">
      <p className="text-sm font-semibold text-muted">{label}</p>
      <div className="mt-1 flex items-center justify-between">
        <button className="pressable size-11 rounded-full bg-surface text-2xl font-bold" aria-label={`${label} minus one`} onClick={() => onChange(Math.max(0, value - 1))}>−</button>
        <span key={value} className="numeric animate-[pop_180ms_var(--ease-snap)] text-5xl font-semibold" aria-live="polite">{value}</span>
        <button className="pressable size-11 rounded-full bg-surface text-2xl font-bold" aria-label={`${label} plus one`} onClick={() => onChange(Math.min(99, value + 1))}>+</button>
      </div>
    </div>
  )
}

function NoteSheet({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (t: string) => void }) {
  const [text, setText] = useState('')
  return (
    <Sheet open={open} onClose={onClose} title="Add note">
      <label htmlFor="note" className="sr-only">Note</label>
      <textarea id="note" rows={3} maxLength={280} value={text} onChange={(e) => setText(e.target.value)} className="field min-h-28 py-3" placeholder="Windy on court 2, ball swapped at 6–4…" />
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!text.trim()} onClick={() => { onSave(text.trim()); setText(''); onClose() }}>
          Save note
        </button>
      </div>
    </Sheet>
  )
}
