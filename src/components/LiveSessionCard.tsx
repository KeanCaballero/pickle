import { useLiveQuery } from 'dexie-react-hooks'
import { BellRing, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LAST_GROUP_KEY, useActiveSession } from '../app/sharedRoulette'
import { db, type GroupRow, type MatchRow, type PlayerRow } from '../db/schema'
import { useAlerts } from '../lib/push'

/**
 * Home card for a group's active Roulette session (M5): the courts with their
 * live scores, where I am, and one tap to the board. Renders nothing when the
 * group has no session.
 */
export function LiveSessionCard({ group, me, players }: { group: GroupRow; me: string; players: Map<string, PlayerRow> }) {
  const shared = useActiveSession(group.id)
  const session = shared?.session
  const matchIds = session?.courts.flatMap((c) => (c.matchId ? [c.matchId] : [])) ?? []
  const matches = useLiveQuery(
    async () => new Map((await db.matches.bulkGet(matchIds)).flatMap((m) => (m ? [[m.id, m] as const] : []))),
    [matchIds.join()],
    new Map<string, MatchRow>(),
  )
  if (!session) return null

  const name = (id: string) => players.get(id)?.display_name ?? 'Player'
  const myCourt = session.courts.findIndex((c) => c.teams && [...c.teams.A, ...c.teams.B].includes(me))
  const myPlace = session.queue.indexOf(me)
  const where =
    myCourt >= 0
      ? `You're on Court ${myCourt + 1}${session.courts[myCourt]!.matchId ? ' · playing now' : ' · head over'}`
      : myPlace >= 0
        ? `You're #${myPlace + 1} in line`
        : 'Not playing today'

  return (
    <section aria-label={`Live session: ${group.name}`} className="mt-6 rounded-[var(--radius-panel)] border border-paddle/50 bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="truncate text-sm font-bold">
          <span className="mr-2 rounded-full bg-paddle px-2 py-0.5 text-xs font-extrabold text-court">● SESSION</span>
          {group.name}
        </h2>
      </div>
      <p className="mt-2 text-lg font-extrabold">{where}</p>

      <ul className="mt-3 flex flex-col gap-1.5">
        {session.courts.map((c, i) => {
          const m = c.matchId ? matches.get(c.matchId) : undefined
          return (
            <li key={i} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-xl bg-raised px-3 py-2 text-sm">
              <span className="font-bold">Court {i + 1}</span>
              <span className="truncate text-muted">
                {c.teams ? `${c.teams.A.map(name).join(' & ')} v ${c.teams.B.map(name).join(' & ')}` : 'Waiting for players'}
              </span>
              <span className="numeric font-extrabold">
                {m ? `${m.score_a}–${m.score_b}` : c.teams ? 'Head over' : ''}
              </span>
            </li>
          )
        })}
      </ul>
      {session.queue.length > 0 && <p className="mt-2 text-xs text-muted">{session.queue.length} in line</p>}

      <Link
        to="/matches/new"
        onClick={() => localStorage.setItem(LAST_GROUP_KEY, group.id)}
        className="btn btn-light mt-3 w-full"
      >
        Open board <ChevronRight className="size-5" aria-hidden />
      </Link>
      <AlertsPrompt />
    </section>
  )
}

/** "Get alerts when it's your turn" until this device has alerts on (M7). */
function AlertsPrompt() {
  const { support, on, turnOn } = useAlerts()
  const [error, setError] = useState<string | null>(null)
  if (on || (support !== 'ok' && support !== 'install')) return null
  const label = (
    <>
      <BellRing className="size-4" aria-hidden /> Get alerts when it's your turn
    </>
  )
  return (
    <>
      {support === 'ok' ? (
        <button className="btn btn-ghost mt-2 w-full text-xs" onClick={async () => setError(await turnOn())}>{label}</button>
      ) : (
        <Link to="/alerts" className="btn btn-ghost mt-2 w-full text-xs">{label}</Link>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-fault">
          {error} <Link to="/alerts" className="underline">Guide</Link>
        </p>
      )}
    </>
  )
}
