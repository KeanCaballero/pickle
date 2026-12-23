import { Shuffle } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useGame } from '../app/games'
import { gameStore, type Game, type GameStore } from '../app/gameStore'
import { useSession } from '../app/session'
import { AnswerButtons, gameClock, gameDay, useIsHost } from '../components/GameBits'
import { Sheet } from '../components/Sheet'
import { db } from '../db/schema'
import { isPast, lineup, myStatus, type MyStatus, type Rsvp } from '../domain/games'
import { Avatar, Button, List, ListRow, PageHeader } from '../ui'

const STATUS_TEXT: Record<Exclude<MyStatus['kind'], 'waitlist' | 'none'>, string> = {
  in: "You're in",
  maybe: 'You said maybe',
  no: "You can't make it",
}

/** One scheduled game (M10): when and where, your answer, who's coming. */
export function GamePage({ store = gameStore }: { store?: GameStore }) {
  const { id = '' } = useParams()
  const data = useGame(id, store)
  if (data === undefined) return null
  if (data === null) {
    return (
      <div>
        <PageHeader title="Game" back={{ to: '/home', label: 'Home' }} />
        <p className="font-semibold">This game isn't available. You may not be in its group.</p>
      </div>
    )
  }
  return <GameView game={data.game} rsvps={data.rsvps} store={store} />
}

function GameView({ game, rsvps, store }: { game: Game; rsvps: Rsvp[]; store: GameStore }) {
  const { playerId: me } = useSession()
  const isHost = useIsHost(game.groupId)
  const group = useLiveQuery(() => db.groups.get(game.groupId), [game.groupId])
  const people = useLiveQuery(async () => {
    const ids = rsvps.map((r) => r.playerId)
    const rows = await db.players.bulkGet(ids)
    return new Map(rows.filter((p) => !!p).map((p) => [p!.id, p!]))
  }, [rsvps])
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const l = lineup(rsvps, game.cap)
  const status = me ? myStatus(l, me) : { kind: 'none' as const }
  const mine = rsvps.find((r) => r.playerId === me)?.answer ?? null
  const cancelled = game.status === 'cancelled'
  const over = isPast(game.startsAt)
  const open = !cancelled && !over

  async function cancel() {
    setError(null)
    const r = await store.cancel(game.id)
    setConfirm(false)
    if (!r.ok) setError(r.error)
  }

  const section = (label: string, ids: string[]) =>
    ids.length > 0 && (
      <section className="mt-6">
        <h2 className="mb-2 text-[0.9375rem] font-semibold">{label}</h2>
        <List label={label}>
          {ids.map((pid) => {
            const p = people?.get(pid)
            return <ListRow key={pid} leading={<Avatar avatar={p?.avatar ?? '🥒'} />} title={p?.display_name ?? 'Player'} />
          })}
        </List>
      </section>
    )

  return (
    <div>
      <PageHeader title={gameDay(game.startsAt)} back={{ to: `/groups/${game.groupId}`, label: group?.name ?? 'Group' }} />
      <p className="text-[1.0625rem] font-semibold">{gameClock(game.startsAt)} at {game.place}</p>
      {game.note && <p className="mt-1 text-muted">{game.note}</p>}

      {cancelled && <p role="status" className="mt-4 rounded-2xl bg-raised px-4 py-3 font-semibold">This game was cancelled.</p>}
      {!cancelled && over && <p role="status" className="mt-4 rounded-2xl bg-raised px-4 py-3 font-semibold">This game is over.</p>}

      {open && (
        <section aria-label="Your answer" className="pk-stage-item mt-5 rounded-2xl bg-surface p-4">
          <p key={`${status.kind}-${status.kind === 'waitlist' ? status.position : ''}`} className="pk-text-swap mb-3 font-semibold">
            {status.kind === 'waitlist' ? `Waitlist #${status.position}` : status.kind === 'none' ? 'Are you in?' : STATUS_TEXT[status.kind]}
          </p>
          <AnswerButtons gameId={game.id} current={mine} store={store} />
        </section>
      )}

      {section(game.cap ? `Going (${l.in.length}/${game.cap})` : `Going (${l.in.length})`, l.in)}
      {section('Waitlist', l.waitlist)}
      {section('Maybe', l.maybe)}
      {section("Can't", l.no)}
      {rsvps.length === 0 && <p className="mt-6 text-muted">No answers yet.</p>}

      {open && (
        <Button variant="ghost" icon={Shuffle} className="mt-6 w-full" to={`/play?group=${game.groupId}&game=${game.id}`}>Start Roulette</Button>
      )}
      {isHost && open && (
        <section aria-label="Host" className="mt-8 grid gap-2">
          <Button variant="ghost" to={`/games/${game.id}/edit`}>Edit</Button>
          <Button variant="ghost" to={`/groups/${game.groupId}/games/new?from=${game.id}`}>Post again next week</Button>
          <Button variant="danger" onClick={() => setConfirm(true)}>Cancel game</Button>
        </section>
      )}
      {isHost && !open && (
        <section aria-label="Host" className="mt-8">
          <Button variant="ghost" to={`/groups/${game.groupId}/games/new?from=${game.id}`}>Post again next week</Button>
        </section>
      )}
      {error && <p key={error} role="alert" className="pk-text-swap mt-3 text-[0.8125rem] font-semibold text-fault">{error}</p>}

      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Cancel this game?">
        <p className="mb-5 text-muted">Everyone who said going or maybe gets an alert.</p>
        <Button variant="danger" className="w-full" onClick={cancel}>Cancel game</Button>
        <Button variant="ghost" className="mt-2 w-full" onClick={() => setConfirm(false)}>Keep it</Button>
      </Sheet>
    </div>
  )
}
