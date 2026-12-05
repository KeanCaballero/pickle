import { ArrowLeft, Flag, MessageSquarePlus, Pause, PencilLine, Play, Undo2, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { matchNo, teamName, useMatch, usePlayersById } from '../app/hooks'
import { useSession } from '../app/session'
import { Sheet } from '../components/Sheet'
import { StatusPill } from '../components/StatusPill'
import { appendEvent } from '../db/repo'
import { isDemoMode } from '../lib/env'
import { db, type PlayerRow } from '../db/schema'
import { announcement } from '../domain/announcer'
import type { ScoreState } from '../domain/scoring'
import { speak, useAnnouncerSetting } from '../lib/speech'
import type { EventPayload, TeamId } from '../domain/types'

type SheetKind = 'correct' | 'note' | 'finish' | null

/** Live scoring — designed for 360–390px phones. The score dominates. */
export function ScorePage() {
  const { id = '' } = useParams()
  const view = useMatch(id)
  const players = usePlayersById()
  const { playerId } = useSession()
  const navigate = useNavigate()
  const [sheet, setSheet] = useState<SheetKind>(null)
  const finishRef = useRef<HTMLButtonElement>(null)
  const gameOver = !!view && view.state.winner !== null
  const [announce, toggleAnnounce] = useAnnouncerSetting()
  // What the last tap was, so the next state change is called as a rally or a correction.
  const lastTap = useRef<'rally' | 'fix'>('rally')
  const lastState = useRef<ScoreState | null>(null)
  const current = view?.state ?? null
  useEffect(() => {
    if (!current) return
    const prev = lastState.current
    lastState.current = current
    if (!announce || !prev) return
    const text = announcement(prev, current, lastTap.current, (pid) => players.get(pid)?.display_name ?? 'Player')
    if (text) speak(text)
  }, [current, announce, players])

  // The deciding rally disables the rally buttons, and browsers then drop focus to
  // <body>. Hand it to Finish match so a keyboard or switch user keeps their place.
  useEffect(() => {
    const active = document.activeElement
    const lost = !active || active === document.body || active.getAttribute('aria-label')?.startsWith('Rally won')
    if (gameOver && lost) finishRef.current?.focus()
  }, [gameOver])

  if (view === undefined) return null
  if (view === null) return <Navigate to="/matches" replace />
  const { match, state } = view
  if (match.scorer_id !== playerId || state.status === 'completed') {
    return <Navigate to={`/matches/${id}`} replace />
  }

  const send = (payload: EventPayload) => {
    if (!playerId) return
    navigator.vibrate?.(12)
    lastTap.current = payload.type === 'RALLY_WON' ? 'rally' : 'fix'
    void appendEvent(db, id, playerId, payload)
  }
  const name = (pid: string) => players.get(pid)?.display_name ?? '?'
  const decided = state.winner !== null
  const paused = state.status === 'paused'
  const canRally = !decided && !paused

  return (
    <div className={`mx-auto flex ${isDemoMode ? 'h-[calc(100dvh-2rem)]' : 'h-dvh'} max-w-xl flex-col gap-2 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]`}>
      <header className="flex items-center justify-between gap-2 px-1">
        <Link to={`/matches/${id}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-muted">
          <ArrowLeft className="size-5" aria-hidden /> <span className="max-[420px]:sr-only">Back</span>
        </Link>
        <p className="display numeric whitespace-nowrap text-2xl">Match {matchNo(match.number)}</p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Announce score"
            aria-pressed={announce}
            title={announce ? 'Announcer on' : 'Announcer off'}
            onClick={toggleAnnounce}
            className={`inline-flex size-11 items-center justify-center rounded-full ${announce ? 'bg-ball text-court' : 'bg-surface text-muted'}`}
          >
            {announce ? <Volume2 className="size-5" aria-hidden /> : <VolumeX className="size-5" aria-hidden />}
          </button>
          <StatusPill />
        </div>
      </header>

      <StatusStrip state={state} name={name} />

      <div className="flex flex-1 flex-col gap-2">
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

      <p className="display numeric text-center text-3xl" aria-label={`Score call ${state.scoreCall}`}>
        {state.scoreCall}
      </p>

      <div className="grid grid-cols-4 gap-2">
        <Control label="Undo" icon={Undo2} disabled={state.undoDepth === 0} onClick={() => send({ type: 'UNDO', data: {} })} />
        <Control label="Correct" icon={PencilLine} disabled={paused} onClick={() => setSheet('correct')} />
        {paused ? (
          <Control label="Resume" icon={Play} active onClick={() => send({ type: 'MATCH_RESUMED', data: {} })} />
        ) : (
          <Control label="Pause" icon={Pause} disabled={decided} onClick={() => send({ type: 'MATCH_PAUSED', data: {} })} />
        )}
        <Control label="Note" icon={MessageSquarePlus} onClick={() => setSheet('note')} />
      </div>

      <button
        ref={finishRef}
        className={`btn w-full ${decided ? 'btn-primary' : 'btn-ghost'}`}
        disabled={!decided}
        onClick={() => setSheet('finish')}
      >
        <Flag className="size-5" aria-hidden />
        {decided ? 'Finish match' : 'Finish (after game ends)'}
      </button>

      <CorrectSheet open={sheet === 'correct'} state={state} name={name} onClose={() => setSheet(null)} onSave={(d) => send({ type: 'SCORE_CORRECTED', data: d })} />
      <NoteSheet open={sheet === 'note'} onClose={() => setSheet(null)} onSave={(text) => send({ type: 'NOTE_ADDED', data: { text } })} />
      <Sheet open={sheet === 'finish'} onClose={() => setSheet(null)} title="Finish match?">
        {state.winner && (
          <p className="text-lg">
            <strong>{teamName(state.teams[state.winner], players)}</strong> {state.teams[state.winner].length > 1 ? 'win' : 'wins'}{' '}
            <span className="numeric font-bold">
              {state.score[state.winner]}–{state.score[state.winner === 'A' ? 'B' : 'A']}
            </span>
            . The result becomes final and counts toward stats.
          </p>
        )}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button className="btn btn-ghost" onClick={() => setSheet(null)}>Not yet</button>
          <button
            className="btn btn-primary"
            onClick={async () => {
              if (!playerId) return
              await appendEvent(db, id, playerId, { type: 'MATCH_FINISHED', data: {} })
              setSheet(null)
              navigate(`/matches/${id}`, { replace: true })
            }}
          >
            Finish
          </button>
        </div>
      </Sheet>
    </div>
  )
}

function StatusStrip({ state, name }: { state: ScoreState; name: (id: string) => string }) {
  const server = `${name(state.serverId)}${state.format === 'doubles' ? ` (${state.serverNumber})` : ''}`
  let flag: { text: string; tone: string } | null = null
  if (state.winner) flag = { text: `Game — Team ${state.winner} wins`, tone: 'bg-ball text-court' }
  else if (state.status === 'paused') flag = { text: 'Paused', tone: 'bg-chalk text-court' }
  else if (state.gamePoint) flag = { text: 'Game point', tone: 'bg-paddle text-court' }

  return (
    <div className="flex min-h-10 items-center justify-between gap-2 rounded-2xl bg-surface px-4" aria-live="polite">
      <p className="truncate text-sm font-bold uppercase">
        <span className="text-muted">Server </span>
        {server}
      </p>
      {flag && <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold uppercase ${flag.tone}`}>{flag.text}</span>}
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

  return (
    <button
      type="button"
      onClick={onRally}
      disabled={disabled}
      aria-label={`Rally won by Team ${team}, ${names.join(' and ')}. Score ${score}${serving ? ', serving' : ''}`}
      className={`relative flex flex-1 items-center justify-between overflow-hidden rounded-[1.75rem] px-5 text-left transition-[transform,background-color] duration-150 active:scale-[0.985] disabled:active:scale-100 ${
        serving ? 'bg-ball text-court' : 'bg-surface text-chalk'
      } ${disabled ? 'opacity-90' : ''}`}
    >
      {/* court line motif */}
      <span aria-hidden className={`absolute inset-y-0 left-[58%] w-px ${serving ? 'bg-court/15' : 'bg-line'}`} />
      <span className="relative flex flex-col gap-1">
        <span className="text-xs font-extrabold tracking-wide opacity-70">TEAM {team}</span>
        {names.map((n, i) => (
          <span key={i} className="display flex items-center gap-2 text-[clamp(1.5rem,7vw,2.25rem)] leading-none">
            {n}
            {serving && state.teams[team][i] === state.serverId && (
              <span aria-label="serving" className="inline-block size-3 rounded-full bg-court" />
            )}
          </span>
        ))}
        <span className="mt-2 text-[0.6875rem] font-semibold opacity-60">
          {disabled ? '' : `Tap when ${team} wins the rally`}
        </span>
      </span>
      <span
        key={bump}
        className="display numeric relative animate-[pop_220ms_ease-out] text-[clamp(7rem,38vw,12rem)] leading-[0.8]"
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
      className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-bold uppercase disabled:opacity-35 ${
        active ? 'bg-chalk text-court' : 'bg-surface'
      }`}
    >
      <Icon className="size-5" aria-hidden />
      {label}
    </button>
  )
}

function CorrectSheet({
  open,
  state,
  name,
  onClose,
  onSave,
}: {
  open: boolean
  state: ScoreState
  name: (id: string) => string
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
        <Stepper label="Team A" value={a} onChange={setA} />
        <Stepper label="Team B" value={b} onChange={setB} />
      </div>
      <p className="mt-5 mb-2 text-sm font-semibold">Serving</p>
      <div className="grid grid-cols-2 gap-2">
        {(['A', 'B'] as const).map((t) => (
          <button key={t} aria-pressed={team === t} onClick={() => { setTeam(t); setServer(state.teams[t][0] ?? '') }}
            className={`min-h-11 rounded-xl font-bold ${team === t ? 'bg-ball text-court' : 'bg-raised'}`}>
            Team {t}
          </button>
        ))}
      </div>
      {doubles && (
        <>
          <p className="mt-4 mb-2 text-sm font-semibold">Server</p>
          <div className="grid grid-cols-2 gap-2">
            {roster.map((p) => (
              <button key={p} aria-pressed={server === p} onClick={() => setServer(p)}
                className={`min-h-11 truncate rounded-xl px-2 font-bold uppercase ${server === p ? 'bg-chalk text-court' : 'bg-raised'}`}>
                {name(p)}
              </button>
            ))}
            {([1, 2] as const).map((n) => (
              <button key={n} aria-pressed={num === n} onClick={() => setNum(n)}
                className={`min-h-11 rounded-xl font-bold ${num === n ? 'bg-chalk text-court' : 'bg-raised'}`}>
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
        <button className="size-11 rounded-full bg-surface text-2xl font-bold" aria-label={`${label} minus one`} onClick={() => onChange(Math.max(0, value - 1))}>−</button>
        <span className="display numeric text-5xl" aria-live="polite">{value}</span>
        <button className="size-11 rounded-full bg-surface text-2xl font-bold" aria-label={`${label} plus one`} onClick={() => onChange(Math.min(99, value + 1))}>+</button>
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
