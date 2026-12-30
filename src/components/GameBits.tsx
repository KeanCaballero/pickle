/**
 * Pieces of the scheduled-games screens (M10): the answer buttons, the
 * group's Games tab, Home's "Next game" card, and a game's day and time.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, Plus } from 'lucide-react'
import { useState } from 'react'
import { answerGame, useGame, useGames, useNextGame, useWaitingAnswer } from '../app/games'
import { gameStore, type GameStore } from '../app/gameStore'
import { useSession } from '../app/session'
import { db } from '../db/schema'
import type { Answer } from '../domain/games'
import { Button, Chip, EmptyState, List, ListRow } from '../ui'

/** "Sun, Dec 20" in this phone's time. */
export const gameDay = (iso: string) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(iso))

/** "7:00 pm" in this phone's time. */
export const gameClock = (iso: string) =>
  new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
    .replace(/[  ]/g, ' ').replace(/ AM$/, ' am').replace(/ PM$/, ' pm')

export const gameWhenLocal = (iso: string) => `${gameDay(iso)}, ${gameClock(iso)}`

/** Is the signed-in player a host of this group? */
export function useIsHost(groupId: string | undefined): boolean | undefined {
  const { playerId } = useSession()
  return useLiveQuery(async () => {
    if (!groupId || !playerId) return false
    const m = await db.group_members.where({ group_id: groupId, player_id: playerId }).first()
    return m?.role === 'host'
  }, [groupId, playerId])
}

const ANSWERS: [Answer, string][] = [['going', 'Going'], ['maybe', 'Maybe'], ['no', "Can't"]]

/** Going / Maybe / Can't. Shows the answer waiting on this phone ahead of the stored one. */
export function AnswerButtons({ gameId, current, store = gameStore }: { gameId: string; current: Answer | null; store?: GameStore }) {
  const waiting = useWaitingAnswer(gameId)
  const [busy, setBusy] = useState<Answer | null>(null)
  // The last answer saved from here, shown until the stored answer catches up.
  const [saved, setSaved] = useState<{ answer: Answer; over: Answer | null } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const recent = saved && saved.over === current ? saved.answer : null
  const shown = waiting.pending ?? waiting.optimistic ?? busy ?? recent ?? current

  async function pick(a: Answer) {
    if (busy) return
    setBusy(a)
    setError(null)
    const r = await answerGame(gameId, a, store)
    setBusy(null)
    if (r.ok) setSaved({ answer: a, over: current })
    else setError(r.error)
  }

  return (
    <div>
      <div role="group" aria-label="Your answer" className="grid grid-cols-3 gap-2">
        {ANSWERS.map(([a, label]) => (
          <Button key={a} size="md" variant={shown === a ? 'primary' : 'ghost'} aria-pressed={shown === a} onClick={() => pick(a)}>
            {label}
          </Button>
        ))}
      </div>
      {waiting.pending && <p className="mt-2 text-[0.8125rem] text-muted">Saved on this phone. Sends when you're online.</p>}
      {(error ?? waiting.failed) && (
        <p role="alert" className="mt-2 text-[0.8125rem] font-semibold text-fault">{error ?? waiting.failed}</p>
      )}
    </div>
  )
}

/** The group's upcoming games; hosts can post one. */
export function GroupGames({ groupId, store = gameStore }: { groupId: string; store?: GameStore }) {
  const list = useGames([groupId], store)
  const isHost = useIsHost(groupId)
  if (!list) return null
  return (
    <section className="mt-4" aria-label="Games">
      {isHost && <Button className="w-full" icon={Plus} to={`/groups/${groupId}/games/new`}>Post a game</Button>}
      {list.length === 0 ? (
        <EmptyState className="mt-4" icon={CalendarDays} title="No games planned." />
      ) : (
        <List label="Upcoming games" className="mt-4">
          {list.map((g) => (
            <ListRow key={g.id} to={`/games/${g.id}`} chevron
              title={gameWhenLocal(g.startsAt)} subtitle={g.place}
              trailing={g.status === 'cancelled' ? <Chip tone="loss">Cancelled</Chip> : undefined} />
          ))}
        </List>
      )}
    </section>
  )
}

/** Home: the soonest game in my groups, with my answer. Nothing when there's none. */
export function NextGameCard({ store = gameStore }: { store?: GameStore }) {
  const next = useNextGame(store)
  if (!next) return null
  return <NextGame gameId={next.id} store={store} />
}

function NextGame({ gameId, store }: { gameId: string; store: GameStore }) {
  const { playerId } = useSession()
  const data = useGame(gameId, store)
  if (!data) return null
  const mine = data.rsvps.find((r) => r.playerId === playerId)?.answer ?? null
  return (
    <section aria-labelledby="next-game-title" className="mt-5 rounded-2xl bg-surface p-4">
      <h2 id="next-game-title" className="text-[0.9375rem] font-semibold">Next game</h2>
      <List className="-mx-4 mt-1">
        <ListRow to={`/games/${gameId}`} chevron title={gameWhenLocal(data.game.startsAt)} subtitle={data.game.place} />
      </List>
      <div className="mt-3"><AnswerButtons gameId={gameId} current={mine} store={store} /></div>
    </section>
  )
}
