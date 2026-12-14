import { Link, useSearchParams } from 'react-router-dom'
import { FindGroupCard, useMyGroups } from '../app/groups'
import { useGroupLeague } from '../app/league'
import { timeAgo, useOverall } from '../app/overallHooks'
import { useSession } from '../app/session'
import { Avatar } from '../components/Avatar'
import { Chip, FormStrip, PageHeader, Tabs } from '../ui'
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
      <PageHeader title="Rankings" />
      <Tabs label="Rankings" idPrefix="rank" value={groupId ?? 'overall'}
        onChange={(t) => setParams(t === 'overall' ? {} : { group: t }, { replace: true })}
        tabs={[{ id: 'overall', label: 'Overall' }, ...(groups ?? []).map((g) => ({ id: g.id, label: g.name }))]} />
      <div role="tabpanel" id={`rank-panel-${groupId ?? 'overall'}`} aria-labelledby={`rank-${groupId ?? 'overall'}`}>
        {groupId ? <GroupBoard groupId={groupId} /> : <OverallBoard />}
      </div>
      <FindGroupCard reason="Join or start a group to play and get ranked." />
    </div>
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
        viewTransition
        className={`grid min-h-15 grid-cols-[1.75rem_auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-4 py-2.5 ${top ? 'bg-ball text-ink' : me ? 'bg-surface ring-2 ring-accent' : 'bg-surface hover:bg-raised'}`}
      >
        <span className="numeric text-[1.25rem] font-semibold">{rank}</span>
        <Avatar avatar={player.avatar} />
        <span className="min-w-0">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold">{player.display_name}</span>
            {me && <Chip tone="neutral">You</Chip>}
          </span>
          <span className="mt-0.5 flex items-center gap-2 whitespace-nowrap" data-rank-meta>
            <span className={`numeric text-[0.8125rem] ${top ? 'opacity-70' : 'text-muted'}`}>{wins}–{losses}</span>
            <FormStrip form={form} />
          </span>
        </span>
        <span className="numeric text-[1.75rem] leading-none font-semibold" aria-label={`PickleRank ${rating}`}>{rating}</span>
      </Link>
    </li>
  )
}
