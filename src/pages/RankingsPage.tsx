import { Link, useSearchParams } from 'react-router-dom'
import { FindGroupCard, useMyGroups } from '../app/groups'
import { useGroupLeague } from '../app/league'
import { timeAgo, useOverall } from '../app/overallHooks'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { Form } from '../components/Form'
import type { PlayerRow } from '../db/schema'
import type { Result } from '../domain/stats'

/** Overall (everyone who uses the app) or one of my groups, picked by ?group=. */
export function RankingsPage() {
  const groups = useMyGroups()
  const [params, setParams] = useSearchParams()
  const wanted = params.get('group')
  const groupId = groups?.some((g) => g.id === wanted) ? wanted! : null

  return (
    <div>
      <h1 className="display text-[1.875rem]">Rankings</h1>
      <div role="tablist" aria-label="Rankings" className="mt-5 flex gap-1 overflow-x-auto rounded-full bg-surface p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Tab selected={!groupId} onClick={() => setParams({}, { replace: true })}>Overall</Tab>
        {groups?.map((g) => (
          <Tab key={g.id} selected={groupId === g.id} onClick={() => setParams({ group: g.id }, { replace: true })}>{g.name}</Tab>
        ))}
      </div>
      {groupId ? <GroupBoard groupId={groupId} /> : <OverallBoard />}
      <FindGroupCard reason="Join or start a group to play and get ranked." />
    </div>
  )
}

function Tab({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: string }) {
  return (
    <button role="tab" aria-selected={selected} onClick={onClick}
      className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-extrabold whitespace-nowrap ${selected ? 'bg-chalk text-court' : 'text-muted hover:text-chalk'}`}>
      {children}
    </button>
  )
}

function OverallBoard() {
  const cached = useOverall()
  const { playerId } = useSession()
  if (!cached) return null
  if (!cached.data) {
    return (
      <div className="mt-6 rounded-[var(--radius-panel)] border border-dashed border-line p-6">
        <p className="font-semibold">Connect to see overall rankings.</p>
        <p className="mt-1 text-sm text-muted">Your groups' rankings work offline.</p>
      </div>
    )
  }
  const rows = cached.data
  return (
    <>
      <p className="mt-4 flex justify-between text-sm font-semibold text-muted">
        <span>{rows.length} ranked</span>
        {cached.stale && cached.updatedAt && <span>Updated {timeAgo(cached.updatedAt)}</span>}
      </p>
      {rows.length === 0 ? <NoOneYet /> : (
        <ol className="mt-2 flex flex-col gap-2">
          {rows.map((r, i) => (
            <RankRow key={r.player.id} rank={i + 1} player={r.player} rating={r.rating} wins={r.wins} losses={r.losses}
              form={[...r.form].reverse() as Result[]} me={r.player.id === playerId} />
          ))}
        </ol>
      )}
    </>
  )
}

export function GroupBoard({ groupId }: { groupId: string }) {
  const data = useGroupLeague(groupId)
  const { playerId } = useSession()
  if (!data) return null
  const { league, unranked } = data
  return (
    <>
      <p className="mt-4 text-sm font-semibold text-muted">{league.ranked.length} ranked</p>
      {league.ranked.length === 0 ? <NoOneYet /> : (
        <ol className="mt-2 flex flex-col gap-2">
          {league.ranked.map(({ player, rating, record }, i) => (
            <RankRow key={player.id} rank={i + 1} player={player} rating={rating} wins={record.wins} losses={record.losses}
              form={record.form} me={player.id === playerId} />
          ))}
        </ol>
      )}
      {unranked.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-bold text-muted">Not ranked yet</h2>
          <ul className="flex flex-wrap gap-2">
            {unranked.map((p) => (
              <li key={p.id}>
                <Link to={`/players/${p.id}`} className="flex items-center gap-2 rounded-full bg-surface py-1 pr-4 pl-1 text-sm font-bold hover:bg-raised">
                  <Avatar avatar={p.avatar} size="sm" /> {p.display_name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function NoOneYet() {
  return (
    <div className="mt-2 rounded-[var(--radius-panel)] border border-dashed border-line p-6">
      <p className="font-semibold">No one is ranked yet.</p>
      <p className="mt-1 text-sm text-muted">Finish a match and PickleRank starts counting. Everyone begins at 1000.</p>
      <Link to="/play" className="btn btn-light mt-4">Start a match</Link>
    </div>
  )
}

export function RankRow({ rank, player, rating, wins, losses, form, me }: {
  rank: number
  player: Pick<PlayerRow, 'id' | 'display_name' | 'avatar'>
  rating: number
  wins: number
  losses: number
  form: Result[]
  me: boolean
}) {
  const top = rank === 1
  return (
    <li>
      <Link
        to={`/players/${player.id}`}
        className={`grid grid-cols-[1.75rem_auto_1fr_auto] items-center gap-3 rounded-2xl px-4 py-3 ${top ? 'bg-ball text-ink' : 'bg-surface hover:bg-raised'} ${me && !top ? 'ring-1 ring-accent/60' : ''}`}
      >
        <span className="display numeric text-3xl">{rank}</span>
        <Avatar avatar={player.avatar} />
        <span className="min-w-0">
          <span className="block truncate font-extrabold">{player.display_name}{me && <span className="sr-only"> (you)</span>}</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-2 overflow-hidden">
            <span className={`numeric shrink-0 text-sm whitespace-nowrap ${top ? 'opacity-70' : 'text-muted'}`}>{wins}–{losses}</span>
            {/* Phones show the last 3; Part 3 redesigns this row. */}
            <Form form={form} className="max-sm:[&>*:nth-child(n+4)]:hidden" />
          </span>
        </span>
        <span className="display numeric text-3xl sm:text-4xl" aria-label={`PickleRank ${rating}`}>{rating}</span>
      </Link>
    </li>
  )
}
